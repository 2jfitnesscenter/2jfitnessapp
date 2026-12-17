// Copyright (C) 2026 Juan Jose Perez Sanchez — 2J Fitness Center
// SPDX-License-Identifier: AGPL-3.0-or-later
// "Prepare the next routine" (staff). Facts come straight from the member's own log, nothing is proposed or written here until the trainer approves: the draft itself
// is made on the screen (frontend/src/lib/next-routine.js), which has the exercise library and the room's equipment. Approving is one write: the routine that ends is
// kept in routineVersions with its dates and results (`cycle`), the new one takes its place under the same id (so the week and the program keep working), and the
// starting weights wait in coachRaise for the next session.
import { memberView } from './coach-followup.js';
import { plateau, setCycleDates } from './routine-review.js';
import { applyReview, cycleDue } from './quick-review.js';
import { countsForProgression, withoutPlaceLimited } from './workout-policy.js';
import { gymEquipmentContext, placeForStaff } from './gym-profiles.js';
import { lookup } from './blocks-store.js';
import { sanitizeRoutineBlocks, sanitizePlanMeta, enforcePlanPolicy, blockTypesOf } from './plan-meta.js';

export const VERSION_CAP = 20;
export const STAGE_DAYS = 84, MIN_EXPOSURES = 3, TREND = 2, READY_DAYS = 21;
const ISO = /^\d{4}-\d{2}-\d{2}$/, DAY = 86400000;
const iso = t => new Date(t).toISOString().slice(0, 10);
const ms = d => Date.parse(d + 'T12:00:00Z');
const num = x => (typeof x === 'number' && Number.isFinite(x) ? x : null);
const working = e => (Array.isArray(e?.sets) ? e.sets : []).filter(s => s && s.done && s.type !== 'warmup' && s.type !== 'drop' && num(s.r) > 0);
const value = s => (s.w > 0 ? s.w * (1 + s.r / 30) : s.r);                       // estimated 1RM, or the repetitions when there is no load
const effort = s => num(s.rpe) ?? (num(s.rir) != null ? 10 - s.rir : null);
const short = s => s && { w: s.w, r: s.r };

const renewals = (S, id) => (S.routineVersions?.[id] || []).filter(v => v?.cycle);
const ended = p => ['paused', 'abandoned', 'completed'].includes(p?.status);

// Every exercise the member has trained, oldest first.
function exposures(workouts) {
  const by = new Map();
  for (const w of workouts) for (const e of w.entries || []) {
    const sets = working(e);
    if (!sets.length || e.target?.deload) continue;
    const planned = num(Number(e.target?.sets)), goal = num(Number(e.target?.reps)), rated = sets.map(effort).filter(x => x != null);
    const top = sets.reduce((b, s) => (value(s) > value(b) ? s : b));
    if (!by.has(e.id)) by.set(e.id, []);
    by.get(e.id).push({ d: w.d, entry: e, w: num(top.w) || 0, r: top.r, load: num(sets[0].w) || 0, full: (!planned || sets.length >= planned) && (!goal || sets.every(s => s.r >= goal)), rpe: rated.length ? Math.max(...rated) : null });
  }
  for (const [id, list] of by) by.set(id, withoutPlaceLimited(list));
  return by;
}

function factOf(list, { stuck, again, today }) {
  if (!list?.length) return { status: 'none', n: 0, ready: false, again };
  const first = list[0], last = list.at(-1), pct = list.length > 1 ? Math.round((value(last) / value(first) - 1) * 1000) / 10 : null;
  const status = list.length < MIN_EXPOSURES ? 'few' : stuck || pct <= -TREND ? 'stalled' : pct >= TREND ? 'up' : 'steady';
  return { status, n: list.length, first: short(first), last: { w: last.w, r: last.r, d: last.d, rpe: last.rpe }, load: last.load, pct, again,
    ready: last.load > 0 && last.full && (last.rpe == null || last.rpe < 9) && (ms(today) - ms(last.d)) / DAY <= READY_DAYS };
}

export function nextRoutineFacts({ S, u, today, routineId }) {
  const all = S.routines || [], active = (S.programs || []).find(p => p?.id === S.activeProgramId && !ended(p));
  const log = (S.workouts || []).filter(w => w && countsForProgression(w) && ISO.test(w.d || '') && w.d <= today).sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : (a.start || 0) - (b.start || 0)));
  const inProgram = active && (active.routineIds || []).map(id => all.find(r => r.id === id)).filter(Boolean);
  let routines, program = null;
  if (routineId) routines = all.filter(r => r.id === routineId);
  else if (inProgram?.length) { routines = inProgram; program = active; }
  else {
    const week = new Set(Object.values(S.week || {})), recent = new Set(log.filter(w => w.d > iso(ms(today) - STAGE_DAYS * DAY)).map(w => w.routineId));
    routines = all.filter(r => week.has(r.id)); if (!routines.length) routines = all.filter(r => recent.has(r.id)); if (!routines.length) routines = all;
  }
  const view = memberView({ S, u, today });
  if (view.premium || view.opposition || (active?.routineSnapshots && (program || active.routineIds?.includes(routineId)))) return { reason: 'prescribed' };
  routines = routines.filter(r => r?.ex?.length);
  if (!routines.length) return { reason: 'no_routine' };
  // The stage of a routine: since it was last renewed (or the start staff set by hand), at most 12 weeks. A review that kept the plan does not start a new one.
  const floor = iso(ms(today) - STAGE_DAYS * DAY);
  const starts = new Map(routines.map(r => {
    const manual = S.routineReviews?.[r.id]?.startOverride, renewed = renewals(S, r.id).at(-1)?.versionedAt;
    const own = [ISO.test(manual || '') ? iso(ms(manual) - DAY) : null, renewed ? iso(renewed) : null].filter(Boolean).sort().at(-1) || '';
    return [r.id, own > floor ? own : floor];
  }));
  const sessions = log.filter(w => starts.has(w.routineId) && w.d > starts.get(w.routineId) && !(w.entries || []).some(e => e?.target?.deload));
  const by = exposures(sessions), stuck = new Set(plateau(sessions).stalled);
  const eased = new Set(routines.flatMap(r => renewals(S, r.id).at(-1)?.cycle.resets || []));
  const ids = [...new Set(routines.flatMap(r => r.ex.map(e => e.id)))];
  const loads = {};
  for (const [id, list] of exposures(log.filter(w => w.d > iso(ms(today) - 365 * DAY)))) { const x = list.at(-1); loads[id] = { w: x.load, r: x.r, d: x.d }; }
  return {
    kind: program ? 'program' : 'routines', planId: program?.id || null, name: program?.name || (routines.length === 1 ? routines[0].name : null),
    from: sessions[0]?.d || null, to: today, sessions: sessions.length, unit: S.unit || 'kg', routines, customEx: S.customEx || [],
    gear: { use2JRoomEquipment: S.use2JRoomEquipment !== false, customIncrements: S.customIncrements || null, ownedDumbbells: Array.isArray(S.ownedDumbbells) ? S.ownedDumbbells : null },
    equipment: gymEquipmentContext(S).availableEquipment, place: placeForStaff(S),
    facts: Object.fromEntries(ids.map(id => [id, factOf(by.get(id), { stuck: stuck.has(id), again: eased.has(id), today })])), loads,
  };
}

/** The range a starting weight may have from the last one: generous downwards (a stuck lift is eased), one clear step upwards. */
export const startRange = (w, unit) => [w * 0.5, Math.max(w * 1.2, w + (unit === 'lb' ? 10 : 5))];
const inside = (x, a, b) => x === undefined || x === null || (num(x) != null && x >= a && x <= b);

/** What the trainer approved → what can really be applied, or { error }. `data` = nextRoutineFacts of the same state. */
export function checkNext(S, data, body) {
  const mine = new Map(data.routines.map(r => [r.id, r])), custom = new Set(data.customEx.map(e => e.id)), seen = new Set();
  if (!Array.isArray(body.routines) || !body.routines.length) return { error: 'no hay ninguna rutina que guardar' };
  const routines = [];
  for (const r of body.routines) {
    const old = mine.get(r?.id), name = String(r?.name || '').trim().slice(0, 60);
    if (!old || seen.has(r.id)) return { error: 'una de las rutinas no pertenece a este plan' };
    seen.add(r.id);
    if (!name || !Array.isArray(r.ex) || !r.ex.length || r.ex.length > 40) return { error: 'una rutina necesita un nombre y al menos un ejercicio' };
    for (const e of r.ex) {
      if (!lookup(e?.id) && !custom.has(e?.id)) return { error: 'uno de los ejercicios no existe' };
      if (!inside(e.sets, 1, 12) || !inside(e.reps, 1, 100) || !inside(e.weight, 0, 1000)) return { error: 'series, repeticiones o peso fuera de rango' };
    }
    const blocks = sanitizeRoutineBlocks(old.blocks, r.ex);
    const meta = sanitizePlanMeta(old.meta && typeof body.reason === 'string' && body.reason.trim() ? { ...old.meta, override: { reason: body.reason, codes: [] } } : old.meta);
    const policy = enforcePlanPolicy([r.ex], meta, blockTypesOf(blocks));
    if (policy) return { error: policy.error, validation: policy.validation };
    const { blocks: _b, meta: _m, ...rest } = old;
    routines.push({ ...rest, name, ex: r.ex, ...(blocks.length ? { blocks } : {}), ...(meta ? { meta } : {}) });
  }
  const planned = new Set(routines.flatMap(r => r.ex.map(e => e.id))), starts = {};
  for (const s of Array.isArray(body.starts) ? body.starts : []) {
    const from = data.loads[s?.id]?.w, w = num(s?.w);
    if (!planned.has(s?.id) || !(from > 0)) return { error: 'ese ejercicio no tiene un peso del que partir' };
    const [min, max] = startRange(from, data.unit);
    if (w == null || w < min || w > max) return { error: 'peso fuera de rango' };
    starts[s.id] = { w: Math.round(w * 100) / 100, from };
  }
  const had = new Set(data.routines.flatMap(r => r.ex.map(e => e.id)));
  const swaps = (Array.isArray(body.swaps) ? body.swaps : []).filter(x => had.has(x?.from) && planned.has(x?.to) && x.from !== x.to).slice(0, 40).map(({ from, to }) => ({ from, to }));
  return { value: { routines, starts, swaps, resets: (Array.isArray(body.resets) ? body.resets : []).filter(id => planned.has(id)).slice(0, 40) } };
}

const keepVersion = (S, version) => {
  S.routineVersions = S.routineVersions || {};
  const list = S.routineVersions[version.id] = S.routineVersions[version.id] || [];
  list.push(version);
  if (list.length > VERSION_CAP) list.splice(0, list.length - VERSION_CAP);
};

export function applyNext(S, data, { routines, starts, resets, swaps = [], weeks }, { today, by, now }) {
  const before = new Set(), after = new Set(routines.flatMap(r => r.ex.map(e => e.id)));
  // The review is closed while the old routines are still there: it looks at the cycles as they were.
  applyReview(S, { choice: 'change', today, by, weeks });
  for (const r of routines) {
    const i = S.routines.findIndex(x => x.id === r.id), old = S.routines[i];
    old.ex.forEach(e => before.add(e.id));
    const results = Object.fromEntries([...new Set(old.ex.map(e => e.id))].map(id => { const f = data.facts[id]; return [id, { status: f.status, first: f.first || null, last: short(f.last) || null }]; }));
    keepVersion(S, { ...old, versionedAt: now, cycle: { from: data.from, to: today, sessions: data.sessions, by, results, resets, starts, swaps } });
    S.routines[i] = r;
    if (weeks) setCycleDates(S, r.id, { due: cycleDue(today, weeks) }, by);      // also the ones with too few sessions to have been reviewed
  }
  const raise = { ...(S.coachRaise || {}) };
  for (const id of before) if (!after.has(id) || starts[id]) delete raise[id];
  for (const [id, s] of Object.entries(starts)) raise[id] = { w: s.w, from: s.from, d: today, exact: true };
  S.coachRaise = raise;
}

/** Puts an earlier version of a routine back under the same id. What it replaces becomes one more version, so this can be undone too. */
export function restoreVersion(S, { routineId, versionedAt, now }) {
  const i = (S.routines || []).findIndex(r => r.id === routineId), old = (S.routineVersions?.[routineId] || []).find(v => v.versionedAt === versionedAt);
  if (i < 0 || !old?.ex?.length) return false;
  const { versionedAt: _at, cycle: _cycle, archivedAt: _gone, ...routine } = structuredClone(old), current = S.routines[i];
  keepVersion(S, { ...current, versionedAt: now });
  for (const e of [...current.ex, ...routine.ex]) if (S.coachRaise?.[e.id]?.exact) delete S.coachRaise[e.id];
  S.routines[i] = { ...routine, id: routineId };
  return true;
}
