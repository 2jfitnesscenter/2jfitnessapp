// Copyright (C) 2026 Juan Jose Perez Sanchez — 2J Fitness Center
// SPDX-License-Identifier: AGPL-3.0-or-later
// What a training place really has, and what an exercise really needs. Pure and shared with the API (scripts/sync-gym-profiles.mjs generates its copy).
//
// A place keeps its list of equipment CATEGORIES (`availableEquipment`, the original model: old clients and old data only know that) and, optionally, an
// inventory on top of it: specific machines, benches and accessories with their state and their loads. The rule that ties both together:
//   · an item in the inventory speaks for itself (there, out of service, not there);
//   · an item nobody has listed is "missing" only when its section is marked as complete (`known`);
//   · otherwise the category decides, and the answer is "unconfirmed", never "missing". An old inventory keeps working like that for good.
import { EQUIPMENT } from './protocol/movements.js'

const CATEGORY = new Set(EQUIPMENT.map(e => e.id))
const MACHINE_CATS = ['machine', 'selectorized', 'plate_loaded']
export const SECTIONS = [
  { id: 'free', label: 'Free weights' }, { id: 'bench', label: 'Benches and racks' }, { id: 'machine', label: 'Machines and cables' },
  { id: 'cardio', label: 'Cardio machines' }, { id: 'accessory', label: 'Accessories' },
]
const SECTION_OF_KIND = { free: 'free', machine: 'machine', cable: 'machine', bodyweight: 'accessory', accessory: 'accessory', cardio: 'cardio' }
const m = (id, label, cats = MACHINE_CATS) => ({ id, label, section: 'machine', cats })
const own = (id, label, section, cats = []) => ({ id, label, section, cats })
/** Everything an inventory can list. The categories are items too (a barbell is a barbell); `cats` are the categories a specific item implies. */
export const ITEMS = [
  ...EQUIPMENT.map(e => ({ id: e.id, label: e.label, section: SECTION_OF_KIND[e.kind], cats: [e.id], category: true })),
  own('plates', 'Weight plates', 'free'),
  own('flat_bench', 'Flat bench', 'bench'), own('adjustable_bench', 'Adjustable bench', 'bench'), own('decline_bench', 'Decline bench', 'bench'), own('preacher_bench', 'Preacher bench', 'bench'),
  own('rack', 'Rack or power cage', 'bench'), own('pullup_bar', 'Pull-up bar', 'bench'), own('dip_station', 'Dip station', 'bench'), own('roman_chair', 'Roman chair', 'bench'), own('ghd', 'Glute-ham bench', 'bench'),
  m('m_leg_press', 'Leg press', [...MACHINE_CATS, 'sled']), m('m_hack_squat', 'Hack squat', [...MACHINE_CATS, 'sled']), m('m_squat', 'Squat machine'), m('m_belt_squat', 'Belt squat'),
  m('m_leg_extension', 'Leg extension machine'), m('m_seated_leg_curl', 'Seated leg curl machine'), m('m_lying_leg_curl', 'Lying leg curl machine'), m('m_abductor', 'Abductor machine'), m('m_adductor', 'Adductor machine'),
  m('m_hip_thrust', 'Hip thrust machine'), m('m_glute', 'Glute machine'), m('m_calf', 'Calf machine'),
  m('m_chest_press', 'Chest press machine'), m('m_incline_press', 'Incline chest press machine'), m('m_shoulder_press', 'Shoulder press machine'), m('m_pec_fly', 'Chest fly machine'), m('m_reverse_fly', 'Reverse pec deck'),
  m('m_lateral_raise', 'Lateral raise machine'), m('m_dip', 'Dip machine'),
  m('m_lat_pulldown', 'Lat pulldown machine'), m('m_row', 'Row machine'), m('m_tbar_row', 'T-bar row machine'), m('m_pullover', 'Pullover machine'), m('m_assisted_pullup', 'Assisted pull-up and dip machine'), m('m_shrug', 'Shrug machine'),
  m('m_biceps', 'Biceps curl machine'), m('m_triceps', 'Triceps machine'), m('m_abs', 'Ab crunch machine'), m('m_rotary', 'Rotary torso machine'), m('m_back_extension', 'Back extension machine'), m('m_reverse_hyper', 'Reverse hyperextension machine'),
  own('rower', 'Rowing machine', 'cardio'),
  own('box', 'Plyo box or step', 'accessory'), own('mat', 'Mat', 'accessory'), own('ab_wheel', 'Ab wheel', 'accessory', ['roller']), own('power_sled', 'Power sled', 'accessory', ['sled']),
]
export const ITEM_BY_ID = Object.fromEntries(ITEMS.map(i => [i.id, i]))
export const STATUSES = ['ok', 'out', 'maint', 'off']
export const STATUS_LABELS = { ok: 'Available', out: 'Temporarily out of service', maint: 'Under maintenance', off: 'Not available' }
export const RESISTANCES = ['stack', 'plates', 'body', 'air', 'other']
export const RESISTANCE_LABELS = { stack: 'Weight stack', plates: 'Plates', body: 'Body weight', air: 'Air or magnetic', other: 'Other' }
export const isOwnItem = id => /^x-[\w-]{1,40}$/.test(id)

/* ------------------------------------------------------------------ cleaning: the only door into an inventory, here and on the server */
const num = (v, lo, hi) => { const n = Number(v); return v !== '' && v != null && Number.isFinite(n) && n >= lo && n <= hi ? Math.round(n * 100) / 100 : null }
const loadsOf = v => [...new Set((Array.isArray(v) ? v : []).map(x => num(x, 0.1, 1000)).filter(x => x != null))].sort((a, b) => a - b).slice(0, 80)
const idsOf = (v, max) => [...new Set((Array.isArray(v) ? v : []).filter(x => typeof x === 'string' && x && x.length <= 80))].slice(0, max)
const text = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max)
function cleanItem(id, raw) {
  const o = {}
  if (isOwnItem(id)) { const name = text(raw.name, 60); if (!name) return null; o.name = name; if (ITEM_BY_ID[raw.as]) o.as = raw.as }
  const q = num(raw.q, 1, 99); if (q) o.q = Math.round(q)
  if (STATUSES.includes(raw.status) && raw.status !== 'ok') o.status = raw.status
  const loads = loadsOf(raw.loads); if (loads.length) o.loads = loads
  const min = num(raw.min, 0, 1000), max = num(raw.max, 0.1, 1000), step = num(raw.step, 0.1, 100)
  if (min != null && !(max != null && min > max)) o.min = min
  if (max != null) o.max = max
  if (step != null) o.step = step
  if (RESISTANCES.includes(raw.res)) o.res = raw.res
  const ex = idsOf(raw.ex, 60); if (ex.length) o.ex = ex
  return o
}
/** A trustworthy copy of an inventory, or null when there is nothing in it. Unknown items and out-of-range values are dropped, never guessed. */
export function cleanInventory(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const out = {}, items = {}
  let mine = 0
  for (const [id, v] of Object.entries(raw.items && typeof raw.items === 'object' ? raw.items : {})) {
    if (!v || typeof v !== 'object' || !(ITEM_BY_ID[id] || (isOwnItem(id) && ++mine <= 40))) continue
    const item = cleanItem(id, v); if (item) items[id] = item
  }
  if (Object.keys(items).length) out.items = items
  const known = SECTIONS.map(s => s.id).filter(id => (Array.isArray(raw.known) ? raw.known : []).includes(id)); if (known.length) out.known = known
  const bars = {}
  for (const [id, w] of Object.entries(raw.bars && typeof raw.bars === 'object' ? raw.bars : {}).slice(0, 12)) { const n = num(w, 0, 100); if (n != null && /^[\w-]{1,24}$/.test(id)) bars[id] = n }
  if (Object.keys(bars).length) out.bars = bars
  const plates = {}
  for (const [w, q] of Object.entries(raw.plates && typeof raw.plates === 'object' ? raw.plates : {}).slice(0, 20)) { const kg = num(w, 0.1, 100), n = num(q, 0, 99); if (kg != null && n != null) plates[kg] = Math.round(n) }
  if (Object.keys(plates).length) out.plates = plates
  const inc = {}
  for (const k of ['barbell', 'dumbbell', 'machineOther']) { const n = num(raw.inc?.[k], 0.1, 50); if (n != null) inc[k] = n }
  if (Object.keys(inc).length) out.inc = inc
  const include = idsOf(raw.include, 200), exclude = idsOf(raw.exclude, 200).filter(id => !include.includes(id))
  if (include.length) out.include = include
  if (exclude.length) out.exclude = exclude
  if (!Object.keys(out).length) return null
  if (raw.unit === 'lb') out.unit = 'lb'
  const rev = num(raw.rev, 1, 1e6); if (rev) out.rev = Math.round(rev)
  return out
}
/** Numbers written in the other unit are read in the member's one; nothing stored changes. */
export function inventoryIn(inv, unit) {
  if (!inv || (inv.unit || 'kg') === (unit === 'lb' ? 'lb' : 'kg')) return inv
  const k = unit === 'lb' ? 2.20462 : 1 / 2.20462, c = v => Math.round(v * k * 10) / 10, map = (o, f) => o && Object.fromEntries(Object.entries(o).map(f))
  return { ...inv, unit: unit === 'lb' ? 'lb' : 'kg', items: map(inv.items, ([id, i]) => [id, { ...i, ...(i.loads ? { loads: i.loads.map(c) } : {}), ...Object.fromEntries(['min', 'max', 'step'].filter(f => i[f] != null).map(f => [f, c(i[f])])) }]),
    bars: map(inv.bars, ([id, w]) => [id, c(w)]), plates: map(inv.plates, ([w, q]) => [c(Number(w)), q]), inc: map(inv.inc, ([id, w]) => [id, c(w)]) }
}
/** The categories a list of chosen items implies, in the canonical order. This is what old clients read. */
export function categoriesOf(itemIds, inv) {
  const cats = new Set()
  for (const id of itemIds) for (const c of ITEM_BY_ID[id]?.cats || ITEM_BY_ID[inv?.items?.[id]?.as]?.cats || []) if (CATEGORY.has(c)) cats.add(c)
  return EQUIPMENT.map(e => e.id).filter(id => cats.has(id))
}
/** "This is everything there is in this section": only the person who fills it in can say so. Until then, what is not listed is not confirmed, not missing. */
export const sectionKnown = (inv, section) => !!inv?.known?.includes(section)

/* ------------------------------------------------------------------ what an exercise needs */
const BENCH = ['flat_bench', 'adjustable_bench']
function machineOf(p, name) {
  if (/\bbelt\b/.test(name)) return ['m_belt_squat']
  if (/\bhack\b/.test(name)) return ['m_hack_squat']
  if (/glute[- ]ham/.test(name)) return ['ghd']
  if (/reverse hyper/.test(name)) return ['m_reverse_hyper']
  if (/rowing machine|with rowing/.test(name)) return ['rower']
  if (/power sled/.test(name)) return ['power_sled']
  if (/treadmill/.test(name)) return ['treadmill']
  if (/stepper/.test(name)) return ['stepmill']
  if (p === 'leg-press' || /leg press|sled .*calf|calf press/.test(name)) return ['m_leg_press']
  if (p === 'knee-flex') return /seated/.test(name) ? ['m_seated_leg_curl'] : /lying|kneeling|standing/.test(name) ? ['m_lying_leg_curl'] : ['m_seated_leg_curl', 'm_lying_leg_curl']
  if (p === 'h-press') return /incline/.test(name) ? ['m_incline_press'] : ['m_chest_press']
  if (p === 'v-pull' || p === 'dip') return /assisted/.test(name) ? ['m_assisted_pullup'] : p === 'dip' ? ['m_dip'] : ['m_lat_pulldown']
  if (p === 'h-row') return /t[- ]bar/.test(name) ? ['m_tbar_row'] : ['m_row']
  return { 'knee-ext': ['m_leg_extension'], abduction: ['m_abductor'], adduction: ['m_adductor'], bridge: ['m_hip_thrust'], 'hip-ext': ['m_glute'], calf: ['m_calf'], squat: ['m_squat', 'm_hack_squat'], 'v-press': ['m_shoulder_press'],
    fly: ['m_pec_fly'], 'rear-delt': ['m_reverse_fly'], 'lat-raise': ['m_lateral_raise'], pullover: ['m_pullover'], shrug: ['m_shrug'], curl: ['m_biceps'], 'tri-ext': ['m_triceps'], 'core-flex': ['m_abs'],
    'anti-rot': ['m_rotary'], 'back-ext': ['m_back_extension'] }[p] || null
}
function benchOf(p, name, implement) {
  const floor = /\bfloor\b|stability ball|exercise ball|bosu/.test(name)
  if (/preacher/.test(name)) return ['preacher_bench']
  if (floor) return null
  if (/decline/.test(name)) return ['decline_bench', 'adjustable_bench']
  if (/incline/.test(name)) return ['adjustable_bench']
  if (/\bbench\b/.test(name)) return /step/.test(name) ? [...BENCH, 'box'] : BENCH
  if (implement === 'cable') return null
  if (p === 'h-press' && !/push[- ]?up|standing/.test(name)) return BENCH
  if ((p === 'fly' || p === 'pullover') && !/standing/.test(name)) return BENCH
  if (p === 'tri-ext' && /lying|skull/.test(name)) return BENCH
  if (p === 'bridge' && /thrust/.test(name)) return BENCH
  if (/\bseated\b|chest support/.test(name)) return BENCH
  if (p === 'step-up') return ['box', ...BENCH]
  if (p === 'lunge' && /bulgarian|elevated|single leg split/.test(name)) return [...BENCH, 'box']
  return null
}
/**
 * What an exercise needs, as a list of requirements that ALL have to be met; each one is a list of items any of which will do ("flat OR adjustable bench").
 * The first one is the implement itself. [] = nothing can be said (a member's own exercise): its availability is unconfirmed, never missing.
 * `f` is { equipment, pattern } (lib/library facets in the app; classify + equipmentIdOf on the server); `ex` the record.
 */
const needsCache = new WeakMap()   // lists ask for thousands in a row; the facets object is one per exercise (and a new one when the library changes)
export function needsOf(ex, f) {
  if (!f || typeof f !== 'object' || !ex) return []
  let n = needsCache.get(f)
  if (!n) needsCache.set(f, n = needsFor(ex, f))
  return n
}
function needsFor(ex, f) {
  const eq = f?.equipment, p = f?.pattern, name = String(ex?.n || '').toLowerCase()
  if (!ex || !eq || eq === 'custom') return []
  if ([...MACHINE_CATS, 'sled'].includes(eq)) { const one = machineOf(p, name); return one ? [one] : [[eq]] }
  const needs = [[eq]]
  if (eq === 'roller' && ex.eq === 'wheel roller') return [['ab_wheel']]
  const bench = benchOf(p, name, eq)
  if (bench) needs.push(bench)
  if ((eq === 'barbell' && ((p === 'h-press' && !/floor/.test(name)) || p === 'squat')) || /rack pull/.test(name)) needs.push(['rack'])
  if (['bodyweight', 'weighted', 'band', 'assisted'].includes(eq)) {
    if (p === 'v-pull' || /\bhanging\b/.test(name)) needs.push(['pullup_bar'])
    else if (/captains? chair/.test(name) || (p === 'dip' && !bench && !/floor|chair/.test(name))) needs.push(['dip_station'])
    else if (/glute[- ]ham/.test(name)) needs.push(['ghd'])
    else if (/inverted row/.test(name)) needs.push(['rack', 'smith', 'suspension', 'pullup_bar'])
    else if (p === 'back-ext' && /hyperextension/.test(name)) needs.push(['roman_chair'])
    else if (/box jump|on box|jump box/.test(name)) needs.push(['box'])
  }
  return needs
}

/* ------------------------------------------------------------------ does the place have it? */
const WORST = { ok: 0, unconfirmed: 1, out: 2, missing: 3 }
function itemState(id, categories, inv, exId) {
  const rows = Object.entries(inv?.items || {}).filter(([k, i]) => k === id || i.as === id || (exId && i.ex?.includes(exId)))
  const item = ITEM_BY_ID[id]
  // A category item is there when the place lists its category; its row in the inventory only adds state and loads.
  const there = rows.filter(([k]) => !ITEM_BY_ID[k]?.category || categories.includes(k))
  if (there.length) {
    const st = there.map(([, i]) => i.status || 'ok')
    return st.includes('ok') ? 'ok' : st.some(s => s === 'out' || s === 'maint') ? 'out' : 'missing'
  }
  if (item?.category) return !categories.includes(id) ? 'missing' : MACHINE_CATS.includes(id) || id === 'sled' ? 'unconfirmed' : 'ok'
  if (sectionKnown(inv, item?.section)) return 'missing'
  return !item?.cats.length || item.cats.some(c => categories.includes(c)) ? 'unconfirmed' : 'missing'
}
/**
 * The one answer every screen uses. state: ok · partial (the main equipment is there, something that goes with it is not) · unconfirmed · out · missing.
 * `items` are the things behind the answer (the first option of each unmet requirement); `outEq` = the gym's "temporarily unavailable" categories.
 */
export function compatibilityOf(ex, f, categories, inv, outEq = null) {
  if (!ex) return { state: 'missing', items: [] }
  if (inv?.exclude?.includes(ex.id)) return { state: 'missing', items: [], excluded: true }
  if (outEq?.(ex.eq)) return { state: 'out', items: f?.equipment && ITEM_BY_ID[f.equipment] ? [f.equipment] : [] }
  if (inv?.include?.includes(ex.id)) return { state: 'ok', items: [] }
  const needs = needsOf(ex, f)
  if (!needs.length) return { state: 'unconfirmed', items: [] }
  const rows = needs.map(any => { const s = any.map(id => itemState(id, categories, inv, ex.id)); return { id: any[0], s: s.reduce((a, b) => (WORST[b] < WORST[a] ? b : a)) } })
  const worst = rows.reduce((a, b) => (WORST[b.s] > WORST[a] ? b.s : a), 'ok')
  const state = worst === 'missing' && WORST[rows[0].s] < 2 ? 'partial' : worst
  return { state, items: rows.filter(r => r.s === worst && worst !== 'ok').map(r => r.id) }
}
export const COMPAT_LABELS = { ok: 'Compatible with this place', partial: 'Partly compatible', unconfirmed: 'Availability not confirmed', out: 'Temporarily out of service', missing: 'Equipment not available' }
/** Can it be trained here as far as anyone knows? Unconfirmed counts as yes: not knowing is not the same as not having. */
export const isUsable = state => state === 'ok' || state === 'unconfirmed'

/* ------------------------------------------------------------------ which loads exist */
/** The inventory row that sets an exercise's loads (the specific machine before its category), or null. */
export function loadItemOf(ex, f, categories, inv) {
  if (!inv?.items || !ex) return null
  const usable = i => i && (i.loads || i.max != null || i.step != null)
  const byEx = Object.values(inv.items).find(i => i.ex?.includes(ex.id) && usable(i)); if (byEx) return byEx
  for (const id of [...(needsOf(ex, f)[0] || []), f?.equipment]) {
    const named = Object.values(inv.items).find(i => i.as === id && usable(i))
    if (usable(inv.items[id])) return inv.items[id]
    if (named) return named
  }
  return null
}
const sumsCache = new Map()
/** Every load a bar can hold with these plates (total quantities; only pairs count, both sides are loaded the same). */
export function barLoads(bar, plates) {
  const key = bar + '|' + JSON.stringify(plates)
  if (sumsCache.has(key)) return sumsCache.get(key)
  let side = new Set([0])
  for (const [w, q] of Object.entries(plates || {})) {
    const pairs = Math.min(12, Math.floor(q / 2)), next = new Set(side)
    for (let n = 1; n <= pairs; n++) for (const s of side) { const v = Math.round((s + n * Number(w)) * 100) / 100; if (v <= 500) next.add(v) }
    side = next
  }
  const out = [...side].sort((a, b) => a - b).map(s => Math.round((bar + 2 * s) * 100) / 100)
  if (sumsCache.size > 60) sumsCache.clear()
  sumsCache.set(key, out)
  return out
}
/** The plates for one side: the heaviest reachable load that does not pass the target, with the fewest plates. */
export function plateStackFor(perSide, plates) {
  let best = new Map([[0, []]])
  for (const w of Object.keys(plates || {}).map(Number).sort((a, b) => b - a)) {
    const pairs = Math.min(12, Math.floor(plates[w] / 2)), next = new Map(best)
    for (const [s, st] of best) for (let n = 1; n <= pairs; n++) {
      const v = Math.round((s + n * w) * 100) / 100
      if (v > perSide + 0.001) break
      if (!next.has(v) || next.get(v).length > st.length + n) next.set(v, [...st, ...Array(n).fill(w)])
    }
    best = next
  }
  return best.get(Math.max(...best.keys()))
}
/** One step from `cur` inside a list of loads: the next one that exists, or `cur` itself at either end. */
export function stepInList(loads, cur, dir) {
  const c = cur || 0
  const next = dir > 0 ? loads.find(w => w > c + 1e-9) : loads.filter(w => w < c - 1e-9).at(-1)
  return next ?? c
}
/** One step within a range (a machine's pin): never below min nor above max. */
export function stepInRange({ min = 0, max = Infinity, step = 5 }, cur, dir) {
  const c = cur || 0, r = v => Math.round(v * 100) / 100
  if (dir > 0) return c >= max ? c : c < min ? min : r(Math.min(max, c + step))
  return c <= min ? c : c > max ? max : r(Math.max(min, c - step))
}
