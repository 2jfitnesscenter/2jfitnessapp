/* What actually leaves this server.
 *
 * The consent screen makes a promise about which categories of data reach the provider, and
 * this file is where that promise is either kept or quietly broken. So it is built as an
 * allowlist: every field is copied in by name. Nothing is spread, nothing is passed through,
 * and a field added to the state blob next year cannot ride along by accident — which is the
 * property the FR-11 test actually asserts.
 *
 * Excluded on purpose and permanently: the profile's display name and user id (an opaque
 * handle stands in), passkey and credential material, push subscriptions, invite data, theme
 * and appearance settings, and every other profile's everything.
 */
import crypto from 'node:crypto';
import { readSecret } from '../lib/secret.js';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { rpVolumeSnapshot, groupOfTarget } from './rp-volume.js';
import { ZONES as TRAINING_ZONES } from './training-zones.js';
import { protocolContext, protocolPayload, readUnavailableEq } from './protocol-gate.js';
import { activeProgramContext } from '../lib/guided-store.js';
import { premiumOf, premiumFacts } from '../lib/premium-context.js';
import { oppositionOf, oppositionFacts } from '../lib/opposition-context.js';
import { gymEquipmentContext, hasPlaceChoice } from '../lib/gym-profiles.js';
import { countsForProgression } from '../lib/workout-policy.js';
import { equipmentIdOf } from '../lib/protocol/movements.js';
import * as libraryAdmin from '../lib/library-admin.js';
import { compactLibrary } from './library-slice.js';

const DATA = process.env.DATA_DIR || '/data';
const require_ = createRequire(import.meta.url);
const LIBRARY = require_('./library.json').exercises;   // the code's library (tests, builders)
// What the server reads is the EFFECTIVE library: the code's plus the admin overlay (names,
// movement, Recommended 2J, duplicates — lib/library-admin.js). Without an overlay it is identical.
const LIB_BY_ID = { get: id => libraryAdmin.byId(id), has: id => !!libraryAdmin.byId(id) };

// The owner's gym-wide exercise blacklist (server.js writes this file) — read fresh each call
// rather than cached at import time, since an admin can change it while jobs are in flight.
function hiddenIds() {
  try {
    const arr = JSON.parse(fs.readFileSync(path.join(DATA, 'hidden-exercises.json'), 'utf8'));
    return Array.isArray(arr) ? new Set(arr) : new Set();
  } catch { return new Set(); }
}

export const CONTRACT = 1;
// Bounds from FR-22. A review reads a training block, not a training career: more history
// makes the payload bigger and the reading vaguer, not better.
export const MAX_WEEKS = 12;
export const MAX_SESSIONS = 60;

const STRUCTURE_KEYS = ['horizontal_push', 'vertical_push', 'horizontal_pull', 'vertical_pull', 'knee_dominant', 'hip_dominant', 'core', 'conditioning', 'power', 'carry'];
const STRUCTURE_CATEGORIES = new Set(['balance', 'distribution', 'redundancy', 'equipment', 'library', 'history']);
const STRUCTURE_SEVERITIES = new Set(['info', 'revisar', 'importante']);
const STRUCTURE_EVIDENCE = new Set(['fact', 'heuristic', 'inference']);
function cleanStructuralAnalysis(value) {
  if (!Array.isArray(value)) return [];
  return value.slice(0, 7).filter(x => x && typeof x === 'object').map(x => {
    const movementSummary = {};
    for (const key of STRUCTURE_KEYS) {
      const n = Number(x.movementSummary?.[key]);
      if (Number.isFinite(n)) movementSummary[key] = Math.max(0, Math.min(50, Math.floor(n)));
    }
    // Planned working sets per pattern (Training Quality V2): same keys as movementSummary, only when the client sent any.
    const movementSets = {};
    for (const key of STRUCTURE_KEYS) {
      const n = Number(x.movementSets?.[key]);
      if (Number.isFinite(n) && n > 0) movementSets[key] = Math.min(500, Math.floor(n));
    }
    const sets = Number(x.programmedResistanceSets);
    const findings = (Array.isArray(x.findings) ? x.findings : []).slice(0, 12).filter(f => STRUCTURE_CATEGORIES.has(f?.category) && STRUCTURE_SEVERITIES.has(f?.severity))
      .map(f => ({ category: f.category, severity: f.severity, ...(STRUCTURE_EVIDENCE.has(f.evidenceType) ? { evidenceType: f.evidenceType } : {}) }));
    const review = x.kind === 'program-review' ? {
      adherence: x.adherence && Number.isFinite(Number(x.adherence.percent)) ? { percent: Math.max(0, Math.min(100, Math.floor(Number(x.adherence.percent)))), completed: Math.max(0, Math.min(500, Math.floor(Number(x.adherence.completed) || 0))), total: Math.max(0, Math.min(500, Math.floor(Number(x.adherence.total) || 0))) } : null,
      progression: ['improving', 'stable', 'insufficient'].includes(x.progression?.status) ? { status: x.progression.status, improved: Math.max(0, Math.min(50, Math.floor(Number(x.progression.improved) || 0))), evaluated: Math.max(0, Math.min(50, Math.floor(Number(x.progression.evaluated) || 0))) } : null,
      plateau: x.plateau && typeof x.plateau.clear === 'boolean' ? { clear: x.plateau.clear, reasons: (Array.isArray(x.plateau.reasons) ? x.plateau.reasons : []).slice(0, 6).filter(r => ['stalled', 'misses', 'effort_up', 'hard', 'incomplete'].includes(r?.code)).map(r => ({ code: r.code, n: Number.isFinite(Number(r.n)) ? Math.max(0, Math.min(50, Math.floor(Number(r.n)))) : null })) } : null,
    } : null;
    return { version: 1, movementSummary, ...(Object.keys(movementSets).length ? { movementSets } : {}), programmedResistanceSets: Number.isFinite(sets) ? Math.max(0, Math.min(500, Math.floor(sets))) : 0, findings, ...(review ? { kind: 'program-review', review } : {}) };
  });
}

/* ---------- the data categories the consent screen names (FR-09/10) ----------
   Kept here, next to the code that acts on it, and rendered by the consent UI from the same
   list — a screen that drifts from the payload is worse than no screen. */
export const DATA_CATEGORIES = [
  'plan',        // routines, exercises, sets/reps, schedule, progression settings
  'training',    // logged sets, targets, effort ratings, durations, PRs in the review window
  'bodyweight',  // weigh-ins in the window and your goal weight
  'profile',     // the intake answers you gave the Coach, including any limitations, plus age/sex/height from your account basics
  'prefs'        // unit, language, effort scale, and — when you've turned them on — your training level and weekly volume/intensity zone targets
];

/** Stable per-profile pseudonym. Never the uid, never reversible, same across jobs. */
function handle(uid) {
  const secret = readSecret();
  return crypto.createHmac('sha256', secret).update('coach-handle:' + uid).digest('base64url').slice(0, 16);
}

/* ---------- reading a session the way the engine reads it ----------
   Duplicated from frontend/src/lib/progression.js rather than shared: the two runtimes have
   no build step in common, and this is the same trade-off server.js already made for
   effectiveRoutineId. coach.test.js pins the two implementations against shared fixtures so
   the copy cannot drift silently. */
const modeOf = (cfg, ex) => {
  const m = cfg && cfg.mode;
  if (m === 'reps' || m === 'time' || m === 'cardio') return m;
  return ex && ex.bp === 'cardio' ? 'cardio' : 'reps';
};
function readSession(entry, fallback) {
  const target = (entry && entry.target) || fallback || {};
  const mode = modeOf(target, LIB_BY_ID.get(entry?.id));
  const sets = (entry && entry.sets) || [];
  const planned = target.sets || sets.length;
  const enough = sets.length >= planned;
  if (mode === 'time') {
    const goal = target.sec || 0;
    const held = sets.map(s => (s.done ? (s.sec || 0) : 0));
    return { mode, goal, ok: goal > 0 && enough && held.length > 0 && held.every(h => h >= goal) };
  }
  const goal = target.reps || 0;
  const reps = sets.map(s => (s.done ? (s.r || 0) : 0));
  return { mode, goal, ok: goal > 0 && enough && reps.length > 0 && reps.every(r => r >= goal) };
}
/** Consecutive misses counting back from the most recent session. */
export function stallCount(sessions) {
  let n = 0;
  for (let i = sessions.length - 1; i >= 0; i--) { if (sessions[i].ok) break; n++; }
  return n;
}

/* ---------- plan cleaning (mirrors plan-share.js cleanEx) ---------- */
function cleanEx(e) {
  const o = { id: e.id, name: LIB_BY_ID.get(e.id)?.n || null, sets: e.sets };
  const mode = modeOf(e, LIB_BY_ID.get(e.id));
  o.mode = mode;
  if (mode === 'cardio') { if (e.min != null) o.min = e.min; if (e.speed != null) o.speed = e.speed; }
  else if (mode === 'time') { if (e.sec != null) o.sec = e.sec; if (e.weight) o.weight = e.weight; }
  else { if (e.reps != null) o.reps = e.reps; if (e.weight) o.weight = e.weight; }
  if (e.prog) o.prog = e.prog;
  if (e.inc > 0) o.inc = e.inc;
  if (e.repsMin != null) o.repsMin = e.repsMin;
  if (e.sg) o.sg = e.sg;
  return o;
}
/**
 * The plan reduced to exactly the fields that decide whether it has *changed* — mode-aware,
 * with every absent value written out as a zero so "no weight" and "0 kg" cannot hash apart.
 *
 * frontend/src/lib/coach.js mirrors this function field for field. That duplication is the
 * price of the two runtimes sharing no build step, and it is load-bearing: if the two ever
 * disagree, every proposal reads as stale and the feature quietly stops working. coach.test.js
 * pins them together against shared fixtures.
 */
export function canonicalPlan(S) {
  const custom = new Map((S.customEx || []).map(c => [c.id, c]));
  const exOf = id => LIB_BY_ID.get(id) || custom.get(id);
  return {
    routines: (S.routines || []).map(r => ({
      id: r.id, name: r.name || '', prog: r.prog || '',
      ex: (r.ex || []).map(e => {
        const mode = modeOf(e, exOf(e.id));
        return {
          id: e.id, mode, sets: e.sets || 0,
          reps: mode === 'reps' ? (e.reps || 0) : 0,
          sec: mode === 'time' ? (e.sec || 0) : 0,
          min: mode === 'cardio' ? (e.min || 0) : 0,
          speed: mode === 'cardio' ? (e.speed || 0) : 0,
          weight: mode === 'cardio' ? 0 : (e.weight || 0),
          prog: e.prog || '', inc: e.inc || 0, repsMin: e.repsMin || 0, sg: e.sg || ''
        };
      })
    })),
    week: Object.fromEntries([1, 2, 3, 4, 5, 6, 0].filter(d => S.week?.[d]).map(d => [d, S.week[d]]))
  };
}

export function cleanPlan(S) {
  const routines = (S.routines || []).map(r => ({
    id: r.id, name: r.name, emoji: r.emoji, ...(r.prog ? { prog: r.prog } : {}), ex: (r.ex || []).map(cleanEx)
  }));
  const week = {};
  [1, 2, 3, 4, 5, 6, 0].forEach(d => { if (S.week?.[d]) week[d] = S.week[d]; });
  return { routines, week };
}

/* ---------- the library slice the model gets to choose from ---------- */
// `muscleGroup` (one of rp-volume.js's 12 keys, or omitted when unresolvable) rides along on
// every entry so the model can count weekly sets per group itself when rpVolume is present in
// the payload, without having to guess "pectorals" means chest — see rp-volume.js's own
// groupOfTarget. Cheap: one lookup per exercise, no new network or file I/O.
const withGroup = e => {
  const g = groupOfTarget(e.tg);
  return g ? { ...e, muscleGroup: g } : e;
};
export function librarySlice(S, equipment) {
  const wanted = (equipment || []).map(x => String(x).toLowerCase());
  const hidden = hiddenIds();
  // A merged-away exercise (exerciseMergesOf) is not offered as a candidate; its target is.
  const away = exerciseMergesOf(S)?.away || new Set();
  const customs = (S.customEx || []).filter(c => !away.has(c.id)).map(c => ({ id: c.id, n: c.n, bp: c.bp, tg: null, eq: 'custom', custom: true }));
  // Exercise Library V2: a deprecated duplicate (`pref`) is never offered — its preferred twin
  // is — and Recommended 2J (`rec`) comes first, the order the prompt asks the model to prefer.
  // `ext` = imported from openGym (scripts/import-upstream-catalogue.mjs): kept out of the model's
  // catalogue, so the Coach's prompts and proposals stay exactly as they were. Ids still validate.
  const visible = libraryAdmin.entries().filter(e => !e.pref && !hidden.has(e.id) && !away.has(e.id)).map(({ al: _aliases, ...e }) => e);
  // No equipment stated (or "everything") ⇒ the whole (visible) catalogue. Filtering to nothing
  // would leave the Coach unable to propose anything at all, which is worse than a bigger payload.
  const base = wanted.length ? visible.filter(e => wanted.includes((e.eq || '').toLowerCase())) : visible;
  const chosen = base.length ? base : visible;
  const gym = gymEquipmentContext(S);
  const ranked = [...chosen.filter(e => e.rec), ...chosen.filter(e => !e.rec)]
    .sort((a, b) => hasPlaceChoice(S) ? Number(gym.availableEquipment.includes(equipmentIdOf(b))) - Number(gym.availableEquipment.includes(equipmentIdOf(a))) : 0);
  return [...customs, ...ranked].map(withGroup);
}
// What the model actually receives: a compact, deterministic candidate list (see library-slice.js), not the whole
// catalogue. Rows are [id, name, movement, equipment, muscleGroup, flags]; the full library still validates every id.
const PRIORITY_GROUP = { quads: 'quadriceps', glutes: 'gluteal', hamstrings: 'hamstring', calves: 'calves', chest: 'chest', back: 'back', shoulders: 'deltoids', biceps: 'biceps', triceps: 'triceps', abs: 'abs' };
export function libraryForAI(S, equipment, ctx = {}) {
  const pool = librarySlice(S, equipment);
  const gym = hasPlaceChoice(S) ? gymEquipmentContext(S).availableEquipment : null;
  const priorityGroups = (Array.isArray(S.priorityMuscles) ? S.priorityMuscles : []).map(m => PRIORITY_GROUP[m]).filter(Boolean);
  return compactLibrary(pool, { ...ctx, gym, priorityGroups, equipmentOf: e => equipmentIdOf(e) });
}
export const libraryHas = id => LIB_BY_ID.has(id);
export const libraryName = id => LIB_BY_ID.get(id)?.n || null;
export { LIBRARY };

/** Whole years between an ISO birth date and today. Never the raw date — the payload gets
 * only what the model needs to reason about training, not a stored birth date. */
function ageFrom(birthDate) {
  if (!birthDate) return null;
  const b = new Date(birthDate);
  if (Number.isNaN(b.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - b.getFullYear();
  const beforeBirthdayThisYear = now.getMonth() < b.getMonth() || (now.getMonth() === b.getMonth() && now.getDate() < b.getDate());
  if (beforeBirthdayThisYear) age--;
  return age >= 0 && age < 130 ? age : null;
}

/* ---------- effort scale (mirrors history.js effortOf) ---------- */
const effortOf = S => {
  const e = S && S.effort;
  return e === 'none' || e === 'rir' || e === 'rpe' ? e : (S && S.showRir ? 'rir' : 'none');
};

/* ---------- window + aggregates ---------- */
const iso = d => d.toISOString().slice(0, 10);

export function reviewWindow(S, since) {
  const all = (S.workouts || []).filter(w => w && w.d);
  const cutoffDate = new Date(); cutoffDate.setDate(cutoffDate.getDate() - MAX_WEEKS * 7);
  const cutoff = iso(cutoffDate);
  const from = since && since > cutoff ? since : cutoff;
  return all.filter(w => w.d >= from).slice(-MAX_SESSIONS);
}

function aggregates(S, workouts) {
  // Per-exercise stall/deload picture, computed over the same sessions the engine would see.
  const byEx = new Map();
  const planCfg = new Map();
  (S.routines || []).forEach(r => (r.ex || []).forEach(e => planCfg.set(e.id, e)));
  (S.workouts || []).forEach(w => {
    if (!countsForProgression(w)) return;
    (w.entries || []).forEach(en => {
      if (!en.sets?.some(s => s.done)) return;
      if (!byEx.has(en.id)) byEx.set(en.id, []);
      byEx.get(en.id).push(readSession(en, planCfg.get(en.id)));
    });
  });
  const exercises = [];
  for (const [id, sessions] of byEx) {
    const stalls = stallCount(sessions);
    if (stalls > 0 || sessions.length >= 3) {
      exercises.push({ id, name: libraryName(id), sessions: sessions.length, stalls, lastOk: !!sessions[sessions.length - 1]?.ok });
    }
  }

  // Adherence: what the week asked for against what actually happened.
  const trained = new Set(workouts.map(w => w.d));
  const plannedDays = Object.keys(S.week || {}).filter(k => S.week[k]).length;
  const reschedules = Object.entries(S.dayPlan || {}).filter(([d, value]) => !String(value).startsWith('moved:') &&
    (workouts.some(w => w.d === d) || d >= (workouts[0]?.d || ''))).length;

  // Muscle coverage in the window, by body part — the "not trained" gap the Stats screen shows.
  const hit = {};
  workouts.forEach(w => (w.entries || []).forEach(en => {
    if (!countsForProgression(w)) return;
    if (!en.sets?.some(s => s.done)) return;
    const bp = LIB_BY_ID.get(en.id)?.bp;
    if (bp) hit[bp] = (hit[bp] || 0) + en.sets.filter(s => s.done).length;
  }));

  const durations = workouts.map(w => (w.end && w.start ? Math.round((w.end - w.start) / 60000) : null)).filter(Boolean);
  return {
    exercises,
    adherence: { plannedPerWeek: plannedDays, sessionsInWindow: workouts.length, distinctDays: trained.size, dayOverrides: reschedules },
    setsByBodyPart: hit,
    sessionMinutes: durations.length
      ? { median: durations.slice().sort((a, b) => a - b)[Math.floor(durations.length / 2)], min: Math.min(...durations), max: Math.max(...durations) }
      : null
  };
}

/** One workout, reduced to what a coach reads. */
function cleanWorkout(w) {
  const excluded = !countsForProgression(w);
  return {
    d: w.d,
    name: w.name || null,
    minutes: w.end && w.start ? Math.round((w.end - w.start) / 60000) : null,
    ...(excluded ? { excludedFromProgression: true } : {}),
    ...(!excluded && w.rating ? { rating: w.rating } : {}),
    // The free-text session note is private (it can say anything, including how a joint felt): it is not one of the consented
    // categories and no prompt reads it, so it stays on the server.
    prs: excluded ? 0 : (w.prs || []).length,
    entries: excluded ? [] : (w.entries || []).map(en => ({
      id: en.id,
      name: libraryName(en.id),
      target: en.target ? { sets: en.target.sets, reps: en.target.reps, sec: en.target.sec, weight: en.target.weight } : null,
      sets: (en.sets || []).map(s => {
        const o = { done: !!s.done };
        if (s.w != null) o.w = s.w;
        if (s.r != null) o.r = s.r;
        if (s.sec != null) o.sec = s.sec;
        if (s.min != null) o.min = s.min;
        if (s.speed != null) o.speed = s.speed;
        if (s.rir != null) o.rir = s.rir;
        if (s.rpe != null) o.rpe = s.rpe;
        return o;
      })
    }))
  };
}

/* The member's exercise merges (S.exMerges = { fromId: toId }, frontend/src/lib/exercise-merge.js) applied to the
 * training data before anything is built: a merged-away exercise is sent as its target in the plan and the
 * workout history, so the provider never sees it as a separate exercise. Mirrors the frontend resolver:
 * chains resolve, a cycle is cut, and a mapping whose target does not exist is ignored. Nothing is written back. */
export function exerciseMergesOf(S) {
  const raw = S?.exMerges;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const map = {};
  for (const from of Object.keys(raw)) {
    const to = raw[from];
    if (typeof to === 'string' && to && to !== from) map[from] = to;
  }
  if (!Object.keys(map).length) return null;
  const exists = id => LIB_BY_ID.has(id) || (S.customEx || []).some(c => c && c.id === id);
  const resolve = id => {
    let cur = id;
    const seen = new Set([id]);
    for (;;) {
      const next = map[cur];
      if (!next || seen.has(next) || !exists(next)) return cur;
      seen.add(next);
      cur = next;
    }
  };
  const away = new Set(Object.keys(map).filter(from => resolve(from) !== from));
  return { resolve, away };
}

export function applyExerciseMerges(S) {
  const m = exerciseMergesOf(S);
  if (!m) return S;
  const mapEntry = e => (e && typeof e.id === 'string' ? { ...e, id: m.resolve(e.id) } : e);
  return {
    ...S,
    routines: (S.routines || []).map(r => ({ ...r, ex: (r.ex || []).map(mapEntry) })),
    workouts: (S.workouts || []).map(w => ({ ...w, entries: (w.entries || []).map(mapEntry) }))
  };
}

/**
 * Build a job payload.
 *
 * @param {object} S      the profile's synced state, as read from disk
 * @param {string} uid    used only to derive the opaque handle
 * @param {object} opts   { kind, intake?, note?, refine?, previous? }
 */
export function build(rawS, uid, opts = {}) {
  const S = applyExerciseMerges(rawS);
  const coach = S.coach || {};
  const profile = opts.intake || coach.profile || null;
  const structuralAnalysis = cleanStructuralAnalysis(opts.structuralAnalysis);
  const p = {
    coach_contract: CONTRACT,
    gymProfile: gymEquipmentContext(S),
    task: opts.kind === 'review' ? 'review' : 'create',
    meta: {
      profile: handle(uid),
      lang: S.lang || 'en',
      unit: S.unit || 'kg',
      effortScale: effortOf(S),
      today: iso(new Date())
    },
    coachProfile: profile ? {
      goal: profile.goal || null,
      experience: profile.experience || null,
      daysPerWeek: profile.daysPerWeek || null,
      preferredDays: profile.preferredDays || [],
      sessionMin: profile.sessionMin || null,
      equipment: profile.equipment || [],
      limitations: profile.limitations || '',
      likes: profile.likes || '',
      dislikes: profile.dislikes || '',
      notes: profile.notes || '',
      // From the registration basics (state.birthDate/body/height/priorityMuscles), not the
      // intake wizard — present whenever the profile has them, regardless of task or intake
      // answers. priorityMuscles/secondaryMuscles are slugs from frontend/src/lib/
      // muscle-priority.js (quads, glutes, hamstrings, calves, chest, back, shoulders,
      // biceps, triceps, abs) — see prompts/create.md for how the model should use them.
      age: ageFrom(S.birthDate),
      sex: S.body === 'female' ? 'female' : (S.body === 'male' ? 'male' : null),
      heightCm: Number.isFinite(S.height) && S.height > 0 ? S.height : null,
      priorityMuscles: Array.isArray(S.priorityMuscles) ? S.priorityMuscles : [],
      secondaryMuscles: Array.isArray(S.secondaryMuscles) ? S.secondaryMuscles : []
    } : null,
    plan: cleanPlan(S)
  };
  if (structuralAnalysis.length) p.coachProfile.structuralAnalysis = structuralAnalysis;
  const protocolCtx = protocolContext(S, profile, readUnavailableEq());
  const libraryFor = plan => {
    const lib = libraryForAI(S, profile?.equipment, { goal: protocolCtx.goal, daysPerWeek: Number(profile?.daysPerWeek) || null, restrictions: protocolCtx.restrictions,
      planIds: (plan?.routines || []).flatMap(r => (r.ex || []).map(e => e.id)) });
    return { columns: lib.columns, rows: lib.rows, of: lib.meta.eligible };
  };

  // 2J Training Protocol: only the rules relevant to this goal/level (never the docs), the
  // explicit restrictions, and official blocks to reuse before inventing (protocol-gate.js).
  p.protocol = protocolPayload(protocolCtx,
    Array.isArray(S.priorityMuscles) ? S.priorityMuscles : [], activeProgramContext(S), gymEquipmentContext(S).availableEquipment);

  // The Premium method the member is following (name, version, phase, cycle, week, Training Max, adherence): context so advice stays coherent with it.
  const premium = premiumOf(S);
  if (premium) p.premiumProgram = premiumFacts(premium);
  // The Oposiciones plan (official profile + version, exam date, phase, marks, levels, thresholds, adherence): the tests are the real ones; nothing is invented when data is missing.
  const opposition = oppositionOf(S);
  if (opposition) p.oppositionPlan = oppositionFacts(opposition);

  // Weekly Volume Zones (MV/MEV/MAV/MRV per muscle group) — only when the member has this on;
  // the Coach should reason about landmarks a person doesn't have switched on exactly as little
  // as the app itself shows them a chip for it. See prompts/common.md for how this is used.
  const rpVolume = rpVolumeSnapshot(S);
  if (rpVolume) p.rpVolume = rpVolume;
  // Training Zones (Z1-Z5 %1RM/RIR bands) — same on-by-default gate the app's own logger chip
  // uses, so the vocabulary in `why` text always matches what the member actually sees.
  if (S.enableTrainingZones !== false) p.trainingZones = TRAINING_ZONES;

  // What the user already turned down, so the Coach does not re-propose it without new
  // evidence (FR-26). Summaries only — the log's full before/after stays on the device.
  const declined = (coach.log || [])
    .flatMap(e => (e.decisions || []).filter(d => d.status === 'rejected').map(d => ({ type: d.type, why: d.why })))
    .slice(-15);
  if (declined.length) p.previouslyDeclined = declined;

  if (opts.kind === 'review') {
    const workouts = reviewWindow(S, coach.lastReview?.at ? String(coach.lastReview.at).slice(0, 10) : null);
    p.window = {
      from: workouts[0]?.d || null,
      to: workouts[workouts.length - 1]?.d || null,
      workouts: workouts.map(cleanWorkout)
    };
    p.aggregates = aggregates(S, workouts);
    p.bodyweight = {
      goal: S.targetW ?? null,
      series: (S.bodyweight || []).filter(b => !p.window.from || b.d >= p.window.from).map(b => ({ d: b.d, w: b.w }))
    };
    if (opts.note) p.userNote = String(opts.note).slice(0, 1000);
    p.library = libraryFor(p.plan);
  } else {
    p.library = libraryFor(p.plan);
    // Creation for a returning user: what they have actually handled, so proposed baselines
    // start from evidence rather than optimism (B2/FR-20).
    const best = {};
    const progressionHistory = (S.workouts || []).filter(countsForProgression);
    progressionHistory.forEach(w => (w.entries || []).forEach(en => en.sets?.forEach(s => {
      if (s.done && s.w > 0) best[en.id] = Math.max(best[en.id] || 0, s.w);
    })));
    if (Object.keys(best).length) {
      p.history = {
        sessions: progressionHistory.length,
        since: progressionHistory[0]?.d || null,
        workingWeights: Object.entries(best).map(([id, w]) => ({ id, name: libraryName(id), best: w }))
      };
    }
    if (opts.refine) {
      p.refine = { text: String(opts.refine).slice(0, 1000), previous: opts.previous || null };
    }
  }
  return p;
}

/** Trainer AI is separate from member Coach consent. Keep its provider payload to the same
 * member plan the current trainer endpoint exposes, plus the trainer-supplied brief. Never
 * attach workout history, Health, body metrics, member Coach notes/log, or identity. */
export function buildTrainer(S, uid, brief = {}) {
  const scoped = {
    routines: Array.isArray(S?.routines) ? S.routines : [],
    programs: Array.isArray(S?.programs) ? S.programs : [],
    coach: {},
    lang: 'en',
    unit: 'kg'
  }
  const payload = build(scoped, uid, { kind: 'create', intake: brief, structuralAnalysis: brief?.structuralAnalysis })
  delete payload.meta.profile
  return payload
}
