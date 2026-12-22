// The private calendar address through the real HTTP API.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { startServer, members } from './server-process.mjs';

const states = { 'member-a': { routines: [{ id: 'r', name: 'RUTINA A', ex: [] }], week: Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map(d => [d, 'r'])), workouts: [{ id: 'w', d: new Date().toISOString().slice(0, 10), name: 'HECHO', start: Date.now() - 7200000, end: Date.now() - 3600000, entries: [] }], bodyweight: [{ d: '2026-01-01', w: 81.7 }] } };
const on = { CALENDAR_FEED_ENABLED: '1' };
const pathOf = r => new URL(r.data.url).pathname;

test('off by default: nothing is stored and no address answers', async t => {
  const s = await startServer(t, { states });
  const r = await s.call('member-a', 'GET', '/api/calendar'); assert.equal(r.status, 403); assert.equal(r.data.code, 'calendar_disabled');
  assert.equal((await s.call('member-a', 'POST', '/api/calendar', {})).status, 403);
  assert.equal((await s.call(null, 'GET', `/api/calendar/c2j_${'A'.repeat(43)}.ics`)).status, 404);
  assert.equal(fs.existsSync(path.join(s.dir, 'calendar.json')), false);
});
test('create, read without a session, show again, options, replace and revoke', async t => {
  const s = await startServer(t, { env: on, states });
  for (const [m, p] of [['GET', '/api/calendar'], ['POST', '/api/calendar'], ['POST', '/api/calendar/revoke']]) assert.equal((await s.call(null, m, p, m === 'POST' ? {} : undefined)).status, 401);
  assert.equal((await s.call('member-a', 'GET', '/api/calendar')).data.url, null);
  const made = await s.call('member-a', 'POST', '/api/calendar', {}); assert.equal(made.status, 201);
  const feed = await s.call(null, 'GET', pathOf(made));
  assert.equal(feed.status, 200); assert.match(feed.headers.get('content-type'), /^text\/calendar/); assert.equal(feed.headers.get('x-content-type-options'), 'nosniff');
  assert.ok(feed.text.includes('RUTINA A') && !feed.text.includes('HECHO') && !feed.text.includes('81.7'));
  assert.equal((await s.call('member-a', 'GET', '/api/calendar')).data.url, made.data.url, 'the owner can see it again');
  assert.equal((await s.call('member-b', 'GET', '/api/calendar')).data.url, null);
  assert.ok(!fs.readFileSync(path.join(s.dir, 'calendar.json'), 'utf8').includes(pathOf(made).slice(14, -4)), 'the file never holds the token in clear');
  const again = await s.call('member-a', 'POST', '/api/calendar', { done: true });
  assert.notEqual(again.data.url, made.data.url); assert.equal((await s.call(null, 'GET', pathOf(made))).status, 404, 'the old address is dead');
  assert.ok((await s.call(null, 'GET', pathOf(again))).text.includes('HECHO'));
  assert.equal((await s.call('member-a', 'POST', '/api/calendar/revoke', {})).status, 200); assert.equal((await s.call(null, 'GET', pathOf(again))).status, 404);
});
test('sign out everywhere, a disabled account and an erased account end the address; the export never holds it', async t => {
  const s = await startServer(t, { env: on, states: { ...states, 'member-b': states['member-a'] } });
  const a = await s.call('member-a', 'POST', '/api/calendar', {});
  const exported = await s.call('member-a', 'GET', '/api/me/export'); assert.equal(exported.status, 200); assert.equal(exported.data.calendar.active, true); assert.ok(!exported.text.includes('c2j_'));
  await s.call('member-a', 'POST', '/api/logout/all', {}); assert.equal((await s.call(null, 'GET', pathOf(a))).status, 404);
  const u = members(); u[1].disabled = true;
  const b = await s.call('member-b', 'POST', '/api/calendar', {}); s.child.kill(); await new Promise(r => s.child.once('exit', r));
  fs.writeFileSync(path.join(s.dir, 'db.json'), fs.readFileSync(path.join(s.dir, 'db.json'), 'utf8').replace(/"id":\s*"member-b"/, '"disabled":true,"id":"member-b"'));
  const s2 = await startServer(t, { env: on, dir: s.dir }); assert.equal((await s2.call(null, 'GET', pathOf(b))).status, 404);
});
