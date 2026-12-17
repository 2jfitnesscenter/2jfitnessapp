// Copyright (C) 2026 Juan Jose Perez Sanchez — 2J Fitness Center
// SPDX-License-Identifier: AGPL-3.0-or-later
// Today's workout in the place where it is going to happen: what can be done as written, what cannot, and the best stand-in for each of those. Everything here
// works on a copy for this session: the routine, the program, the week, the trainer's plan and the history are never touched.
import { EXIDX, allExercises } from './exercises.js'
import { classify, RESTRICTION_FLAG } from './protocol/index.js'
import { EQUIPMENT_BY_ID } from './protocol/movements.js'
import { facets, isRecommended, isDeprecated } from './library/index.js'
import { exerciseAtPlace, placeNow } from './gym-profiles.js'
import { isUsable } from './gym-inventory.js'
import { memberContext } from './train2j.js'
import { exResolverOf } from './exercise-merge.js'
import { lastLoadEntryFor, modeOf, supersetUnits, workingLoadEvidence } from './history.js'
import { buildRoutineEntries } from './progression.js'
import { fitEntry } from './equipment.js'

const lookup = id => EXIDX[id] || null
const COMPOUND = /^compound/
const NOT_STRENGTH = /^(jump|carry|cond-|mob|olympic|cardio)/

/** How a list of exercises stands in the current place: counts and the ones that need a decision (partly compatible, out of service or not there).
 *  `only(index)`: the lines that are still to be decided, in a session under way. */
export function checkRoutine(S, ex, only = null) {
  const rows = (ex || []).map((cfg, index) => ({ index, id: cfg.id, ...(EXIDX[cfg.id] ? exerciseAtPlace(S, EXIDX[cfg.id]) : { state: 'unconfirmed', items: [] }) })).filter(r => !only || only(r.index))
  const count = s => rows.filter(r => r.state === s).length
  return { total: rows.length, ok: count('ok'), unconfirmed: count('unconfirmed'), partial: count('partial'), out: count('out'), missing: count('missing'), problems: rows.filter(r => !isUsable(r.state)) }
}

/**
 * The exercises of this place that can stand in for `exerciseId`, best first: [{ ex, reasons, state }].
 * Never offered, whatever the score: what breaks a declared restriction, what the place does not have, what the member asked not to see, what is already in the session.
 * Then, in order of weight: main muscle, movement pattern, one or two sides, kind of exercise, kind of resistance, what the member already knows or likes.
 */
export function placeAlternatives(S, exerciseId, { inSession = [], limit = 6 } = {}) {
  const ref = EXIDX[exerciseId]
  if (!ref) return []
  const f = facets(ref) || {}, skip = new Set([exerciseId, ...inSession]), me = memberContext(S), favs = new Set(S.favEx || [])
  const flags = me.restrictions.map(r => RESTRICTION_FLAG[r]).filter(Boolean), refCls = classify(exerciseId, lookup), R = exResolverOf(S)
  const done = new Set((S.workouts || []).slice(-80).flatMap(w => (w.entries || []).map(e => R(e.id))))
  const score = ex => {
    const g = facets(ex) || {}
    if ((ex.bp === 'cardio') !== (ref.bp === 'cardio') || NOT_STRENGTH.test(g.pattern) !== NOT_STRENGTH.test(f.pattern) || (g.movement === 'mobility') !== (f.movement === 'mobility')) return null
    const muscle = !!ref.tg && ex.tg === ref.tg, pattern = !!f.pattern && g.pattern === f.pattern, move = !!f.movement && g.movement === f.movement, group = !!f.group && g.group === f.group
    if (!muscle && !pattern && !(move && group)) return null
    const cls = classify(ex.id, lookup)
    if (flags.length && (!cls.curated || cls.flags?.some(x => flags.includes(x)))) return null
    const at = exerciseAtPlace(S, ex)
    if (!isUsable(at.state)) return null
    const kind = id => EQUIPMENT_BY_ID[id]?.kind, known = done.has(R(ex.id)), compound = COMPOUND.test(cls.cls) === COMPOUND.test(refCls.cls)
    const points = (muscle ? 40 : 0) + (pattern ? 30 : move ? 18 : 0) + (group ? 6 : 0) + (g.uni === f.uni ? 6 : 0) + (compound ? 8 : 0) + (kind(g.equipment) === kind(f.equipment) ? 5 : 0)
      + (known ? 9 : 0) + (favs.has(ex.id) ? 5 : 0) + (at.state === 'ok' ? 5 : 0) + (isRecommended(ex.id) ? 14 : 0)
      - (me.level === 'beginner' && cls.cls === 'compound_free' && refCls.cls !== 'compound_free' ? 8 : 0) - (g.equipment === 'bodyweight' && f.equipment !== 'bodyweight' ? 10 : 0)
    return { ex, state: at.state, points, reasons: [pattern ? 'Same movement' : null, muscle ? 'Same main muscle' : null, !pattern && !muscle ? 'Similar movement' : null, known ? 'You already know it' : null].filter(Boolean) }
  }
  return allExercises(S).filter(ex => !skip.has(ex.id) && !isDeprecated(ex.id)).map(score).filter(Boolean)
    .sort((a, b) => b.points - a.points || (a.ex.id < b.ex.id ? -1 : 1)).slice(0, limit).map(({ points: _p, ...x }) => x)
}

/** The proposal for a whole session: one row per exercise that cannot be done as written, `to` = the suggested stand-in (null when the place has nothing that does the job). */
export function suggestSwaps(S, ex, only = null) {
  const { problems } = checkRoutine(S, ex, only), used = (ex || []).map(c => c.id)
  return problems.map(p => {
    const options = placeAlternatives(S, p.id, { inSession: used })
    if (options[0]) used.push(options[0].ex.id)
    return { ...p, options, to: options[0]?.ex.id || null }
  })
}

/** The same line with another exercise: sets, repetitions, rest, effort, superset and block stay; the weight and step of the old one do not. */
function swapCfg(cfg, id) {
  const { weight: _w, inc: _i, repsMax: _m, ...rest } = cfg
  return { ...rest, id, ...(modeOf(cfg) === 'reps' ? { weight: 0 } : {}) }
}
/** The session-only copy of a routine with the accepted swaps ({ index: newId }). `subs` says, for each new exercise, what it replaces and why. */
export function adaptRoutine(routine, swaps, why = 'place') {
  const subs = {}
  const ex = routine.ex.map((cfg, i) => {
    const to = swaps[i]
    if (!to || to === cfg.id || !EXIDX[to]) return { ...cfg }
    subs[to] = { from: cfg.id, why }
    return swapCfg(cfg, to)
  })
  return { routine: { ...routine, ex }, subs }
}
/** Marks the built entries that stand in for another exercise, so the session and the history can say so. The routine is never offered to be changed for it. */
export const markSubs = (entries, subs) => (subs && Object.keys(subs).length ? entries.map(e => (subs[e.id] ? { ...e, sub: subs[e.id] } : e)) : entries)

/**
 * Another exercise in a live session. What is done stays as it was logged; what is left takes the last weight used on the NEW exercise (none if it is the first
 * time), on a load this place has: the number of the old machine means nothing on the new one. Remembers what it replaced; going back to the original forgets it.
 */
export function swapLive(S, entry, newId, why = 'choice') {
  const w = workingLoadEvidence(lastLoadEntryFor(S, newId)?.sets).weight, from = entry.sub?.from || entry.id
  const { plan: _p, rec: _r, sub: _s, ...rest } = entry
  return fitEntry(S, { ...rest, id: newId, ...(from !== newId ? { sub: { from, why } } : {}),
    sets: entry.sets.map(s => (s.done || s.w == null ? s : { ...s, w: s.type === 'warmup' ? 0 : w || 0 })) })
}

const isWork = s => s.type !== 'warmup' && s.type !== 'drop'
const withSets = (entry, sets) => ({ ...entry, sets, ...(entry.target?.sets ? { target: { ...entry.target, sets: Math.max(1, sets.filter(isWork).length) } } : {}) })
/**
 * The swap as the session sees it → { entries, swaps, cur }. Sets already done belong to the exercise they were done on: that one stays, finished with what it
 * has, and only what is left becomes the new exercise (changing back right away joins them again). The done part goes before the whole superset, so the pair
 * stays together. Guided blocks keep one line per exercise: their rounds are counted across it. `swaps` = { position: original id }, what the end of the
 * workout offers to keep in the routine; `track: false` (the kiosk) only keeps it in step.
 */
export function swapInSession(S, active, idx, newId, why = 'choice', { track = true } = {}) {
  const entries = [...active.entries], e = entries[idx], pos = Math.min(...(supersetUnits(entries).find(u => u.includes(idx)) || [idx])), before = entries[pos - 1]
  const shift = (o, n) => Object.fromEntries(Object.entries(o || {}).map(([k, v]) => [Number(k) >= pos ? Number(k) + n : k, v]))
  const worked = e.sets.some(s => s.done && s.type !== 'warmup'), left = e.sets.filter(s => !s.done)
  const guided = !!e.target?.blk && (active.guidedBlocks || []).some(b => b.iid === e.target.blk)
  let swaps = { ...(active.swaps || {}) }, at = idx, cur = active.cur || 0
  if (track && !(e.sub && !(idx in swaps))) {       // a stand-in picked because of the place is for today only: never offered as a change to the routine
    if (!(idx in swaps)) swaps[idx] = e.id
    if (swaps[idx] === newId) delete swaps[idx]
  }
  if (before?.kept && before.id === newId && !worked) {
    const { kept: _k, ...own } = before, w = workingLoadEvidence(before.sets).weight
    entries[idx] = withSets({ ...own, ...(e.sg ? { sg: e.sg } : {}) }, [...before.sets, ...left.map(s => (s.w == null ? s : { ...s, w: s.type === 'warmup' ? 0 : w || 0 }))])
    entries.splice(pos - 1, 1)
    swaps = shift(swaps, -1); at = idx - 1
  } else if (worked && left.length && !guided) {
    const { sg: _g, ...own } = e, { topW: _t, asked: _a, ...rest } = e
    entries[idx] = swapLive(S, withSets(rest, left), newId, why)
    entries.splice(pos, 0, { ...withSets(own, e.sets.filter(s => s.done)), kept: true })
    swaps = shift(swaps, 1); at = idx + 1
  } else entries[idx] = swapLive(S, e, newId, why)
  if (cur >= pos) cur += at - idx
  return { entries, swaps, cur, index: at }
}

const untouched = e => !e.sets.some(s => s.done)
/**
 * The session has just moved to another place (moveSession): what is done stays, what is left gets loads this place has — up again when the last place had held
 * them down — and an exercise that was only standing in for one this place does have goes back to it, if it was not started.
 */
export function refitSession(S) {
  const A = S.active
  if (!A || A.past) return
  const routine = (S.routines || []).find(r => r.id === A.routineId)
  A.entries = A.entries.map(entry => {
    const from = entry.sub?.why === 'place' ? entry.sub.from : null
    if (from && untouched(entry) && EXIDX[from] && isUsable(exerciseAtPlace(S, EXIDX[from]).state) && !A.entries.some(e => e.id === from)) {
      const cfg = routine?.ex.find(x => x.id === from), [own] = cfg ? buildRoutineEntries(S, { ...routine, ex: [cfg] }, { all: true }) : []
      return own ? { ...own, ...(entry.sg ? { sg: entry.sg } : {}) } : swapLive(S, entry, from)
    }
    if (!entry.sets.some(s => !s.done)) return entry
    const { cap, ...rest } = entry, up = w => (cap && w === cap.to ? cap.from : w)
    const plan = cap && rest.plan?.weight === cap.to ? { plan: { ...rest.plan, weight: cap.from, why: null } } : {}
    const out = fitEntry(S, { ...rest, ...plan, sets: entry.sets.map(s => (s.done || s.type === 'warmup' || !(s.w > 0) ? s : { ...s, w: up(s.w) })) })
    return cap && !out.cap && !untouched(entry) ? { ...out, cap } : out       // what was already lifted was still held down by the first place
  })
}
/** What a session under way still has to decide: its lines as a routine, and which of them are not started. */
export const liveRoutine = A => ({ routine: { ...A, ex: A.entries.map(e => ({ ...(e.target || {}), id: e.id })) }, only: i => untouched(A.entries[i]) })
export function adaptLive(S, picks) {
  for (const [i, id] of Object.entries(picks)) {
    const e = S.active?.entries[i]
    if (!id || !e || !untouched(e)) continue
    S.active.entries[i] = swapLive(S, e, id, 'place')
    if (S.active.swaps) delete S.active.swaps[i]
  }
}

/* "Keep it as it is, and do not ask again here": a device preference per routine and place, not training data. */
const KEEP_KEY = 'gym_keep_original_v1'
const kept = () => { try { const v = JSON.parse(localStorage.getItem(KEEP_KEY) || '[]'); return Array.isArray(v) ? v : [] } catch { return [] } }
const keepId = (S, routineId) => routineId + '|' + placeNow(S).profile.id
export const keepsOriginal = (S, routineId) => !!routineId && kept().includes(keepId(S, routineId))
export function keepOriginal(S, routineId) { try { localStorage.setItem(KEEP_KEY, JSON.stringify([...new Set([...kept(), keepId(S, routineId)])].slice(-60))) } catch { /* private mode: it will ask again */ } }
