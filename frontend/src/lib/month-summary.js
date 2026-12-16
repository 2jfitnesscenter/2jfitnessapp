// Copyright (C) 2026 Juan Jose Perez Sanchez — 2J Fitness Center
// SPDX-License-Identifier: AGPL-3.0-or-later
// The month in one look: sessions, records, body weight and consistency, read only from the member's own log. Nothing is estimated and nothing is judged: a figure
// that has no data behind it is null and the screen leaves it out.
import { isoOf } from './format.js'
import { workingSets, modeOf } from './history.js'
import { exResolverOf } from './exercise-merge.js'
import { periodSummary } from './progress-v3.js'
import { countsForProgression } from './workout-policy.js'

const at = iso => new Date(iso + 'T12:00:00')
export const monthOf = iso => iso.slice(0, 7)
export const shiftMonth = (ym, n) => { const d = at(ym + '-01'); d.setMonth(d.getMonth() + n); return monthOf(isoOf(d)) }
const lastDay = ym => { const d = at(shiftMonth(ym, 1) + '-01'); d.setDate(0); return isoOf(d) }
const mondayOf = iso => { const d = at(iso); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return isoOf(d) }

/** Heaviest set of each exercise in the month that beats everything lifted before it. A first time is a starting point, not a record. Biggest jump first. */
export function monthRecords(S, ym) {
  const R = exResolverOf(S), before = new Map(), inMonth = new Map()
  for (const w of S.workouts || []) {
    const m = monthOf(w.d || '')
    if (!m || m > ym || !countsForProgression(w)) continue
    for (const e of w.entries || []) {
      if (modeOf({ ...(e.target || {}), id: e.id }) !== 'reps') continue
      for (const s of workingSets(e.sets)) {
        if (!s.done || !(s.w > 0) || !(s.r > 0)) continue
        const best = m === ym ? inMonth : before, id = R(e.id), old = best.get(id)
        if (!old || s.w > old.w || (s.w === old.w && s.r > old.r)) best.set(id, { w: s.w, r: s.r, d: w.d })
      }
    }
  }
  return [...inMonth].filter(([id, x]) => before.get(id)?.w > 0 && x.w > before.get(id).w)
    .map(([id, x]) => ({ id, ...x, prev: before.get(id).w }))
    .sort((a, b) => b.w / b.prev - a.w / a.prev || (a.id < b.id ? -1 : 1))
}

export function monthSummary(S, ym, today = isoOf(new Date())) {
  const closed = ym < monthOf(today), end = closed ? lastDay(ym) : today
  const p = periodSummary(S, 'month', at(end))
  const days = new Set((S.workouts || []).filter(w => w.d >= ym + '-01' && w.d <= end).map(w => w.d))
  // Weeks of the month already lived, from Monday: the one that starts in the previous month counts too, with the days that fall in this one.
  const weeks = new Set(), trained = new Set([...days].map(mondayOf))
  for (let d = at(ym + '-01'); isoOf(d) <= end; d.setDate(d.getDate() + 1)) weeks.add(mondayOf(isoOf(d)))
  const records = monthRecords(S, ym)
  return {
    ym, closed, from: ym + '-01', to: end, empty: p.empty,
    workouts: p.workouts, prevWorkouts: p.prevWorkouts, minutes: p.minutes, sets: p.sets, volume: p.volume, muscles: p.muscles,
    days: days.size, weeksTrained: trained.size, weeks: weeks.size, records, weight: p.weight,
  }
}

/** The month to show on Home: the one that has just closed, during the first week of the next, until the member opens it or puts it away. */
export function monthToShow(S, today = isoOf(new Date())) {
  if (Number(today.slice(8)) > 7) return null
  const ym = shiftMonth(monthOf(today), -1)
  return S?.monthSeen === ym || !(S?.workouts || []).some(w => monthOf(w.d || '') === ym) ? null : ym
}
export const firstMonth = S => (S?.workouts || []).reduce((min, w) => (w.d && (!min || monthOf(w.d) < min) ? monthOf(w.d) : min), null)
