// Copyright (C) 2026 Juan Jose Perez Sanchez — 2J Fitness Center
// SPDX-License-Identifier: AGPL-3.0-or-later
/* One private calendar address per member, in its own file (calendar.json) under DATA_DIR: never in the member state, so outside Sync V2.
   A calendar app cannot send a header, so the address carries the key. The file holds its hash (to find it) and an AES-256-GCM copy (to
   show the address again to its owner), never the key itself. `sv` is the account's session version: "sign out everywhere" ends it. */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { isJsonRecord, readJsonStore } from '../lib/json-store.js';
import { encrypt, decrypt } from '../lib/crypto.js';

const INFO = 'calendar-feed';
const hashOf = token => crypto.createHash('sha256').update(token).digest('hex');

export function createCalendarStore({ dataDir = process.env.DATA_DIR || '/data' } = {}) {
  const FILE = path.join(dataDir, 'calendar.json');
  const state = { feeds: readJsonStore(FILE, { initial: { feeds: [] }, validate: v => isJsonRecord(v) && Array.isArray(v.feeds) }).feeds };
  function save() {
    fs.writeFileSync(FILE + '.tmp', JSON.stringify(state, null, 2), { mode: 0o600 });
    fs.renameSync(FILE + '.tmp', FILE);
  }
  const mine = uid => state.feeds.find(f => f.userId === uid) || null;
  return {
    /** { token, done, createdAt } for its owner, or null. */
    forOwner(uid, sv) {
      const f = mine(uid), token = f && f.sv === sv ? decrypt(f.sealed, INFO) : null;
      return token ? { token, done: f.done, createdAt: f.createdAt } : null;
    },
    byToken: token => { const h = hashOf(token); return state.feeds.find(f => f.hash === h) || null; },
    /** A new address always replaces the previous one. */
    create({ uid, sv, done, now = Date.now() }) {
      const token = 'c2j_' + crypto.randomBytes(32).toString('base64url');
      state.feeds = [...state.feeds.filter(f => f.userId !== uid), { userId: uid, hash: hashOf(token), sealed: encrypt(token, INFO), done: done === true, sv, createdAt: now }];
      save();
      return token;
    },
    removeUser(uid) {
      if (!mine(uid)) return { removed: 0 };
      state.feeds = state.feeds.filter(f => f.userId !== uid); save();
      return { removed: 1 };
    },
    exportUser: uid => { const f = mine(uid); return { active: Boolean(f), ...(f ? { includesFinishedWorkouts: f.done, createdAt: f.createdAt } : {}) }; },
  };
}
