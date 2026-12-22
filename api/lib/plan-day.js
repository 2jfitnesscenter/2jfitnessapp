// Copyright (C) 2026 Juan Jose Perez Sanchez — 2J Fitness Center
// SPDX-License-Identifier: AGPL-3.0-or-later
/* What the plan says for one calendar day, on the server. The same rule as frontend/src/lib/history.js (activeWeek, effectiveRoutineId)
   and frontend/src/lib/day-plan.js: an active program is the whole week; `rest` and a `moved:` marker leave the day empty; an override
   whose routine no longer exists falls back to the weekday. Tolerates any shape, because a stored state can be old or broken. */
const isObject = v => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
export const records = v => (Array.isArray(v) ? v.filter(isObject) : []);

export function activeWeek(S) {
  const program = S?.activeProgramId && records(S.programs).find(p => p.id === S.activeProgramId);
  const week = program ? program.week : S?.week;
  return isObject(week) ? week : {};
}

export const addDays = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

/** The calendar date of an instant in `tz`; the gym's own time zone when unset or unknown. */
export function dayIn(ms, tz) {
  for (const timeZone of [tz, 'Europe/Madrid']) {
    if (!timeZone) continue;
    try { return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms)); } catch { /* unknown zone */ }
  }
  return new Date(ms).toISOString().slice(0, 10);
}

/** The id of the routine planned for `iso`, or null. `known` (a Set of routine ids) saves rebuilding it for each day. */
export function plannedRoutineId(S, iso, known = new Set(records(S?.routines).map(r => r.id))) {
  const override = isObject(S?.dayPlan) ? S.dayPlan[iso] : null;
  if (override === 'rest' || /^moved:\d{4}-\d{2}-\d{2}:.+$/.test(String(override || ''))) return null;
  if (typeof override === 'string' && known.has(override)) return override;
  const id = activeWeek(S)[new Date(iso + 'T12:00:00Z').getUTCDay()];
  return known.has(id) ? id : null;
}
