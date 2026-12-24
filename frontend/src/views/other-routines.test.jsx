import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import es from '../locales/es.js'

/* "Other routines" (Train → Start scheduled workout): the ⋯ menu that archives or deletes a routine, over the real store. */
vi.mock('../lib/api.js', () => ({ api: vi.fn(() => Promise.reject(new Error('offline'))), IS_APPLE: false, IS_ANDROID: true, BIO: '', VAULT: '', webauthnOK: () => false, passkeyRegister: vi.fn(), passkeyLogin: vi.fn(), passkeyRecover: vi.fn() }))
vi.mock('../lib/sound.js', () => ({ beep: vi.fn(), vibrate: vi.fn() }))

const clone = x => JSON.parse(JSON.stringify(x))
const routine = (id, name) => ({ id, name, ex: [{ id: '0025', sets: 3, reps: 8, mode: 'reps', weight: 60 }] })
// 2026-09-09 is a Wednesday: Push today, Legs on Friday, the other two only sit in the list.
const BASE = {
  routines: [routine('push', 'Push'), routine('legs', 'Legs'), routine('old', 'Old one'), routine('staff', 'Staff one')], week: { 3: 'push', 5: 'legs' },
  routineVersions: { staff: [{ id: 'staff', name: 'Staff one', ex: [], versionedAt: 1 }] },
  workouts: [{ id: 'w1', d: '2026-09-02', start: 1, end: 2, routineId: 'old', name: 'Old one', entries: [{ id: '0025', target: {}, sets: [{ w: 80, r: 5, done: true }] }] }],
}
let memory, store, ui, A, Workout, Plan
async function boot() {
  vi.resetModules()
  vi.stubGlobal('localStorage', { getItem: k => memory.get(k) ?? null, setItem: (k, v) => memory.set(k, String(v)), removeItem: k => memory.delete(k), get length() { return memory.size }, key: i => [...memory.keys()][i] ?? null })
  vi.stubGlobal('navigator', {})
  vi.stubGlobal('document', { addEventListener: vi.fn(), removeEventListener: vi.fn(), body: { classList: { toggle: vi.fn(), remove: vi.fn() } } })
  vi.stubGlobal('window', { addEventListener: vi.fn(), removeEventListener: vi.fn(), matchMedia: () => ({ matches: false }) })
  ;({ useStore: store } = await import('../store/useStore.js')); ;({ useUI: ui } = await import('../store/useUI.js'))
  ;(await import('../components/ui.jsx')).bindUI(ui)
}
async function seed(over = {}) {
  memory = new Map(); await boot()
  const { DEF } = await import('../store/useStore.js')
  memory.set('gym_state_v1', JSON.stringify(Object.assign(clone(DEF), { onboarded: true, defaultLibraryTab: 'routines' }, clone(BASE), over)))
  memory.set('gym_user', JSON.stringify({ id: 'u1', name: 'Ana', created: '2026-01-10T00:00:00Z' }))
  await boot()
  A = await import('../components/RoutineActions.jsx')
  Workout = (await import('./Workout.jsx')).default; Plan = (await import('./Plan.jsx')).default
}
const S = () => store.getState().S
// zustand renders its initial state on the server: that is the state at boot, so a changed state is read after a reboot.
const page = async name => { const now = S(); await seed(now); const View = name === 'Plan' ? Plan : Workout; return renderToStaticMarkup(<MemoryRouter><View /></MemoryRouter>) }
const top = () => { const list = ui.getState().sheets, s = list.at(-1); return s.render(() => ui.getState().closeSheet(s.id)) }
const names = html => [...html.matchAll(/<span class="tt">([^<]+)</g)].map(m => m[1])
const buttons = el => { const out = [], walk = x => { if (Array.isArray(x)) x.forEach(walk); else if (x?.props) { if (x.type === 'button' || x.props.onClick) out.push(x); walk(x.props.children) } }; walk(el); return out }
const textOf = x => (Array.isArray(x) ? x.map(textOf).join('') : typeof x === 'string' ? x : x?.props ? textOf(x.props.children) : '')
const press = (el, text) => { const b = buttons(el).find(x => textOf(x).includes(text)); expect(b, text).toBeTruthy(); b.props.onClick() }
const menu = id => { A.routineActionsSheet(id); const el = top(); return A.RoutineActionsView({ ...el.props, S: S() }) }

beforeEach(async () => { vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] }); vi.setSystemTime(new Date('2026-09-09T12:00:00')); await seed() })
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

describe('Other routines', () => {
  it('every row has its ⋯ button, named after the routine', async () => {
    const html = await page('Workout')
    expect(names(html)).toEqual(['Legs', 'Old one', 'Staff one'])
    for (const n of ['Legs', 'Old one', 'Staff one']) expect(html).toContain(`aria-label="Routine actions: ${n}"`)
    expect(html).not.toContain('Archived routines')
  })
  it('archiving takes it off this list and the Library, and both offer it back', async () => {
    press(menu('old'), 'Archive')
    expect(S().routines.map(r => r.id)).toContain('old')
    let html = await page('Workout')
    expect(names(html)).toEqual(['Legs', 'Staff one'])
    expect(html).toContain('Archived routines (1)')
    html = await page('Plan')
    expect(html).toContain('Archived routines'); expect(html).toContain('Recover')
    expect(html).not.toMatch(/v3-card-open"[^>]*aria-label="Old one"/)
    press(menu('old'), 'Recover')
    html = await page('Workout')
    expect(names(html)).toEqual(['Legs', 'Old one', 'Staff one'])
  })
  it('with everything archived the Library does not pretend there are no routines', async () => {
    await seed({ routines: [routine('old', 'Old one')], week: {}, archivedRoutines: { old: 1 } })
    const html = await page('Plan')
    expect(html).toContain('Archived routines'); expect(html).not.toContain('No routines yet.')
  })
  it('a routine of the current plan cannot be archived, and the menu says why', () => {
    const el = menu('legs')
    const b = buttons(el).find(x => textOf(x).includes('Archive'))
    expect(b.props.disabled).toBe(true)
    expect(textOf(el)).toContain('part of your current plan')
  })
  it('deleting asks first, says what goes and what stays, and only then deletes', () => {
    const history = clone(S().workouts)
    press(menu('old'), 'Delete')
    expect(S().routines.map(r => r.id)).toContain('old')
    const ask = top().props
    expect(ask.danger).toBe(true)
    expect(ask.title).toContain('Old one')
    expect(ask.message).toContain('Your finished workouts, records and stats are kept')
    ask.onConfirm()
    expect(S().routines.map(r => r.id)).not.toContain('old')
    expect(S().workouts).toEqual(history)
  })
  it('the confirmation warns about the plan and about a routine from the trainer', () => {
    press(menu('legs'), 'Delete')
    expect(top().props.message).toContain('your week')
    ui.setState({ sheets: [] })
    press(menu('staff'), 'Delete')
    expect(top().props.message).toContain('Your trainer')
  })
  it('a workout started meanwhile from that routine stops both', () => {
    press(menu('old'), 'Delete')
    const ask = top().props
    store.getState().update(s => { s.active = { id: 'x', routineId: 'old', entries: [], start: 1 } }, false)
    ask.onConfirm()
    expect(S().routines.map(r => r.id)).toContain('old')
    expect(ui.getState().toastMsg).toContain('workout in progress')
  })
  it('the deletion travels as an explicit delete, so no other device brings it back', () => {
    press(menu('old'), 'Delete'); top().props.onConfirm()
    const op = [...memory.entries()].filter(([k]) => k.includes(':op')).map(([, v]) => JSON.parse(v)).at(-1)
    expect(op.deletes.routines).toEqual(['old'])
  })
  it('everything it says exists in Spanish', () => {
    for (const k of A.TEXTS) expect(es[k], k).toBeTruthy()
  })
})
