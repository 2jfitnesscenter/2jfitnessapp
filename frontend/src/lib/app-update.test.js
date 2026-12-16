import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AWAY_MS, CHECK_MS, buildOf, canReloadNow, createAppUpdate, isChunkError } from './app-update.js'

const html = (js, css = 'aaaa') => `<head><script type="module" crossorigin src="/assets/index-${js}.js"></script>
<link rel="modulepreload" href="/assets/ui-zzzz.js"><link rel="stylesheet" crossorigin href="/assets/index-${css}.css"></head>`
const OLD = buildOf(html('old_1'))
const NEW = buildOf(html('new-2'))
const calm = { route: '/home', active: false, timer: false, work: false, sheets: 0, signedIn: true, syncStatus: 'synced', resolving: false, pin: false, editing: false }

describe('buildOf', () => {
  it('names a release by its entry script and stylesheet', () => {
    expect(OLD).toBe('/assets/index-aaaa.css|/assets/index-old_1.js')
    expect(buildOf(html('old_1', 'bbbb'))).not.toBe(OLD)
  })
  it('is empty for anything that is not a built page (dev server, captive portal, error page)', () => {
    expect(buildOf('<script type="module" src="/src/main.jsx"></script>')).toBe('')
    expect(buildOf('<h1>Wi-Fi login</h1>')).toBe('')
    expect(buildOf(undefined)).toBe('')
  })
})

describe('canReloadNow', () => {
  it('allows a quiet, synced browsing screen, signed in or guest', () => {
    expect(canReloadNow(calm)).toBe(true)
    expect(canReloadNow({ ...calm, signedIn: false, syncStatus: 'idle', guest: true })).toBe(true)
  })
  it.each([
    ['a running workout', { active: true }], ['a rest countdown', { timer: true }], ['a timed set', { work: true }],
    ['an open sheet', { sheets: 1 }], ['changes not yet on the server', { syncStatus: 'pending' }], ['a sync conflict', { syncStatus: 'conflict' }],
    ['a conflict being resolved', { resolving: true }], ['a shared-staff PIN session', { pin: true }], ['someone typing', { editing: true }],
    ['the login screen', { signedIn: false, guest: false }], ['a photo picker screen', { route: '/profile' }], ['a routine editor', { route: '/plan/r/abc' }],
    ['the trainer panel', { route: '/trainer/u1/build/routine/r1' }], ['the gym kiosk', { route: '/bunker' }],
  ])('refuses during %s', (_, change) => expect(canReloadNow({ ...calm, ...change })).toBe(false))
})

it('recognises a missing lazy screen in every browser, and nothing else', () => {
  expect(isChunkError(new TypeError('Failed to fetch dynamically imported module: https://x/assets/Social-1.js'))).toBe(true)
  expect(isChunkError(new TypeError('Importing a module script failed.'))).toBe(true)
  expect(isChunkError(new TypeError('error loading dynamically imported module: https://x/a.js'))).toBe(true)
  expect(isChunkError(new Error('Unable to preload CSS for /assets/x.css'))).toBe(true)
  expect(isChunkError(new TypeError("Cannot read properties of undefined (reading 'id')"))).toBe(false)
  expect(isChunkError(null)).toBe(false)
})

describe('createAppUpdate', () => {
  let served, state, now, reload, onAvailable, store, fetchHtml, u
  const make = (extra = {}) => createAppUpdate({ running: OLD, fetchHtml, getState: () => state, reload, onAvailable, storage: store, now: () => now, ...extra })
  beforeEach(() => {
    served = html('new-2'); state = { ...calm }; now = 1e9
    reload = vi.fn(); onAvailable = vi.fn(); fetchHtml = vi.fn(async () => served)
    const m = new Map(); store = { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }
    u = make()
  })
  const away = async (ms, ctl = u) => { ctl.hidden(); now += ms; await ctl.visible() }

  it('reloads by itself when the member comes back after a while', async () => {
    await away(AWAY_MS)
    expect(reload).toHaveBeenCalledTimes(1)
  })
  it('does nothing while the server still has the same release', async () => {
    served = html('old_1'); await away(AWAY_MS)
    expect(reload).not.toHaveBeenCalled(); expect(onAvailable).not.toHaveBeenCalled()
  })
  it('only offers it when the absence was short (a file picker, a passkey prompt)', async () => {
    await away(5000)
    expect(reload).not.toHaveBeenCalled(); expect(onAvailable).toHaveBeenCalledWith(NEW)
  })
  it('only offers it mid-workout, and applies it on a later quiet return', async () => {
    state.active = true; await away(AWAY_MS)
    expect(reload).not.toHaveBeenCalled(); expect(onAvailable).toHaveBeenCalledWith(NEW)
    state.active = false; await away(AWAY_MS)
    expect(reload).toHaveBeenCalledTimes(1)
  })
  it('only offers it if the member already touched the screen while it was checking', async () => {
    fetchHtml.mockImplementation(async () => { u.touched(); return served })
    await away(AWAY_MS)
    expect(reload).not.toHaveBeenCalled(); expect(onAvailable).toHaveBeenCalled()
  })
  it('does not cut the request that closes an inactive workout on return', async () => {
    state.active = true
    fetchHtml.mockImplementation(async () => { state.active = false; return served })
    await away(AWAY_MS)
    expect(reload).not.toHaveBeenCalled(); expect(onAvailable).toHaveBeenCalled()
  })
  it('never loops: one automatic reload per release', async () => {
    await away(AWAY_MS)
    await away(AWAY_MS, make())
    expect(reload).toHaveBeenCalledTimes(1); expect(onAvailable).toHaveBeenCalledWith(NEW)
  })
  it('never reloads by itself when it cannot remember having done so', async () => {
    await away(AWAY_MS, make({ storage: { getItem: () => null, setItem: () => { throw new Error('full') } } }))
    expect(reload).not.toHaveBeenCalled(); expect(onAvailable).toHaveBeenCalled()
  })
  it('stays quiet offline or behind an error page', async () => {
    fetchHtml.mockRejectedValueOnce(new Error('offline')); await away(AWAY_MS)
    served = '<h1>502</h1>'; await away(AWAY_MS)
    expect(reload).not.toHaveBeenCalled(); expect(onAvailable).not.toHaveBeenCalled()
  })
  it('the periodic check never reloads a screen someone is looking at', async () => {
    now += CHECK_MS; await u.tick()
    expect(reload).not.toHaveBeenCalled(); expect(onAvailable).toHaveBeenCalledWith(NEW)
  })
  it('a missing screen reloads once when there is a newer release', async () => {
    expect(await u.recover()).toBe(true); expect(reload).toHaveBeenCalledTimes(1)
    expect(await make().recover()).toBe(false); expect(reload).toHaveBeenCalledTimes(1)
  })
  it('a missing screen does not reload offline, on the same release or mid-workout', async () => {
    served = html('old_1'); expect(await u.recover()).toBe(false)
    served = html('new-2'); state.active = true; expect(await u.recover()).toBe(false)
    state.active = false; fetchHtml.mockRejectedValueOnce(new Error('offline')); expect(await u.recover()).toBe(false)
    expect(reload).not.toHaveBeenCalled()
  })
  it('is inert when the running page is not a release build', async () => {
    const dev = make({ running: '' }); await away(AWAY_MS, dev)
    expect(fetchHtml).not.toHaveBeenCalled()
  })
})
afterEach(() => vi.restoreAllMocks())
