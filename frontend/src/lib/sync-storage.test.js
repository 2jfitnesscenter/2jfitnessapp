import { describe, expect, it } from 'vitest'
import { SyncClient } from './sync-client.js'
import { CompactSyncClient, compactStorage } from './sync-storage.js'
import { enqueueSafely } from './sync-recovery.js'

const quota = () => Object.assign(Error('full'), { name: 'QuotaExceededError' })
// Counted like a browser: characters of every key and value.
function rawStorage(max = Infinity) {
  const map = new Map()
  const used = () => [...map].reduce((a, [k, v]) => a + k.length + v.length, 0)
  return { map, used, get length() { return map.size }, key: i => [...map.keys()][i] ?? null, getItem: k => map.get(k) ?? null, removeItem: k => map.delete(k),
    setItem(k, v) { if (used() - (map.has(k) ? k.length + map.get(k).length : 0) + k.length + v.length > max) throw quota(); map.set(k, v) } }
}
const workout = (i, extra = {}) => ({ id: 'w' + i, d: '2026-01-01', name: 'Día ' + i, entries: [{ id: '0025', sets: Array.from({ length: 12 }, (_, n) => ({ w: 20 + i + n, r: 8, done: true })) }], ...extra })
const history = n => Array.from({ length: n }, (_, i) => workout(i))
const account = (workouts, extra = {}) => ({ unit: 'kg', workouts, routines: [{ id: 'r1', name: 'Empuje' }], programs: [], restSec: 90, ...extra })

// The server's rules (api/lib/sync.js): exact revision, receipts, union on save, tombstones.
function server(initial) {
  let state = structuredClone(initial), revision = 1, generation = 0, offline = false, lose = false
  const seen = new Map(), calls = [], tombstones = { workouts: [], routines: [], programs: [] }
  const envelope = () => ({ state: structuredClone(state), meta: { revision, generation, tombstones: structuredClone(tombstones), receipts: Object.fromEntries([...seen].map(([k]) => [k, { digest: 'x'.repeat(64) }])) } })
  const refuse = code => { throw Object.assign(Error(code), { status: 409, data: { ...envelope(), code } }) }
  const api = async (_url, opts) => {
    if (offline) throw Error('offline')
    if (!opts) return envelope()
    const op = JSON.parse(opts.body); calls.push(opts.body)
    if (seen.has(op.operationId)) { if (seen.get(op.operationId) !== opts.body) refuse('OPERATION_REUSED') }
    else {
      if (op.revision !== revision || op.generation !== generation) refuse('SYNC_CONFLICT')
      if (op.type === 'delete') { state[op.kind] = state[op.kind].filter(x => x.id !== op.id); tombstones[op.kind].push(op.id) }
      else {
        const next = structuredClone(op.state)
        if (op.type === 'save') for (const kind of ['workouts', 'routines', 'programs']) {
          const gone = new Set(op.deletes?.[kind] || []), have = new Set(next[kind].map(x => x.id))
          next[kind].push(...(state[kind] || []).filter(x => !have.has(x.id) && !gone.has(x.id)))
        }
        state = next
      }
      revision++; if (op.type !== 'save' && op.type !== 'delete') generation++
      seen.set(op.operationId, opts.body)
    }
    if (lose) { lose = false; throw Error('lost response') }
    return { ...envelope(), acknowledged: op.operationId }
  }
  return { api, calls, get state() { return state }, get revision() { return revision }, offline: v => { offline = v }, loseResponse: () => { lose = true }, edit: fn => { fn(state); revision++ } }
}
const open = (s, storage, initial = {}) => new (storage.saveJournal ? CompactSyncClient : SyncClient)({ uid: 'user', api: s.api, storage, onChange: () => {}, initial })
const ops = raw => [...raw.map.keys()].filter(k => /:opx?:/.test(k))

describe('the journal stores each workout once', () => {
  it('holds a long history and many offline changes in a browser-sized storage', async () => {
    const s = server(account(history(400))), raw = rawStorage(1_000_000), c = open(s, compactStorage(raw))
    await c.sync(); s.offline(true)
    for (let i = 0; i < 12; i++) c.enqueue('save', { ...c.record.draft, ...(i ? {} : s.state), restSec: 60 + i }, { deletes: {} })
    expect(c.record.operations).toHaveLength(12)
    s.offline(false); await c.sync()
    expect(s.state.restSec).toBe(71); expect(s.state.workouts).toHaveLength(400); expect(c.record.operations).toEqual([]); expect(ops(raw)).toEqual([])
  }, 30000)
  it('sends byte for byte what the uncompacted journal sends, also after closing the app offline', async () => {
    const run = async wrap => {
      const s = server(account(history(30))), raw = rawStorage(), st = wrap(raw)
      const c = open(s, st); await c.sync(); s.offline(true)
      const base = s.state
      c.enqueue('save', { ...base, workouts: [workout(100), ...base.workouts] }, { deletes: {} })
      c.enqueue('save', { ...base, workouts: [workout(100), workout(3, { name: 'Editado' }), ...base.workouts.filter(w => w.id !== 'w3' && w.id !== 'w5')] }, { deletes: { workouts: ['w5'] } })
      c.enqueue('delete', base, { kind: 'workouts', id: 'w7' })
      c.enqueue('reset', { ...account([workout(1)]) })
      const memory = structuredClone(c.record)
      const again = open(s, wrap(raw))
      expect(again.record.operations).toEqual(memory.operations); expect(again.record.draft).toEqual(memory.draft); expect(again.record.base.state).toEqual(memory.base.state)
      s.offline(false); await again.sync()
      return { calls: s.calls.map(x => x.replace(/"operationId":"[^"]+"/, '')), state: s.state }
    }
    expect(await run(r => compactStorage(r, { from: 0 }))).toEqual(await run(r => r))
  })
  it('a lost response is retried with identical content', async () => {
    const s = server(account(history(20))), raw = rawStorage(), st = () => compactStorage(raw, { from: 0 })
    const c = open(s, st()); await c.sync()
    c.enqueue('save', { ...s.state, workouts: [workout(50), ...s.state.workouts] }, { deletes: {} }); s.loseResponse(); await c.sync()
    await open(s, st()).sync()
    expect(s.calls).toHaveLength(2); expect(s.calls[0]).toBe(s.calls[1]); expect(s.revision).toBe(2)
  })
  it('small accounts keep exactly today’s format', async () => {
    const s = server(account(history(5))), raw = rawStorage(), c = open(s, compactStorage(raw)); await c.sync(); s.offline(true)
    c.enqueue('save', { ...s.state, restSec: 60 }, { deletes: {} })
    expect(JSON.parse(raw.getItem(c.key)).operations[0].state.workouts[0].id).toBe('w0'); expect(ops(raw)[0]).toContain(':op:')
  })
})

describe('nothing pending is lost when the journal is not the one that wrote it', () => {
  const setup = async () => {
    const s = server(account(history(30))), raw = rawStorage(), st = () => compactStorage(raw, { from: 0 }), c = open(s, st())
    await c.sync(); s.offline(true)
    const before = raw.getItem(c.key)
    c.enqueue('save', { ...s.state, workouts: [workout(100), ...s.state.workouts] }, { deletes: {} })
    c.enqueue('save', { ...s.state, restSec: 45, workouts: [workout(101), workout(100), ...s.state.workouts] }, { deletes: {} })
    return { s, raw, st, c, before }
  }
  it('a crash, or another tab, left the journal without the changes: they come back from their own records in order', async () => {
    const { s, raw, st, c, before } = await setup()
    raw.setItem(c.key, before)
    const [a, b] = ops(raw); const va = raw.getItem(a); raw.removeItem(a); raw.setItem(a, va)     // storage order is arbitrary
    expect(a).not.toBe(b)
    const again = open(s, st())
    expect(again.record.operations).toEqual(c.record.operations)
    s.offline(false); await again.sync()
    expect(again.record.conflict).toBeNull(); expect(s.state.workouts.slice(0, 2).map(w => w.id)).toEqual(['w101', 'w100']); expect(s.state.workouts).toHaveLength(32); expect(s.state.restSec).toBe(45)
  })
  it('the previous app version (rollback or an old open tab) neither uploads a broken state nor destroys the pending changes', async () => {
    const { s, raw, st } = await setup()
    s.offline(false)
    const old = open(s, raw, {}); await old.sync()
    expect(s.calls).toHaveLength(0); expect(old.record.conflict).toBeNull(); expect(old.record.base.state.workouts).toHaveLength(30)
    const back = open(s, st()); expect(back.record.operations).toHaveLength(2); expect(back.record.draft.workouts[0].id).toBe('w101')
    await back.sync()
    expect(s.state.workouts).toHaveLength(32)
  })
  it('if the previous version saved something meanwhile, the member is asked instead of overwritten', async () => {
    const { s, raw, st } = await setup()
    s.offline(false)
    const old = open(s, raw, {}); await old.sync(); old.enqueue('save', { ...s.state, restSec: 200 }, { deletes: {} }); await old.sync()
    const back = open(s, st()); await back.sync()
    expect(back.record.conflict).toBe('SYNC_CONFLICT'); expect(back.conflictView().local.workouts[0].id).toBe('w101'); expect(s.state.restSec).toBe(200)
    await back.resolveConflict('local'); expect(s.state.workouts).toHaveLength(32); expect(back.record.conflict).toBeNull(); expect(ops(raw)).toEqual([])
  })
  it('a conflict survives closing the app, and its recovery copy is readable', async () => {
    const { s, raw, st, c } = await setup()
    s.edit(x => { x.restSec = 10 }); s.offline(false); await c.sync()
    const again = open(s, st()); expect(again.record.conflict).toBe('SYNC_CONFLICT'); expect({ ...again.conflictView(), meta: null }).toEqual({ ...c.conflictView(), meta: null })
    await again.resolveConflict('server')
    const key = [...raw.map.keys()].find(k => k.includes(':recovery:'))
    expect(JSON.parse(raw.getItem(key)).createdAt).toBeTruthy()
    expect(JSON.parse(st().getItem(key)).local.workouts[0].id).toBe('w101')
    expect(open(s, st()).record.operations).toEqual([])
  })
  it('an existing journal in today’s format is read as it is and compacted at the next save', async () => {
    const s = server(account(history(300))), raw = rawStorage(), old = open(s, raw); await old.sync(); s.offline(true)
    old.enqueue('save', { ...s.state, restSec: 33 }, { deletes: {} })
    const size = raw.used(), c = open(s, compactStorage(raw))
    expect(c.record.operations).toEqual(old.record.operations); expect(raw.used()).toBeLessThan(size * 0.75)
    s.offline(false); await c.sync(); expect(s.state.restSec).toBe(33)
  })
  it('full storage: undoing an earlier pending edit of the same workout is not lost when the app closes halfway through the upload', async () => {
    const s = server(account(history(30))), raw = rawStorage(), c = open(s, compactStorage(raw, { from: 0 })); await c.sync(); s.offline(true)
    const original = structuredClone(s.state), edit = name => ({ ...original, workouts: original.workouts.map(w => w.id === 'w5' ? { ...w, name } : w) })
    c.enqueue('save', edit('Equivocado'), { deletes: {} }); c.enqueue('save', original, { deletes: {} })
    // Full: the journal is refused the first time, so only its smaller form gets stored.
    const set = raw.setItem.bind(raw); let refused = false
    raw.setItem = (k, v) => { if (k === c.key && JSON.parse(v).packed.operations.length && !refused) { refused = true; throw quota() } refused = false; set(k, v) }
    s.offline(false)
    const api = c.api; let posts = 0
    c.api = async (u, o) => { if (o && ++posts > 1) throw Error('closed'); return api(u, o) }
    await c.sync(); expect(s.state.workouts.find(w => w.id === 'w5').name).toBe('Equivocado')
    raw.setItem = set
    const again = open(s, compactStorage(raw, { from: 0 }))
    expect(again.record.operations.at(-1).state.workouts).toHaveLength(30)
    await again.sync(); expect(s.state.workouts.find(w => w.id === 'w5').name).toBe('Día 5')
  })
  it('works with the full-storage guard: a refused change leaves nothing behind', async () => {
    const s = server(account(history(300))), raw = rawStorage(270_000), st = compactStorage(raw), c = open(s, st); await c.sync(); s.offline(true)
    let n = 0
    expect(() => { for (; n < 500; n++) enqueueSafely(c, raw, 'save', { ...s.state, restSec: n }, { deletes: {} }) }).toThrow(expect.objectContaining({ code: 'STORAGE_FULL' }))
    expect(n).toBeGreaterThan(3); expect(c.record.operations).toHaveLength(n)
    const again = open(s, compactStorage(raw)); s.offline(false); await again.sync(); expect(s.state.restSec).toBe(n - 1)
  }, 30000)
})
