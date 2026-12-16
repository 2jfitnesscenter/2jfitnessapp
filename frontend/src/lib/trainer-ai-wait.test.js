import { describe, expect, it } from 'vitest'
import { waitForJob } from './trainer-ai-api.js'

const clock = () => { let t = 0; return { now: () => t, sleep: async ms => { t += ms } } }
const reads = list => { let i = 0; return async () => { const x = list[Math.min(i++, list.length - 1)]; if (x instanceof Error) throw x; return x } }
const http = status => Object.assign(new Error('x'), { status })

describe('waiting for an AI job', () => {
  it('survives a lost connection and a server error in the middle', async () => {
    const done = { job: null, result: { id: 1 } }
    expect(await waitForJob(reads([{ job: {} }, new Error('Failed to fetch'), http(502), done]), { every: 10, limit: 1000, ...clock() })).toBe(done)
  })
  it('stops on a refusal, when the time is up and when the screen is gone', async () => {
    expect(await waitForJob(reads([http(403)]), { every: 10, limit: 1000, ...clock() })).toBeNull()
    expect(await waitForJob(reads([{ job: {} }]), { every: 10, limit: 50, ...clock() })).toBeNull()
    expect(await waitForJob(reads([{ job: null }]), { every: 10, limit: 50, alive: () => false, ...clock() })).toBeNull()
  })
})
