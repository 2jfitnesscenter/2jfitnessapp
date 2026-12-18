// Copyright (C) 2026 Juan Jose Perez Sanchez — 2J Fitness Center
// SPDX-License-Identifier: AGPL-3.0-or-later
import { VERSION_CAP } from './next-routine.js';

// V3 routine/program versioning — traceability only, hooked into the trainer's explicit
// "Save" on an existing (id-matched) routine/program, the only overwrite point either one has.
// Snapshots the OLD object under S[key][id] before it's replaced, but only when the content
// that actually matters (everything except id) really changed — a re-save with no edits, or an
// equipment-availability change (never part of a routine/program object to begin with), must
// not spam a new version. Capped per id so a routine saved often over months doesn't grow the
// member's state file without bound; the cap only trims the oldest entries, never the live one.
// Shared by server.js (POST /api/trainer/member-*) and platform-hub/routines.js (F38).
export function snapshotVersionIfChanged(S, key, oldObj, newObj) {
  const strip = o => { const { id, ...rest } = o; return rest; };
  if (JSON.stringify(strip(oldObj)) === JSON.stringify(strip(newObj))) return;
  S[key] = S[key] || {};
  const list = S[key][oldObj.id] = S[key][oldObj.id] || [];
  list.push({ ...oldObj, versionedAt: Date.now() });
  if (list.length > VERSION_CAP) list.splice(0, list.length - VERSION_CAP);
}
