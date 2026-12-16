import { describe, expect, it } from 'vitest'
import { firstMonth, monthRecords, monthSummary, monthToShow, shiftMonth } from './month-summary.js'
import { buildStory } from './story.js'

const BENCH = '0025', CURL = '0294'
const w = (id, d, sets, ex = BENCH, extra = {}) => ({ id, d, start: 1, end: 1 + 3600e3, entries: [{ id: ex, sets: sets.map(([kg, r, more]) => ({ w: kg, r, done: true, ...more })) }], ...extra })
const S = (workouts, over = {}) => ({ unit: 'kg', workouts, bodyweight: [], customEx: [], badges: {}, routines: [], programs: [], ...over })

describe('monthly summary', () => {
  it('records are what beats everything before the month, never a first time, a warm-up or a set that was not done', () => {
    const st = S([w('a', '2026-10-20', [[60, 8]]), w('b', '2026-11-03', [[65, 5], [90, 5, { type: 'warmup' }], [100, 1, { done: false }]]), w('c', '2026-11-20', [[70, 4]]), w('d', '2026-11-21', [[20, 10]], CURL)])
    expect(monthRecords(st, '2026-11')).toEqual([{ id: BENCH, w: 70, r: 4, d: '2026-11-20', prev: 60 }])
    expect(monthRecords(st, '2026-10')).toEqual([])
  })
  it('a session left out of the progression gives no record', () => {
    expect(monthRecords(S([w('a', '2026-10-20', [[60, 8]]), w('b', '2026-11-03', [[80, 5]], BENCH, { excludeFromProgression: true })]), '2026-11')).toEqual([])
  })
  it('counts sessions, weeks and weight of that month only, and knows whether it is over', () => {
    const st = S([w('z', '2026-10-31', [[60, 8]]), w('a', '2026-11-01', [[60, 8]]), w('b', '2026-11-03', [[60, 8]]), w('c', '2026-11-03', [[60, 8]]), w('e', '2026-12-01', [[60, 8]])],
      { bodyweight: [{ d: '2026-11-02', w: 80 }, { d: '2026-11-28', w: 78.5 }, { d: '2026-12-02', w: 70 }] })
    expect(monthSummary(st, '2026-11', '2026-12-16')).toMatchObject({ closed: true, workouts: 3, prevWorkouts: 1, days: 2, weeksTrained: 2, weeks: 6, weight: { delta: -1.5 }, empty: false, to: '2026-11-30' })
    expect(monthSummary(st, '2026-12', '2026-12-16')).toMatchObject({ closed: false, workouts: 1, to: '2026-12-16', weeks: 3, weeksTrained: 1 })
    expect(monthSummary(st, '2026-09', '2026-12-16').empty).toBe(true)
  })
  it('Home offers the month that has just closed for one week, once', () => {
    const st = S([w('a', '2026-11-10', [[60, 8]])])
    expect(monthToShow(st, '2026-12-01')).toBe('2026-11'); expect(monthToShow(st, '2026-12-07')).toBe('2026-11')
    expect(monthToShow(st, '2026-12-08')).toBeNull()
    expect(monthToShow({ ...st, monthSeen: '2026-11' }, '2026-12-01')).toBeNull()
    expect(monthToShow(S([]), '2026-12-01')).toBeNull(); expect(monthToShow(null, '2026-12-01')).toBeNull()
  })
  it('the year turns with the months', () => {
    expect(shiftMonth('2026-01', -1)).toBe('2025-12'); expect(shiftMonth('2026-12', 1)).toBe('2027-01')
    expect(firstMonth(S([w('b', '2026-11-10', []), w('a', '2026-03-10', [])]))).toBe('2026-03')
  })
  it('the card to share tells that month, with its records and weeks, and the weight only if asked', () => {
    const st = S([w('a', '2026-10-20', [[60, 8]]), w('b', '2026-11-03', [[70, 5]]), w('c', '2026-11-12', [[70, 5]])], { bodyweight: [{ d: '2026-11-02', w: 80 }, { d: '2026-11-28', w: 78 }] })
    const story = buildStory(st, 'month', { month: '2026-11' })
    expect(story).toMatchObject({ range: { from: '2026-11-01' }, hero: { value: 2 }, body: null, canIncludeBody: true, records: [{ id: BENCH, w: 70 }] })
    expect(story.stats.find(x => x.key === 'weeks').v).toBe('2/6'); expect(story.stats.find(x => x.key === 'prs').v).toBe(1)
    expect(buildStory(st, 'month', { month: '2026-11', includeBody: true }).body).toMatchObject({ delta: -2 })
  })
})
