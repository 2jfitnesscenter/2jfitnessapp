// Copyright (C) 2026 Juan Jose Perez Sanchez — 2J Fitness Center
// SPDX-License-Identifier: AGPL-3.0-or-later
import { placeNow } from './gym-profiles.js'
import { barLoads, loadItemOf, stepInList, stepInRange } from './gym-inventory.js'
import { equipmentIdOf } from './protocol/movements.js'
import { facets } from './library/index.js'
import { EXIDX } from './exercises.js'
import { exResolverOf } from './exercise-merge.js'
import { countsForProgression, placeLimited } from './workout-policy.js'
// What's actually on the floor at 2J Fitness Center, used to make the weight +/- stepper in a
// workout jump to a number you can really load, instead of a generic step that lands on 57.5 kg
// on a rack that only has dumbbells in 2.5 kg jumps. See Settings → Training for the toggle.

// The dumbbell rack, in order — every value a member can actually pick up. Not evenly spaced
// (1-6 kg by 1, 6-15 kg mixing 2/2.5 kg, 15-40 kg by 2.5) because that is how a real rack is
// filled: finer jumps at the light end, where a 2.5 kg jump is proportionally huge.
export const DUMBBELL_WEIGHTS_2J = [1, 2, 3, 4, 5, 6, 8, 10, 12.5, 15, 17.5, 20, 22.5, 25, 27.5, 30, 32.5, 35, 37.5, 40]
// Selectorised/leverage machines: a flat 5 kg pin step, 5-100 kg — nobody's stack goes lower or
// higher than that at this gym.
export const MACHINE_WEIGHTS_CONFIG = { min: 5, max: 100, step: 5 }
// The plates 2J actually racks, for the informational summary in Settings — the stepper itself
// doesn't walk this list (a barbell jump is a flat 5 kg, 2.5 kg a side, the standard smallest
// pair), it's just what those 5 kg are physically made of.
export const BARBELL_PLATES_2J = [2.5, 5, 10, 15, 20, 25]

// A bar loaded with plates on each side — same total-weight math regardless of which kind of
// bar it is. Also what Workout.jsx's plate-breakdown button gates on (components/BarbellPlates.jsx's
// bar-type picker covers Smith/EZ/trap-bar-shaped bars now, so there's no reason for the two
// lists to disagree the way they used to).
export const BARBELL_LIKE_EQ = ['barbell', 'olympic barbell', 'ez barbell', 'trap bar', 'smith machine']

// Which of the three stepping rules an exercise's equipment falls under. Everything that isn't
// a dumbbell or a bar is treated as "machine" — cable stacks, leverage machines, kettlebells,
// sleds — the flat 5 kg pin-step is the reasonable default for all of them.
export function equipmentClassOf(eq) {
  if (eq === 'dumbbell') return 'dumbbell'
  if (BARBELL_LIKE_EQ.includes(eq)) return 'barbell'
  return 'machine'
}

// Walks up/down the real dumbbell rack from wherever the current weight happens to be — an
// off-grid value (typed by hand, or carried over from a different exercise) just finds its
// nearest neighbour in the pressed direction, which is also exactly "round to nearest, then
// advance" for a value already on the grid. Sits at the top/bottom of the rack rather than
// wrapping or going negative.
export function stepDumbbell2J(current, dir) {
  const cur = current || 0
  if (dir > 0) {
    const next = DUMBBELL_WEIGHTS_2J.find(w => w > cur + 1e-9)
    return next !== undefined ? next : cur
  }
  for (let i = DUMBBELL_WEIGHTS_2J.length - 1; i >= 0; i--) {
    if (DUMBBELL_WEIGHTS_2J[i] < cur - 1e-9) return DUMBBELL_WEIGHTS_2J[i]
  }
  return cur
}

// Optional "my dumbbells" rack (Settings → Training). S.ownedDumbbells is null/absent when the
// feature is off — then nothing below changes — or a list of the pairs the member actually owns.
// An empty list counts as off, so a profile can never be left with no loadable dumbbell at all.
export function ownedDumbbellList(S) {
  const raw = S && S.ownedDumbbells
  if (!Array.isArray(raw)) return null
  const list = [...new Set(raw.map(Number).filter(w => Number.isFinite(w) && w > 0))].sort((a, b) => a - b)
  return list.length ? list : null
}

// Pure filter: the owned dumbbell nearest to `load`. A tie goes to the lighter pair, the
// conservative choice when a load falls exactly between two owned pairs.
export function snapToOwnedDumbbell(owned, load) {
  let best = owned[0]
  let bestD = Infinity
  for (const w of owned) {
    const d = Math.abs(w - load)
    if (d < bestD - 1e-9) { best = w; bestD = d }
  }
  return best
}

// Walks the owned rack one pair up/down from `current` (an off-grid value finds the nearest owned
// neighbour in the pressed direction, like stepDumbbell2J). Stays put at either end.
export function stepOwnedDumbbell(owned, current, dir) {
  const cur = current || 0
  if (dir > 0) {
    const next = owned.find(w => w > cur + 1e-9)
    return next !== undefined ? next : cur
  }
  for (let i = owned.length - 1; i >= 0; i--) {
    if (owned[i] < cur - 1e-9) return owned[i]
  }
  return cur
}

/* ---- The loads of the place ----
   A place can say what it has (lib/gym-inventory.js): pairs of dumbbells, a machine's range, bars and how many plates of each. When it does, that is what the
   −/+ buttons, the suggestions and the calculator use there, and only there. A place that says nothing keeps the general settings below (the 2J rack, "my
   dumbbells", the custom steps): nothing changes for anybody until they fill a place in.
   Everything here takes the exercise itself (its machine may have its own range) or, as before, just its equipment string. */
const eqOf = x => (x && typeof x === 'object' ? x.eq : x)
const BAR_OF_EQ = { 'ez barbell': 'zBar', 'smith machine': 'smith', barbell: 'olympic', 'olympic barbell': 'olympic' }
const BAR_KG = { olympic: 20, technique: 10, smith: 15, shortOlympic: 15, zBar: 8, roman: 10, swiss: 10, safety: 32, none: 0 }
/** The bar an exercise is done with (the member's last choice, else the one its equipment names) and what it weighs at this place. */
export function barAt(S, ex, barId) {
  const id = barId || (S.barByExercise || {})[ex?.id] || BAR_OF_EQ[eqOf(ex)] || 'olympic'
  return { id, w: placeNow(S).inv?.bars?.[id] ?? (S.unit === 'lb' ? 45 : BAR_KG[id] ?? 20) }
}
/** { loads } (a closed list), { min, max, step } (a range), { step } (a plain step) or null when the place does not say. */
export function placeLoads(S, x) {
  const { inv } = placeNow(S)
  if (!inv) return null
  const cls = equipmentClassOf(eqOf(x)), ex = x && typeof x === 'object' ? x : { id: '', eq: x, n: '' }
  const own = cls === 'dumbbell' && placeNow(S).profile.id === '2j' ? ownedDumbbellList(S) : null   // "only the pairs I tick" at the centre is the member's own choice
  if (own) return { loads: own }
  const item = loadItemOf(ex, { ...facets(ex), equipment: equipmentIdOf(ex) }, placeNow(S).profile.availableEquipment, inv)
  if (item?.loads) return { loads: item.loads }
  if (item && (item.max != null || item.min != null)) return { min: item.min ?? 0, max: item.max ?? Infinity, step: item.step || inv.inc?.machineOther || 5 }
  if (cls === 'barbell' && inv.plates) return { loads: barLoads(barAt(S, ex).w, inv.plates) }
  const step = item?.step || inv.inc?.[cls === 'machine' ? 'machineOther' : cls]
  return step ? { step } : null
}
/** The load of this place nearest to `w` without passing it (its lightest one when all are heavier). `w` itself when the place sets no limits. */
export function fitLoad(S, x, w) {
  const r = placeLoads(S, x)
  if (!r || !(w > 0)) return w
  if (r.loads) return r.loads.filter(l => l <= w + 1e-9).at(-1) ?? r.loads[0] ?? w
  if (r.max == null) return w
  if (w <= r.min) return r.min
  return Math.min(r.max, Math.round((r.min + Math.floor((w - r.min) / r.step + 1e-9) * r.step) * 100) / 100)
}
/** For the hand-typed load this place does not have: its nearest real ones, { below, above } (either can be null). null = the load is fine. */
export function loadGap(S, x, w) {
  const r = placeLoads(S, x)
  if (!r || !(w > 0) || (!r.loads && r.max == null)) return null
  const below = fitLoad(S, x, w), up = stepWeight(S, x, below, 1)
  if (Math.abs(below - w) < 1e-9) return null
  return below > w ? { below: null, above: below } : { below, above: up > w ? up : null }
}

/**
 * Was this logged entry done under its planned load only because that place had nothing heavier, while the place of now has? Then it says nothing about what the
 * member can lift here, and progression goes on from the session before it. Entries saved without the mark are read as always.
 */
export function heldBack(S, entry) {
  return placeLimited(entry) && !!EXIDX[entry.id] && fitLoad(S, EXIDX[entry.id], entry.cap.from) > entry.cap.to + 1e-9
}
// The mark of the last session that counts here, so a second and a third visit to the hotel still remember the load of the centre.
function lastCap(S, id) {
  const R = exResolverOf(S), want = R(id)
  for (const w of [...(S.workouts || [])].reverse()) {
    const hit = countsForProgression(w) && (w.entries || []).find(e => R(e.id) === want && e.sets?.some(s => s.done) && !heldBack(S, e))
    if (hit) return placeLimited(hit) ? hit.cap.from : 0
  }
  return 0
}

/**
 * A freshly built entry (nothing logged yet) adapted to the loads of this place: last time's 14 kg from the centre becomes the hotel's 12. Only what is still to
 * do changes, never above what the place has; the plan says why when its number moves. A place without limits returns the entry untouched. `cap` remembers the
 * load the plan asked for when the place falls short of it (heldBack).
 */
export function fitEntry(S, entry) {
  const { cap: _c, ...clean } = entry
  if (_c) entry = clean
  const ex = EXIDX[entry.id], r = ex && placeLoads(S, ex)
  if (!r || (!r.loads && r.max == null)) return entry
  let moved = false
  const fit = w => { const v = fitLoad(S, ex, w); if (v !== w) moved = true; return v }
  const sets = entry.sets.map(s => (s.done || !(s.w > 0) ? s : { ...s, w: fit(s.w) }))
  const top = list => Math.max(0, ...list.filter(s => !s.done && s.type !== 'warmup' && s.type !== 'drop').map(s => s.w || 0))
  const asked = top(entry.sets), given = top(sets), before = given > 0 ? lastCap(S, entry.id) : 0
  // Still at the ceiling the last limited session met: the load that counts is the one from before it. Below it (a missed week, a deload) it is this place's own.
  const from = before > asked && asked >= fitLoad(S, ex, before) ? before : asked, to = fitLoad(S, ex, from)
  const cap = given > 0 && to < from ? { cap: { from, to } } : {}
  if (!moved) return cap.cap ? { ...entry, ...cap } : entry
  const p = entry.plan, w = p?.weight > 0 ? fitLoad(S, ex, p.weight) : p?.weight
  return { ...entry, ...cap, sets, ...(p && w !== p.weight ? { plan: { ...p, weight: w, ...(p.weights ? { weights: p.weights.map(x => fitLoad(S, ex, x)) } : {}),
    why: ['Your plan says {0} {2}; the nearest load at this place is {1} {2}.', p.weight, w, S.unit || 'kg'] } } : {}) }
}

// Snapper for the loads the app fills in by itself (warm-up, back-off, pyramid): the place's own loads, else the member's own dumbbells; null otherwise so
// callers keep their existing rounding untouched.
export function dumbbellSnapFor(S, eq) {
  const here = placeLoads(S, eq)
  if (here?.loads) return load => snapToOwnedDumbbell(here.loads, load)
  if (here?.max != null) return load => fitLoad(S, eq, load)
  if (equipmentClassOf(eqOf(eq)) !== 'dumbbell') return null
  const owned = ownedDumbbellList(S)
  return owned ? load => snapToOwnedDumbbell(owned, load) : null
}

// A machine's pin only lives inside its stack — below the 5 kg floor there is nothing lighter
// to select, and stepping up from empty (0, an unset set) lands on the floor rather than
// skipping straight to 10.
export function stepMachine2J(current, dir) {
  const { min, max, step } = MACHINE_WEIGHTS_CONFIG
  const cur = current || 0
  if (dir > 0) return cur < min ? min : Math.min(max, cur + step)
  return cur <= min ? cur : Math.max(min, cur - step)
}

// A flat step, floored at 0 — same shape as the app's other steppers (Workout.jsx's own
// generic `bump`), used for barbell (always, per the gym's plate math) and for every equipment
// class once 2J Room Equipment mode is off and a member's own custom increment applies instead.
export function stepFlat(current, dir, step) {
  return Math.max(0, Math.round(((current || 0) + dir * step) * 100) / 100)
}

// The first load a member can actually put on this equipment when moving from `from` toward
// `target` — walked with the same stepWeight the set pad's −/+ and the plate shortcut use, so a
// progression can never land on a number the rack/stack/plates can't make (a generic "+2.5 kg"
// on a 2J barbell becomes the next real 5 kg step). Going up it is the smallest reachable load
// ≥ target, going down the largest ≤ target. null when the equipment can't get there at all
// (top of the dumbbell rack, a machine stack's limit) — the caller keeps its own number then.
export function realizableToward(S, eq, from, target) {
  const dir = target > from ? 1 : target < from ? -1 : 0
  let x = from
  for (let i = 0; i <= 400; i++) {
    if (dir >= 0 ? x >= target - 1e-9 : x <= target + 1e-9) return x
    const nx = stepWeight(S, eq, x, dir)
    if (dir > 0 ? nx <= x : nx >= x) return null
    x = nx
  }
  return null
}

// The one function Workout.jsx's weight stepper actually calls — dispatches to the right rule
// for this exercise's equipment, reading the two settings from Settings → Training
// (use2JRoomEquipment, customIncrements) off the profile passed in.
export function stepWeight(S, x, current, dir) {
  const here = placeLoads(S, x)
  if (here) return here.loads ? stepInList(here.loads, current, dir) : here.max != null ? stepInRange(here, current, dir) : stepFlat(current, dir, here.step)
  const eq = eqOf(x)
  const cls = equipmentClassOf(eq)
  if (cls === 'dumbbell') {
    const owned = ownedDumbbellList(S)
    if (owned) return stepOwnedDumbbell(owned, current, dir)
  }
  if (S.use2JRoomEquipment !== false) {
    if (cls === 'dumbbell') return stepDumbbell2J(current, dir)
    if (cls === 'machine') return stepMachine2J(current, dir)
    return stepFlat(current, dir, 5)   // barbell: 5 kg a jump, 2.5 kg a side, regardless of mode
  }
  const inc = S.customIncrements || { barbell: 5, dumbbell: 2, machineOther: 5 }
  const step = cls === 'dumbbell' ? inc.dumbbell : cls === 'barbell' ? inc.barbell : inc.machineOther
  return stepFlat(current, dir, step)
}
