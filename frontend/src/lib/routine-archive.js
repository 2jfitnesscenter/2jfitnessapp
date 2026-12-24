// Copyright (C) 2026 Juan Jose Perez Sanchez — 2J Fitness Center
// SPDX-License-Identifier: AGPL-3.0-or-later
// Taking a routine out of sight (archive) or off the account (delete). Pure edits of the state, saved by the store's update() like any other.
//
// The mark lives in S.archivedRoutines { [routineId]: time }, not on the routine: when staff save a routine the server writes a new object under the same id,
// and a mark on it would be lost. A routine the current plan uses is always shown, whatever its mark says.
import { activeWeek } from './history.js'
import { dayPlanRoutineId, parseMovedDay } from './day-plan.js'
import { todayISO } from './format.js'

const list = x => (Array.isArray(x) ? x : [])

/** Does the plan in effect use it: the week, the active program, today or a day to come. */
export function inCurrentPlan(S, id, today = todayISO()) {
  const program = S.activeProgramId && list(S.programs).find(p => p.id === S.activeProgramId)
  return Object.values(activeWeek(S)).includes(id) || list(program?.routineIds).includes(id)
    || Object.entries(S.dayPlan || {}).some(([d, v]) => d >= today && dayPlanRoutineId(v) === id)
}
/** Why it cannot be archived now: 'active' (the workout in progress), 'plan', or null. */
export const archiveBlock = (S, id, today) => S.active?.routineId === id ? 'active' : inCurrentPlan(S, id, today) ? 'plan' : null

export const isArchived = (S, id, today) => !!S.archivedRoutines?.[id] && !inCurrentPlan(S, id, today)
export const visibleRoutines = (S, today) => list(S.routines).filter(r => !isArchived(S, r.id, today))
export const archivedRoutines = (S, today) => list(S.routines).filter(r => isArchived(S, r.id, today))

export function archiveRoutine(S, id, today) {
  if (!list(S.routines).some(r => r.id === id) || archiveBlock(S, id, today)) return false
  const live = new Set(S.routines.map(r => r.id))
  S.archivedRoutines = { ...Object.fromEntries(Object.entries(S.archivedRoutines || {}).filter(([k]) => live.has(k))), [id]: Date.now() }
  return true
}
export function restoreRoutine(S, id) {
  if (S.archivedRoutines) delete S.archivedRoutines[id]
}

const clear = (map, id) => { for (const k of Object.keys(map || {})) if (map[k] === id) delete map[k] }
// `plan` is the state or one of the Coach's undo copies, which hold the same fields.
function dropFrom(plan, id) {
  plan.routines = list(plan.routines).filter(r => r.id !== id)
  clear(plan.week, id)
  for (const p of list(plan.programs)) {
    const had = list(p.routineIds).includes(id)
    if (had) p.routineIds = p.routineIds.filter(x => x !== id)
    clear(p.week, id)
    // Same rule as the trainer's delete (api/lib/plan-organize.js): an active program left with no routine is no longer active.
    if (had && !p.routineIds.length && plan.activeProgramId === p.id) plan.activeProgramId = null
  }
}
/** Takes the routine off the account and every plan. Workouts, records and stats are not part of it and stay. */
export function deleteRoutine(S, id) {
  if (!list(S.routines).some(r => r.id === id) || S.active?.routineId === id) return false
  dropFrom(S, id)
  for (const [day, value] of Object.entries(S.dayPlan || {})) {
    if (dayPlanRoutineId(value) !== id) continue
    const move = parseMovedDay(value)
    if (move && S.dayPlan[move.to] === id) delete S.dayPlan[move.to]
    delete S.dayPlan[day]
  }
  // Undoing a Coach change would put it back, and the server refuses an id that was deleted.
  for (const snap of list(S.coach?.snapshots)) dropFrom(snap, id)
  restoreRoutine(S, id)
  return true
}
