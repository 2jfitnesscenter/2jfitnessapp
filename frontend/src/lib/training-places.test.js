import { beforeEach, describe, expect, it } from 'vitest'
import * as M from './gym-profile-model.js'
import { cleanInventory, compatibilityOf, needsOf, barLoads, plateStackFor } from './gym-inventory.js'
import { exerciseAtPlace, placeNow, setCachedOfficialGymEquipment, setCachedOfficialGymInventory, unavailableAtGym, skippedHere } from './gym-profiles.js'
import { EXDB, EXIDX, setUnavailableEquipment } from './exercises.js'
import { fitEntry, fitLoad, heldBack, loadGap, placeLoads, stepWeight } from './equipment.js'
import { adaptLive, adaptRoutine, checkRoutine, keepOriginal, keepsOriginal, liveRoutine, markSubs, placeAlternatives, refitSession, suggestSwaps, swapInSession, swapLive } from './routine-adapt.js'
import { buildRoutineEntries, buildFreeEntry } from './progression.js'
import { buildFinishedWorkout } from './workout-activity.js'
import { withoutPlaceLimited } from './workout-policy.js'
import { swapEntryExercise } from './history.js'
import { placesInHistory, placeOfWorkout, placeTotals, subOfEntry, workoutsAt } from './place-history.js'
import { facets } from './library/index.js'
import { classify } from './protocol/index.js'

/* Training places V2. The numbers in the names are the mandatory cases of the request. */
const find = (re, eq) => EXDB.find(e => re.test(e.n) && (!eq || e.eq === eq) && !facets(e)?.deprecated)
const BENCH = EXIDX['0025'], LEG_EXT = EXIDX['0585'], DB_BENCH = EXIDX['0289']   // barbell bench press · lever leg extension · dumbbell bench press
const clone = x => JSON.parse(JSON.stringify(x))
const blank = (extra = {}) => ({ unit: 'kg', routines: [], workouts: [], customEx: [], exWeights: {}, program: [], week: {}, ...extra })
/** Home with dumbbells 5-10-15-20 and a bench; hotel with 2…12; a gym of the member's own with machines. */
function member() {
  const S = blank()
  M.savePlaceInventory(S, 'home', { availableEquipment: ['bodyweight', 'dumbbell'], inventory: { items: { dumbbell: { loads: [5, 10, 15, 20] }, flat_bench: {} } } })
  M.savePlaceInventory(S, 'hotel', { availableEquipment: ['bodyweight', 'dumbbell'], inventory: { items: { dumbbell: { loads: [2, 4, 6, 8, 10, 12] } } } })
  M.saveGymProfile(S, { id: 'gym-a', name: 'Gimnasio Norte', type: 'other', availableEquipment: ['bodyweight'] })
  M.savePlaceInventory(S, 'gym-a', { availableEquipment: ['bodyweight', 'selectorized', 'barbell'], inventory: { known: ['machine'], items: { m_leg_extension: { min: 5, max: 80, step: 5 }, m_chest_press: { status: 'out' } } } })
  return S
}
const at = (S, id) => { const c = clone(S); M.selectGymProfile(c, id); return c }
const mem = new Map()
beforeEach(() => {
  mem.clear()
  globalThis.localStorage = { getItem: k => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k) }
  setCachedOfficialGym({ availableEquipment: M.DEFAULT_2J_EQUIPMENT }); setUnavailableEquipment([])
})

it('the exercises these tests are written about are the ones they name', () => {
  expect(BENCH.n).toMatch(/barbell bench press/i); expect(DB_BENCH.n).toMatch(/dumbbell bench press/i); expect(LEG_EXT.n).toMatch(/leg extension/i)
})

const setCachedOfficialGym = ({ availableEquipment, inventory = null }) => { setCachedOfficialGymEquipment(availableEquipment); setCachedOfficialGymInventory(inventory) }
describe('places and what each one has', () => {
  it('1–3 · 2J uses the centre’s inventory; home and hotel use only their own', () => {
    const S = member()
    expect(placeNow(at(S, '2j')).profile.availableEquipment).toEqual(M.DEFAULT_2J_EQUIPMENT)
    expect(exerciseAtPlace(at(S, '2j'), BENCH).state).not.toBe('missing')
    expect(exerciseAtPlace(at(S, 'home'), BENCH).state).toBe('missing')
    expect(exerciseAtPlace(at(S, 'home'), DB_BENCH).state).toBe('ok')
    expect(placeNow(at(S, 'hotel')).inv.items.dumbbell.loads.at(-1)).toBe(12)
    // the hotel has dumbbells but nobody has said whether there is a bench: not confirmed, never missing
    expect(exerciseAtPlace(at(S, 'hotel'), DB_BENCH).state).toBe('unconfirmed')
  })
  it('4–7 · several own gyms, no duplicated names, rename/duplicate/delete, and switching loses nothing', () => {
    const S = member()
    M.saveGymProfile(S, { id: 'gym-b', name: 'Box', type: 'custom', availableEquipment: ['kettlebell'] })
    expect(M.placeNameTaken(S, ' box ')).toBe(true)
    expect(M.renamePlace(S, 'gym-b', 'Gimnasio Norte')).toBe(false)
    expect(M.renamePlace(S, 'gym-b', 'Box Centro')).toBe(true)
    expect(M.duplicatePlace(S, 'gym-a', 'gym-c', 'Gimnasio Sur')).toBe(true)
    const byId = id => M.gymProfilesOf(S).find(p => p.id === id)
    expect(M.inventoryOf(S, byId('gym-c')).items).toEqual(M.inventoryOf(S, byId('gym-a')).items)
    const before = clone(S.gymProfiles.details)
    for (const id of ['2j', 'hotel', 'gym-b', 'home', 'gym-a']) M.selectGymProfile(S, id)
    expect(S.gymProfiles.details).toEqual(before)
    M.choosePlace(S, 'gym-c', 'habitual')
    expect(M.deletePlace(S, 'gym-c')).toBe(true)
    expect(S.gymProfiles.activeId).toBe('2j'); expect(S.gymProfiles.habitualId).toBeUndefined(); expect(S.gymProfiles.details['gym-c']).toBeUndefined()
    expect(M.deletePlace(S, 'home')).toBe(false)
  })
  it('the limit of 12 own places holds for adding and duplicating', () => {
    const S = blank()
    for (let i = 0; i < 15; i++) M.saveGymProfile(S, { id: 'gym-' + i, name: 'G' + i, type: 'custom', availableEquipment: [] })
    expect(M.gymProfilesOf(S).filter(M.isPersonalPlace)).toHaveLength(12)
    expect(M.canAddPlace(S)).toBe(false); expect(M.duplicatePlace(S, 'home', 'gym-x', 'Otra')).toBe(false)
  })
  it('6/22 · a place survives being stored and read on another device, and an older app that only knows categories keeps it usable', () => {
    const S = member(), other = clone(S)
    expect(M.inventoryOf(other, M.gymProfilesOf(other).find(p => p.id === 'home')).items.dumbbell.loads).toEqual([5, 10, 15, 20])
    // what an older version writes when it saves the same place: the categories only; the details it does not know ride along
    M.saveGymProfile(other, { id: 'home', availableEquipment: ['bodyweight', 'dumbbell', 'band'] })
    expect(other.gymProfiles.details.home.items.dumbbell.loads).toEqual([5, 10, 15, 20])
  })
  it('anything malformed is cleaned, never thrown', () => {
    for (const bad of [null, 5, 'x', [], { items: 3 }, { items: { dumbbell: { loads: 'a', min: -4, max: 'z', status: 'weird' }, nope: {} }, plates: { a: 1, 20: -3 }, known: 'all' }]) expect(() => cleanInventory(bad)).not.toThrow()
    const c = cleanInventory({ items: { dumbbell: { loads: [10, '5', 10, -1, 'x'] }, nope: {} } })
    expect(c.items.nope).toBeUndefined(); expect(c.items.dumbbell.loads).toEqual([5, 10])
  })
})

describe('real compatibility', () => {
  it('11–12 · a machine the place does not have, and one that is out of service, are told apart', () => {
    const S = at(member(), 'gym-a'), curl = find(/lever seated leg curl/i)
    expect(exerciseAtPlace(S, LEG_EXT).state).toBe('ok')
    expect(exerciseAtPlace(S, curl)).toMatchObject({ state: 'missing' })                       // its list of machines is complete
    expect(exerciseAtPlace(S, find(/^lever chest press/i) || find(/lever .*chest press/i)).state).toBe('out')
  })
  it('13 · an old inventory by categories: a machine in general does not confirm this machine, and is not missing either', () => {
    const S = blank({ gymProfiles: { activeId: 'gym-z', custom: [{ id: 'gym-z', name: 'Z', type: 'custom', availableEquipment: ['selectorized', 'dumbbell'] }] } })
    expect(exerciseAtPlace(S, LEG_EXT)).toEqual({ state: 'unconfirmed', items: ['m_leg_extension'] })
    expect(exerciseAtPlace(S, EXIDX['0025']).state).toBe('missing')
  })
  it('several things at once: with the bar but knowing there is no bench, it is partly compatible', () => {
    const f = facets(BENCH)
    expect(needsOf(BENCH, f).length).toBeGreaterThan(1)
    expect(compatibilityOf(BENCH, f, ['barbell'], cleanInventory({ known: ['bench'], items: { rack: {} } })).state).toBe('partial')
    expect(compatibilityOf(BENCH, f, ['barbell'], cleanInventory({ known: ['bench'], items: { rack: {}, flat_bench: {} } })).state).toBe('ok')
  })
  it('the place’s own exceptions win: never here / always possible here', () => {
    const S = member()
    M.savePlaceInventory(S, 'home', { availableEquipment: ['dumbbell'], inventory: { include: ['0025'], exclude: [DB_BENCH.id] } })
    expect(exerciseAtPlace(at(S, 'home'), BENCH).state).toBe('ok'); expect(exerciseAtPlace(at(S, 'home'), DB_BENCH)).toMatchObject({ state: 'missing', excluded: true })
  })
  it('28 · what 2J withdraws says nothing about other places', () => {
    setUnavailableEquipment(['dumbbell'])
    const S = member()
    expect(unavailableAtGym(at(S, '2j'), DB_BENCH)).toBe(true); expect(exerciseAtPlace(at(S, '2j'), DB_BENCH).state).toBe('out')
    expect(unavailableAtGym(at(S, 'home'), DB_BENCH)).toBe(false); expect(exerciseAtPlace(at(S, 'home'), DB_BENCH).state).toBe('ok')
    const routine = { id: 'r', ex: [{ id: DB_BENCH.id, sets: 3, reps: 10, mode: 'reps' }] }
    expect(buildRoutineEntries(at(S, '2j'), routine)).toHaveLength(0); expect(buildRoutineEntries(at(S, 'home'), routine)).toHaveLength(1)
    expect(skippedHere(S, 'no-such-exercise')).toBe(false)
  })
})

describe('loads of each place', () => {
  it('8 · the same + button gives 15 at home and 12 at the hotel', () => {
    const S = member()
    expect(stepWeight(at(S, 'home'), DB_BENCH, 10, 1)).toBe(15); expect(stepWeight(at(S, 'home'), DB_BENCH, 15, -1)).toBe(10)
    expect(stepWeight(at(S, 'hotel'), DB_BENCH, 10, 1)).toBe(12); expect(stepWeight(at(S, 'hotel'), DB_BENCH, 12, 1)).toBe(12)
  })
  it('a place that says nothing keeps the general settings (the 2J rack, my dumbbells)', () => {
    const S = blank({ ownedDumbbells: [8, 16], use2JRoomEquipment: true })
    expect(placeLoads(S, DB_BENCH)).toEqual(null)
    expect(stepWeight(S, DB_BENCH, 8, 1)).toBe(16)
  })
  it('9 · a machine from 5 to 80: nothing is suggested above or below, a hand-typed 90 is only warned about', () => {
    const S = at(member(), 'gym-a')
    expect(stepWeight(S, LEG_EXT, 80, 1)).toBe(80); expect(stepWeight(S, LEG_EXT, 5, -1)).toBe(5)
    expect(fitLoad(S, LEG_EXT, 92.5)).toBe(80); expect(fitLoad(S, LEG_EXT, 33)).toBe(30)
    expect(loadGap(S, LEG_EXT, 90)).toEqual({ below: 80, above: null }); expect(loadGap(S, LEG_EXT, 80)).toBeNull()
    expect(loadGap(S, LEG_EXT, 33)).toEqual({ below: 30, above: 35 })
  })
  it('a session starts on loads the place has, and says why; what is in the history is not touched', () => {
    const S = at(member(), 'hotel'); S.workouts = [{ id: 'w', d: '2026-12-01', start: 1, end: 2, entries: [{ id: DB_BENCH.id, target: { mode: 'reps', reps: 8 }, sets: [{ w: 14, r: 8, done: true }] }] }]
    const before = clone(S.workouts), [e] = buildRoutineEntries(S, { id: 'r', ex: [{ id: DB_BENCH.id, sets: 2, reps: 8, mode: 'reps', weight: 14 }] })
    expect(e.sets.filter(s => s.type !== 'warmup').every(s => s.w <= 12)).toBe(true)
    expect(e.plan.why[0]).toContain('nearest load'); expect(S.workouts).toEqual(before)
    expect(fitEntry(S, { id: DB_BENCH.id, sets: [{ w: 30, r: 5, done: true }, { w: 30, done: false }] }).sets.map(s => s.w)).toEqual([30, 12])
  })
  it('10 · the plate calculator only builds what the bar and the pairs of plates can hold', () => {
    expect(barLoads(20, { 10: 2, 5: 3 })).toEqual([20, 30, 40, 50])              // the third 5 kg plate has no pair
    expect(plateStackFor(12.5, { 10: 2, 5: 2, 1.25: 2 })).toEqual([10, 1.25])
    const S = member(); M.savePlaceInventory(S, 'gym-a', { availableEquipment: ['barbell'], inventory: { bars: { olympic: 15 }, plates: { 10: 2, 5: 2 } } })
    expect(stepWeight(at(S, 'gym-a'), BENCH, 25, 1)).toBe(35); expect(loadGap(at(S, 'gym-a'), BENCH, 40)).toEqual({ below: 35, above: 45 })
  })
  it('pounds: a place filled in kilos is read in the member’s unit', () => {
    const S = { ...member(), unit: 'lb' }
    expect(placeNow(at(S, 'home')).inv.unit).toBe('lb'); expect(placeNow(at(S, 'home')).inv.items.dumbbell.loads[1]).toBeCloseTo(22, 0)
  })
})

describe('which place counts, and for how long', () => {
  it('19 · only this workout: it counts for the next session and then the usual place is back', () => {
    const S = member(); M.choosePlace(S, '2j', 'habitual'); M.choosePlace(S, 'hotel', 'workout')
    expect(M.activeGymProfile(S).id).toBe('hotel'); expect(M.planningGymProfile(S).id).toBe('2j')
    S.active = { gym: M.pinSessionPlace(S) }
    expect(S.active.gym).toMatchObject({ id: 'hotel', temp: true }); expect(M.activeGymProfile(S).id).toBe('hotel')
    S.active = null
    expect(M.activeGymProfile(S).id).toBe('2j')
  })
  it('20 · only today: until local midnight, and a session that runs past it stays where it started', () => {
    const S = member(), evening = new Date(2026, 11, 16, 23, 50).getTime(), after = new Date(2026, 11, 17, 0, 10).getTime()
    M.choosePlace(S, 'home', 'today', evening)
    expect(M.selectedGymProfile(S, evening).id).toBe('home'); expect(M.selectedGymProfile(S, after).id).toBe('2j')
    S.active = { gym: M.pinSessionPlace(S, evening) }
    expect(M.activeGymProfile(S).id).toBe('home')
  })
  it('17–18 · a session keeps its place when the settings change or the app restarts; moving it keeps every set', () => {
    let S = at(member(), 'home'); S.active = { id: 'live', gym: M.pinSessionPlace(S), entries: [{ id: DB_BENCH.id, sets: [{ w: 15, r: 8, done: true }, { w: 15, done: false }] }] }
    M.selectGymProfile(S, 'hotel'); S = clone(S)
    expect(M.activeGymProfile(S).id).toBe('home')
    const sets = clone(S.active.entries)
    expect(M.moveSession(S, 'gym-a')).toBe(true); expect(S.active.entries).toEqual(sets); expect(S.active.gym.name).toBe('Gimnasio Norte'); expect(S.gymProfiles.activeId).toBe('hotel')
    expect(M.deletePlace(S, 'gym-a')).toBe(false)                                             // not while it is being used
  })
  it('a temporary place that no longer exists, or an unknown one, falls back to the selected place', () => {
    const S = blank({ gymProfiles: { activeId: 'home', temp: { id: 'gym-gone', scope: 'workout' } } })
    expect(M.activeGymProfile(S).id).toBe('home'); expect(M.choosePlace(S, 'nope', 'always')).toBe(false)
  })
  it('24 · Bunker always works with the centre’s inventory', () => {
    const S = at(member(), 'home'); S.active = { gym: M.pinSessionPlace(S) }
    expect(M.activeGymProfile(M.atOfficialGym(S)).id).toBe('2j'); expect(M.activeGymProfile(S).id).toBe('home')
  })
})

describe('a place with less weight does not lower the plan anywhere else', () => {
  const routine = prog => ({ id: 'r', name: 'A', prog, ex: [{ id: '0289', sets: 3, reps: 10, weight: 30 }] })
  const next = (S, id, prog) => buildRoutineEntries(at(S, id), routine(prog))[0]
  const load = e => e.sets.at(-1).w
  const train = (S, d, id, { reps = 10, prog } = {}) => {
    const e = next(S, id, prog), sets = e.sets.map(s => ({ ...s, r: reps, done: true }))
    S.workouts.push(clone(buildFinishedWorkout({ id: d, d, start: 1, routineId: 'r', name: 'A', gym: M.pinSessionPlace(at(S, id)), entries: [{ ...e, sets }] }, 2)))
  }
  for (const prog of ['linear', 'double']) it(prog + ': 30 kg at 2J, 12 at the hotel, and back at 2J the plan goes on from where it was', () => {
    const S = member()
    train(S, '2026-12-01', '2j', { prog }); train(S, '2026-12-03', '2j', { prog })
    const before = load(next(S, '2j', prog))
    expect(before).toBeGreaterThanOrEqual(30)
    for (const d of ['2026-12-05', '2026-12-07', '2026-12-09']) train(S, d, 'hotel', { prog })
    expect(S.workouts.slice(2).map(w => load(w.entries[0]))).toEqual([12, 12, 12])   // the log keeps what was lifted
    expect(load(next(S, '2j', prog))).toBe(before)
    expect(load(next(S, 'home', prog))).toBe(20)
    expect(load(next(S, 'hotel', prog))).toBe(12)
  })
  it('the sessions at that place still count there: failing at 12 is judged on 12, not on the 30 of the centre', () => {
    const S = member()
    train(S, '2026-12-01', '2j'); train(S, '2026-12-03', 'hotel')
    for (const d of ['2026-12-05', '2026-12-07', '2026-12-09', '2026-12-11']) train(S, d, 'hotel', { reps: 4 })
    expect(load(next(S, 'hotel'))).toBeLessThan(12)
  })
  it('lifting the planned load by hand counts, and workouts saved before this change are read as always', () => {
    const S = member()
    train(S, '2026-12-01', '2j'); train(S, '2026-12-03', 'hotel')
    const limited = S.workouts[1].entries[0]
    expect(limited.cap).toMatchObject({ to: 12 })
    expect(heldBack(at(S, '2j'), limited)).toBe(true)
    expect(heldBack(at(S, 'hotel'), limited)).toBe(false)
    expect(heldBack(at(S, '2j'), { ...limited, sets: [{ w: limited.cap.from, r: 8, done: true }] })).toBe(false)
    const { cap: _c, ...old } = limited
    expect(heldBack(at(S, '2j'), old)).toBe(false)
  })
  it('another exercise in the slot does not inherit the mark', () => {
    const S = at(member(), 'hotel'), e = fitEntry(S, { id: '0289', target: {}, sets: [{ w: 30, r: 10, done: false }] })
    expect(e.cap).toEqual({ from: 30, to: 12 })
    expect(swapLive(S, e, LEG_EXT.id).cap).toBeUndefined()
    expect(swapEntryExercise([e], 0, LEG_EXT.id)[0].cap).toBeUndefined()
  })
  it('staff reviews skip the limited sessions next to normal ones, and keep them when that is all there is', () => {
    const c = { from: 30, to: 12 }, x = (d, cap) => ({ d, entry: { cap, sets: [{ w: 12, r: 10, done: true }] } })
    const days = l => withoutPlaceLimited(l).map(y => y.d)
    expect(days([x('2026-12-01'), x('2026-12-05', c), x('2026-12-09')])).toEqual(['2026-12-01', '2026-12-09'])
    expect(days([x('2026-06-01'), x('2026-12-05', c)])).toEqual(['2026-06-01', '2026-12-05'])
  })
})

describe('adapting today’s workout', () => {
  const routine = () => ({ id: 'r1', name: 'Pecho', ex: [
    { id: '0025', sets: 4, reps: 8, mode: 'reps', weight: 80, inc: 2.5, rest: 120, rpe: [8, 8, 8, 9], sg: 'a', note: 'Baja lento' },
    { id: DB_BENCH.id, sets: 3, reps: 10, mode: 'reps', weight: 20 }, { id: LEG_EXT.id, sets: 3, reps: 12, mode: 'reps', weight: 50 }] })
  it('14–16 · stand-ins for this session only, the prescription kept, the load not carried over, the routine intact', () => {
    const S = at(member(), 'home'); S.routines = [routine()]
    const before = clone(S), check = checkRoutine(S, S.routines[0].ex)
    expect(check).toMatchObject({ total: 3, ok: 1, missing: 2 })
    const rows = suggestSwaps(S, S.routines[0].ex), press = rows.find(r => r.id === '0025')
    expect(press.to).toBeTruthy(); expect(facets(EXIDX[press.to]).group).toBe(facets(BENCH).group)
    const { routine: today, subs } = adaptRoutine(S.routines[0], { [press.index]: press.to })
    expect(today.ex).toHaveLength(3); expect(today.ex[0]).toMatchObject({ id: press.to, sets: 4, reps: 8, rest: 120, rpe: [8, 8, 8, 9], sg: 'a', weight: 0 }); expect(today.ex[0].inc).toBeUndefined()
    expect(subs[press.to]).toEqual({ from: '0025', why: 'place' })
    const entries = markSubs(buildRoutineEntries(S, today, { all: true }), subs)
    expect(entries[0].sub).toEqual({ from: '0025', why: 'place' }); expect(entries).toHaveLength(3)   // nothing is dropped in silence
    expect(S).toEqual(before)
  })
  it('16 · the stand-in takes its own history when there is one', () => {
    const S = at(member(), 'home'); S.workouts = [{ id: 'w', d: '2026-12-01', start: 1, end: 2, entries: [{ id: DB_BENCH.id, target: { mode: 'reps', reps: 8 }, sets: [{ w: 15, r: 10, done: true }] }] }]
    const live = { id: '0025', target: { mode: 'reps', reps: 8 }, sets: [{ w: 80, r: 8, done: true }, { w: 80, done: false }] }
    const out = swapLive(S, live, DB_BENCH.id, 'busy')
    expect(out.sets.map(s => s.w)).toEqual([80, 15]); expect(out.sub).toEqual({ from: '0025', why: 'busy' })
    expect(swapLive(S, out, '0025').sub).toBeUndefined()
    expect(swapLive(blank({ gymProfiles: S.gymProfiles }), live, DB_BENCH.id).sets[1].w).toBe(0)
  })
  it('never offers what the place lacks, what is already in the session or another kind of work', () => {
    const S = at(member(), 'home'), list = placeAlternatives(S, '0025', { inSession: [DB_BENCH.id], limit: 20 })
    expect(list.length).toBeGreaterThan(0)
    for (const { ex } of list) { expect(['ok', 'unconfirmed']).toContain(exerciseAtPlace(S, ex).state); expect(ex.id).not.toBe(DB_BENCH.id); expect(ex.bp).not.toBe('cardio') }
    expect(new Set(suggestSwaps(S, [{ id: '0025' }, { id: '0025' }]).map(r => r.to)).size).toBe(2)
  })
  it('a declared restriction is never broken by a stand-in', () => {
    const S = at(member(), 'home'), press = find(/^barbell seated overhead press/i) || find(/overhead press/i, 'barbell'), over = list => list.filter(o => classify(o.ex.id, id => EXIDX[id]).flags?.includes('overhead'))
    expect(over(placeAlternatives(S, press.id, { limit: 50 })).length).toBeGreaterThan(0)      // without the restriction there are overhead stand-ins
    S.routines = [{ id: 'r', ex: [], meta: { restrictions: ['no-overhead'] } }]
    expect(over(placeAlternatives(S, press.id, { limit: 50 }))).toEqual([])
  })
  it('nothing to decide when everything fits; "do not ask again" is per workout and place', () => {
    const S = at(member(), 'home')
    expect(checkRoutine(S, [{ id: DB_BENCH.id }]).problems).toEqual([])
    keepOriginal(S, 'r1'); expect(keepsOriginal(S, 'r1')).toBe(true); expect(keepsOriginal(at(S, 'hotel'), 'r1')).toBe(false); expect(keepsOriginal(S, 'r2')).toBe(false)
  })
  it('a freestyle exercise starts on a load of the place too', () => {
    const S = at(member(), 'hotel'); S.workouts = [{ id: 'w', d: '2026-12-01', start: 1, end: 2, entries: [{ id: DB_BENCH.id, target: { mode: 'reps', reps: 8 }, sets: [{ w: 30, r: 8, done: true }] }] }]
    expect(Math.max(...buildFreeEntry(S, { id: DB_BENCH.id, sets: 3, reps: 8, mode: 'reps' }).sets.map(s => s.w || 0))).toBeLessThanOrEqual(12)
  })
})

describe('moving a workout that is under way', () => {
  const R = { id: 'r', name: 'A', ex: [{ id: '0289', sets: 3, reps: 10, weight: 30 }, { id: '0025', sets: 3, reps: 8, weight: 60 }] }
  const start = id => { const S = at({ ...member(), routines: [R] }, id); S.active = { id: 's', d: '2026-12-10', start: 1, routineId: 'r', gym: M.pinSessionPlace(S), entries: buildRoutineEntries(S, R, { all: true }), cur: 0 }; return S }
  const w = e => e.sets.filter(s => s.type !== 'warmup').map(s => s.w)
  it('what is done stays; what is left gets the loads of the new place, down and up again', () => {
    const S = start('2j'); S.active.entries[0].sets.find(s => s.type !== 'warmup').done = true
    M.moveSession(S, 'hotel'); refitSession(S)
    expect(w(S.active.entries[0])).toEqual([30, 12, 12])
    M.moveSession(S, '2j'); refitSession(S)
    expect(w(S.active.entries[0])).toEqual([30, 30, 30])
    expect(R.ex[0].weight).toBe(30)
  })
  it('sets done at the hotel keep saying the hotel held them down', () => {
    const S = start('hotel'); S.active.entries[0].sets.forEach((s, i, all) => { if (i < all.length - 1) s.done = true })
    M.moveSession(S, '2j'); refitSession(S)
    expect(w(S.active.entries[0])).toEqual([12, 12, 30]); expect(S.active.entries[0].cap).toEqual({ from: 30, to: 12 })
  })
  it('only what is not started is offered a stand-in, and it goes back to the original in a place that has it', () => {
    const S = start('2j'); M.moveSession(S, 'home'); refitSession(S)
    let { routine, only } = liveRoutine(S.active)
    const [row] = suggestSwaps(S, routine.ex, only)
    expect(row.index).toBe(1); expect(row.to).toBeTruthy()
    adaptLive(S, { 1: row.to })
    expect(S.active.entries[1]).toMatchObject({ id: row.to, sub: { from: '0025', why: 'place' } })
    M.moveSession(S, '2j'); refitSession(S)
    expect(S.active.entries[1].id).toBe('0025'); expect(S.active.entries[1].sub).toBeUndefined(); expect(w(S.active.entries[1])).toEqual([60, 60, 60])
    S.active.entries[1].sets[0].done = true; M.moveSession(S, 'home')
    ;({ routine, only } = liveRoutine(S.active)); expect(checkRoutine(S, routine.ex, only).problems).toEqual([])
  })
})

describe('swapping an exercise that already has sets done', () => {
  const set = (w, done, r = 8) => ({ w, r, done }), live = (entries, extra = {}) => ({ cur: 0, entries, ...extra })
  const A = { id: '0025', target: { sets: 3, reps: 8 }, sets: [set(80, true), set(80, false), set(80, false)] }, B = { id: '0293', target: { sets: 2 }, sets: [set(20, false), set(20, false)] }
  it('the sets stay on the exercise they were done on; only the rest is the new one, at its own load', () => {
    const S = blank(), out = swapInSession(S, live([A, B]), 0, '0289')
    expect(out.entries.map(e => [e.id, e.target.sets, e.sets.map(s => s.w)])).toEqual([['0025', 1, [80]], ['0289', 2, [0, 0]], ['0293', 2, [20, 20]]])
    expect(out).toMatchObject({ swaps: { 1: '0025' }, cur: 1, index: 1 })
    const done = buildFinishedWorkout({ ...live(out.entries.map(e => ({ ...e, sets: e.sets.map(s => ({ ...s, done: true })) }))) }, 2)
    expect(done.entries.map(e => [e.id, e.sets.length])).toEqual([['0025', 1], ['0289', 2], ['0293', 2]])
  })
  it('changing back right away joins them again, and later positions follow', () => {
    const S = blank(), one = swapInSession(S, live([A, B], { swaps: { 1: 'x' } }), 0, '0289')
    expect(one.swaps).toEqual({ 1: '0025', 2: 'x' })
    const back = swapInSession(S, live(one.entries, one), one.index, '0025')
    expect(back.entries.map(e => [e.id, e.sets.map(s => s.w)])).toEqual([['0025', [80, 80, 80]], ['0293', [20, 20]]])
    expect(back.entries[0].target.sets).toBe(3); expect(back.entries[0].kept).toBeUndefined(); expect(back).toMatchObject({ swaps: { 1: 'x' }, cur: 0 })
  })
  it('a superset stays a pair; a guided block and an exercise with nothing done keep their line', () => {
    const S = blank(), sg = x => ({ ...x, sg: 'g' })
    const out = swapInSession(S, live([sg(B), sg(A)]), 1, '0289').entries
    expect(out.map(e => [e.id, e.sg])).toEqual([['0025', undefined], ['0293', 'g'], ['0289', 'g']])
    expect(swapInSession(S, live([{ ...A, target: { ...A.target, blk: 'k' } }], { guidedBlocks: [{ iid: 'k' }] }), 0, '0289').entries).toHaveLength(1)
    expect(swapInSession(S, live([B]), 0, '0289').entries).toHaveLength(1)
  })
})

describe('a trainer building for a member', () => {
  it('checks the member’s place and gets no private name', () => {
    const S = at(member(), 'gym-a')
    M.savePlaceInventory(S, 'gym-a', { availableEquipment: ['bodyweight', 'machine'], inventory: { items: { 'x-1': { name: 'La de Marta', as: 'm_leg_extension', max: 60 } } } })
    const place = M.placeForStaff(S)
    expect(JSON.stringify(place)).not.toMatch(/Marta|Norte|gym-a/)
    const trainer = { ...blank(), gymProfiles: { activeId: 'home' }, active: { gym: { id: 'hotel' } } }, ctx = M.stateAtPlace(trainer, clone(place))
    expect(exerciseAtPlace(ctx, LEG_EXT).state).toBe('ok'); expect(exerciseAtPlace(ctx, DB_BENCH).state).toBe('missing')
    expect(placeNow(M.stateAtPlace(trainer, M.placeForStaff({}))).profile.id).toBe('2j')
  })
})

describe('history by place', () => {
  const w = (id, gym) => ({ id, d: '2026-12-0' + id, start: 0, end: 3600000, vol: 100, entries: [{ id: '0025', sets: [{ done: true }, { done: true, type: 'warmup' }] }], ...(gym ? { gym } : {}) })
  it('26 · old workouts are "not recorded", never given to 2J, and nothing rewrites them', () => {
    const S = member(); S.workouts = [w(1), w(2, { id: 'gym-a', name: 'Gimnasio Norte', type: 'other' }), w(3, { id: '2j', name: '2J Fitness Center', type: 'official' })]
    const before = clone(S.workouts)
    expect(placeOfWorkout(S.workouts[0])).toMatch(/not recorded|sin registrar/i)
    expect(placesInHistory(S).map(p => [p.key, p.count])).toEqual([['gym-a', 1], ['2j', 1], ['none', 1]])
    M.deletePlace(S, 'gym-a')
    expect(S.workouts).toEqual(before); expect(placesInHistory(S)[0].name).toBe('Gimnasio Norte')
    expect(placeTotals(workoutsAt(S.workouts, 'gym-a'))).toMatchObject({ count: 1, ms: 3600000, vol: 100, sets: 1, last: '2026-12-02' })
  })
  it('a finished workout carries the place and what was replaced, not the inventory', () => {
    const out = buildFinishedWorkout({ id: 'live', d: '2026-12-16', start: 1, name: 'Pecho', gym: { id: 'home', name: 'Home gym', type: 'home', rev: 2 }, entries: [{ id: DB_BENCH.id, sub: { from: '0025', why: 'place' }, target: { mode: 'reps', reps: 8 }, sets: [{ w: 15, r: 8, done: true }] }] }, 2000)
    const done = out.workout || out
    expect(done.gym).toEqual({ id: 'home', name: 'Home gym', type: 'home', rev: 2 }); expect(done.entries[0].sub).toEqual({ from: '0025', why: 'place' })
    expect(subOfEntry(done.entries[0]).from).toBe('0025'); expect(subOfEntry({})).toBeNull()
  })
})

describe('what leaves the phone', () => {
  it('25 · the AI gets material, loads and outages of the planning place, never a name', () => {
    const S = at(member(), 'gym-a')
    M.savePlaceInventory(S, 'gym-a', { availableEquipment: ['selectorized'], inventory: { items: { m_leg_extension: { min: 5, max: 80, step: 5 }, m_chest_press: { status: 'out' }, 'x-1': { name: 'La prensa de Pepe', as: 'm_leg_press' } } } })
    M.choosePlace(S, 'home', 'today')
    const c = M.gymEquipmentContext(S), text = JSON.stringify(c)
    expect(c.type).toBe('other'); expect(text).not.toMatch(/Gimnasio Norte|Pepe/)
    expect(c.inventory.outOfService.length).toBe(1); expect(Object.values(c.inventory.loads)[0]).toEqual({ min: 5, max: 80, step: 5 })
  })
  it('21 · the centre’s inventory is kept for offline starts, apart from the member’s own data', () => {
    setCachedOfficialGym({ availableEquipment: ['barbell'], inventory: { items: { m_leg_press: { status: 'maint' } } } })
    expect(JSON.parse(mem.get('gym_official_inventory_v1')).items.m_leg_press.status).toBe('maint')
    expect(M.officialGymEquipment()).toEqual(['barbell'])
    const S = member(), mine = clone(S.gymProfiles)
    setCachedOfficialGym({ availableEquipment: ['dumbbell'] }); expect(S.gymProfiles).toEqual(mine); expect(M.officialGymInventory()).toBeNull()
  })
})
