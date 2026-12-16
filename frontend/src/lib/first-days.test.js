import { afterEach, describe, expect, it } from 'vitest'
import { firstDays } from './first-days.js'
import { setAdminFeatures } from './features.js'

const ana = { id: 'a', created: '2026-12-01T18:30:00Z' }
const st = (over = {}) => ({ workouts: [], routines: [], programs: [], bodyweight: [], effort: 'rir', ...over })
const w = (d, set = {}) => ({ id: d, d, entries: [{ id: '0025', sets: [{ w: 20, r: 10, done: true, ...set }] }] })
afterEach(() => setAdminFeatures(null))

describe('first 30 days', () => {
  it('starts with the plan and ticks each step from what the member has done', () => {
    const f = firstDays(st(), ana, '2026-12-01')
    expect(f).toMatchObject({ day: 1, week: 1, doneCount: 0, finished: false, next: { id: 'plan' } })
    expect(firstDays(st({ routines: [{ id: 'r' }] }), ana, '2026-12-02').next.id).toBe('first')
    const after = firstDays(st({ routines: [{ id: 'r' }], workouts: [w('2026-12-02')], bodyweight: [{ d: '2026-12-02', w: 70 }] }), ana, '2026-12-03')
    expect(after.next.id).toBe('three'); expect(after.doneCount).toBe(3)
  })
  it('is only for new members: not for staff, not for old accounts, not for guests, not when put away', () => {
    expect(firstDays(st(), { ...ana, trainer: true }, '2026-12-02')).toBeNull()
    expect(firstDays(st(), { ...ana, admin: true }, '2026-12-02')).toBeNull()
    expect(firstDays(st(), { id: 'a', created: '2026-01-01T10:00:00Z' }, '2026-12-02')).toBeNull()
    expect(firstDays(st(), null, '2026-12-02')).toBeNull(); expect(firstDays(st(), { id: 'a' }, '2026-12-02')).toBeNull()
    expect(firstDays(st({ firstDays: { hidden: true } }), ana, '2026-12-02')).toBeNull()
    expect(firstDays(st({ workouts: Array.from({ length: 8 }, (_, i) => w('2026-10-0' + (i + 1))) }), ana, '2026-12-02')).toBeNull()
  })
  it('ends on day 30; a finished one can still be celebrated for a week', () => {
    expect(firstDays(st(), ana, '2026-12-30').day).toBe(30)
    expect(firstDays(st(), ana, '2026-12-31')).toBeNull()
    const all = st({ routines: [{ id: 'r' }], bodyweight: [{ d: '2026-12-02', w: 70 }, { d: '2026-12-12', w: 69 }], workouts: ['02', '04', '08', '10', '14', '16', '20', '22'].map(d => w('2026-12-' + d, { rir: 2 })) })
    expect(firstDays(all, ana, '2027-01-03')).toMatchObject({ finished: true, next: null, day: 30 })
    expect(firstDays(all, ana, '2027-01-10')).toBeNull()
  })
  it('does not ask for what the gym or the member has switched off', () => {
    const ids = s => firstDays(s, ana, '2026-12-02').steps.map(x => x.id)
    expect(ids(st({ effort: 'none' }))).not.toContain('effort')
    setAdminFeatures({ bodyweight: false })
    expect(ids(st())).not.toContain('weight'); expect(ids(st())).not.toContain('again')
  })
})
