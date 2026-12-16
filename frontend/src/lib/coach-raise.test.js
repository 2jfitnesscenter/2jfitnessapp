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

describe('the weight the trainer set for a new routine', () => {
  const exact = over => S({ coachRaise: { '0025': { w: 50, from: 60, d: '2026-12-12', exact: true } }, ...over })
  const plan = { id: '0025', sets: 4, reps: 5 }
  it('can also go down, with the repetitions of the new plan', () => {
    const p = nextPrescription(exact(), plan, { ex: [plan] })
    expect([p.weight, p.reps, p.kind, p.why[0]]).toEqual([50, 5, 'deload', 'Your trainer has set this exercise at {0} {1} in the new routine.'])
    expect(buildRoutineEntries(exact(), { ex: [plan] })[0].sets.map(s => [s.w, s.r])).toEqual([[50, 5], [50, 5], [50, 5], [50, 5]])
  })
  it('is spent after the next session', () => {
    expect(nextPrescription(exact({ workouts: [session('2026-12-10', 60), session('2026-12-14', 50)] }), plan, { ex: [plan] }).auto).not.toBe('coach')
  })
  it('works when the member has automatic progression off', () => {
    expect(nextPrescription(exact(), { ...plan, prog: 'off' }, { ex: [] }).weight).toBe(50)
  })
})
