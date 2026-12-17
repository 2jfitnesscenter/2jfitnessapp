// Copyright (C) 2026 Juan Jose Perez Sanchez — 2J Fitness Center
// SPDX-License-Identifier: AGPL-3.0-or-later
// Where the finished workouts were done. Each workout carries its own copy of the place (w.gym = { id, name, type, rev? }), written when it was trained:
// renaming or deleting a place later never changes it. Workouts from before this existed say nothing, and nothing is guessed for them.
import { gymProfilesOf } from './gym-profile-model.js'
import { t } from './i18n.js'

export const UNKNOWN_PLACE = 'none'
export const placeKeyOf = w => w?.gym?.id || UNKNOWN_PLACE
const OWN = new Set(['other', 'custom'])
/** The name a workout shows: the one the place had that day. */
export const placeOfWorkout = w => (!w?.gym?.id ? t('Place not recorded') : OWN.has(w.gym.type) ? w.gym.name || t('Custom gym') : t(w.gym.name || '2J Fitness Center'))

/** The places that appear in the history, most used first and "not recorded" last: [{ key, name, count }]. A place that still exists shows its current name. */
export function placesInHistory(S) {
  const now = new Map(gymProfilesOf(S).map(p => [p.id, p])), rows = new Map()
  for (const w of S?.workouts || []) {
    const key = placeKeyOf(w), row = rows.get(key) || { key, count: 0 }, p = now.get(key)
    rows.set(key, { key, count: row.count + 1, name: p && OWN.has(p.type) ? p.name : placeOfWorkout(w) })
  }
  return [...rows.values()].sort((a, b) => Number(a.key === UNKNOWN_PLACE) - Number(b.key === UNKNOWN_PLACE) || b.count - a.count)
}
export const workoutsAt = (workouts, key) => (key ? (workouts || []).filter(w => placeKeyOf(w) === key) : workouts || [])
/** Totals of a list of workouts: { count, ms, vol, sets, prs, last }. */
export function placeTotals(workouts) {
  const out = { count: 0, ms: 0, vol: 0, sets: 0, prs: 0, last: null }
  for (const w of workouts || []) {
    const ms = w.end - w.start
    out.count++; out.ms += ms > 0 ? ms : 0; out.vol += w.vol || 0; out.prs += w.prs?.length || 0
    out.sets += (w.entries || []).reduce((n, e) => n + (e.sets || []).filter(s => s.done && s.type !== 'warmup').length, 0)
    if (!out.last || w.d > out.last) out.last = w.d
  }
  return out
}
const WHY = { place: 'the place did not have it', busy: 'the machine was busy', choice: 'your choice' }
/** "Instead of Leg press: the place did not have it", as [name id, reason text], or null. */
export const subOfEntry = e => (e?.sub?.from ? { from: e.sub.from, why: t(WHY[e.sub.why] || WHY.choice) } : null)
