import { describe, expect, it } from 'vitest'
import { weekProgress } from './history.js'
import { trainingIndicator } from './indicators.js'

// Week of Monday 2026-12-14, planned on Monday, Wednesday and Friday.
const S = over => ({ routines: [{ id: 'a', ex: [] }, { id: 'b', ex: [] }], programs: [], week: { 1: 'a', 3: 'b', 5: 'a' }, dayPlan: {}, workouts: [], ...over })
const w = d => ({ id: d + Math.random(), d })
const at = '2026-12-16'

describe('weekly figure of Home', () => {
  it('two sessions on one day cover one day of the plan', () => {
    const s = S({ workouts: [w('2026-12-14'), w('2026-12-14')] })
    expect(weekProgress(s, at)).toEqual({ done: 1, sessions: 2, planned: 3 })
    expect(trainingIndicator(s, at)).toMatchObject({ done: 1, planned: 3, text: '1/3' })
  })
  it('counts the week as the calendar shows it: a day off, an extra day, a moved day', () => {
    expect(weekProgress(S({ dayPlan: { '2026-12-18': 'rest' } }), at).planned).toBe(2)
    expect(weekProgress(S({ dayPlan: { '2026-12-19': 'b' } }), at).planned).toBe(4)
    expect(weekProgress(S({ dayPlan: { '2026-12-18': 'rest', '2026-12-19': 'a' } }), at).planned).toBe(3)
  })
  it('ignores other weeks, from Monday to Sunday', () => {
    const s = S({ workouts: [w('2026-12-13'), w('2026-12-14'), w('2026-12-20'), w('2026-12-21')], dayPlan: { '2026-12-21': 'rest' } })
    for (const iso of ['2026-12-14', '2026-12-20']) expect(weekProgress(s, iso)).toEqual({ done: 2, sessions: 2, planned: 3 })
  })
})
