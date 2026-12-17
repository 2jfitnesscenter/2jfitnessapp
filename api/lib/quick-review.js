// Copyright (C) 2026 Juan Jose Perez Sanchez — 2J Fitness Center
// SPDX-License-Identifier: AGPL-3.0-or-later
// The one-minute review (staff): what changed since the last time somebody looked at this member, and three answers: keep, raise or change. Pure and deterministic:
// every figure is read from the member's own log. A raise is a starting weight for the next session of an exercise (S.coachRaise); it never edits a routine, a
// program or the history, and it is spent as soon as that exercise is trained again.
import { withoutPlaceLimited } from './workout-policy.js';
import { adherence, memberView, sessionKind } from './coach-followup.js';
import { routineReviews, markProgramReviewed, markReviewed, setCycleDates, setProgramCycleDates } from './routine-review.js';

export const CHOICES = ['keep', 'raise', 'change'];
export const WEEKS = [2, 16];                                      // how long a cycle set by the trainer may last
export const WINDOW_DAYS = 28, MAX_DAYS = 120, TREND = 2;         // days looked at when nobody has reviewed yet · at most · % that counts as a change
const REVIEW_DUE = ['review_overdue', 'review_due', 'measurement_review'];       // already being answered on this very screen
const ISO = /^\d{4}-\d{2}-\d{2}$/, DAY = 86400000;
const ms = iso => Date.parse(iso + 'T12:00:00Z');
const addDays = (iso, n) => new Date(ms(iso) + n * DAY).toISOString().slice(0, 10);
const days = (a, b) => Math.round((ms(b) - ms(a)) / DAY);
const num = x => (typeof x === 'number' && Number.isFinite(x) ? x : null);
const round1 = x => Math.round(x * 10) / 10;

/** The last time staff reviewed this member, whichever way it was recorded; the last 28 days when nobody has. */
export function reviewedSince(S, u, today) {
  const dates = [
    ...(u?.followUp?.reviews || []).map(r => r?.d), S?.coachReview?.d,
    ...Object.values(S?.routineReviews || {}).map(r => r?.reviewedAt), ...Object.values(S?.programReviews || {}).map(r => r?.lastReviewAt),
  ].filter(d => ISO.test(d || '') && d < today).sort();
  const last = dates.at(-1) || null;
  return last ? { date: last < addDays(today, -MAX_DAYS) ? addDays(today, -MAX_DAYS) : last, reviewed: true } : { date: addDays(today, -WINDOW_DAYS), reviewed: false };
}

const working = e => (Array.isArray(e?.sets) ? e.sets : []).filter(s => s && s.done && s.type !== 'warmup' && s.type !== 'drop' && num(s.r) > 0);
const value = s => (s.w > 0 ? s.w * (1 + s.r / 30) : s.r);                       // estimated 1RM, or the repetitions when there is no load
const best = sets => sets.reduce((b, s) => (!b || value(s) > value(b) ? s : b), null);
const effort = s => num(s.rpe) ?? (num(s.rir) != null ? 10 - s.rir : null);

// Every time each exercise was trained, oldest first.
function exposures(S, today) {
  const by = new Map();
  for (const w of [...(S?.workouts || [])].filter(w => w && ISO.test(w.d || '') && w.d <= today && w.excludeFromProgression !== true).sort((a, b) => (a.d < b.d ? -1 : 1))) {
    for (const e of w.entries || []) {
      const sets = working(e);
      if (!sets.length || e.target?.deload) continue;
      const planned = num(Number(e.target?.sets)), goal = num(Number(e.target?.reps)), rated = sets.map(effort).filter(x => x != null);
      if (!by.has(e.id)) by.set(e.id, []);
      by.get(e.id).push({ d: w.d, entry: e, top: best(sets), w: num(sets[0].w) || 0, full: (!planned || sets.length >= planned) && (!goal || sets.every(s => s.r >= goal)), rpe: rated.length ? Math.max(...rated) : null });
    }
  }
  for (const [id, list] of by) by.set(id, withoutPlaceLimited(list));
  return by;
}

const currentExercises = S => {
  const active = (S?.programs || []).find(p => p?.id === S?.activeProgramId);
  const ids = active ? new Set(active.routineIds || []) : null;
  return new Set((S?.routines || []).filter(r => !ids?.size || ids.has(r.id)).flatMap(r => (r.ex || []).map(e => e.id)));
};

export function quickReview({ S, u, today }) {
  const since = reviewedSince(S, u, today), view = memberView({ S, u, today });
  const by = exposures(S, today), current = currentExercises(S);
  const names = new Map((S?.customEx || []).map(e => [e.id, e.n]));
  const lifts = [...by].map(([id, list]) => {
    const now = list.at(-1), inside = list.filter(x => x.d > since.date);
    if (!inside.length) return null;
    const before = list.filter(x => x.d <= since.date).at(-1) || (inside.length > 1 ? inside[0] : null);
    const pct = before ? round1((value(now.top) / value(before.top) - 1) * 100) : null;
    return { id, name: names.get(id) || null, sessions: inside.length, from: before && { w: before.top.w || 0, r: before.top.r, d: before.d }, to: { w: now.top.w || 0, r: now.top.r, d: now.d },
      pct, trend: pct == null ? 'new' : pct >= TREND ? 'up' : pct <= -TREND ? 'down' : 'flat' };
  }).filter(Boolean).sort((a, b) => b.sessions - a.sessions || Math.abs(b.pct || 0) - Math.abs(a.pct || 0));
  // Loads the member finished with all their repetitions and is not already grinding through: the only ones that can go up today.
  const raisable = view.premium || view.opposition ? [] : [...by].map(([id, list]) => ({ id, ...list.at(-1) }))
    .filter(x => current.has(x.id) && x.w > 0 && x.full && (x.rpe == null || x.rpe < 9) && days(x.d, today) <= 21)
    .map(x => ({ id: x.id, name: names.get(x.id) || null, w: x.w, r: x.top.r, rpe: x.rpe }));
  const done = (S?.workouts || []).filter(w => w && w.d > since.date && w.d <= today);
  const span = days(since.date, today), perWeek = adherence(S, today, view.created).plannedPerWeek;
  const bw = (Array.isArray(S?.bodyweight) ? S.bodyweight : []).filter(x => ISO.test(x?.d || '') && num(x.w) != null && x.d <= today).sort((a, b) => (a.d < b.d ? -1 : 1));
  const wNow = bw.at(-1), wBefore = bw.filter(x => x.d <= since.date).at(-1) || bw.find(x => x.d > since.date);
  const signals = view.signals.filter(s => s.severity !== 'info' && !REVIEW_DUE.includes(s.id));
  const count = k => lifts.filter(l => l.trend === k).length;
  const known = count('up') + count('flat') + count('down');
  const suggestion = !done.length ? { choice: 'keep', reason: 'no_sessions' }
    : view.progress.plateau.clear || (known >= 2 && count('down') * 2 >= known) ? { choice: 'change', reason: 'stuck' }
      : view.level === 'priority' || view.fatigue.level === 'high' ? { choice: 'keep', reason: 'signals' }
        : raisable.length && count('up') + count('flat') > count('down') ? { choice: 'raise', reason: 'ready' } : { choice: 'keep', reason: 'steady' };
  return {
    today, since: since.date, reviewed: since.reviewed, answered: S?.coachReview?.d === today && CHOICES.includes(S.coachReview.choice) ? S.coachReview.choice : null, days: span, unit: S?.unit || 'kg',
    sessions: { done: done.filter(w => sessionKind(w, S) === 'strength').length, other: done.filter(w => sessionKind(w, S) !== 'strength').length, planned: perWeek ? Math.round(perWeek * span / 7) : null, last: view.adherence.lastWorkout },
    lifts: lifts.slice(0, 8), trends: { up: count('up'), flat: count('flat'), down: count('down') },
    weight: wNow && wBefore && wNow.d > wBefore.d && wNow.d > since.date ? { from: wBefore.w, to: wNow.w, delta: round1(wNow.w - wBefore.w) } : null,
    signals, goal: view.goal, raisable, prescribed: !!(view.premium || view.opposition), hasPlan: view.hasPlan, suggestion,
    gear: { use2JRoomEquipment: S?.use2JRoomEquipment !== false, customIncrements: S?.customIncrements || null, ownedDumbbells: Array.isArray(S?.ownedDumbbells) ? S.ownedDumbbells : null },
  };
}

/** [{ id, w }] from the trainer → what can really be applied, or { error }. Only exercises that can go up, always upwards, and at most 20 % (or 5 kg / 10 lb, the smallest real step). */
export function checkRaises(review, raises) {
  if (!Array.isArray(raises) || !raises.length || raises.length > 40) return { error: 'elige al menos un ejercicio para subir' };
  const allowed = new Map(review.raisable.map(x => [x.id, x.w])), out = {};
  for (const r of raises) {
    const from = allowed.get(r?.id), w = num(r?.w);
    if (from == null) return { error: 'ese ejercicio no se puede subir ahora' };
    if (w == null || w <= from || w > Math.max(from * 1.2, from + (review.unit === 'lb' ? 10 : 5))) return { error: 'peso fuera de rango' };
    out[r.id] = { w: Math.round(w * 100) / 100, from };
  }
  return { value: out };
}

/** The trainer's number of weeks: undefined when not sent (the automatic date), null when it is not valid. */
export const cycleWeeks = x => (x === undefined || x === null ? undefined : Number.isInteger(x) && x >= WEEKS[0] && x <= WEEKS[1] ? x : null);
export const cycleDue = (today, weeks) => addDays(today, weeks * 7);

/** Writes the answer on the member's state: every live cycle is closed as reviewed (the next review in `weeks`, when given), and the raises wait for the next session. */
export function applyReview(S, { choice, raises = {}, today, by, weeks }) {
  for (const c of routineReviews(S, today).filter(c => c.status !== 'idle')) {
    if (c.kind === 'program') {
      markProgramReviewed(S, c.programId, today, by);
      if (weeks) setProgramCycleDates(S, c.programId, { due: cycleDue(today, weeks) }, by);
    } else {
      markReviewed(S, c.routineId, today, by);
      if (weeks) setCycleDates(S, c.routineId, { due: cycleDue(today, weeks) }, by);
    }
  }
  S.coachReview = { d: today, by, choice };
  if (choice === 'raise') S.coachRaise = { ...(S.coachRaise || {}), ...Object.fromEntries(Object.entries(raises).map(([id, r]) => [id, { w: r.w, from: r.from, d: today }])) };
}
