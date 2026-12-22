// Copyright (C) 2026 Juan Jose Perez Sanchez — 2J Fitness Center
// SPDX-License-Identifier: AGPL-3.0-or-later
// Runs the real server.js on a free port with its own DATA_DIR. Same start rule as webhooks-http.test.js: ready only when THIS child says it listens.
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

export const SECRET = 'e'.repeat(64);
export const members = () => [{ id: 'member-a', name: 'Member A', username: 'membera' }, { id: 'member-b', name: 'Member B', username: 'memberb' }];

export async function startServer(t, { env = {}, states = {}, users = members(), dir = fs.mkdtempSync(path.join(os.tmpdir(), '2j-conn-')) } = {}) {
  fs.writeFileSync(path.join(dir, 'secret'), SECRET, { mode: 0o600 });
  for (const d of ['uploads', 'followup-photos']) fs.mkdirSync(path.join(dir, d), { recursive: true });
  if (!fs.existsSync(path.join(dir, 'db.json'))) fs.writeFileSync(path.join(dir, 'db.json'), JSON.stringify({ users, creds: [], deviceSessions: [], securityEvents: [], subs: [], restAlerts: [], invites: [], recoveries: [], recoveryRequests: [], machineAliases: [] }));
  for (const [uid, state] of Object.entries(states)) fs.writeFileSync(path.join(dir, `state-${uid}.json`), JSON.stringify(state));
  for (let attempt = 0; attempt < 5; attempt++) {
    const port = 40000 + Math.floor(Math.random() * 20000), base = `http://127.0.0.1:${port}`;
    const child = spawn(process.execPath, ['server.js'], { cwd: path.resolve('.'), env: { ...process.env, PORT: String(port), DATA_DIR: dir, RP_ID: 'localhost', ORIGIN: base, ...env }, stdio: ['ignore', 'pipe', 'inherit'] });
    child.stdout.setEncoding('utf8');
    let log = '';
    const ready = await new Promise(done => {
      child.stdout.on('data', c => { log += c; if (log.includes(`gym-api on :${port} `)) done(true); });
      child.once('exit', () => done(false));
      setTimeout(() => done(false), 30000).unref();
    });
    if (!ready) { child.kill(); continue; }
    t.after(() => child.kill());
    const cookie = (uid, sv = 0) => { const p = `${uid}:${Date.now() + 86400000}:${sv}`; return `gymsid=${p}.${crypto.createHmac('sha256', SECRET).update(p).digest('base64url')}`; };
    const call = async (uid, method, p, body, sv = 0) => {
      const r = await fetch(base + p, { method, headers: { 'content-type': 'application/json', ...(uid ? { cookie: cookie(uid, sv) } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
      const text = await r.text(); let data = null; try { data = JSON.parse(text); } catch { /* not json */ }
      return { status: r.status, data, text, headers: r.headers };
    };
    return { dir, base, child, call, cookie, log: () => log };
  }
  throw new Error('could not start the test server on a free port');
}
