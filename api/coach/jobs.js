/* Running Coach jobs, and owning their results.
 *
 * Why the server owns proposals instead of the synced state blob: a client PUTs its whole
 * state and the newest `_ts` wins. A scheduled review that wrote its proposal in there would
 * be erased without trace by the next device to sync an older copy. So the proposal lives
 * here, in a file this server alone writes, until the user decides what to do with it — at
 * which point the *client* applies it to the plan and the outcome joins the synced log, which
 * is exactly where an audit trail belongs.
 *
 * Everything here is deliberately in-process and file-backed. A single-core box running one
 * household's gym app does not need a job queue with a broker; it needs jobs that cannot pile
 * up, cannot run forever, and cannot lie about what happened when the container restarts.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import * as cfgStore from './config.js';
import { adapterFor } from './adapters/index.js';
import * as payloadLib from './payload.js';
import { extractJSON } from './validate.js';
import { generateWithRepair } from './ai-generate.js';
import { placeGate } from './place-gate.js';
import * as metrics from '../lib/ai-metrics.js';
import { readState } from '../lib/state-store.js';
import { aiLog, POLICIES, makeBudget } from './ai-run.js';
export { readState };   // re-exported: trainer-jobs.js and cadence.js import it from here

const DATA = process.env.DATA_DIR || '/data';
const COACH_DIR = path.join(DATA, 'coach');
const PROMPTS = path.join(path.dirname(fileURLToPath(import.meta.url)), 'prompts');

export const TIMEOUT_MS = 5 * 60000;
const MAX_CONCURRENT = 2;          // these are minutes-scale jobs on often-single-core boxes
const PENDING_DAYS = 14;           // FR-33
const HISTORY_MAX = 20;

/* ---------- per-user store ---------- */

const safe = uid => String(uid).replace(/[^a-zA-Z0-9_-]/g, '');
const userFile = uid => path.join(COACH_DIR, safe(uid) + '.json');
const EMPTY = { daily: null, current: null, pending: null, history: [] };

export function readUser(uid) {
  try { return { ...EMPTY, ...JSON.parse(fs.readFileSync(userFile(uid), 'utf8')) }; }
  catch { return { ...EMPTY }; }
}
function writeUser(uid, rec) {
  fs.mkdirSync(COACH_DIR, { recursive: true, mode: 0o700 });
  const file = userFile(uid), tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(rec), { mode: 0o600 });
  fs.renameSync(tmp, file);
}
function patchUser(uid, patch) {
  const rec = { ...readUser(uid), ...patch };
  writeUser(uid, rec);
  return rec;
}
/** Consent revoked, profile deleted, "reset everything" — no server-side residue (FR-51). */
export function clearUser(uid) {
  // A job still alive must not bring the record back: a queued one never runs, a running one is told
  // to stop (no more calls) and whatever it was waiting for is dropped in execute()/finish().
  for (let i = queue.length - 1; i >= 0; i--) if (queue[i].uid === uid) queue.splice(i, 1);
  inflight.get(uid)?.abort();
  inflight.delete(uid);
  try { fs.unlinkSync(userFile(uid)); } catch { /* nothing to clear */ }
}

/* ---------- caps ---------- */

const todayISO = () => new Date().toISOString().slice(0, 10);
function bumpDaily(uid) {
  const rec = readUser(uid);
  const d = todayISO();
  const daily = rec.daily?.date === d ? { date: d, count: rec.daily.count + 1 } : { date: d, count: 1 };
  patchUser(uid, { daily });
  return daily.count;
}
export function capState(uid) {
  const caps = cfgStore.load().caps || {};
  const rec = readUser(uid);
  const used = rec.daily?.date === todayISO() ? rec.daily.count : 0;
  return { used, limit: caps.perProfileDaily || 0 };
}
function instanceUsedToday() {
  const d = todayISO();
  return (cfgStore.load().log || []).filter(e => (e.at || '').slice(0, 10) === d).length;
}

/* ---------- status ---------- */

/** What the client polls. Expiry is enforced lazily here rather than on a timer. */
export function status(uid) {
  const rec = readUser(uid);
  if (rec.pending && rec.pending.expiresAt && rec.pending.expiresAt < Date.now()) {
    archive(uid, rec, 'expired');
    return { job: null, pending: null };
  }
  // The latest finished job when it produced nothing to review (a real failure after retries, or
  // "no change"), for a day: the screen says what happened instead of silently resetting.
  const lastRun = [...(rec.history || [])].reverse().find(h => ['failed', 'nochange', 'ready', 'applied', 'dismissed', 'expired'].includes(h.outcome));
  const last = !rec.current && lastRun && ['failed', 'nochange'].includes(lastRun.outcome) && Date.now() - (lastRun.at || 0) < 86400000
    ? { id: lastRun.id, kind: lastRun.kind, outcome: lastRun.outcome, errorClass: lastRun.errorClass || null, at: lastRun.at } : null;
  return {
    job: rec.current ? publicJob(rec.current) : null,
    pending: rec.pending || null,
    last,
    cap: capState(uid)
  };
}
function archive(uid, rec, outcome) {
  const history = [...(rec.history || []), {
    id: rec.pending?.id, kind: rec.pending?.kind, outcome, at: Date.now()
  }].slice(-HISTORY_MAX);
  patchUser(uid, { pending: null, history });
}

/* ---------- the queue ---------- */

const queue = [];
let running = 0;
const inflight = new Map();     // uid → AbortController of the job queued or running (FR-07 single-flight)
/** Ends a job's claim — only its own: after a forget, a newer job may already hold the slot. */
const release = (uid, controller) => { if (inflight.get(uid) === controller) inflight.delete(uid); };
const hasConsent = S => !!S?.coach?.consent?.agreedAt;
let adapterOverride = null;
export function setAdapterForTests(adapter) { adapterOverride = adapter; }

class CoachError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}
export { CoachError };

/**
 * Enqueue a job. Throws CoachError with a code the routes layer maps to an HTTP status:
 * `off`, `busy`, `cap`, `consent`.
 */
export function enqueue(uid, opts) {
  if (!cfgStore.isEnabled() || !cfgStore.isConnected()) throw new CoachError('off', 'the Coach is not set up on this instance');
  if (inflight.has(uid)) throw new CoachError('busy', 'the Coach is already thinking about your training');

  const S = readState(uid);
  // Consent is enforced here, server-side, not by the screen that collects it: a UI-only gate
  // is not a gate (FR-08/13).
  if (!hasConsent(S)) throw new CoachError('consent', 'the Coach needs your go-ahead first');

  const caps = cfgStore.load().caps || {};
  const { used, limit } = capState(uid);
  if (limit > 0 && used >= limit) throw new CoachError('cap', 'daily limit reached');
  if (caps.instanceDaily > 0 && instanceUsedToday() >= caps.instanceDaily) throw new CoachError('cap', 'this instance has reached its daily limit');

  // Counted at enqueue, not at completion: the cap exists to bound what one profile can spend
  // of the owner's provider account, and queueing twenty jobs spends it whether or not the
  // twentieth ever finishes.
  bumpDaily(uid);

  const job = {
    id: crypto.randomBytes(8).toString('hex'),
    uid,
    kind: opts.kind,                                  // 'create' | 'review'
    trigger: opts.trigger || 'manual',                // 'manual' | 'scheduled'
    intake: opts.intake || null,
    note: opts.note || null,
    refine: opts.refine || null,
    state: 'queued',
    startedAt: Date.now(),
    controller: new AbortController()
  };
  inflight.set(uid, job.controller);
  job.resume = { kind: job.kind, trigger: job.trigger, intake: job.intake, note: job.note, refine: job.refine };
  patchUser(uid, { current: currentOf(job, 'queued', 'queued') });
  queue.push(job);
  pump();
  return { id: job.id };
}

/** Reserve the same consent, single-flight and daily budget for a short, optional explanation. Returns { release, signal }. */
export function claimExplanation(uid) {
  if (!cfgStore.isEnabled() || !cfgStore.isConnected()) throw new CoachError('off', 'the Coach is not set up on this instance');
  if (inflight.has(uid)) throw new CoachError('busy', 'the Coach is already thinking about your training');
  const S = readState(uid);
  if (!S?.coach?.consent?.agreedAt || S.coach.consent.version !== 1) throw new CoachError('consent', 'the Coach needs your go-ahead first');
  const caps = cfgStore.load().caps || {};
  const { used, limit } = capState(uid);
  if (limit > 0 && used >= limit) throw new CoachError('cap', 'daily limit reached');
  if (caps.instanceDaily > 0 && instanceUsedToday() >= caps.instanceDaily) throw new CoachError('cap', 'this instance has reached its daily limit');
  const controller = new AbortController();
  inflight.set(uid, controller);
  bumpDaily(uid);
  cfgStore.logJob({ at: new Date().toISOString(), kind: 'intelligence-explanation', trigger: 'manual', outcome: 'requested' });
  return { release: () => release(uid, controller), signal: controller.signal };
}

/** The job record the client polls (id/kind/state/phase/startedAt) plus what a restart needs to run it again. */
function currentOf(job, state, phase) {
  return { id: job.id, kind: job.kind, state, phase, startedAt: job.startedAt, resume: job.resume || null, resumes: job.resumes || 0 };
}
const publicJob = c => ({ id: c.id, kind: c.kind, state: c.state, phase: c.phase || c.state, startedAt: c.startedAt });

function pump() {
  while (running < MAX_CONCURRENT && queue.length) {
    const job = queue.shift();
    running++;
    execute(job)
      .catch(e => { console.error('coach job crashed', job.id, e); finish(job, { outcome: 'failed', errorClass: 'internal' }); })
      .finally(() => { running--; release(job.uid, job.controller); pump(); });
  }
}

function finish(job, result) {
  if (job.controller.signal.aborted) return;      // forgotten meanwhile: leave no trace
  const rec = readUser(job.uid);
  const history = [...(rec.history || []), {
    id: job.id, kind: job.kind, trigger: job.trigger, outcome: result.outcome,
    errorClass: result.errorClass || null, at: Date.now()
  }].slice(-HISTORY_MAX);
  writeUser(job.uid, {
    ...rec,
    current: null,
    pending: result.pending !== undefined ? result.pending : rec.pending,
    history
  });
  cfgStore.logJob({
    at: new Date().toISOString(), kind: job.kind, trigger: job.trigger,
    outcome: result.outcome, errorClass: result.errorClass || null,
    ms: Date.now() - job.startedAt, detail: result.detail || null
  });
  if (result.outcome === 'ready' && onProposal) {
    try { onProposal(job.uid, result.pending, job); } catch (e) { console.error('coach notify failed', e); }
  }
}

// Set by server.js so a finished job can raise a push notification without this module
// importing the web-push plumbing (and dragging it into every test that touches the queue).
let onProposal = null;
export function setProposalHook(fn) { onProposal = fn; }

/* ---------- prompt assembly ---------- */

const promptCache = new Map();
function promptPart(name) {
  if (!promptCache.has(name)) promptCache.set(name, fs.readFileSync(path.join(PROMPTS, name), 'utf8'));
  return promptCache.get(name);
}
const PREVIOUS_MAX = 40000;
export function buildPrompt(kind, payload, repair) {
  const task = kind === 'review' ? 'review.md' : payload.refine ? 'refine.md' : 'create.md';
  let out = promptPart('common.md') + '\n\n---\n\n' + promptPart(task) +
    '\n\n---\n\n## Payload\n\n```json\n' + JSON.stringify(payload) + '\n```\n';
  if (repair) {
    out += '\n\n---\n\n' + promptPart('repair.md')
      .replace('{{PREVIOUS}}', () => String(repair.previous || '').slice(0, PREVIOUS_MAX))      // whole: it must be sent back corrected, not rebuilt from a fragment
      .replace('{{ERRORS}}', () => repair.errors.map(e => '- ' + e).join('\n'));
  }
  return out;
}

/* ---------- execution ---------- */

/** Phase shown to the member while the job runs: queued → generating → retrying/fallback → validating → repairing. */
function setPhase(job, phase) {
  const rec = readUser(job.uid);
  if (rec.current?.id !== job.id) return;
  patchUser(job.uid, { current: { ...rec.current, state: 'running', phase } });
}

async function execute(job) {
  patchUser(job.uid, { current: currentOf(job, 'running', 'generating') });

  const S = readState(job.uid);
  if (!S) return finish(job, { outcome: 'failed', errorClass: 'nostate' });
  // The consent can also go through the sync, while the job waited its turn.
  if (!hasConsent(S)) return finish(job, { outcome: 'failed', errorClass: 'consent' });

  const cfg = cfgStore.load();
  const adapter = adapterOverride || adapterFor(cfg.provider);
  if (!adapter) return finish(job, { outcome: 'failed', errorClass: 'off' });

  const pendingCreate = job.refine ? readUser(job.uid).pending : null;
  const payload = payloadLib.build(S, job.uid, {
    kind: job.kind,
    intake: job.intake,
    note: job.note,
    refine: job.refine,
    previous: pendingCreate?.bundle || null
  });

  const jobDir = fs.mkdtempSync(path.join(os.tmpdir(), 'coach-'));
  const env = cfgStore.jobEnv(jobDir);
  const flow = 'member-' + job.kind;
  const policy = job.kind === 'review' ? POLICIES.coach_review : POLICIES.member_routine;
  const track = metrics.begin(job.kind === 'review' ? 'coach_review' : 'member_routine');
  const fb = cfg.fallbackModel && cfg.fallbackModel !== cfg.model ? [{ id: cfg.provider + ':' + cfg.fallbackModel, args: { model: cfg.fallbackModel } }] : [];
  try {
    const ids = (await import('./adapters/spawn.js')).unprivilegedIds();
    if (ids) fs.chownSync(jobDir, ids.uid, ids.gid);
    if (job.controller.signal.aborted) { track.finish(false); return; }

    aiLog('AI_REQUEST_START', { flow, job: job.id, provider: cfg.provider, trigger: job.trigger });
    // Retry/backoff/fallback happen inside; the member sees "preparing" until the budget is truly spent.
    const attempt = await generateWithRepair({
      flow, job: job.id, provider: cfg.provider, adapter, kind: job.kind, payload, buildPrompt,
      args: { cfg, jobDir, env, model: cfg.model || null, timeoutMs: TIMEOUT_MS },
      policy, budget: makeBudget(policy, job.controller.signal), track, onPhase: p => setPhase(job, p), fallbacks: fb, place: placeGate(S)
    });
    if (job.controller.signal.aborted) { track.finish(false); return; }
    if (!hasConsent(readState(job.uid))) { track.finish(false); return finish(job, { outcome: 'failed', errorClass: 'consent' }); }
    if (!attempt.ok) {
      track.finish(false);
      aiLog('AI_FINAL_FAILURE', { flow, job: job.id, class: attempt.errorClass, ms: Date.now() - job.startedAt });
      return finish(job, { outcome: 'failed', errorClass: attempt.errorClass, detail: attempt.detail });
    }
    track.finish(true);
    aiLog('AI_SUCCESS', { flow, job: job.id, nochange: attempt.nochange ? 1 : null, ms: Date.now() - job.startedAt });
    if (attempt.nochange) {
      return finish(job, { outcome: 'nochange', pending: null, detail: null });
    }
    const result = attempt.proposal ? attempt.proposal : { bundle: attempt.bundle, summary: attempt.bundle.summary };
    const pending = {
      id: job.id,
      kind: job.kind,
      createdAt: Date.now(),
      expiresAt: Date.now() + PENDING_DAYS * 86400000,
      planHash: hashPlan(payloadLib.canonicalPlan(S)),
      iteration: job.refine ? (pendingCreate?.iteration || 1) + 1 : 1,
      ...result
    };
    return finish(job, { outcome: 'ready', pending });
  } finally {
    fs.rmSync(jobDir, { recursive: true, force: true });
  }
}

/**
 * Fingerprint of the plan a proposal was computed against (FR-32). Takes the output of
 * `canonicalPlan`, so both runtimes hash the same normalised shape; the client mirrors this
 * function exactly. A mismatch therefore means the plan genuinely moved — not that two
 * implementations disagree about key order or about what "no weight" looks like.
 */
export function hashPlan(plan) {
  const canon = JSON.stringify({
    routines: (plan?.routines || []).map(r => [r.id, r.name, r.prog, (r.ex || []).map(e =>
      [e.id, e.mode, e.sets, e.reps, e.sec, e.min, e.speed, e.weight, e.prog, e.inc, e.repsMin, e.sg].join(':')
    )]),
    week: Object.keys(plan?.week || {}).sort().map(k => k + '=' + plan.week[k])
  });
  let h1 = 0x811c9dc5, h2 = 0x01000193;
  for (let i = 0; i < canon.length; i++) {
    const c = canon.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ ((c << 3) | i & 7), 0x85ebca6b) >>> 0;
  }
  return h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0');
}

/* ---------- decisions ---------- */

/** The client has applied (or discarded) the pending proposal. Record it and clear. */
export function resolvePending(uid, { accepted = [], rejected = [], dismissed = false } = {}) {
  const rec = readUser(uid);
  if (!rec.pending) return { ok: true };
  const history = [...(rec.history || []), {
    id: rec.pending.id, kind: rec.pending.kind,
    outcome: dismissed ? 'dismissed' : 'applied',
    accepted: accepted.length, rejected: rejected.length, at: Date.now()
  }].slice(-HISTORY_MAX);
  writeUser(uid, { ...rec, pending: null, history });
  return { ok: true };
}

/* ---------- admin test + boot recovery ---------- */

/** A2's "Test the Coach": the real adapter, a trivial round-trip, no user data anywhere near it. */
export async function testRun() {
  const cfg = cfgStore.load();
  const adapter = adapterFor(cfg.provider);
  if (!adapter) return { ok: false, error: 'no hay ningún proveedor configurado' };
  const jobDir = fs.mkdtempSync(path.join(os.tmpdir(), 'coach-test-'));
  const env = cfgStore.jobEnv(jobDir);
  try {
    const ids = (await import('./adapters/spawn.js')).unprivilegedIds();
    if (ids) fs.chownSync(jobDir, ids.uid, ids.gid);
    const check = await adapter.check(cfg, env);
    if (!check.ok) return { ok: false, error: check.error || 'the provider runtime could not be run' };
    const r = await adapter.invoke({
      cfg, jobDir, env, model: cfg.model || null, timeoutMs: 90000,
      prompt: 'Reply with exactly this JSON object and nothing else: {"coach_contract":1,"ok":true}'
    });
    if (r.timedOut) return { ok: false, version: check.version, error: 'el proveedor no respondió a tiempo' };
    if (r.code !== 0) {
      const err = (r.stderr || r.text || '').trim();
      return { ok: false, version: check.version, error: err.slice(0, 300) || 'the provider runtime exited with an error' };
    }
    const parsed = extractJSON(r.text);
    if (parsed.error || !parsed.value?.ok) {
      return { ok: false, version: check.version, error: 'el proveedor respondió, pero no con el formato esperado' };
    }
    return { ok: true, version: check.version };
  } finally {
    fs.rmSync(jobDir, { recursive: true, force: true });
  }
}

/**
 * A job that was running when the process died: run it again, ONCE, from what enqueue() kept in
 * its record (the request, not the answer). A job that already had its second chance, or one with
 * nothing to restart from (a record from an older version), is closed honestly as 'restart'.
 */
export function recoverOnBoot() {
  let resumed = 0, closed = 0;
  try {
    for (const f of fs.readdirSync(COACH_DIR)) {
      if (!f.endsWith('.json')) continue;
      const uid = f.replace(/\.json$/, '');
      const rec = readUser(uid);
      if (!rec.current) continue;
      const cur = rec.current;
      if (cur.resume && !(cur.resumes >= 1) && cfgStore.isEnabled() && cfgStore.isConnected()) {
        const job = { id: cur.id, uid, kind: cur.resume.kind, trigger: cur.resume.trigger || 'manual', intake: cur.resume.intake || null, note: cur.resume.note || null, refine: cur.resume.refine || null, state: 'queued', startedAt: cur.startedAt, resume: cur.resume, resumes: 1, controller: new AbortController() };
        inflight.set(uid, job.controller);
        patchUser(uid, { current: currentOf(job, 'queued', 'queued') });
        queue.push(job);
        resumed++;
        continue;
      }
      writeUser(uid, {
        ...rec, current: null,
        history: [...(rec.history || []), { id: cur.id, kind: cur.kind, outcome: 'failed', errorClass: 'restart', at: Date.now() }].slice(-HISTORY_MAX)
      });
      closed++;
    }
  } catch { /* no coach dir yet */ }
  if (resumed) pump();
  if (resumed || closed) console.log(`coach: restarted ${resumed} interrupted job(s), closed ${closed}`);
  return closed;
}
