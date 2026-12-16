import { describe, it, expect } from 'vitest'
import { nextPrescription, buildRoutineEntries } from './progression.js'

const session = (d, w) => ({ id: d, d, entries: [{ id: '0025', target: { sets: 3, reps: 8 }, sets: [1, 2, 3].map(() => ({ w, r: 8, done: true })) }] })
const cfg = { id: '0025', sets: 3, reps: 8, weight: 50 }
const S = over => ({ unit: 'kg', routines: [], workouts: [session('2026-12-10', 60)], warmupEnabled: false, coachRaise: { '0025': { w: 70, from: 60, d: '2026-12-12' } }, ...over })

describe('the weight the trainer raised (one-minute review)', () => {
  it('is where the next session starts, and says who decided it', () => {
    const p = nextPrescription(S(), cfg, { ex: [cfg] })
    expect(p.weight).toBe(70)
    expect(p.why[0]).toBe('Your trainer has raised this weight to {0} {1}.')
    const [entry] = buildRoutineEntries(S(), { ex: [cfg] })
    expect(entry.sets.map(s => [s.w, s.r])).toEqual([[70, 8], [70, 8], [70, 8]])
  })
  it('is spent once the exercise has been trained after it', () => {
    const p = nextPrescription(S({ workouts: [session('2026-12-10', 60), session('2026-12-14', 65)] }), cfg, { ex: [cfg] })
    expect(p.auto).not.toBe('coach')
  })
  it('does not touch a percentage prescription or other exercises', () => {
    expect(nextPrescription(S(), { ...cfg, prog: 'pct1rm', pct: 70 }, { ex: [] }).auto).not.toBe('coach')
    expect(nextPrescription(S(), { ...cfg, id: '0043' }, { ex: [] }).auto).not.toBe('coach')
  })
})
