import { describe, it, expect } from 'vitest'
import {
  readSession, sessionsFor, stallCount, nextPrescription, applyPrescription, buildRoutineEntries,
  buildFreeEntry, policyFor, defaultIncrement, POLICIES_FOR, DELOAD_AFTER, targetForPrescription
} from './progression.js'
import { EXDB, setHiddenExercises } from './exercises.js'
import { pctForReps } from './onerm.js'

const LIFT = EXDB.find(e => e.bp !== 'cardio' && !['upper legs', 'lower legs', 'back', 'hips', 'glutes'].includes(e.bp)).id
const HEAVY = EXDB.find(e => e.bp === 'upper legs').id
const CARDIO = EXDB.find(e => e.bp === 'cardio').id

// Equipment that can load any 0.5 kg: every number a policy asks for is realizable, so these
// tests pin down the policies' own arithmetic. Rounding to real 2J equipment is tested apart
// ('realizable loads' below).
const FINE = { use2JRoomEquipment: false, customIncrements: { barbell: 0.5, dumbbell: 0.5, machineOther: 0.5 } }

// Build a state whose history is a list of sessions given as [weight, ...repsPerSet].
// A rep count of null means "the set was never checked off".
const hist = (id, rows, target) => ({
  unit: 'kg', ...FINE,
  workouts: rows.map((row, i) => ({
    d: '2026-01-0' + (i + 1),
    entries: [{
      id,
      target: target || { sets: 3, reps: 5, weight: row[0] },
      sets: row.slice(1).map(r => (r === null ? { w: row[0], r: 0, done: false } : { w: row[0], r, rpe: 7, done: true }))
    }]
  }))
})

describe('readSession', () => {
  const T = { sets: 3, reps: 5 }
  it('counts a session where every set made its reps as a hit', () => {
    const s = readSession({ id: LIFT, target: T, sets: [{ w: 60, r: 5, done: true }, { w: 60, r: 5, done: true }, { w: 60, r: 6, done: true }] })
    expect(s.ok).toBe(true)
    expect(s.weight).toBe(60)
    expect(s.amrap).toBe(6)
    expect(s.low).toBe(5)
  })

  it('counts short reps as a miss even when the set was checked off', () => {
    expect(readSession({ id: LIFT, target: T, sets: [{ w: 60, r: 5, done: true }, { w: 60, r: 5, done: true }, { w: 60, r: 3, done: true }] }).ok).toBe(false)
  })

  it('counts an unchecked set as a miss — it was not performed', () => {
    const s = readSession({ id: LIFT, target: T, sets: [{ w: 60, r: 5, done: true }, { w: 60, r: 5, done: true }, { w: 60, r: 0, done: false }] })
    expect(s.ok).toBe(false)
    expect(s.weight).toBe(60)       // the working weight is still known from the sets that counted
  })

  it('counts fewer sets than prescribed as a miss', () => {
    expect(readSession({ id: LIFT, target: T, sets: [{ w: 60, r: 5, done: true }, { w: 60, r: 5, done: true }] }).ok).toBe(false)
  })

  it('refuses to call a session a hit when nothing was prescribed', () => {
    expect(readSession({ id: LIFT, target: {}, sets: [{ w: 60, r: 5, done: true }] }).ok).toBe(false)
  })

  it('reads a timed session by the hold, not by reps', () => {
    const s = readSession({ id: LIFT, target: { sets: 2, sec: 45, mode: 'time' }, sets: [{ sec: 45, w: 0, done: true }, { sec: 50, w: 0, done: true }] })
    expect(s.mode).toBe('time')
    expect(s.ok).toBe(true)
    expect(s.best).toBe(50)
    expect(readSession({ id: LIFT, target: { sets: 2, sec: 45, mode: 'time' }, sets: [{ sec: 45, done: true }, { sec: 30, done: true }] }).ok).toBe(false)
  })
})

describe('stallCount', () => {
  it('counts consecutive misses back from the most recent session', () => {
    expect(stallCount([{ ok: true }, { ok: true }])).toBe(0)
    expect(stallCount([{ ok: true }, { ok: false }])).toBe(1)
    expect(stallCount([{ ok: false }, { ok: false }, { ok: false }])).toBe(3)
    expect(stallCount([{ ok: false }, { ok: true }, { ok: false }])).toBe(1)
    expect(stallCount([])).toBe(0)
  })
})

describe('policyFor', () => {
  it('keeps the app\'s long-standing behaviour as the default for reps work', () => {
    expect(policyFor({ id: LIFT }, null, 'reps')).toBe('linear')
  })
  it('leaves timed work alone but enables the cardio policy by default', () => {
    expect(policyFor({ id: LIFT, mode: 'time' }, null, 'time')).toBe('off')
    expect(policyFor({ id: CARDIO }, null, 'cardio')).toBe('cardio')
  })
  it('lets the exercise override the routine, and the routine override the default', () => {
    expect(policyFor({ id: LIFT }, { prog: 'greyskull' }, 'reps')).toBe('greyskull')
    expect(policyFor({ id: LIFT, prog: 'double' }, { prog: 'greyskull' }, 'reps')).toBe('double')
    expect(policyFor({ id: CARDIO }, { prog: 'linear' }, 'cardio')).toBe('cardio')
  })
  it('refuses a policy that makes no sense for the mode', () => {
    expect(policyFor({ id: LIFT, mode: 'time', prog: 'greyskull' }, null, 'time')).toBe('off')
    expect(policyFor({ id: CARDIO, prog: 'linear' }, null, 'cardio')).toBe('off')
    expect(POLICIES_FOR.cardio).toEqual(['off', 'cardio'])
  })
})

describe('defaultIncrement', () => {
  it('gives lower-body lifts the bigger jump', () => {
    expect(defaultIncrement(LIFT, 'kg')).toBe(2.5)
    expect(defaultIncrement(HEAVY, 'kg')).toBe(5)
  })
  it('scales to pounds', () => {
    expect(defaultIncrement(LIFT, 'lb')).toBe(5)
    expect(defaultIncrement(HEAVY, 'lb')).toBe(10)
  })
  it('falls back for an unknown exercise', () => {
    expect(defaultIncrement('nope', 'kg')).toBe(2.5)
  })
})

describe('linear progression', () => {
  const cfg = { id: LIFT, sets: 3, reps: 5, weight: 60, prog: 'linear' }

  it('says nothing useful before there is any history', () => {
    const p = nextPrescription({ unit: 'kg', workouts: [] }, cfg)
    expect(p.kind).toBe('first')
    expect(p.weight).toBeUndefined()
  })

  it('adds the increment after a clean session', () => {
    const p = nextPrescription(hist(LIFT, [[60, 5, 5, 5]]), cfg)
    expect(p.kind).toBe('up')
    expect(p.weight).toBe(62.5)
  })

  it('repeats the weight after a miss instead of advancing', () => {
    const p = nextPrescription(hist(LIFT, [[60, 5, 5, 3]]), cfg)
    expect(p.kind).toBe('hold')
    expect(p.weight).toBe(60)
  })

  it('does not advance when the last set was left unchecked', () => {
    const p = nextPrescription(hist(LIFT, [[60, 5, 5, null]]), cfg)
    expect(p.kind).toBe('hold')
    expect(p.weight).toBe(60)
  })

  it('deloads after three misses in a row, onto a loadable weight', () => {
    const p = nextPrescription(hist(LIFT, [[60, 5, 5, 3], [60, 5, 4, 4], [60, 5, 5, 4]]), cfg)
    expect(p.kind).toBe('deload')
    expect(p.weight).toBe(55)             // 60 × 0.9 = 54 → nearest loadable 2.5 step
    expect(DELOAD_AFTER.linear).toBe(3)
  })

  it('a good session in between clears the stall', () => {
    const p = nextPrescription(hist(LIFT, [[60, 5, 5, 3], [60, 5, 5, 5], [60, 5, 5, 3]]), cfg)
    expect(p.kind).toBe('hold')
  })

  it('never deloads below one increment, however light the lift already is', () => {
    const p = nextPrescription(hist(LIFT, [[2.5, 1, 1, 1], [2.5, 1, 1, 1], [2.5, 1, 1, 1]]), cfg)
    expect(p.kind).toBe('deload')
    expect(p.weight).toBe(2.5)
  })

  it('always makes a deload actually lighter, even when rounding would not', () => {
    // 20 × 0.9 = 18 → nearest 2.5 step is 17.5, fine. 5 × 0.9 = 4.5 → nearest step is 5,
    // which is no deload at all, so it has to step down instead.
    const p = nextPrescription(hist(LIFT, [[5, 1, 1, 1], [5, 1, 1, 1], [5, 1, 1, 1]]), cfg)
    expect(p.weight).toBeLessThan(5)
  })

  it('uses the heavier step for a lower-body lift', () => {
    const p = nextPrescription(hist(HEAVY, [[100, 5, 5, 5]]), { id: HEAVY, sets: 3, reps: 5, prog: 'linear' })
    expect(p.weight).toBe(105)
  })

  it('honours a per-exercise increment override', () => {
    const p = nextPrescription(hist(LIFT, [[60, 5, 5, 5]]), { ...cfg, inc: 1 })
    expect(p.weight).toBe(61)
  })

  it('works in pounds', () => {
    const S = { ...hist(LIFT, [[135, 5, 5, 5]]), unit: 'lb' }
    expect(nextPrescription(S, cfg).weight).toBe(140)
  })
})

describe('bodyweight exercises', () => {
  const cfg = { id: LIFT, sets: 3, reps: 10, weight: 0, prog: 'linear' }
  const bw = rows => hist(LIFT, rows, { sets: 3, reps: 10 })

  it('never invents a weight to deload to — there is nothing to take off a push-up', () => {
    const p = nextPrescription(bw([[0, 10, 10, 8], [0, 10, 10, 9], [0, 10, 10, 8]]), cfg)
    expect(p.kind).toBe('hold')
    expect(p.weight).toBe(0)
    expect(p.reps).toBe(10)
  })

  it('progresses in reps instead of load after a clean session', () => {
    const p = nextPrescription(bw([[0, 10, 10, 10]]), cfg)
    expect(p.kind).toBe('up')
    expect(p.weight).toBe(0)
    expect(p.reps).toBe(11)
  })

  it('applies to every policy, not just linear', () => {
    for (const prog of ['linear', 'greyskull', 'double']) {
      const p = nextPrescription(bw([[0, 10, 10, 4], [0, 10, 10, 4], [0, 10, 10, 4]]), { ...cfg, prog })
      expect(p.weight, prog).toBe(0)
      expect(p.kind, prog).toBe('hold')
    }
  })

  it('still adds load the moment the exercise is actually weighted', () => {
    const p = nextPrescription(hist(LIFT, [[10, 10, 10, 10]], { sets: 3, reps: 10 }), cfg)
    expect(p.kind).toBe('up')
    expect(p.weight).toBe(12.5)
  })
})

describe('Greyskull LP', () => {
  const cfg = { id: LIFT, sets: 3, reps: 5, weight: 60, prog: 'greyskull' }

  it('advances when the final set makes the target', () => {
    const p = nextPrescription(hist(LIFT, [[60, 5, 5, 5]]), cfg)
    expect(p.kind).toBe('up')
    expect(p.weight).toBe(62.5)
  })

  it('takes a double jump when the last set doubles the target reps', () => {
    const p = nextPrescription(hist(LIFT, [[60, 5, 5, 10]]), cfg)
    expect(p.kind).toBe('up')
    expect(p.weight).toBe(65)
    expect(p.why[0]).toContain('double')
  })

  it('resets 10 % on the very first failure, unlike plain linear', () => {
    const p = nextPrescription(hist(LIFT, [[60, 5, 5, 3]]), cfg)
    expect(p.kind).toBe('deload')
    expect(p.weight).toBe(55)
    expect(DELOAD_AFTER.greyskull).toBe(1)
  })

  it('keeps resetting from the reduced weight, not the original', () => {
    const p = nextPrescription(hist(LIFT, [[60, 5, 5, 3], [55, 5, 5, 2]]), cfg)
    expect(p.kind).toBe('deload')
    expect(p.weight).toBe(50)            // 55 × 0.9 = 49.5 → nearest loadable 2.5 step
  })
})

describe('double progression', () => {
  const cfg = { id: LIFT, sets: 3, reps: 12, repsMin: 8, weight: 40, prog: 'double' }

  it('adds weight and drops back to the bottom of the range at the top of it', () => {
    const p = nextPrescription(hist(LIFT, [[40, 12, 12, 12], [40, 12, 12, 12]], { sets: 3, reps: 12 }), cfg)
    expect(p.kind).toBe('up')
    expect(p.weight).toBe(42.5)
    expect(p.reps).toBe(8)
  })

  it('keeps the weight and asks for one more rep while inside the range', () => {
    const p = nextPrescription(hist(LIFT, [[40, 10, 9, 9]], { sets: 3, reps: 12 }), cfg)
    expect(p.kind).toBe('hold')
    expect(p.weight).toBe(40)
    expect(p.reps).toBe(10)             // worst set was 9 → aim for 10
  })

  it('never asks for more than the top of the range', () => {
    const p = nextPrescription(hist(LIFT, [[40, 12, 12, 11]], { sets: 3, reps: 12 }), cfg)
    expect(p.reps).toBeLessThanOrEqual(12)
  })

  it('deloads after a run of stalls and restarts at the bottom of the range', () => {
    const rows = [[40, 9, 9, 9], [40, 9, 9, 9], [40, 9, 9, 9]]
    const p = nextPrescription(hist(LIFT, rows, { sets: 3, reps: 12 }), cfg)
    expect(p.kind).toBe('deload')
    expect(p.reps).toBe(8)
    expect(p.weight).toBe(35)           // 40 × 0.9 = 36 → nearest loadable 2.5 step
  })
})

describe('timed progression', () => {
  const cfg = { id: LIFT, mode: 'time', sets: 2, sec: 45, prog: 'time' }
  const T = { sets: 2, sec: 45, mode: 'time' }
  const timeHist = rows => ({
    unit: 'kg',
    workouts: rows.map((row, i) => ({
      d: '2026-02-0' + (i + 1),
      entries: [{ id: LIFT, target: T, sets: row.map(sec => ({ sec, w: 0, done: true })) }]
    }))
  })

  it('adds time when every set went the full duration', () => {
    const p = nextPrescription(timeHist([[45, 45]]), cfg)
    expect(p.kind).toBe('up')
    expect(p.sec).toBe(50)
    expect(p.weight).toBeUndefined()
  })

  it('repeats the target when a hold came up short', () => {
    const p = nextPrescription(timeHist([[45, 38]]), cfg)
    expect(p.kind).toBe('hold')
    expect(p.sec).toBe(45)
  })

  it('backs the target off after a run of short sessions', () => {
    const p = nextPrescription(timeHist([[45, 30], [45, 32], [45, 31]]), cfg)
    expect(p.kind).toBe('deload')
    expect(p.sec).toBe(40)              // 45 × 0.9 = 40.5 → nearest 5 s step
  })

  it('ignores reps history when the exercise switched to time', () => {
    const S = hist(LIFT, [[60, 5, 5, 5]])
    const p = nextPrescription({ ...S, unit: 'kg' }, cfg)
    expect(p.kind).toBe('first')        // no timed session yet, so no opinion
  })
})

describe('policy "off"', () => {
  it('has no opinion at all', () => {
    const p = nextPrescription(hist(LIFT, [[60, 5, 5, 5]]), { id: LIFT, sets: 3, reps: 5, prog: 'off' })
    expect(p.kind).toBe('off')
    expect(p.weight).toBeUndefined()
  })
  it('still lets members explicitly turn cardio progression off', () => {
    expect(nextPrescription({ unit: 'kg', workouts: [] }, { id: CARDIO, sets: 1, min: 20, prog: 'off' }).kind).toBe('off')
  })
})

describe('cardio progression', () => {
  const cfg = { id: CARDIO, sets: 1, min: 20, speed: 8 }
  const state = entries => ({ unit: 'kg', workouts: entries.map((entry, i) => ({ d: `2026-01-0${i + 1}`, entries: [{ id: CARDIO, ...entry }] })) })
  const hit = (min, speed, targetMin = min, targetSpeed = speed) => ({ target: { ...cfg, min: targetMin, speed: targetSpeed }, sets: [{ min, speed, done: true }] })
  const miss = (min, speed, targetMin = 20, targetSpeed = 8) => ({ target: { ...cfg, min: targetMin, speed: targetSpeed }, sets: [{ min, speed, done: true }] })

  it('adds one minute at a time before changing speed', () => {
    const p = nextPrescription(state([hit(20, 8)]), cfg)
    expect(p).toMatchObject({ policy: 'cardio', kind: 'up', min: 21, speed: 8 })
  })

  it('increases speed only after the duration ceiling has been reached', () => {
    const p = nextPrescription(state([hit(30, 8)]), cfg)
    expect(p).toMatchObject({ kind: 'up', min: 30, speed: 8.5 })
    expect(p.why.join(' ')).toContain('keep the time')
  })

  it('holds after one miss and eases speed after two consecutive misses', () => {
    expect(nextPrescription(state([miss(18, 8)]), cfg)).toMatchObject({ kind: 'hold', min: 20, speed: 8 })
    expect(nextPrescription(state([miss(18, 8), miss(19, 8)]), cfg)).toMatchObject({ kind: 'deload', min: 19, speed: 8 })
    expect(nextPrescription(state([miss(20, 7), miss(20, 7)]), cfg)).toMatchObject({ kind: 'deload', min: 20, speed: 7.5 })
  })

  it('handles legacy cardio entries without target metadata or recorded speed', () => {
    const legacy = state([{ sets: [{ min: 20, done: true }] }])
    expect(nextPrescription(legacy, cfg)).toMatchObject({ kind: 'up', min: 21 })
    const atCeiling = state([{ target: { ...cfg, min: 30 }, sets: [{ min: 30, done: true }] }])
    expect(nextPrescription(atCeiling, cfg).kind).toBe('hold')
  })

  it('applies the target only to unfinished sets and stores the actual session target', () => {
    expect(applyPrescription([{ min: 20, speed: 8, done: false }], { kind: 'up', min: 21, speed: 8 })).toEqual([{ min: 21, speed: 8, done: false }])
    expect(targetForPrescription({ id: CARDIO, min: 20, speed: 8 }, { kind: 'up', min: 21, speed: 8 })).toMatchObject({ min: 21, speed: 8 })
  })
})

describe('pct1rm progression', () => {
  const withTest = (est1RM, extra) => ({ unit: 'kg', ...FINE, workouts: [], tests: [{ id: 't1', type: '1rm', exId: LIFT, d: '2026-01-01', w: est1RM, r: 1, est1RM }], ...extra })

  it('computes weight straight from the tested 1RM, at the default target RIR of 2', () => {
    const p = nextPrescription(withTest(100), { id: LIFT, sets: 3, reps: 5, prog: 'pct1rm' })
    expect(p.kind).toBe('hold')
    expect(p.policy).toBe('pct1rm')
    expect(p.reps).toBe(5)
    // pctForReps(5, 2) -> effective 7 reps -> 83%, snapped to the nearest 2.5kg plate step
    expect(p.weight).toBeCloseTo(Math.round(100 * pctForReps(5, 2) / 2.5) * 2.5, 5)
  })

  it('respects a custom target RIR', () => {
    const p = nextPrescription(withTest(100), { id: LIFT, sets: 3, reps: 5, prog: 'pct1rm', targetRIR: 0 })
    const expected = Math.round(100 * pctForReps(5, 0) / 2.5) * 2.5
    expect(p.weight).toBe(expected)
    expect(p.weight).toBeGreaterThan(Math.round(100 * pctForReps(5, 2) / 2.5) * 2.5)   // less RIR -> harder -> more weight
  })

  it('refuses to guess with no tested 1RM on file for that exercise', () => {
    const p = nextPrescription({ unit: 'kg', workouts: [], tests: [] }, { id: LIFT, sets: 3, reps: 5, prog: 'pct1rm' })
    expect(p.kind).toBe('off')
    expect(p.weight).toBeUndefined()
  })

  it('is unaffected by session history — a string of misses does not deload it', () => {
    const S = hist(LIFT, [[60, 4, 4, 4], [60, 3, 3, 3], [60, 4, 4, 4]])
    S.tests = [{ id: 't1', type: '1rm', exId: LIFT, d: '2026-01-01', w: 100, r: 1, est1RM: 100 }]
    const p = nextPrescription(S, { id: LIFT, sets: 3, reps: 5, prog: 'pct1rm' })
    expect(p.kind).toBe('hold')
    expect(p.weight).toBe(Math.round(100 * pctForReps(5, 2) / 2.5) * 2.5)
  })
})

describe('sessionsFor', () => {
  it('skips workouts where the exercise was never actually logged', () => {
    const S = {
      unit: 'kg',
      workouts: [
        { d: '2026-01-01', entries: [{ id: LIFT, target: { sets: 1, reps: 5 }, sets: [{ w: 60, r: 5, done: true }] }] },
        { d: '2026-01-02', entries: [{ id: LIFT, target: { sets: 1, reps: 5 }, sets: [{ w: 60, r: 0, done: false }] }] },
        { d: '2026-01-03', entries: [{ id: 'other', target: {}, sets: [{ w: 20, r: 5, done: true }] }] }
      ]
    }
    expect(sessionsFor(S, LIFT).map(s => s.d)).toEqual(['2026-01-01'])
  })

  it('reads a legacy entry that has no target without crashing', () => {
    const S = { unit: 'kg', workouts: [{ d: '2026-01-01', entries: [{ id: LIFT, sets: [{ w: 60, r: 5, done: true }] }] }] }
    expect(sessionsFor(S, LIFT)).toHaveLength(1)
  })
})

// Workouts only began storing their prescription in v1.2.2. Everything logged before that is
// targetless, and reading it as "missed" would tell every long-standing user to deload on
// their first session after updating — which is exactly what the demo history did.
describe('history logged before targets were recorded', () => {
  const legacy = rows => ({
    unit: 'kg', ...FINE,
    workouts: rows.map((row, i) => ({
      d: '2026-03-' + String(i + 1).padStart(2, '0'),
      entries: [{ id: LIFT, sets: row.slice(1).map(r => ({ w: row[0], r, rpe: 7, done: true })) }]   // no target
    }))
  })
  const cfg = { id: LIFT, sets: 3, reps: 5, weight: 60, prog: 'linear' }

  it('judges a targetless session against the current plan instead of calling it a miss', () => {
    const p = nextPrescription(legacy([[60, 5, 5, 5]]), cfg)
    expect(p.kind).toBe('up')
    expect(p.weight).toBe(62.5)
  })

  it('does not manufacture a stall out of a long clean history', () => {
    const p = nextPrescription(legacy(Array.from({ length: 11 }, () => [60, 5, 5, 5])), cfg)
    expect(p.kind).toBe('up')
  })

  it('still spots a genuine miss in old data', () => {
    expect(nextPrescription(legacy([[60, 5, 5, 2]]), cfg).kind).toBe('hold')
  })

  it('matches the weight hint the app showed before this engine existed', () => {
    // Old rule: every set at or above the plan's reps, with a real weight → suggest a step up.
    expect(nextPrescription(legacy([[60, 5, 6, 5]]), cfg).weight).toBe(62.5)
    expect(nextPrescription(legacy([[60, 5, 4, 5]]), cfg).kind).toBe('hold')
  })
})

describe('applyPrescription', () => {
  const sets = [{ w: 60, r: 5, done: true }, { w: 60, r: 5, done: false }]

  it('rewrites only what the policy decided, and only unlogged sets', () => {
    const out = applyPrescription(sets, { kind: 'up', weight: 62.5 })
    expect(out[0]).toEqual({ w: 60, r: 5, done: true })
    expect(out[1]).toEqual({ w: 62.5, r: 5, done: false })
  })

  it('sets reps too when the policy has an opinion about them', () => {
    expect(applyPrescription(sets, { kind: 'up', weight: 42.5, reps: 8 })[1]).toEqual({ w: 42.5, r: 8, done: false })
  })

  it('touches nothing for "off" or a first session', () => {
    expect(applyPrescription(sets, { kind: 'off' })).toBe(sets)
    expect(applyPrescription(sets, { kind: 'first' })).toBe(sets)
    expect(applyPrescription(sets, null)).toBe(sets)
  })

  it('adjusts a timed set without inventing a weight', () => {
    const timed = [{ sec: 45, w: 0, done: false }]
    expect(applyPrescription(timed, { kind: 'up', sec: 50 })).toEqual([{ sec: 50, w: 0, done: false }])
  })
})

/* Extracted verbatim out of sheets.jsx's beginWorkout()/beginPastWorkout() — the Bunker kiosk
   (views/Bunker.jsx) is a third caller building "today's session" from a resolved routine, and
   this is what pins its behaviour to exactly what the phone app already does: hidden exercises
   left out, a prescription computed per exercise, and buildSets()'s own per-mode set shapes. */
describe('buildRoutineEntries', () => {
  const S = { unit: 'kg', workouts: [], exWeights: {}, customEx: [], warmupEnabled: false }

  it('builds one entry per exercise, each with a target snapshot, a plan and prescribed sets', () => {
    const routine = { id: 'r1', name: 'Full body', ex: [{ id: LIFT, sets: 3, reps: 5, weight: 60, mode: 'reps' }] }
    const [entry] = buildRoutineEntries(S, routine)
    expect(entry.id).toBe(LIFT)
    expect(entry.target).toEqual(routine.ex[0])
    expect(entry.target).not.toBe(routine.ex[0]) // a snapshot, not the routine's own object
    expect(entry.plan.kind).toBe('first') // nothing logged yet in S.workouts
    expect(entry.sets).toHaveLength(3)
    expect(entry.sets[0]).toMatchObject({ w: 60, r: 5, done: false })
  })

  it('leaves an exercise the gym has hidden out of the session entirely', () => {
    setHiddenExercises([LIFT])
    const routine = { id: 'r1', name: 'Full body', ex: [{ id: LIFT, sets: 3, reps: 5, weight: 60 }, { id: HEAVY, sets: 3, reps: 5, weight: 100 }] }
    const entries = buildRoutineEntries(S, routine)
    setHiddenExercises([])
    expect(entries.map(e => e.id)).toEqual([HEAVY])
  })

  it('builds cardio-shaped sets (duration + speed, no reps) for a cardio exercise', () => {
    const routine = { id: 'r1', name: 'Conditioning', ex: [{ id: CARDIO, sets: 1, mode: 'cardio', min: 20, speed: 8 }] }
    const [entry] = buildRoutineEntries(S, routine)
    expect(entry.sets[0]).toMatchObject({ min: 20, speed: 8 })
    expect(entry.sets[0].r).toBeUndefined()
  })

  it('returns nothing for a null routine, same as an empty freestyle session', () => {
    expect(buildRoutineEntries(S, null)).toEqual([])
  })
})

/* Bunker's own "Entrenamiento libre" — the Add exercise action for a session with no routine
   at all, built the same way Workout.jsx's own mid-session Add exercise button does. */
describe('buildFreeEntry', () => {
  const S = { unit: 'kg', workouts: [], exWeights: {}, customEx: [], warmupEnabled: false }

  it('builds a real entry with no routine to inherit anything from', () => {
    const entry = buildFreeEntry(S, LIFT)
    expect(entry.id).toBe(LIFT)
    expect(entry.target).toMatchObject({ id: LIFT, sets: 3, reps: 10, weight: 0 })
    expect(entry.sets).toHaveLength(3)
    expect(entry.sets[0]).toMatchObject({ w: 0, r: 10, done: false })
  })

  it('builds cardio-shaped sets for a cardio exercise, same as a routine would', () => {
    const entry = buildFreeEntry(S, CARDIO)
    expect(entry.sets).toHaveLength(1)
    expect(entry.sets[0]).toMatchObject({ min: 20, speed: 8 })
    expect(entry.sets[0].r).toBeUndefined()
  })

  it('carries no sg — a freestyle pick is never part of a superset', () => {
    expect(buildFreeEntry(S, LIFT).sg).toBeUndefined()
  })
})

// A policy's generic increment (chest → +2.5 kg) must land on a load the member's equipment can
// really make — the same increments the set pad and the plate shortcut use (lib/equipment.js).
describe('triple progression (optional, off by default)', () => {
  const base = { id: LIFT, sets: 3, reps: 12, repsMin: 8, weight: 40, prog: 'double' }
  const cfg = { ...base, triple: true }
  const T = sets => ({ sets, reps: 12 })

  it('off by default: two sessions at the top raise the load and leave the set count alone', () => {
    const p = nextPrescription(hist(LIFT, [[40, 12, 12, 12], [40, 12, 12, 12]], T(3)), base)
    expect(p.kind).toBe('up')
    expect(p.weight).toBe(42.5)
    expect(p.sets).toBeUndefined()
  })

  it('keeps the two-session safety check before any extra set', () => {
    const p = nextPrescription(hist(LIFT, [[40, 12, 12, 12]], T(3)), cfg)
    expect(p.kind).toBe('hold')
    expect(p.weight).toBe(40)
    expect(p.sets).toBeUndefined()
  })

  it('at the top in every set, adds one working set at the same load and drops reps to the bottom', () => {
    const p = nextPrescription(hist(LIFT, [[40, 12, 12, 12], [40, 12, 12, 12]], T(3)), cfg)
    expect(p.kind).toBe('hold')
    expect(p.weight).toBe(40)
    expect(p.sets).toBe(4)
    expect(p.reps).toBe(8)
  })

  it('keeps adding sets one at a time up to the cap (planned + 2)', () => {
    const p = nextPrescription(hist(LIFT, [[40, 12, 12, 12, 12], [40, 12, 12, 12, 12]], T(4)), cfg)
    expect(p.sets).toBe(5)
    expect(p.weight).toBe(40)
  })

  it('at the cap, loads up and restarts at the planned sets and the bottom of the range', () => {
    const p = nextPrescription(hist(LIFT, [[40, 12, 12, 12, 12, 12], [40, 12, 12, 12, 12, 12]], T(5)), cfg)
    expect(p.kind).toBe('up')
    expect(p.weight).toBe(42.5)
    expect(p.reps).toBe(8)
    expect(p.sets).toBeUndefined()
  })

  it('boundary: a planned single set still caps at three', () => {
    const p = nextPrescription(hist(LIFT, [[40, 12, 12, 12], [40, 12, 12, 12]], T(3)), { ...cfg, sets: 1 })
    expect(p.kind).toBe('up')
    expect(p.weight).toBe(42.5)
  })

  it('a missed session drops the bonus set back to the planned count', () => {
    const p = nextPrescription(hist(LIFT, [[40, 12, 12, 12, 12], [40, 12, 12, 9, 9]], T(4)), cfg)
    expect(p.kind).toBe('hold')
    expect(p.reps).toBe(10)
    expect(p.sets).toBeUndefined()
  })

  it('only applies under double progression', () => {
    const p = nextPrescription(hist(LIFT, [[40, 12, 12, 12], [40, 12, 12, 12]], T(3)), { ...cfg, prog: 'linear' })
    expect(p.kind).toBe('up')
    expect(p.sets).toBeUndefined()
  })

  it('carries the planned set count into the target and the built sets', () => {
    const S = hist(LIFT, [[40, 12, 12, 12, 12], [40, 12, 12, 12, 12]], T(4))
    const plan = nextPrescription(S, cfg)
    expect(targetForPrescription(cfg, plan).sets).toBe(5)
    const [entry] = buildRoutineEntries(S, { ex: [cfg] })
    // Warmup ramp sets are added by buildSets on top of the working sets; count only the working ones.
    expect(entry.sets.filter(s => s.type !== 'warmup' && s.type !== 'drop')).toHaveLength(5)
    expect(entry.target.sets).toBe(5)
  })
})

describe('realizable loads', () => {
  const BENCH = '0025'     // barbell bench press — chest, so the generic policy step is 2.5 kg
  const DB = '0294'        // dumbbell biceps curl
  const on2J = (id, rows, over = {}) => ({ ...hist(id, rows), use2JRoomEquipment: true, customIncrements: undefined, ...over })
  const lin = id => ({ id, sets: 3, reps: 5, weight: 80, prog: 'linear' })

  it('a 2J barbell that only moves in 5 kg steps gets the next real step, not +2.5', () => {
    expect(defaultIncrement(BENCH, 'kg')).toBe(2.5)
    const p = nextPrescription(on2J(BENCH, [[80, 5, 5, 5]]), lin(BENCH))
    expect(p).toMatchObject({ kind: 'up', weight: 85 })
    expect(p.why).toEqual(['Every rep last time — {0} {1} more.', 5, 'kg'])
  })
  it('a deload lands on the heaviest real load at or below the policy’s number', () => {
    const p = nextPrescription(on2J(BENCH, [[80, 5, 4, 3], [80, 5, 4, 3], [80, 5, 4, 3]]), lin(BENCH))
    expect(p).toMatchObject({ kind: 'deload', weight: 70 })       // policy 72.5 → 70 on 5 kg steps
    expect(p.why[2]).toBe(70)
  })
  it('dumbbells follow the real rack, including its uneven jumps', () => {
    expect(nextPrescription(on2J(DB, [[22.5, 5, 5, 5]]), lin(DB)).weight).toBe(25)
    expect(nextPrescription(on2J(DB, [[6, 5, 5, 5]]), lin(DB)).weight).toBe(8)      // 6 + 2.5 → rack has 8
    expect(nextPrescription(on2J(DB, [[5, 5, 5, 5]]), { ...lin(DB), inc: 2.5 }).weight).toBe(8)
  })
  it('at the heaviest dumbbell it holds the weight and says why instead of inventing one', () => {
    const p = nextPrescription(on2J(DB, [[40, 5, 5, 5]]), lin(DB))
    expect(p).toMatchObject({ kind: 'hold', weight: 40 })
    expect(p.why).toEqual(['Heaviest load this equipment offers — same weight, work the reps.'])
  })
  it('a member’s own 2.5 kg barbell increment keeps +2.5', () => {
    const S = on2J(BENCH, [[80, 5, 5, 5]], { use2JRoomEquipment: false, customIncrements: { barbell: 2.5, dumbbell: 2, machineOther: 5 } })
    expect(nextPrescription(S, lin(BENCH)).weight).toBe(82.5)
  })
  it('the session prescription changes; the routine and the history targets do not', () => {
    const S = on2J(BENCH, [[80, 5, 5, 5]])
    const routine = { id: 'r1', name: 'Pecho', ex: [lin(BENCH)] }
    const before = JSON.stringify({ routine, workouts: S.workouts })
    const [entry] = buildRoutineEntries({ ...S, exWeights: {}, customEx: [], warmupEnabled: false }, routine)
    expect(entry.sets.map(s => s.w)).toEqual([85, 85, 85])
    expect(entry.target.weight).toBe(80)
    expect(JSON.stringify({ routine, workouts: S.workouts })).toBe(before)
  })
})

// Found simulating months of real use: after a miss the sets were prefilled with the reps that fell short, and
// every later miss — even the first one at the lighter load — asked for yet another deload.
describe('recovering from missed reps', () => {
  const cfg = { id: LIFT, sets: 3, reps: 5 }
  const T5 = { sets: 3, reps: 5 }
  const session = S => buildRoutineEntries(S, { ex: [cfg] })[0]

  it('prefills the planned reps, not the failed ones, after a miss', () => {
    const entry = session(hist(LIFT, [[60, 5, 5, 5], [62.5, 3, 2, 2]], T5))
    expect(entry.sets.filter(s => s.type !== 'warmup').map(s => s.r)).toEqual([5, 5, 5])
  })

  it('prefills the planned reps on a deload', () => {
    const entry = session(hist(LIFT, [[62.5, 4, 3, 3], [62.5, 4, 3, 3], [62.5, 3, 3, 2]], T5))
    expect(entry.plan.kind).toBe('deload')
    expect(entry.sets.filter(s => s.type !== 'warmup').map(s => s.r)).toEqual([5, 5, 5])
  })

  it('gives the lighter load its own three attempts after a deload', () => {
    const misses = [[60, 4, 4, 4], [60, 4, 4, 4], [60, 4, 4, 4]]
    expect(nextPrescription(hist(LIFT, misses, T5), cfg)).toMatchObject({ kind: 'deload', weight: 55 })
    expect(nextPrescription(hist(LIFT, [...misses, [55, 4, 4, 4]], T5), cfg)).toMatchObject({ kind: 'hold', weight: 55 })
    expect(nextPrescription(hist(LIFT, [...misses, [55, 4, 4, 4], [55, 4, 4, 4], [55, 4, 4, 4]], T5), cfg).kind).toBe('deload')
  })
})

// Same simulation: the raised target was never stored with the session, so it was judged against the original plan and
// bodyweight / timed work asked for the same "+1" for ever.
describe('targets that keep rising from session to session', () => {
  const BODY = EXDB.find(e => e.eq === 'body weight' && e.bp !== 'cardio').id
  // Train `n` sessions exactly as prescribed, the way the app builds and saves them.
  const train = (S, cfg, n) => {
    for (let i = 0; i < n; i++) {
      const e = buildRoutineEntries(S, { ex: [cfg] })[0]
      S.workouts.push({ d: '2026-02-' + String(S.workouts.length + 1).padStart(2, '0'),
        entries: [{ id: e.id, target: e.target, sets: e.sets.map(s => ({ ...s, done: true })) }] })
    }
    return S.workouts.slice(-n).map(w => w.entries[0].sets[0])
  }
  const fresh = () => ({ unit: 'kg', ...FINE, warmupEnabled: false, workouts: [] })

  it('adds a rep every clean bodyweight session, not just the first time', () => {
    expect(train(fresh(), { id: BODY, sets: 3, reps: 10, weight: 0 }, 4).map(s => s.r)).toEqual([10, 11, 12, 13])
  })

  it('adds time every clean timed session, not just the first time', () => {
    expect(train(fresh(), { id: BODY, mode: 'time', sets: 2, sec: 45, prog: 'time' }, 4).map(s => s.sec)).toEqual([45, 50, 55, 60])
  })

  it('a deloaded hold is judged against the deloaded time', () => {
    const S = fresh(), cfg = { id: BODY, mode: 'time', sets: 1, sec: 60, prog: 'time' }
    for (let i = 1; i <= 3; i++) S.workouts.push({ d: '2026-02-0' + i, entries: [{ id: BODY, target: { ...cfg }, sets: [{ sec: 40, w: 0, done: true }] }] })
    expect(train(S, cfg, 2).map(s => s.sec)).toEqual([55, 60])
  })

  it('follows the plan again when the trainer changes the target', () => {
    const S = fresh()
    train(S, { id: BODY, sets: 3, reps: 10, weight: 0 }, 3)
    expect(nextPrescription(S, { id: BODY, sets: 3, reps: 15, weight: 0 })).toMatchObject({ kind: 'hold', reps: 15 })
  })

  it('stops adding reps at 30 and suggests a harder variation', () => {
    const S = fresh()
    train(S, { id: BODY, sets: 2, reps: 28, weight: 0 }, 3)
    const p = nextPrescription(S, { id: BODY, sets: 2, reps: 28, weight: 0 })
    expect(p).toMatchObject({ kind: 'hold', weight: 0, reps: 30 })
    expect(p.why[0]).toMatch(/harder variation/)
  })

  it('does not turn a machine logged without its weight into ever more reps', () => {
    const MACHINE = EXDB.find(e => /machine/.test(e.eq) && e.bp !== 'cardio').id
    expect(train(fresh(), { id: MACHINE, sets: 3, reps: 10, weight: 0 }, 4).at(-1).r).toBe(11)
  })
})

// Found by simulating months of training: 22.5 + 5 was rounded up to a multiple of 5 (30) and then again to the next load on the bar (32.5).
describe('a step up from a load that is not a multiple of the step', () => {
  const BAR = EXDB.find(e => e.eq === 'barbell' && e.bp === 'upper legs').id
  const next = (w, prog, cfg = {}) => nextPrescription({ unit: 'kg', autoreg: false, workouts: ['2026-11-11', '2026-11-18'].map(d => ({ id: d, d, entries: [{ id: BAR, target: { sets: 3, reps: 8 }, sets: [1, 2, 3].map(() => ({ w, r: 8, rpe: 8, done: true })) }] })) },
    { id: BAR, sets: 3, reps: 8, ...cfg }, { prog })
  it('adds one step, not two', () => {
    expect(next(22.5, 'linear')).toMatchObject({ kind: 'up', weight: 27.5 })
    expect(next(42.5, 'linear')).toMatchObject({ kind: 'up', weight: 47.5 })
    expect(next(40, 'linear')).toMatchObject({ kind: 'up', weight: 45 })
  })
})
