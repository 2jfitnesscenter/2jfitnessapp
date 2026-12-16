// Copyright (C) 2026 Juan Jose Perez Sanchez — 2J Fitness Center
// SPDX-License-Identifier: AGPL-3.0-or-later
// What a closed session leaves on the phone: the account's sync journal (a full copy, so nothing done offline is lost and the next sign-in is instant) and a few
// per-account notes. On a shared phone the member can have all of it removed when signing out.

/** Removes every stored entry that belongs to this account (`…:<uid>` or `…:<uid>:…`) and nothing of anyone else's. */
export function forgetAccount(storage, uid) {
  if (!uid) return 0
  const keys = Array.from({ length: storage.length }, (_, i) => storage.key(i)).filter(k => k?.split(':').slice(1).includes(String(uid)))
  for (const key of keys) storage.removeItem(key)
  return keys.length
}
