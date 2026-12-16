import { expect, it } from 'vitest'
import { scanAvailable, trainerAiAvailable } from './ai-available.js'

it('an AI button needs its own AI connected; an old server or no answer yet means none', () => {
  for (const config of [null, undefined, {}, { ai: null }, { coach: { enabled: true } }]) {
    expect(scanAvailable(config)).toBe(false); expect(trainerAiAvailable(config)).toBe(false)
  }
  expect(scanAvailable({ ai: { scan: true, trainer: false } })).toBe(true)
  expect(trainerAiAvailable({ ai: { scan: true, trainer: false } })).toBe(false)
})
