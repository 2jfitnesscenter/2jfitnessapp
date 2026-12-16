// Copyright (C) 2026 Juan Jose Perez Sanchez — 2J Fitness Center
// SPDX-License-Identifier: AGPL-3.0-or-later
// The localStorage the Sync V2 client writes through, storing each workout once.
//
// SyncClient keeps whole copies of the account: the server's, the draft, the recovery copy and two per pending change. Measured in Chrome, 500 workouts left
// room for ONE offline change and 700 for none. The copies differ in a workout or a setting, so on disk they share one pool of workouts. Only the stored
// form changes: the client (frozen by the release protocol) reads and writes the same strings as before, and what reaches the server is byte for byte equal.
//
//   journal   {…, base: null, operations: [], packed: { pool, base, draft, recovery, operations }} — the previous app version ignores `packed`, sees an
//             empty journal and downloads the account again, so a rollback or an old open tab can never upload a state with workouts missing.
//   change    stored under `:opx:` (invisible to the previous version) with every workout that is not in the server's copy inside it. The rest are
//             references to that copy: should one ever be unresolvable it is left out, which a `save` never reads as a deletion (api/lib/sync.js).
import { SyncClient } from './sync-client.js'

const FROM = 100_000          // characters; a smaller account keeps the plain format
const JOURNAL = /^gym_sync_v2:[^:]+$/
const OP = ':op:', OPX = ':opx:'

// 53-bit string hash (cyrb53): tells whether the server copy still holds exactly the referenced workout.
function hash(s) {
  let a = 0xdeadbeef, b = 0x41c6ce57
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677) }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909)
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909)
  return 4294967296 * (2097151 & b) + (a >>> 0)
}

const mapWorkouts = (state, fn) => Array.isArray(state?.workouts) ? { ...state, workouts: fn(state.workouts) } : state
const eachState = (r, fn) => ({
  ...(r.base ? { base: { ...r.base, state: fn(r.base.state) } } : {}),
  draft: fn(r.draft), recovery: fn(r.recovery),
  operations: (r.operations || []).map(op => op.state ? { ...op, state: fn(op.state) } : op),
})

// Workouts are never edited in place (the store clones before changing), so each one is turned into text once and not at every save.
const texts = new WeakMap()
const textOf = w => {
  if (w === null || typeof w !== 'object') return JSON.stringify(w) ?? 'null'
  if (!texts.has(w)) texts.set(w, JSON.stringify(w))
  return texts.get(w)
}
const weight = r => [r.base?.state, r.draft, r.recovery, ...(r.operations || []).map(op => op.state)]
  .reduce((sum, state) => sum + (Array.isArray(state?.workouts) ? state.workouts.reduce((a, w) => a + textOf(w).length, 0) : 0), 0)

// The JSON text of the states with their workouts in one pool.
function pack(states, extra = {}) {
  const index = new Map()
  const packed = eachState(states, state => mapWorkouts(state, list => list.map(w => {
    const key = textOf(w)
    if (!index.has(key)) index.set(key, index.size)
    return index.get(key)
  })))
  // The server keeps the receipts and the client never reads them: up to a thousand, in every envelope.
  if (packed.base?.meta) { const { receipts: _unused, ...meta } = packed.base.meta; packed.base.meta = meta }
  return '{"pool":[' + [...index.keys()].join(',') + '],' + JSON.stringify({ ...packed, ...extra }).slice(1)
}
// `"packed"` goes last, as ready-made text.
const withPacked = (rest, text) => JSON.stringify(rest).slice(0, -1) + ',"packed":' + text + '}'
const unpack = ({ pool, ...packed }) => eachState(packed, state => mapWorkouts(state, list => list.map(i => pool[i])))

const maps = new WeakMap()
const byId = state => {
  if (!state) return new Map()
  if (!maps.has(state)) maps.set(state, new Map((state.workouts || []).map(w => [w.id, w])))
  return maps.get(state)
}
// A reference is [id, hash]; null when the server copy no longer holds that exact workout.
const resolve = ([id, h], server) => { const w = server.get(id); return w && hash(textOf(w)) === h ? w : null }

export function compactStorage(storage, { from = FROM } = {}) {
  let known = { raw: undefined, byId: null }        // the server copy inside the stored journal, by workout id
  const serverCopy = journalKey => {
    const raw = storage.getItem(journalKey)
    if (known.raw !== raw) {
      const r = raw ? JSON.parse(raw) : {}
      const state = r.base ? r.base.state : r.packed ? unpack({ pool: r.packed.pool, base: r.packed.base }).base?.state : null
      known = { raw, byId: byId(state) }
    }
    return known.byId
  }

  const readChange = (key, journalKey) => {
    const plain = storage.getItem(key)
    if (plain != null) return plain
    const raw = storage.getItem(key.replace(OP, OPX))
    if (raw == null) return null
    const op = JSON.parse(raw), server = serverCopy(journalKey)
    return JSON.stringify({ ...op, state: mapWorkouts(op.state, list => list.map(x => Array.isArray(x) ? resolve(x, server) : x).filter(Boolean)) })
  }
  const rebuildable = (key, server) => {
    if (storage.getItem(key) != null) return true
    const raw = storage.getItem(key.replace(OP, OPX))
    return raw != null && (JSON.parse(raw).state?.workouts || []).every(x => !Array.isArray(x) || resolve(x, server))
  }
  const writeChange = (key, value, journalKey) => {
    const op = value.length >= from ? JSON.parse(value) : null
    // Only a `save` keeps the server's workouts it does not mention; every other change carries all of them.
    if (op?.type !== 'save') { storage.setItem(key, value); return }
    const server = serverCopy(journalKey)
    storage.setItem(key.replace(OP, OPX), JSON.stringify({ ...op, state: mapWorkouts(op.state, list => list.map(w => {
      const text = server.has(w.id) && textOf(w)
      return text && textOf(server.get(w.id)) === text ? [w.id, hash(text)] : w
    })) }))
  }

  const changeKeys = journalKey => Array.from({ length: storage.length }, (_, i) => storage.key(i))
    .filter(k => k?.startsWith(journalKey + OP) || k?.startsWith(journalKey + OPX)).map(k => k.replace(OPX, OP))

  const readJournal = key => {
    const raw = storage.getItem(key)
    if (raw == null) return null
    const { packed, ...stored } = JSON.parse(raw)
    let r = stored
    if (packed) {
      const full = unpack(packed), pending = full.operations
      // The previous version wrote over this journal: its copy of the server is newer, the changes it could not see are still ours.
      const overwritten = stored.base || stored.operations?.length
      r = overwritten
        ? { ...stored, operations: [...pending, ...stored.operations], ...(pending.length ? { draft: stored.operations.length ? stored.draft : full.draft } : {}) }
        : { ...stored, base: full.base || null, operations: pending, draft: full.draft, recovery: full.recovery, conflict: packed.conflict }
    }
    // Changes stored by a tab or a moment this journal does not know about. Storage order is arbitrary; revisions say which came first.
    const seen = new Set([...(r.operations || []).map(op => op.operationId), ...(r.superseded || [])])
    const found = changeKeys(key).filter(k => !seen.has(k.slice(key.length + OP.length))).map(k => JSON.parse(readChange(k, key)))
    if (found.length) {
      const operations = [...(r.operations || []), ...found].sort((a, b) => (a.revision ?? -1) - (b.revision ?? -1))
      const last = operations.at(-1)
      r = { ...r, operations, ...(found.includes(last) && last.state ? { draft: last.state } : {}) }
    }
    return JSON.stringify(r)
  }
  const saveJournal = (key, record) => {
    const { base, operations, draft, recovery, conflict, ...rest } = record
    if (weight(record) < from) { storage.setItem(key, JSON.stringify(record)); return }
    const write = kept => {
      const raw = withPacked({ ...rest, base: null, operations: [], draft: null, recovery: null, conflict: null }, pack({ base, operations: kept, draft, recovery }, { conflict }))
      storage.setItem(key, raw)
      known = { raw, byId: byId(base?.state) }
    }
    try { write(operations) } catch (e) {
      // No room: a change whose own record can still be rebuilt from the server copy being saved needs no second copy here (readJournal puts it back).
      const server = byId(base?.state)
      const kept = (operations || []).filter(op => !rebuildable(key + OP + op.operationId, server))
      if (kept.length === (operations || []).length) throw e
      write(kept)
    }
  }

  // `gym_sync_v2:<uid>:recovery:<id>` — the copy kept when a conflict is resolved. createdAt stays readable for pruneSyncRecoveries.
  const readRecovery = key => {
    const raw = storage.getItem(key), r = raw && JSON.parse(raw)
    if (!r?.packed) return raw
    const { packed, ...rest } = r, { base, draft, operations } = unpack(packed)
    return JSON.stringify({ ...rest, local: draft, server: base.state, operations })
  }
  const writeRecovery = (key, value) => {
    if (value.length < from) { storage.setItem(key, value); return }
    const { local, server, operations, ...rest } = JSON.parse(value)
    storage.setItem(key, withPacked(rest, pack({ base: { state: server }, draft: local, operations })))
  }

  const journalOf = key => key.slice(0, key.indexOf(OP))
  return {
    get length() { return storage.length },
    // readJournal already returns every stored change, so listing them too would only make the client read them twice.
    key: i => {
      const key = storage.key(i)?.replace(OPX, OP) ?? null
      return key?.startsWith('gym_sync_v2:') && key.includes(OP) && storage.getItem(journalOf(key)) != null ? null : key
    },
    saveJournal,
    getItem: key => JOURNAL.test(key) ? readJournal(key) : key.includes(OP) ? readChange(key, journalOf(key)) : key.includes(':recovery:') ? readRecovery(key) : storage.getItem(key),
    setItem: (key, value) => JOURNAL.test(key) ? saveJournal(key, JSON.parse(value)) : key.includes(OP) ? writeChange(key, value, journalOf(key))
      : key.includes(':recovery:') ? writeRecovery(key, value) : storage.setItem(key, value),
    removeItem: key => { storage.removeItem(key); if (key.includes(OP)) storage.removeItem(key.replace(OP, OPX)) },
  }
}

// The same client, handing the journal over as it is instead of as one text with every copy written out.
// It also tells "the centre suspended this account" (2J Hub) apart from having no connection. Both live here because sync-client.js itself must stay as it is
// in production: releases refuse any change to the Sync V2 client.
export class CompactSyncClient extends SyncClient {
  constructor({ api, onChange, ...rest }) {
    let suspended = false
    super({ ...rest,
      api: async (...call) => {
        try { const answer = await api(...call); suspended = false; return answer }
        catch (e) { suspended = e.status === 403 && e.data?.reasonCode === 'ADMIN_SUSPENDED'; throw e }
      },
      onChange: (state, status, conflict) => onChange(state, status === 'offline' && suspended ? 'suspended' : status, conflict) })
  }
  persist() { this.storage.saveJournal(this.key, this.record) }
}
