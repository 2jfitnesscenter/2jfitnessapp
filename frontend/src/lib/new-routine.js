// Copyright (C) 2026 Juan Jose Perez Sanchez — 2J Fitness Center
// SPDX-License-Identifier: AGPL-3.0-or-later
// "Your new routine" (member): what the trainer changed when the stage ended, why, and how far the previous one took them. Pure: it reads the version the approval kept
// (S.routineVersions[id] with its `cycle`, api/lib/next-routine.js) against the routine in use. A routine restored or edited afterwards has a newer version with no
// cycle, so it stops being announced by itself.
export const SHOW_DAYS = 21

const DAY = 86400000
const est = x => (x ? (x.w > 0 ? x.w * (1 + x.r / 30) : x.r) : 0)
const scheme = e => [e.sets || null, e.reps || null, e.sec || null].join()

function lineOf(e, v) {
  const { starts = {}, swaps = [], results = {} } = v.cycle
  const before = v.ex.find(x => x.id === e.id), swap = !before && swaps.find(s => s.to === e.id), start = starts[e.id]
  const line = { id: e.id, sets: e.sets || null, reps: e.reps || null, sec: e.sec || null, ...(start && { from: start.from, to: start.w }) }
  if (swap) return { ...line, kind: 'swap', old: swap.from, stuck: results[swap.from]?.status === 'stalled' }
  if (!before) return { ...line, kind: 'added' }
  if (start && start.w > start.from) return { ...line, kind: 'raise' }
  if (start && start.w < start.from) return { ...line, kind: 'ease', stuck: results[e.id]?.status === 'stalled' }
  return { ...line, kind: scheme(e) !== scheme(before) ? 'scheme' : 'same' }
}

/** { at, sessions, from, to, routines: [{ id, name, lines, gone }], gains: [{ id, from, to, pct }] } of the last renewal, or null. */
export function newRoutine(S) {
  const last = (S?.routines || []).map(r => ({ r, v: (S.routineVersions?.[r.id] || []).at(-1) })).filter(x => x.v?.cycle && Array.isArray(x.v.ex) && Array.isArray(x.r.ex))
  if (!last.length) return null
  const at = Math.max(...last.map(x => x.v.versionedAt)), now = last.filter(x => x.v.versionedAt === at), gains = new Map()
  for (const { v } of now) for (const [id, x] of Object.entries(v.cycle.results || {})) {
    const pct = x.first && x.last && est(x.first) > 0 ? Math.round((est(x.last) / est(x.first) - 1) * 100) : 0
    if (pct > 0) gains.set(id, { id, from: x.first, to: x.last, pct })
  }
  const { sessions, from, to } = now[0].v.cycle
  return {
    at, sessions, from, to, gains: [...gains.values()].sort((a, b) => b.pct - a.pct),
    routines: now.map(({ r, v }) => {
      const used = new Set(r.ex.map(e => e.id)), swapped = new Set((v.cycle.swaps || []).filter(s => used.has(s.to)).map(s => s.from))
      return { id: r.id, name: r.name || '', lines: r.ex.map(e => lineOf(e, v)), gone: [...new Set(v.ex.map(e => e.id))].filter(id => !used.has(id) && !swapped.has(id)) }
    }),
  }
}

/** The one Home announces: recent and not opened yet. */
export function newRoutineNotice(S, now = Date.now()) {
  const n = newRoutine(S)
  return n && n.at > (S.newRoutineSeen || 0) && now - n.at < SHOW_DAYS * DAY ? n : null
}
