// Copyright (C) 2026 Juan Jose Perez Sanchez — 2J Fitness Center
// SPDX-License-Identifier: AGPL-3.0-or-later
// Guards around SyncClient.resolveConflict. They live outside sync-client.js on purpose: the Sync V2
// client is frozen by the release protocol, and nothing here changes what is sent to the server.
//
// Two things used to leave a member stuck behind the conflict dialog with "check your connection":
//  - an expired session (401), which no retry fixes;
//  - a full browser storage: every conflict stores a full recovery copy (local + server) and none
//    was ever removed.
export const RECOVERY_KEEP = 3

const recoveryPrefix = uid => 'gym_sync_v2:' + uid + ':recovery:'

// Removes this account's oldest recovery copies, keeping the newest `keep` plus `protect` (an id).
export function pruneSyncRecoveries(storage, uid, keep, protect = null) {
  const prefix = recoveryPrefix(uid)
  const found = []
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i)
    if (!key?.startsWith(prefix) || key === prefix + protect) continue
    let at = ''
    try { at = JSON.parse(storage.getItem(key))?.createdAt || '' } catch { /* an unreadable copy sorts oldest */ }
    found.push({ key, at })
  }
  found.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0))
  const removed = found.slice(Math.max(0, keep))
  for (const { key } of removed) storage.removeItem(key)
  return removed.length
}

export const isStorageFull = e => !e?.status && (e?.name === 'QuotaExceededError' || e?.name === 'NS_ERROR_DOM_QUOTA_REACHED' || e?.code === 22 || e?.code === 1014)

// Names the failure so the dialog can say what is wrong and offer the right way out.
export function resolveErrorCode(e) {
  if (isStorageFull(e)) return 'STORAGE_FULL'
  if (e?.status === 401) return 'SESSION_EXPIRED'
  if (e?.status) return 'SERVER_ERROR'
  return 'OFFLINE'
}

const tagged = e => Object.assign(e instanceof Error ? e : Error(String(e)), { code: resolveErrorCode(e) })

export async function resolveConflictSafely(client, storage, choice) {
  // Room for the copy this resolution is about to write.
  try { pruneSyncRecoveries(storage, client.uid, RECOVERY_KEEP - 1) } catch { /* storage unavailable: let the resolution report it */ }
  try { await client.resolveConflict(choice); return }
  catch (e) {
    if (!isStorageFull(e)) throw tagged(e)
  }
  // Storage was full. Free the older recovery copies and finish the same resolution once.
  try {
    if (client.record.conflict) {
      // Nothing was decided yet (the write that failed came before the decision): start over.
      pruneSyncRecoveries(storage, client.uid, 0)
      await client.resolveConflict(choice)
    } else {
      // The decision is made in memory and its recovery copy is stored; only saving it failed.
      pruneSyncRecoveries(storage, client.uid, 0, client.record.lastRecovery)
      client.persist(); client.publish()
      if (choice === 'local') await client.sync()
    }
  } catch (e) { throw tagged(e) }
}
