import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'

/* Training places V2 through the real store and the real start of a workout: what is asked, what the session gets, and what stays as it was. */
vi.mock('../lib/api.js', () => ({ api: vi.fn(() => Promise.reject(new Error('offline'))), IS_APPLE: false, IS_ANDROID: true, BIO: '', VAULT: '', webauthnOK: () => false, passkeyRegister: vi.fn(), passkeyLogin: vi.fn(), passkeyRecover: vi.fn() }))
vi.mock('../lib/sound.js', () => ({ beep: vi.fn(), vibrate: vi.fn() }))
vi.mock('../components/WorkoutGuide.jsx', () => ({ openWorkoutGuide: vi.fn() }))

const clone = x => JSON.parse(JSON.stringify(x))
const DB = '0289'
const routine = { id: 'r1', name: 'Pecho', ex: [{ id: '0025', sets: 3, reps: 8, mode: 'reps', weight: 80, rest: 120 }, { id: DB, sets: 3, reps: 10, mode: 'reps', weight: 15 }] }
const home = { activeId: 'home', overrides: { home: ['bodyweight', 'dumbbell'] }, details: { home: { items: { dumbbell: { loads: [5, 10, 15, 20] }, flat_bench: {} } } } }
let memory, store, ui, sheets, P
async function boot() {
  vi.resetModules()
  vi.stubGlobal('localStorage', { getItem: k => memory.get(k) ?? null, setItem: (k, v) => memory.set(k, String(v)), removeItem: k => memory.delete(k), get length() { return memory.size }, key: i => [...memory.keys()][i] ?? null })
  vi.stubGlobal('document', { addEventListener: vi.fn(), removeEventListener: vi.fn(), body: { classList: { toggle: vi.fn(), remove: vi.fn() } } })
  vi.stubGlobal('window', { addEventListener: vi.fn(), removeEventListener: vi.fn(), matchMedia: () => ({ matches: false }) })
  ;({ useStore: store } = await import('../store/useStore.js')); ;({ useUI: ui } = await import('../store/useUI.js'))
  ;(await import('../components/ui.jsx')).bindUI(ui)
  sheets = await import('../sheets.jsx'); P = await import('../components/PlaceAdapt.jsx')
}
async function fresh(over = {}) {
  memory = new Map(); await boot()
  const { DEF } = await import('../store/useStore.js')
  const today = (await import('../lib/format.js')).todayISO()
  memory.set('gym_state_v1', JSON.stringify(Object.assign(clone(DEF), { routines: [clone(routine)], bodyweight: [{ d: today, w: 78 }], workouts: [{ id: 'old', d: '2026-01-02', start: 1, end: 2, entries: [] }], gymProfiles: clone(home) }, over)))
  await boot()
}
const S = () => store.getState().S
// The element a sheet renders, so its own callbacks can be used without a DOM library.
const top = () => { const list = ui.getState().sheets, s = list[list.length - 1]; return s ? s.render(() => ui.setState({ sheets: ui.getState().sheets.filter(x => x !== s) })) : null }
beforeEach(() => fresh())
afterEach(() => { vi.unstubAllGlobals() })

describe('before starting', () => {
  it('all fits: the session starts with no extra step, pinned to its place', async () => {
    await fresh({ routines: [{ ...clone(routine), ex: [clone(routine.ex[1])] }] })
    sheets.startFlow('r1')
    expect(S().active.entries.map(e => e.id)).toEqual([DB]); expect(S().active.gym).toMatchObject({ id: 'home', type: 'home' })
  })
  it('something does not fit: it asks, with the counts, and nothing starts until there is an answer', () => {
    sheets.startFlow('r1')
    expect(S().active).toBeFalsy()
    const el = top(); expect(el.type).toBe(P.AdaptSheet)
    const html = renderToStaticMarkup(el)
    for (const text of ['Shall we adapt your workout?', 'Adapt today', 'Review the swaps', 'Keep the original workout', 'Change place']) expect(html).toContain(text)
  })
  it('adapting changes this session only: the routine, the week and the history are the same objects as before', async () => {
    const before = clone({ r: S().routines, w: S().week, h: S().workouts })
    sheets.startFlow('r1')
    const { suggestSwaps, adaptRoutine } = await import('../lib/routine-adapt.js')
    const rows = suggestSwaps(S(), S().routines[0].ex), out = adaptRoutine(S().routines[0], { [rows[0].index]: rows[0].to })
    top().props.onGo({ sessionRoutine: out.routine, subs: out.subs, all: true })
    expect(S().active.entries).toHaveLength(2); expect(S().active.entries[0]).toMatchObject({ id: rows[0].to, sub: { from: '0025', why: 'place' } })
    expect(S().active.routineId).toBe('r1'); expect({ r: S().routines, w: S().week, h: S().workouts }).toEqual(before)
  })
  it('keeping the original starts every exercise as written', () => {
    sheets.startFlow('r1'); top().props.onGo({ all: true })
    expect(S().active.entries.map(e => e.id)).toEqual(['0025', DB]); expect(S().active.entries[0].sub).toBeUndefined()
  })
  it('a Premium day is never offered to be changed: only to go on or to change place', () => {
    P.placeGate(routine, vi.fn(), { fixed: true })
    const html = renderToStaticMarkup(top())
    expect(html).toContain('This place does not have everything'); expect(html).not.toContain('Review the swaps'); expect(html).toContain('Keep the original workout')
  })
  it('"ask me where" opens the place picker first; off (the default) it never appears', async () => {
    await fresh({ gymProfiles: { ...clone(home), ask: true } })
    sheets.startFlow('r1')
    expect(top().type).toBe(P.WhereSheet); expect(S().active).toBeFalsy()
    store.getState().update(s => { s.gymProfiles = { ...s.gymProfiles, temp: { id: '2j', scope: 'workout' } } })
    ui.setState({ sheets: [] }); P.placeGate(S().routines[0], place => sheets.startFlow('r1', place), { asked: true })
    expect(S().active.gym).toMatchObject({ id: '2j', temp: true }); expect(S().gymProfiles.temp).toBeUndefined(); expect(S().gymProfiles.activeId).toBe('home')
  })
  it('a freestyle workout has nothing to adapt', () => { sheets.startFlow(null); expect(S().active.gym.id).toBe('home') })
})

describe('after closing the app', () => {
  it('the session comes back at the place where it started, with its stand-ins', async () => {
    sheets.startFlow('r1'); top().props.onGo({ all: true, sessionRoutine: { ...routine, ex: [{ ...routine.ex[1] }] }, subs: { [DB]: { from: '0025', why: 'place' } } })
    store.getState().update(s => { s.gymProfiles = { ...s.gymProfiles, activeId: 'hotel' } })
    await boot()
    const { activeGymProfile } = await import('../lib/gym-profile-model.js')
    expect(activeGymProfile(S()).id).toBe('home'); expect(S().active.entries[0].sub.from).toBe('0025')
  })
  it('material marked in a place is already stored: there is no step to forget', async () => {
    const { savePlaceInventory, gymProfilesOf, inventoryOf } = await import('../lib/gym-profile-model.js')
    store.getState().update(s => { savePlaceInventory(s, 'hotel', { availableEquipment: ['dumbbell'], inventory: { items: { dumbbell: { loads: [2, 4] } } } }) })
    await boot()
    expect(inventoryOf(S(), gymProfilesOf(S()).find(p => p.id === 'hotel')).items.dumbbell.loads).toEqual([2, 4])
  })
})

describe('screens', () => {
  const html = async over => { await fresh(over); const { GymProfileSheet } = await import('../components/GymProfile.jsx'); return renderToStaticMarkup(<GymProfileSheet editable close={() => {}} />) }
  it('cards show the usual place and how much there is; every switch says whether it is on', async () => {
    const out = await html({ gymProfiles: { ...clone(home), habitualId: 'home' } })
    expect(out).toContain('Usual place'); expect(out).toContain('2 types of equipment')
    expect((out.match(/class="gym-profile-card selected"/g) || []).length).toBe(1)
    for (const b of out.match(/<button[^>]*class="chip[^>]*>/g)) expect(b).toMatch(/aria-pressed=/)
  })
  it('during a workout, scopes and deleting are not offered: only moving this workout', async () => {
    const out = await html({ active: { id: 'l', d: '2026-12-16', start: 1, name: 'x', cur: 0, entries: [], gym: { id: 'home', name: 'Home gym', type: 'home' } } })
    expect(out).toContain('You have a workout in progress'); expect(out).not.toContain('For how long'); expect(out).not.toContain('Delete place')
  })
  it('members see what is out of service at the centre, and cannot edit it', async () => {
    await fresh({ gymProfiles: { activeId: '2j' } })
    const { setCachedOfficialGymEquipment, setCachedOfficialGymInventory } = await import('../lib/gym-profiles.js')
    setCachedOfficialGymEquipment(['selectorized']); setCachedOfficialGymInventory({ items: { m_leg_press: { status: 'out' } } })
    const { GymProfileSheet } = await import('../components/GymProfile.jsx'), out = renderToStaticMarkup(<GymProfileSheet editable close={() => {}} />)
    expect(out).toContain('Temporarily out of service'); expect(out).not.toContain('Edit official equipment')
  })
  it('history can be read by place, and old workouts say the place was not recorded', async () => {
    await fresh({ workouts: [{ id: 'a', d: '2026-01-02', start: 1, end: 2, vol: 0, entries: [] }, { id: 'b', d: '2026-01-03', start: 1, end: 2, vol: 0, entries: [], gym: { id: 'home', name: 'Home gym', type: 'home' } }] })
    const { default: History } = await import('./History.jsx'), { MemoryRouter } = await import('react-router-dom')
    const all = renderToStaticMarkup(<MemoryRouter><History /></MemoryRouter>), one = renderToStaticMarkup(<MemoryRouter initialEntries={[{ pathname: '/', state: { place: 'home' } }]}><History /></MemoryRouter>)
    expect(all).toContain('Place not recorded'); expect(one).toContain('Last time here'); expect((one.match(/class="item"/g) || []).length).toBe(1)
  })
})

describe('who has never touched places, and other ways to start', () => {
  const load = async inv => { const m = await import('../lib/gym-profile-model.js'); m.setOfficialGymInventory(inv); return m }
  it('a first workout leaves no trace of a choice, so the AI keeps treating them as before', async () => {
    await fresh({ gymProfiles: undefined })
    sheets.startFlow('r1')
    const { hasPlaceChoice } = await load(null)
    expect(S().active.gym.id).toBe('2j'); expect(hasPlaceChoice(S())).toBe(false)
  })
  it('at 2J with nothing filled in, nothing is asked: what is not in its list is skipped as always', async () => {
    const band = { id: '0976', sets: 3, reps: 12, mode: 'reps' }
    await fresh({ gymProfiles: undefined, routines: [{ ...clone(routine), ex: [...clone(routine.ex), band] }] })
    const { checkRoutine } = await import('../lib/routine-adapt.js')
    expect(checkRoutine(S(), S().routines[0].ex).problems).toHaveLength(1)      // the case is real: a band is not in the bundled list
    sheets.startFlow('r1')
    expect(ui.getState().sheets.filter(s => s.render)).toHaveLength(0); expect(S().active.entries.length).toBeGreaterThanOrEqual(2)
  })
  it('a past workout keeps every exercise and weight as written, whatever 2J can load', async () => {
    await fresh()
    await load({ bars: { olympic: 20 }, plates: { 20: 2 }, items: { barbell: {} } })
    sheets.beginPastWorkout('r1', '2026-12-01', '18:00', 45)
    expect(S().active.entries.map(e => e.id)).toEqual(['0025', DB])
    expect(S().active.entries[0].sets.filter(x => x.type !== 'warmup').map(x => x.w)).toEqual([80, 80, 80])
  })
  it('Premium: keeping the original keeps the blocks this place cannot do', async () => {
    await fresh({ gymProfiles: { activeId: '2j' } }); (await import('../lib/exercises.js')).setUnavailableEquipment(['barbell'])
    const { premiumEntries } = await import('../lib/premium-session.js')
    const plan = { title: 'x', blocks: [{ kind: 'cfg', exercise: '0025', cfg: { id: '0025', sets: 3, reps: 8, mode: 'reps' } }] }
    expect(premiumEntries(S(), plan)).toHaveLength(0); expect(premiumEntries(S(), plan, { all: true }).map(e => e.id)).toEqual(['0025'])
  })
  it('a machine being named is never stored without a name, and typing one is not trimmed on screen', async () => {
    const { named } = await import('../components/PlaceInventory.jsx')
    const v = { availableEquipment: [], inventory: { items: { 'x-1': { name: ' ', max: 80 }, m_leg_press: {} } } }
    expect(named(v).inventory.items['x-1']).toMatchObject({ max: 80 }); expect(named(v).inventory.items['x-1'].name.trim()).not.toBe('')
    const typing = { availableEquipment: [], inventory: { items: { 'x-1': { name: 'Prensa ' } } } }; expect(named(typing)).toBe(typing)
  })
})

describe('closing a sheet from outside', () => {
  it('Back and Escape respect a sheet with unsaved changes; the others close as always', () => {
    const guard = { current: () => false }, { openSheet, dismissSheet } = ui.getState(), ids = () => ui.getState().sheets.map(s => s.id)
    const plain = openSheet(() => null), dirty = openSheet(() => null, { kind: 'full', guard })
    expect(dismissSheet(dirty.id)).toBe(false); expect(ids()).toEqual([plain.id, dirty.id])
    guard.current = () => true
    expect(dismissSheet(dirty.id)).toBe(true); expect(dismissSheet(plain.id)).toBe(true); expect(ids()).toEqual([])
    const locked = openSheet(() => null, { locked: true }); expect(dismissSheet(locked.id)).toBe(false)
  })
})
describe('moving the workout under way', () => {
  it('offers stand-ins for what is not started, changes the session and leaves the routine alone', async () => {
    await fresh({ gymProfiles: { ...clone(home), activeId: '2j' } })
    sheets.startFlow('r1')
    const M = await import('../lib/gym-profile-model.js'), before = clone(S().routines)
    store.getState().update(s => { M.moveSession(s, 'home') })
    P.adaptLiveSession()
    const el = top(); expect(el.type).toBe(P.AdaptSheet)
    expect(renderToStaticMarkup(el)).not.toContain('Change place')
    const { suggestSwaps } = await import('../lib/routine-adapt.js'), [row] = suggestSwaps(S(), el.props.routine.ex, el.props.only)
    expect(row.index).toBe(0); el.props.onGo({ 0: row.to })
    expect(S().active.entries[0]).toMatchObject({ id: row.to, sub: { from: '0025', why: 'place' } }); expect(S().routines).toEqual(before)
  })
})
