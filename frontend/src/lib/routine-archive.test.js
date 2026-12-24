import { describe, expect, it } from 'vitest'
import { archiveBlock, archiveRoutine, archivedRoutines, deleteRoutine, isArchived, restoreRoutine, visibleRoutines } from './routine-archive.js'
import { pushSnapshot, revertLast } from './coach.js'

const TODAY = '2026-09-09'
const r = id => ({ id, name: id.toUpperCase(), ex: [{ id: '0025', sets: 3 }] })
const state = (over = {}) => ({ routines: [r('a'), r('b'), r('c')], week: {}, dayPlan: {}, programs: [], activeProgramId: null, active: null, ...over })
const ids = list => list.map(x => x.id)

describe('archiving a routine', () => {
  it('leaves the list, loses nothing and comes back as it was', () => {
    const S = state(), before = structuredClone(S.routines)
    expect(archiveRoutine(S, 'a', TODAY)).toBe(true)
    expect(ids(visibleRoutines(S, TODAY))).toEqual(['b', 'c'])
    expect(ids(archivedRoutines(S, TODAY))).toEqual(['a'])
    expect(S.routines).toEqual(before)
    restoreRoutine(S, 'a')
    expect(ids(visibleRoutines(S, TODAY))).toEqual(['a', 'b', 'c'])
    expect(archivedRoutines(S, TODAY)).toEqual([])
  })
  it('works on an account that never archived anything, and forgets routines that no longer exist', () => {
    expect(archivedRoutines(state(), TODAY)).toEqual([])
    const S = state({ archivedRoutines: { gone: 1 } })
    archiveRoutine(S, 'a', TODAY)
    expect(Object.keys(S.archivedRoutines)).toEqual(['a'])
    expect(archiveRoutine(S, 'nope', TODAY)).toBe(false)
  })
  it('the trainer saving the routine again (a new object under the same id) does not bring it back', () => {
    const S = state()
    archiveRoutine(S, 'a', TODAY)
    S.routines[0] = { id: 'a', name: 'Edited by staff', ex: [] }
    expect(isArchived(S, 'a', TODAY)).toBe(true)
  })
  it.each([
    ['the week', { week: { 1: 'a' } }],
    ['the active program', { activeProgramId: 'p', programs: [{ id: 'p', routineIds: ['a'], week: {} }] }],
    ['the week of the active program', { activeProgramId: 'p', programs: [{ id: 'p', routineIds: [], week: { 2: 'a' } }] }],
    ['a coming day', { dayPlan: { '2026-09-12': 'a' } }],
    ['today', { dayPlan: { [TODAY]: 'a' } }],
  ])('a routine in use cannot be archived: %s', (_, over) => {
    const S = state(over)
    expect(archiveBlock(S, 'a', TODAY)).toBe('plan')
    expect(archiveRoutine(S, 'a', TODAY)).toBe(false)
    expect(isArchived(S, 'a', TODAY)).toBe(false)
  })
  it('the workout in progress blocks it too', () => {
    const S = state({ active: { id: 'x', routineId: 'a' } })
    expect(archiveBlock(S, 'a', TODAY)).toBe('active')
    expect(archiveRoutine(S, 'a', TODAY)).toBe(false)
  })
  it('another program, a past day or a flat week that an active program replaces do not block it', () => {
    const S = state({ activeProgramId: 'p', programs: [{ id: 'p', routineIds: ['b'], week: { 1: 'b' } }, { id: 'old', routineIds: ['a'], week: { 1: 'a' } }], week: { 3: 'a' }, dayPlan: { '2026-09-01': 'a' } })
    const programs = structuredClone(S.programs)
    expect(archiveRoutine(S, 'a', TODAY)).toBe(true)
    expect(S.programs).toEqual(programs)
  })
  it('an archived routine that is planned again is shown again', () => {
    const S = state()
    archiveRoutine(S, 'a', TODAY)
    S.week[4] = 'a'
    expect(ids(visibleRoutines(S, TODAY))).toContain('a')
  })
})

describe('deleting a routine', () => {
  const full = () => state({
    archivedRoutines: { a: 1 }, week: { 1: 'a', 2: 'b' }, activeProgramId: 'p',
    dayPlan: { '2026-09-10': 'a', '2026-09-11': 'moved:2026-09-12:a', '2026-09-12': 'a', '2026-09-13': 'b', '2026-09-14': 'rest' },
    programs: [{ id: 'p', routineIds: ['a'], week: { 1: 'a' } }, { id: 'q', routineIds: ['a', 'b'], week: { 1: 'a', 2: 'b' } }],
    workouts: [{ id: 'w', d: '2026-09-02', routineId: 'a', name: 'A', entries: [{ id: '0025', sets: [{ w: 80, r: 5, done: true }] }] }], exWeights: { '0025': { w: 80 } },
  })
  it('leaves the plan everywhere and never touches the history', () => {
    const S = full(), kept = structuredClone({ w: S.workouts, x: S.exWeights })
    expect(deleteRoutine(S, 'a')).toBe(true)
    expect(ids(S.routines)).toEqual(['b', 'c'])
    expect(S.week).toEqual({ 2: 'b' })
    expect(S.dayPlan).toEqual({ '2026-09-13': 'b', '2026-09-14': 'rest' })
    expect(S.programs.map(p => [p.routineIds, p.week])).toEqual([[[], {}], [['b'], { 2: 'b' }]])
    expect(S.activeProgramId).toBe(null)
    expect(S.archivedRoutines).toEqual({})
    expect({ w: S.workouts, x: S.exWeights }).toEqual(kept)
  })
  it('the routine of the workout in progress stays', () => {
    const S = state({ active: { id: 'x', routineId: 'a' } })
    expect(deleteRoutine(S, 'a')).toBe(false)
    expect(S.routines).toHaveLength(3)
  })
  it('undoing the last Coach changes does not bring it back (the server refuses a deleted id)', () => {
    const S = full()
    pushSnapshot(S, 'x', 'x')
    deleteRoutine(S, 'a')
    revertLast(S)
    expect(ids(S.routines)).toEqual(['b', 'c'])
    expect(JSON.stringify([S.week, S.programs])).not.toContain('"a"')
  })
})
