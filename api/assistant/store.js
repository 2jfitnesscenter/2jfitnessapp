// Copyright (C) 2026 Juan Jose Perez Sanchez — 2J Fitness Center
// SPDX-License-Identifier: AGPL-3.0-or-later
/* Connections between a member and an assistant, in their own file (assistants.json) under DATA_DIR: never in the member state, so outside
   Sync V2. Only hashes of the keys are kept. A connection is bound to the account's session version (`sv`), so "sign out everywhere" ends it,
   and ends by itself after GRANT_MS. Refresh rotation follows openGym 1.4.7 api/oauth.js, Copyright (C) 2026 Duarte Santos, AGPL-3.0-or-later. */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { isJsonRecord, readJsonStore } from '../lib/json-store.js';

const DAY = 86400000;
export const GRANT_DAYS = 90;
export const GRANT_MS = GRANT_DAYS * DAY;
export const ACCESS_MS = DAY;
/** A refresh whose answer got lost may be retried with the previous key this long. */
export const GRACE_MS = 60000;
const CLIENTS_MAX = 300, GRANTS_PER_MEMBER = 5;
const newKey = prefix => prefix + crypto.randomBytes(32).toString('base64url');
const hashOf = v => crypto.createHash('sha256').update(String(v)).digest('hex');

export function createAssistantStore({ dataDir = process.env.DATA_DIR || '/data' } = {}) {
  const FILE = path.join(dataDir, 'assistants.json');
  const disk = readJsonStore(FILE, { initial: { clients: [], grants: [] }, validate: v => isJsonRecord(v) && Array.isArray(v.clients) && Array.isArray(v.grants) });
  const state = { clients: disk.clients, grants: disk.grants };
  function save() {
    fs.writeFileSync(FILE + '.tmp', JSON.stringify(state, null, 2), { mode: 0o600 });
    fs.renameSync(FILE + '.tmp', FILE);
  }
  const drop = keep => { const before = state.grants.length; state.grants = state.grants.filter(keep); const removed = before - state.grants.length; if (removed) save(); return removed; };
  function issue(g, now) {
    const access = newKey('a2j_'), refresh = newKey('r2j_');
    g.access = hashOf(access); g.accessUntil = Math.min(now + ACCESS_MS, g.until); g.refresh = hashOf(refresh);
    return { access, refresh, expiresIn: Math.floor((g.accessUntil - now) / 1000), grantId: g.id };
  }
  const view = g => ({ id: g.id, name: g.name, assistant: g.assistant, createdAt: g.createdAt, lastUsedAt: g.lastUsedAt, until: g.until });

  return {
    addClient({ name, redirects, now = Date.now() }) {
      const client = { id: 'c2j_' + crypto.randomBytes(18).toString('base64url'), name, redirects, createdAt: now };
      state.clients.push(client);
      // Anyone can register, so the list is bounded. Dropping an old one ends no connection: a grant stands on its own.
      if (state.clients.length > CLIENTS_MAX) state.clients.splice(0, state.clients.length - CLIENTS_MAX);
      save();
      return client;
    },
    client: id => state.clients.find(c => c.id === id) || null,

    grant({ uid, sv, client, name, assistant, now = Date.now() }) {
      state.grants = state.grants.filter(g => g.until > now);
      const mine = state.grants.filter(g => g.userId === uid).sort((a, b) => (a.lastUsedAt || a.createdAt) - (b.lastUsedAt || b.createdAt));
      const excess = new Set(mine.slice(0, Math.max(0, mine.length - GRANTS_PER_MEMBER + 1)));
      state.grants = state.grants.filter(g => !excess.has(g));
      const g = { id: 'g_' + crypto.randomBytes(9).toString('base64url'), userId: uid, sv, client, name, assistant, createdAt: now, lastUsedAt: null, until: now + GRANT_MS, previous: null, rotatedAt: null };
      state.grants.push(g);
      const keys = issue(g, now); save();
      return keys;
    },
    byAccess: (token, now = Date.now()) => { const h = hashOf(token); return state.grants.find(g => g.access === h && g.accessUntil > now) || null; },
    /** New keys for an old refresh key, or null. `valid(grant)` says whether its account may still use it. */
    refresh({ token, client, valid, now = Date.now() }) {
      const h = hashOf(token), g = state.grants.find(x => x.refresh === h || x.previous === h);
      if (!g || g.client !== client) return null;
      const stale = g.refresh !== h;
      // The previous key again, after its replacement went out: somebody else may hold a copy, so the connection ends for both.
      if (g.until <= now || !valid(g) || (stale && now - g.rotatedAt > GRACE_MS)) { drop(x => x !== g); return null; }
      if (!stale) { g.previous = h; g.rotatedAt = now; }
      const keys = issue(g, now); save();
      return keys;
    },
    touch(g, now = Date.now()) { if (now - (g.lastUsedAt || 0) > 3600000) { g.lastUsedAt = now; save(); } },
    revokeKey: token => { const h = hashOf(token); return drop(g => g.access !== h && g.refresh !== h); },
    end: id => drop(g => g.id !== id),
    disconnect: (uid, id) => drop(g => !(g.userId === uid && g.id === id)) > 0,
    list: (uid, sv, now = Date.now()) => state.grants.filter(g => g.userId === uid && g.sv === sv && g.until > now).map(view),
    removeUser: uid => ({ removed: drop(g => g.userId !== uid) }),
    exportUser: uid => state.grants.filter(g => g.userId === uid).map(view),
  };
}
