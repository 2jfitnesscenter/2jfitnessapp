// Copyright (C) 2026 Juan Jose Perez Sanchez — 2J Fitness Center
// SPDX-License-Identifier: AGPL-3.0-or-later
// The decisions behind the trainer's plan-tidying sheets (views/trainer/PlanOrganizer.jsx).

// Official 2J programs bring their own weeks and progress: they can be deleted, never joined.
export const joinable = programs => (programs || []).filter(p => p.source !== 'guided-v2')

export const toggled = (ids, id) => ids.includes(id) ? ids.filter(x => x !== id) : [...ids, id]

/** The routines that would leave with a program: the ones no other program uses. */
export function ownRoutines(plan, program) {
  const others = new Set((plan.programs || []).filter(p => p.id !== program.id).flatMap(p => [...(p.routineIds || []), ...Object.values(p.week || {})]))
  return (program.routineIds || []).filter(id => !others.has(id) && (plan.routines || []).some(r => r.id === id))
}

/** What to send to join `routineIds` in a program: an existing one, or a new one that needs a name. null = not ready yet. */
export function joinChoice({ target, name, routineIds }) {
  if (!routineIds.length) return null
  if (target) return { programId: target, routineIds }
  return name.trim() ? { name: name.trim(), routineIds } : null
}
