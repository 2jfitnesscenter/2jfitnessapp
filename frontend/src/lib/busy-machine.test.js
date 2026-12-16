import { afterEach, describe, expect, it } from 'vitest'
import { busyAlternatives, canBeBusy, sameEquipment } from './alternatives.js'
import { compatibleWithGym } from './gym-profiles.js'
import { EXIDX, setUnavailableEquipment } from './exercises.js'
import { swapForBusy } from './history.js'

const S = { customEx: [], workouts: [], unit: 'kg' }
const BENCH = '0025'
afterEach(() => setUnavailableEquipment([]))

describe('machine busy', () => {
  it('offers three things to do now: same muscle, other equipment, all of it in this gym', () => {
    const out = busyAlternatives(S, BENCH)
    expect(out).toHaveLength(3)
    for (const a of out) {
      expect(a.ex.tg).toBe(EXIDX[BENCH].tg); expect(sameEquipment(a.ex, EXIDX[BENCH])).toBe(false); expect(compatibleWithGym(S, a.ex)).toBe(true)
    }
    expect(new Set(out.map(a => a.ex.eq)).size).toBe(3)
  })
  it('never repeats what is already in the session nor what the gym has marked as unavailable', () => {
    const first = busyAlternatives(S, BENCH)[0].ex
    expect(busyAlternatives(S, BENCH, { inSession: [first.id] }).map(a => a.ex.id)).not.toContain(first.id)
    setUnavailableEquipment([first.eq])
    expect(busyAlternatives(S, BENCH, { limit: 20 }).some(a => a.ex.eq === first.eq)).toBe(false)
  })
  it('a bodyweight exercise has nothing to wait for, and an unknown one gives nothing', () => {
    const bw = Object.values(EXIDX).find(e => e.eq === 'body weight' && e.tg === 'abs')
    expect(canBeBusy(bw)).toBe(false); expect(canBeBusy(EXIDX[BENCH])).toBe(true)
    expect(busyAlternatives(S, 'nope')).toEqual([])
  })
  it('the weight of one machine is not the weight of another: sets still to do take the last one used there, or none', () => {
    const entry = { id: BENCH, target: { reps: 8 }, sets: [{ w: 80, r: 8, done: true }, { w: 80, r: 8, done: false }, { w: 80, r: 8, done: false }] }
    const past = { ...S, workouts: [{ id: 'w', d: '2026-12-01', entries: [{ id: '0289', sets: [{ w: 28, r: 8, done: true }] }] }] }
    expect(swapForBusy(past, entry, '0289')).toMatchObject({ id: '0289', sets: [{ w: 80, done: true }, { w: 28 }, { w: 28 }] })
    expect(swapForBusy(S, entry, '0289').sets.map(s => s.w)).toEqual([80, 0, 0])
    expect(entry.id).toBe(BENCH); expect(entry.sets[1].w).toBe(80)
  })
})
