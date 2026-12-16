// Copyright (C) 2026 Juan Jose Perez Sanchez — 2J Fitness Center
// SPDX-License-Identifier: AGPL-3.0-or-later
/* One short question from staff to Claude about one member: same credential, daily cap and log as the trainer panel's AI (trainer-ai.js), answers kept in memory only.
 * Each use (followup-ai.js, next-routine-ai.js) brings its instructions, its already reduced facts and its validator; nothing here reads a member's state.
 *
 * Cost: one provider call per (trainer, member, facts); an identical fact set within CACHE_MS is served from memory (the answer depends on nothing else).
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import * as trainerAI from './trainer-ai.js';
import { adapterFor } from './adapters/index.js';
import { invokeWithRetry, makeBudget, POLICIES, aiLog } from './ai-run.js';
import { extractJSON } from './validate.js';

const POLICY = POLICIES.staff_question;
export const TIMEOUT_MS = POLICY.callTimeoutMs;
export const CACHE_MS = 30 * 60000;
export class StaffAIError extends Error { constructor(code, message) { super(message); this.code = code; } }
export const available = () => trainerAI.isEnabled() && trainerAI.isConnected();
export const factsHash = facts => crypto.createHash('sha256').update(JSON.stringify(facts)).digest('hex').slice(0, 16);
const keyOf = (trainerId, memberId) => trainerId + ':' + memberId;

/** flow: name in the log · prompt: instructions · maxPayload: characters of facts · validate(answer, facts, context) → { ok, value } | { ok: false, error } */
export function staffAiJob({ flow, prompt: PROMPT, maxPayload, validate }) {
  let adapterOverride = null;
  function setAdapterForTests(adapter) { adapterOverride = adapter; }

  const records = new Map();    // key -> { id, state:'running'|'done'|'failed', startedAt, hash, result, errorClass }
  const inflight = new Set();
  let lastCleanup = 0;

  function status(trainerId, memberId) {
    const rec = records.get(keyOf(trainerId, memberId));
    if (!rec) return { job: null, result: null, errorClass: null };
    return {
      job: rec.state === 'running' ? { id: rec.id, state: 'running', startedAt: rec.startedAt } : null,
      result: rec.state === 'done' ? { ...rec.result, id: rec.id, cached: !!rec.cached, at: rec.finishedAt } : null,
      errorClass: rec.state === 'failed' ? rec.errorClass : null,
    };
  }
  function discard(trainerId, memberId) { records.delete(keyOf(trainerId, memberId)); return { ok: true }; }

  /** Starts (or reuses) an analysis. Throws StaffAIError('off'|'busy'|'cap'|'size'). Returns { id, cached }. */
  function enqueue(trainerId, memberId, facts, lang = 'es', context) {
    if (!available()) throw new StaffAIError('off', 'la IA profesional no está configurada');
    if (JSON.stringify(facts).length > maxPayload) throw new StaffAIError('size', 'los datos superan el límite de la IA');
    const key = keyOf(trainerId, memberId);
    if (inflight.has(key)) throw new StaffAIError('busy', 'ya se está analizando este socio');
    const hash = factsHash({ facts, lang, context });
    const prev = records.get(key);
    if (prev && prev.state === 'done' && prev.hash === hash && Date.now() - prev.finishedAt < CACHE_MS) { prev.cached = true; return { id: prev.id, cached: true }; }
    const caps = trainerAI.load().caps || {};
    if (caps.instanceDaily > 0 && trainerAI.jobsToday() >= caps.instanceDaily) throw new StaffAIError('cap', 'se ha alcanzado el límite diario de la IA');
    const id = crypto.randomBytes(8).toString('hex');
    inflight.add(key);
    records.set(key, { id, state: 'running', startedAt: Date.now(), hash });
    if (Date.now() - lastCleanup > 600000) { lastCleanup = Date.now(); for (const [k, r] of records) if (Date.now() - (r.finishedAt || r.startedAt) > 6 * 3600000) records.delete(k); }
    run({ id, key, memberId, facts, lang, hash, context }).finally(() => inflight.delete(key));
    return { id, cached: false };
  }

  async function run(job) {
    const t0 = Date.now();
    const set = patch => records.set(job.key, { id: job.id, startedAt: t0, hash: job.hash, ...patch });
    const fail = errorClass => { set({ state: 'failed', errorClass, finishedAt: Date.now() }); trainerAI.logJob({ at: new Date().toISOString(), flow, outcome: 'failed', errorClass, ms: Date.now() - t0 }); };
    const jobDir = fs.mkdtempSync(path.join(os.tmpdir(), flow + '-ai-'));
    try {
      const adapter = adapterOverride || adapterFor('claude');
      const ids = (await import('./adapters/spawn.js')).unprivilegedIds();
      if (ids) fs.chownSync(jobDir, ids.uid, ids.gid);
      const prompt = PROMPT + '\n\nlang: ' + (job.lang === 'en' ? 'en' : 'es') + '\n\nFACTS (JSON):\n' + JSON.stringify(job.facts);
      aiLog('AI_REQUEST_START', { flow, job: job.id, provider: 'claude', chars: prompt.length });
      const budget = makeBudget(POLICY), args = { jobDir, env: trainerAI.jobEnv(jobDir), model: trainerAI.modelOf(), effort: trainerAI.EFFORT, timeoutMs: TIMEOUT_MS };
      let v = null;
      for (let round = 0; round < 2; round++) {                        // an answer that cannot be used is asked for once more, with the reason
        const again = v ? `\n\nYour previous answer could not be used (${v.error}). Answer again with ONLY the JSON object described above.` : '';
        const r = await invokeWithRetry(adapter, { ...args, prompt: prompt + again }, { flow, job: job.id, provider: 'claude', repair: round > 0, budget, fallbacks: trainerAI.fallbacks() }, POLICY);
        if (r.failure) { if (v) break; return fail(r.failure.errorClass === 'empty' ? 'provider' : r.failure.errorClass); }
        const parsed = extractJSON(r.text);
        v = parsed.error ? { ok: false, error: 'not JSON' } : validate(parsed.value, job.facts, job.context);
        if (v.ok) break;
        aiLog('AI_UNUSABLE', { flow, job: job.id, why: v.error });
      }
      if (!v.ok) return fail('unusable');
      set({ state: 'done', result: v.value, finishedAt: Date.now() });
      trainerAI.logJob({ at: new Date().toISOString(), flow, outcome: 'ready', errorClass: null, ms: Date.now() - t0 });
      aiLog('AI_SUCCESS', { flow, job: job.id, ms: Date.now() - t0 });
    } catch (e) {
      console.error(flow + '-ai crashed', job.id, e?.message);
      fail('internal');
    } finally {
      fs.rmSync(jobDir, { recursive: true, force: true });
    }
  }
  return { available, status, discard, enqueue, setAdapterForTests };
}
