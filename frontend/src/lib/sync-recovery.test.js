import { describe, expect, it, test } from 'vitest'
import { SyncClient } from './sync-client.js'
import { enqueueSafely, pruneSyncRecoveries, resolveConflictSafely, resolveErrorCode, RECOVERY_KEEP } from './sync-recovery.js'

const quota = () => Object.assign(Error('full'), { name: 'QuotaExceededError' })

// One device and one server with optimistic revisions, enough to produce real Sync V2 conflicts.
function fixture() {
  const map = new Map()
  const storage = { map, get length() { return map.size }, key: i => [...map.keys()][i] ?? null,
    getItem: k => map.get(k) ?? null, setItem: (k, v) => map.set(k, v), removeItem: k => map.delete(k) }
  let state = { workouts: [] }, revision = 1, fail = null
  const calls = []
  const envelope = () => ({ state: structuredClone(state), meta: { revision, generation: 0, tombstones: { workouts: [], routines: [], programs: [] } } })
  const api = async (url, opts) => {
    if (fail) throw fail
    if (!opts) return envelope()
    const op = JSON.parse(opts.body); calls.push(op)
    if (op.revision !== revision) throw Object.assign(Error('conflict'), { status: 409, data: { ...envelope(), code: 'SYNC_CONFLICT' } })
    state = structuredClone(op.state); revision++
    return { ...envelope(), acknowledged: op.operationId }
  }
  const client = new SyncClient({ uid: 'user', api, storage, onChange: () => {}, initial: { workouts: [] } })
  const conflict = async tag => {
    client.enqueue('save', { workouts: [{ id: 'local-' + tag }] })
    state = { workouts: [{ id: 'remote-' + tag }] }; revision++
    await client.sync()
    expect(client.record.conflict).toBe('SYNC_CONFLICT')
  }
  const recoveries = () => [...map.keys()].filter(k => k.includes(':recovery:'))
  return { client, storage, calls, conflict, recoveries, envelope, failWith: e => { fail = e } }
}

test('failures are named so the dialog does not always blame the connection', () => {
  expect(resolveErrorCode(Object.assign(Error('x'), { status: 401 }))).toBe('SESSION_EXPIRED')
  expect(resolveErrorCode(Object.assign(Error('x'), { status: 500 }))).toBe('SERVER_ERROR')
  expect(resolveErrorCode(quota())).toBe('STORAGE_FULL')
  expect(resolveErrorCode(new TypeError('Failed to fetch'))).toBe('OFFLINE')
})

test('an expired session is reported as SESSION_EXPIRED and the conflict and local draft are kept', async () => {
  const f = fixture(); await f.client.sync(); await f.conflict('a')
  f.failWith(Object.assign(Error('no has iniciado sesión'), { status: 401, data: {} }))
  await expect(resolveConflictSafely(f.client, f.storage, 'server')).rejects.toMatchObject({ code: 'SESSION_EXPIRED' })
  expect(f.client.record.conflict).toBe('SYNC_CONFLICT')
  expect(f.client.record.draft.workouts[0].id).toBe('local-a')
})

test('a network failure is reported as OFFLINE', async () => {
  const f = fixture(); await f.client.sync(); await f.conflict('a')
  f.failWith(new TypeError('Failed to fetch'))
  await expect(resolveConflictSafely(f.client, f.storage, 'local')).rejects.toMatchObject({ code: 'OFFLINE' })
})

test('only the newest recovery copies survive repeated conflicts, the latest always among them', async () => {
  const f = fixture(); await f.client.sync()
  for (let i = 0; i < 6; i++) { await f.conflict(String(i)); await resolveConflictSafely(f.client, f.storage, 'server') }
  expect(f.recoveries()).toHaveLength(RECOVERY_KEEP)
  const latest = JSON.parse(f.storage.getItem('gym_sync_v2:user:recovery:' + f.client.record.lastRecovery))
  expect(latest.local.workouts[0].id).toBe('local-5')
})

test('pruning never touches another account or the journal itself', () => {
  const f = fixture()
  f.storage.setItem('gym_sync_v2:other:recovery:1', '{"createdAt":"2026-01-01"}')
  f.storage.setItem('gym_sync_v2:user:recovery:1', '{"createdAt":"2026-01-01"}')
  f.storage.setItem('gym_sync_v2:user:op:1', '{}')
  expect(pruneSyncRecoveries(f.storage, 'user', 0)).toBe(1)
  expect([...f.storage.map.keys()].sort()).toEqual(['gym_sync_v2:other:recovery:1', 'gym_sync_v2:user', 'gym_sync_v2:user:op:1'])
})

test('storage full before the decision: old copies are freed and the resolution completes', async () => {
  const f = fixture(); await f.client.sync()
  for (const tag of ['a', 'b']) { await f.conflict(tag); await resolveConflictSafely(f.client, f.storage, 'server') }
  await f.conflict('c')
  // The device accepts no new key while two recovery copies are stored.
  const set = f.storage.setItem
  f.storage.setItem = (k, v) => { if (f.recoveries().length >= 2 && !f.storage.map.has(k)) throw quota(); return set(k, v) }
  await resolveConflictSafely(f.client, f.storage, 'local')
  expect(f.client.record.conflict).toBeNull()
  expect(f.client.record.operations).toEqual([])
  expect(f.envelope().state.workouts.map(w => w.id)).toContain('local-c')
  expect(f.recoveries()).toEqual(['gym_sync_v2:user:recovery:' + f.client.record.lastRecovery])
})

test('storage full while saving the decision: the decision is saved after freeing space, not lost', async () => {
  const f = fixture(); await f.client.sync()
  for (const tag of ['a', 'b']) { await f.conflict(tag); await resolveConflictSafely(f.client, f.storage, 'server') }
  await f.conflict('c')
  // Rewriting the journal fails while more than one recovery copy is stored (the new copy still fits).
  const set = f.storage.setItem
  f.storage.setItem = (k, v) => { if (k === 'gym_sync_v2:user' && f.recoveries().length > 1) throw quota(); return set(k, v) }
  await resolveConflictSafely(f.client, f.storage, 'server')
  const saved = JSON.parse(f.storage.getItem('gym_sync_v2:user'))
  expect(saved.conflict).toBeNull()
  expect(saved.draft.workouts[0].id).toBe('remote-c')
  expect(JSON.parse(f.storage.getItem('gym_sync_v2:user:recovery:' + saved.lastRecovery)).local.workouts[0].id).toBe('local-c')
})

test('storage that stays full is reported as STORAGE_FULL, not as a connection error', async () => {
  const f = fixture(); await f.client.sync(); await f.conflict('a')
  f.storage.setItem = () => { throw quota() }
  await expect(resolveConflictSafely(f.client, f.storage, 'server')).rejects.toMatchObject({ code: 'STORAGE_FULL' })
})

describe('saving a change when the browser storage is nearly full', () => {
  // A storage with a real size limit, counted like a browser does (keys + values).
  const limited = (max, seed = {}) => {
    const map = new Map(Object.entries(seed))
    const used = () => [...map].reduce((a, [k, v]) => a + k.length + v.length, 0)
    return { map, get length() { return map.size }, key: i => [...map.keys()][i] ?? null, getItem: k => map.get(k) ?? null, removeItem: k => map.delete(k),
      setItem(k, v) { if (used() - (map.get(k)?.length || 0) + v.length + (map.has(k) ? 0 : k.length) > max) throw quota(); map.set(k, v) } }
  }
  const big = (id, n) => ({ workouts: [{ id, pad: 'x'.repeat(n) }] })
  const device = storage => new SyncClient({ uid: 'user', storage, onChange: () => {}, initial: { workouts: [] }, api: async () => { throw Error('offline') } })
  const pending = storage => [...storage.map.keys()].filter(k => k.includes(':op:'))

  it('makes room by dropping what can be downloaded again', () => {
    const storage = limited(9000, { 'premium_catalog:user': 'c'.repeat(6000) })
    const client = device(storage)
    enqueueSafely(client, storage, 'save', big('a', 1500))
    expect(storage.map.has('premium_catalog:user')).toBe(false)
    expect(pending(storage)).toHaveLength(1)
    expect(JSON.parse(storage.getItem(client.key)).operations).toHaveLength(1)
  })
  it('keeps a change whose operation was stored even if the journal no longer fits, also after a restart', () => {
    const storage = limited(4000)
    const client = device(storage)
    enqueueSafely(client, storage, 'save', big('a', 1500))       // operation 1.5k + journal 3k: only the operation fits
    expect(client.record.operations).toHaveLength(1)
    const roomier = limited(99999)
    for (const [k, v] of storage.map) roomier.map.set(k, v)
    const again = device(roomier)
    expect(again.record.operations).toHaveLength(1)
  })
  it('refuses with a reason when not even the change fits, and leaves nothing half done', () => {
    const storage = limited(800)
    const client = device(storage)
    expect(() => enqueueSafely(client, storage, 'save', big('a', 1500))).toThrow(expect.objectContaining({ code: 'STORAGE_FULL' }))
    expect(client.record.operations).toHaveLength(0); expect(pending(storage)).toHaveLength(0)
  })
  it('never touches other accounts’ pending changes', () => {
    const storage = limited(800, { 'gym_sync_v2:other:op:1': '{}' })
    const client = device(storage)
    expect(() => enqueueSafely(client, storage, 'save', big('a', 1500))).toThrow()
    expect(storage.map.has('gym_sync_v2:other:op:1')).toBe(true)
  })
})
