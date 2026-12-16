import { describe, it, expect } from 'vitest'
import { newRoutine, newRoutineNotice } from './new-routine.js'
import { renewRows, queueUrl, readQueue } from './renew-queue.js'

const AT = Date.parse('2026-12-16T12:00:00Z')
const cfg = (id, over) => ({ id, sets: 3, reps: 8, ...over })
const state = over => ({
  routines: [{ id: 'r1', name: 'A', ex: [cfg('press'), cfg('curl', { sets: 4, reps: 5 }), cfg('row2'), cfg('dip'), cfg('new')] }],
  routineVersions: { r1: [{ id: 'r1', versionedAt: 5, ex: [] }, { id: 'r1', versionedAt: AT, ex: [cfg('press'), cfg('curl'), cfg('row'), cfg('dip'), cfg('old')], cycle: {
    from: '2026-11-11', to: '2026-12-16', sessions: 10, starts: { press: { w: 62.5, from: 60 }, curl: { w: 17.5, from: 20 } }, swaps: [{ from: 'row', to: 'row2' }],
    results: { press: { status: 'up', first: { w: 50, r: 8 }, last: { w: 60, r: 8 } }, curl: { status: 'stalled', first: { w: 20, r: 8 }, last: { w: 20, r: 8 } }, row: { status: 'stalled', first: null, last: null } } } }] }, ...over })

describe('the member’s new routine', () => {
  it('tells every change apart, with the reason', () => {
    const n = newRoutine(state()), r = n.routines[0]
    expect(r.lines.map(l => [l.id, l.kind])).toEqual([['press', 'raise'], ['curl', 'ease'], ['row2', 'swap'], ['dip', 'same'], ['new', 'added']])
    expect(r.lines[0]).toMatchObject({ from: 60, to: 62.5 }); expect(r.lines[1].stuck).toBe(true); expect(r.lines[2]).toMatchObject({ old: 'row', stuck: true })
    expect(r.gone).toEqual(['old'])
    expect(n.gains).toEqual([{ id: 'press', from: { w: 50, r: 8 }, to: { w: 60, r: 8 }, pct: 20 }])
  })
  it('is announced until it is opened, for three weeks at most', () => {
    expect(newRoutineNotice(state(), AT + 1000)).toBeTruthy()
    expect(newRoutineNotice(state({ newRoutineSeen: AT }), AT + 1000)).toBeNull()
    expect(newRoutineNotice(state(), AT + 22 * 86400000)).toBeNull()
  })
  it('a routine put back or never renewed has nothing to announce', () => {
    const S = state(); S.routineVersions.r1.push({ id: 'r1', versionedAt: AT + 5, ex: [] })
    expect(newRoutine(S)).toBeNull(); expect(newRoutine({ routines: [{ id: 'r1', ex: [] }] })).toBeNull(); expect(newRoutine(null)).toBeNull()
  })
  it('versions saved before this release have no starts or swaps', () => {
    const S = state(); const c = S.routineVersions.r1[1].cycle; delete c.starts; delete c.swaps
    expect(newRoutine(S).routines[0].lines.map(l => l.kind)).toEqual(['same', 'scheme', 'added', 'same', 'added'])
  })
})

describe('renewing several in a row', () => {
  it('whoever asked goes first, then the most overdue; nobody else is in it', () => {
    const d = { attention: [{ id: 'a', name: 'A', renew: true, reviewIn: -2 }, { id: 'b', name: 'B', renew: true, reviewIn: -9 }, { id: 'x', name: 'X', renew: false }], upcoming: [], stable: [{ id: 'c', name: 'C', renew: true, requested: '2026-12-16', reviewIn: 0 }] }
    expect(renewRows(d).map(r => r.id)).toEqual(['c', 'b', 'a']); expect(renewRows(null)).toEqual([])
  })
  it('walks the list to the end and comes back to the board', () => {
    let url = queueUrl(['a', 'b', 'c']); const seen = []
    for (let i = 0; i < 5 && url.startsWith('/trainer/'); i++) {
      const q = readQueue(new URLSearchParams(url.split('?')[1])); seen.push([url.split('/')[2], q.position, q.total]); url = queueUrl(q.rest, q.total)
    }
    expect(seen).toEqual([['a', 1, 3], ['b', 2, 3], ['c', 3, 3]]); expect(url).toBe('/center?tab=follow')
    expect(readQueue(new URLSearchParams(''))).toBeNull()
  })
  it('a very long list is done in parts', () => {
    const q = readQueue(new URLSearchParams(queueUrl(Array.from({ length: 80 }, (_, i) => 'm' + i)).split('?')[1]))
    expect([q.position, q.total, q.rest.length]).toEqual([1, 30, 29])
  })
})
