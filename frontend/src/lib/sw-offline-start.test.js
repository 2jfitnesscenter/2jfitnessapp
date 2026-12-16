import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

const source = readFileSync(new URL('../../public/sw.js', import.meta.url), 'utf8')
const ORIGIN = 'https://app.example.test'

// The real worker over an in-memory Cache Storage and a network that can be switched off.
function boot(names = []) {
  const listeners = {}, net = { on: true }, stores = new Map(names.map(n => [n, new Map()]))
  const abs = key => new URL(typeof key === 'string' ? key : key.url, ORIGIN + '/').href
  const page = url => new URL(url).pathname === '/privacy.html' ? 'privacy' : 'app'
  const fetch = async req => { if (!net.on) throw new TypeError('offline'); return new Response(page(abs(req)), { status: 200 }) }
  const open = async name => {
    if (!stores.has(name)) stores.set(name, new Map())
    const m = stores.get(name)
    return {
      match: async k => m.has(abs(k)) ? new Response(m.get(abs(k))) : undefined,
      put: async (k, r) => { m.set(abs(k), await r.text()) },
      addAll: async list => { for (const k of list) m.set(abs(k), await (await fetch(abs(k))).text()) },
      keys: async () => [...m.keys()], delete: async k => m.delete(abs(k)),
    }
  }
  const caches = { open, keys: async () => [...stores.keys()], delete: async n => stores.delete(n) }
  const self = { addEventListener: (n, f) => { listeners[n] = f }, registration: { scope: ORIGIN + '/' }, clients: { claim: async () => {} } }
  vm.runInNewContext(source, { self, caches, fetch, URL, Response, location: { origin: ORIGIN } })
  const run = async name => { let p; listeners[name]({ waitUntil: x => { p = x } }); await p }
  const visit = async path => { let p; listeners.fetch({ request: { url: ORIGIN + path, method: 'GET', mode: 'navigate' }, respondWith: x => { p = x } }); return (await p).text() }
  return { net, stores, run, visit }
}

describe('opening the app without a connection', () => {
  it('starts the app after visiting another page, never that page', async () => {
    const w = boot(); await w.run('install'); await w.run('activate')
    expect(await w.visit('/')).toBe('app')
    expect(await w.visit('/privacy.html')).toBe('privacy')
    w.net.on = false
    expect(await w.visit('/')).toBe('app')
    expect(await w.visit('/index.html')).toBe('app')
  })
  it('keeps the newest start page it saw', async () => {
    const w = boot(); await w.run('install')
    w.stores.get('2jfitness-shell-v2').set(ORIGIN + '/index.html', 'old')
    await w.visit('/')
    w.net.on = false
    expect(await w.visit('/')).toBe('app')
  })
})

describe('cleaning old caches', () => {
  it('removes the old ones of this app and leaves those of any other app on the same address', async () => {
    const w = boot(['otra-app', '2jfitness-platform-v1', 'opengym-rt-v1', '2jfitness-shell-v1', '2jfitness-media-v1', '2jfitness-rest-alert-dedupe-v1'])
    await w.run('install'); await w.run('activate')
    expect([...w.stores.keys()].sort()).toEqual(['2jfitness-platform-v1', '2jfitness-rest-alert-dedupe-v1', '2jfitness-shell-v2', 'otra-app'])
  })
})
