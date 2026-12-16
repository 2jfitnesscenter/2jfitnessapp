// Copyright (C) 2026 Juan Jose Perez Sanchez — 2J Fitness Center
// SPDX-License-Identifier: AGPL-3.0-or-later
// The draft of a member's next routine (trainer panel). Pure: it turns what happened (GET /api/trainer/next-routine) into one proposal per exercise, which the trainer
// corrects before anything is saved. The rules, in one place:
//   completes its repetitions → it goes up to the next weight the room has (or two repetitions more, when that weight is a big jump)
//   stuck and basic           → it stays: less weight and another sets × reps; if that was already done in the last stage, a close variant
//   stuck and accessory       → another exercise for the same muscle
//   everything else           → it stays as it is, with its automatic progression
import { EXDB, EXIDX, isUnavailable } from './exercises.js'
import { classify, RESTRICTION_FLAG } from './protocol/index.js'
import { facets, isRecommended, isDeprecated } from './library/index.js'
import { modeOf } from './history.js'
import { stepWeight, realizableToward } from './equipment.js'

const lookup = id => EXIDX[id] || null
const FREE = new Set(['barbell', 'olympic barbell', 'trap bar', 'ez barbell', 'dumbbell', 'kettlebell'])
const BASIC_FREE = new Set(['squat', 'hinge', 'h-press', 'v-press', 'h-row', 'bridge']), BASIC_BODY = new Set(['v-pull', 'dip'])
export function isBasic(id, cfg) {
  if (cfg?.role) return cfg.role === 'basic'
  const c = classify(id, lookup)
  return (BASIC_FREE.has(c.pattern) && FREE.has(c.eq)) || (BASIC_BODY.has(c.pattern) && ['body weight', 'weighted'].includes(c.eq))
}

// Not a stand-in for lifting a weight: jumps, carries, conditioning, mobility.
const NOT_STRENGTH = /^(jump|carry|cond-|mob|olympic|cardio)/
/** Exercises that may take the place of `id`, best first: recommended by 2J, possible in this place, allowed for this member and not already in the plan. */
export function swapOptions(id, data, { used = new Set(), restrictions = [], basic = false, limit = 6 } = {}) {
  const ref = EXIDX[id]
  if (!ref) return []
  const f = facets(ref) || {}, flags = restrictions.map(r => RESTRICTION_FLAG[r]).filter(Boolean)
  return EXDB.filter(ex => ex.id !== id && !used.has(ex.id) && isRecommended(ex.id) && !isDeprecated(ex.id) && !isUnavailable(ex)).map(ex => {
    const g = facets(ex) || {}, sameMove = !!f.movement && g.movement === f.movement
    if (!data.equipment.includes(g.equipment) || NOT_STRENGTH.test(g.pattern) !== NOT_STRENGTH.test(f.pattern)) return null
    if (basic ? !sameMove || !isBasic(ex.id) : ex.tg !== ref.tg && (!g.group || g.group !== f.group)) return null
    if (flags.length && classify(ex.id, lookup).flags.some(x => flags.includes(x))) return null
    // Same job first, then what the member already knows. An accessory is refreshed with another implement, a basic keeps its own; a big lift, or bodyweight work that cannot be made lighter, is not the natural stand-in.
    return { id: ex.id, score: (g.pattern === f.pattern ? 4 : sameMove ? 2 : 0) + (data.loads[ex.id] ? 1.5 : 0) + ((g.equipment === f.equipment) === basic ? 1 : 0) + (ex.tg === ref.tg ? 1 : 0) + (g.uni === f.uni ? 0.5 : 0) - (!basic && isBasic(ex.id) ? 3 : 0) - (g.equipment === 'bodyweight' && f.equipment !== 'bodyweight' ? 3 : 0) }
  }).filter(Boolean).sort((a, b) => b.score - a.score || (a.id < b.id ? -1 : 1)).slice(0, limit).map(x => x.id)
}

const eqOf = id => EXIDX[id]?.eq
const gearOf = data => ({ ...data.gear, customIncrements: data.gear?.customIncrements || undefined, ownedDumbbells: data.gear?.ownedDumbbells || undefined, unit: data.unit })
const clamp = (x, a, b) => Math.min(b, Math.max(a, Math.round(Number(x) || 0)))
// The same limits the server checks (api/lib/next-routine.js startRange).
const rangeOf = (w, unit) => [w * 0.5, Math.max(w * 1.2, w + (unit === 'lb' ? 10 : 5))]

/** Every weight the trainer can choose for a line: what this equipment can hold around the last one. */
export function weightChoices(data, row) {
  const from = data.loads[row.cfg.id]?.w
  if (!(from > 0)) return []
  const S = gearOf(data), eq = eqOf(row.cfg.id), [min, max] = rangeOf(from, data.unit), out = [from]
  for (let w = from, i = 0; i < 60; i++) { const n = stepWeight(S, eq, w, -1); if (!(n < w) || n < min) break; out.unshift(w = n) }
  for (let w = from, i = 0; i < 60; i++) { const n = stepWeight(S, eq, w, 1); if (!(n > w) || n > max) break; out.push(w = n) }
  return [...new Set([...out, ...(row.w > 0 ? [row.w] : [])])].sort((a, b) => a - b)
}

// Another stimulus for a stuck lift. 8 or more repetitions → fewer and heavier in proportion; 6 or fewer → more and lighter; high repetitions → the middle.
function newScheme(cfg) {
  const sets = cfg.sets || 3, reps = cfg.reps || 8
  return reps >= 12 ? { sets, reps: 8 } : reps >= 7 ? { sets: Math.min(5, sets + 1), reps: 5 } : { sets: Math.max(3, sets - 1), reps: 8 }
}
function easedWeight(data, id, { w, r }, reps) {
  const target = Math.min(w * 0.925, (w * (1 + r / 30)) / (1 + (reps + 2) / 30))      // two repetitions in reserve, and always less than before
  const real = realizableToward(gearOf(data), eqOf(id), w, target)
  return real > 0 && real >= rangeOf(w, data.unit)[0] ? real : null
}
const plain = cfg => { const { repsMin: _a, targetRepsMin: _b, targetRepsMax: _c, ...rest } = cfg; return rest }
/** The same line with another exercise: sets, repetitions and superset stay; what belonged to the old exercise (its weight, its step, its note) does not. */
function swapped(cfg, id) {
  const { weight: _w, inc: _i, note: _n, role: _r, blk, sg, ...rest } = cfg
  return { ...rest, ...(sg ? { sg } : {}), ...(blk ? { blk } : {}), id, weight: 0 }
}

// With light loads the next weight of the room can be half as much again: first the repetitions.
const BIG_STEP = 1.25
function propose(base, data, used) {
  const { from: cfg, fact, restrictions } = base, id = cfg.id, basic = isBasic(id, cfg)
  const row = { ...base, basic, cfg, w: null, action: 'keep', edited: false, ai: null, removed: false }
  const keep = reason => ({ ...row, reason })
  if (modeOf(cfg) !== 'reps') return keep('mode')
  if (fact.status === 'none' || fact.status === 'few') return keep(fact.status)
  if (fact.ready) {
    const up = stepWeight(gearOf(data), eqOf(id), fact.load, 1)
    if (up > fact.load * BIG_STEP && (cfg.reps || 0) < 15) return { ...row, action: 'raise', reason: 'reps_first', cfg: { ...plain(cfg), reps: (cfg.reps || 8) + 2 } }
    if (up > fact.load && up <= rangeOf(fact.load, data.unit)[1]) return { ...row, action: 'raise', reason: fact.status === 'stalled' ? 'margin' : 'ready', w: up }
  }
  if (fact.status !== 'stalled') return keep('steady')
  if (basic && !fact.again) {
    if (!(fact.load > 0)) return { ...row, action: 'reset', reason: 'reset_reps', cfg: { ...plain(cfg), sets: Math.min(5, (cfg.sets || 3) + 1), reps: Math.max(3, Math.ceil(fact.last.r * 0.7)) } }
    const scheme = newScheme(cfg), w = easedWeight(data, id, fact.last, scheme.reps)
    if (w) return { ...row, action: 'reset', reason: 'reset', cfg: { ...plain(cfg), ...scheme }, w }
  }
  const to = swapOptions(id, data, { used, restrictions, basic })[0]
  return to ? { ...row, action: 'swap', reason: basic ? 'variant' : 'stalled', cfg: swapped(cfg, to) } : keep('no_option')
}

const usedIn = rows => new Set(rows.filter(r => !r.removed).flatMap(r => [r.from.id, r.cfg.id]))
// One exercise has one starting weight, whatever the day.
const sameWeight = (rows, row) => rows.map(r => (r !== row && r.cfg.id === row.cfg.id ? { ...r, w: row.w } : r))

export function buildDraft(data) {
  const used = new Set(data.routines.flatMap(r => r.ex.map(e => e.id))), firstW = new Map(), rows = []
  for (const r of data.routines) r.ex.forEach((cfg, i) => {
    const row = propose({ key: r.id + ':' + i, routineId: r.id, from: cfg, fact: data.facts[cfg.id] || { status: 'none', n: 0 }, restrictions: r.meta?.restrictions || [] }, data, used)
    used.add(row.cfg.id)
    if (firstW.has(row.cfg.id)) row.w = firstW.get(row.cfg.id); else firstW.set(row.cfg.id, row.w)
    rows.push(row)
  })
  return rows
}

/** One correction of the trainer: { restore } · { swap: id } · { w } · { sets } · { reps } · { basic } · { remove }. Returns new rows. */
export function editRow(rows, key, patch, data) {
  const i = rows.findIndex(r => r.key === key)
  if (i < 0) return rows
  let row = rows[i]
  if (patch.basic !== undefined) row = propose({ ...row, from: { ...row.from, role: patch.basic ? 'basic' : 'accessory' } }, data, usedIn(rows))
  if (patch.restore) row = { ...row, cfg: row.from, w: null, ai: null, ...(row.added ? {} : { action: 'keep', reason: 'restored' }) }
  if (patch.swap) row = patch.swap === row.from.id ? { ...row, cfg: row.from, w: null, action: 'keep', reason: 'restored' } : { ...row, cfg: swapped(row.from, patch.swap), w: null, action: 'swap', reason: 'chosen' }
  const n = {}
  if (patch.sets !== undefined) n.sets = clamp(patch.sets, 1, 12)
  if (patch.reps !== undefined) n.reps = clamp(patch.reps, 1, 100)
  if (Object.keys(n).length) row = { ...row, cfg: { ...(n.reps ? plain(row.cfg) : row.cfg), ...n } }
  if (patch.w !== undefined) row = { ...row, w: patch.w > 0 ? Math.round(patch.w * 100) / 100 : null }
  if (patch.remove !== undefined) row = { ...row, removed: !!patch.remove }
  row = { ...row, edited: true }
  const out = rows.map((r, j) => (j === i ? row : r))
  return patch.w !== undefined ? sameWeight(out, row) : out
}

/** An exercise that was not in the routine, at its end. */
export function addRow(rows, routineId, id, data) {
  const cfg = { id, sets: 3, reps: 10, mode: modeOf({ id }) === 'reps' ? 'reps' : modeOf({ id }), weight: 0 }
  if (cfg.mode !== 'reps') { delete cfg.reps; cfg.sec = 30 }
  const n = rows.reduce((m, r) => Math.max(m, Number(/:n(\d+)$/.exec(r.key)?.[1] || 0)), 0) + 1
  const row = { key: routineId + ':n' + n, routineId, from: cfg, cfg, fact: data.facts[id] || { status: 'none', n: 0 }, restrictions: data.routines.find(r => r.id === routineId)?.meta?.restrictions || [],
    basic: isBasic(id), w: rows.find(r => r.cfg.id === id)?.w || null, action: 'change', reason: 'added', added: true, edited: true, ai: null, removed: false }
  const last = rows.findLastIndex(r => r.routineId === routineId)
  return last < 0 ? [...rows, row] : [...rows.slice(0, last + 1), row, ...rows.slice(last + 1)]
}

/** The draft as the AI gets it: each row with the replacements the app itself would offer. */
export const aiRows = (rows, data) => {
  const used = usedIn(rows)
  return rows.filter(r => !r.removed && modeOf(r.cfg) === 'reps').map(r => ({ key: r.key, id: r.cfg.id, sets: r.cfg.sets || 3, reps: r.cfg.reps, w: r.w, action: r.action,
    options: swapOptions(r.cfg.id, data, { used, restrictions: r.restrictions, basic: isBasic(r.cfg.id, r.cfg), limit: 8 }) }))
}
const nearest = (list, w) => list.reduce((b, x) => (Math.abs(x - w) <= Math.abs(b - w) ? x : b), list[0] ?? w)

/** Changes that came back from the AI (already checked by the server), each one with its reason. The trainer can correct them like any other. */
export function applyAi(rows, changes, data) {
  let out = rows
  for (const c of changes) {
    const now = out.find(r => r.key === c.key)
    if (!now) continue
    const patch = { ...(c.id ? { swap: c.id } : {}), ...(c.sets ? { sets: c.sets } : {}), ...(c.reps ? { reps: c.reps } : {}), ...(c.w ? { w: nearest(weightChoices(data, { ...now, w: null }), c.w) } : {}), ...(c.remove ? { remove: true } : {}) }
    out = editRow(out, c.key, patch, data).map(r => (r.key === c.key ? { ...r, ai: c.why || '', action: r.action === 'keep' ? 'change' : r.action } : r))
  }
  return out
}

export function toPayload(rows, data, names = {}) {
  const live = rows.filter(r => !r.removed), starts = new Map()
  for (const r of live) if (r.w > 0 && data.loads[r.cfg.id]?.w > 0 && !starts.has(r.cfg.id)) starts.set(r.cfg.id, r.w)
  return {
    routines: data.routines.map(r => ({ id: r.id, name: (names[r.id] || r.name || '').trim(),
      ex: live.filter(x => x.routineId === r.id).map(x => (x.w > 0 && !starts.has(x.cfg.id) ? { ...x.cfg, weight: x.w } : x.cfg)) })),
    starts: [...starts].map(([id, w]) => ({ id, w })),
    swaps: live.filter(r => !r.added && r.cfg.id !== r.from.id).map(r => ({ from: r.from.id, to: r.cfg.id })),
    resets: [...new Set(live.filter(r => r.action === 'reset').map(r => r.cfg.id))],
  }
}
