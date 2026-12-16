// Copyright (C) 2026 Juan Jose Perez Sanchez — 2J Fitness Center
// SPDX-License-Identifier: AGPL-3.0-or-later
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { bootSocial, PEOPLE } from './social-http.mjs';

const ago = n => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
const cfg = id => ({ id, sets: 3, reps: 8, mode: 'reps' });
const S = () => ({ unit: 'kg', bodyweight: [{ d: ago(1), w: 81.37 }], week: { 1: 'r1' }, routines: [{ id: 'r1', name: 'A', ex: [cfg('0025')] }], programs: [],
  workouts: [12, 9, 5, 2].map((n, i) => ({ id: 'w' + n, d: ago(n), routineId: 'r1', prs: [], entries: [{ id: '0025', target: { sets: 1, reps: 8 }, sets: [{ w: 60 + i * 5, r: 8, done: true }] }] })) });
const api = await bootSocial({ tag: 'next-routine', states: Object.fromEntries(PEOPLE.map(p => [p.id, S()])) });
after(() => api.stop());
const PATH = '/api/trainer/next-routine';
const read = (uid, q = '?id=a') => api.call(uid, 'GET', PATH + q);
const post = (uid, p, b) => api.call(uid, 'POST', p, b);
const stateOf = async uid => { const r = (await api.call(uid, 'GET', '/api/sync')).data; return { ...r.state, _sync: r.meta }; };
const op = (n, sync, extra) => ({ id: 'a', operationId: 'next-routine-' + n, sync, ...extra });
const plan = { routines: [{ id: 'r1', name: 'A2', ex: [{ ...cfg('0025'), sets: 4, reps: 5 }] }], starts: [{ id: '0025', w: 65 }], resets: ['0025'] };

test('only staff can see, approve or recover a routine', async () => {
  for (const uid of ['a', 'b']) {
    assert.equal((await read(uid)).status, 403);
    assert.equal((await post(uid, PATH, op('x', null, plan))).status, 403);
    assert.equal((await post(uid, '/api/trainer/routine-restore', op('y', null, { routineId: 'r1', versionedAt: 1 }))).status, 403);
  }
  assert.equal((await read('trainer-a', '?id=admin')).status, 403, 'staff are not members');
});

test('the AI is for staff only and says so when it is not connected', async () => {
  const rows = [{ key: 'r1:0', id: '0025', sets: 3, reps: 8 }];
  for (const uid of ['a', 'b']) { assert.equal((await post(uid, PATH + '/ai', { id: 'a', rows })).status, 403); assert.equal((await read(uid, '/ai?id=a')).status, 403); }
  const off = await post('trainer-a', PATH + '/ai', { id: 'a', rows });
  assert.equal(off.status, 503); assert.equal(off.data.code, 'off');
  assert.equal((await post('trainer-a', PATH + '/ai', { id: 'a', rows: [] })).status, 400);
  assert.equal((await read('trainer-a', '/ai?id=a')).data.job, null);
});

test('approve once, refuse an old screen, then recover the routine that ended', async () => {
  await stateOf('a');      // opens the member's synced state, as their phone does
  const first = await read('trainer-a');
  assert.equal(first.status, 200); assert.equal(first.data.next.facts['0025'].status, 'up'); assert.equal(first.data.next.sessions, 4);
  assert.equal(JSON.stringify(first.data).includes('81.37'), false, 'the body weight stays out');
  const sync = first.data.sync;
  assert.equal((await post('trainer-a', PATH, op('bad', sync, { ...plan, starts: [{ id: '0025', w: 300 }] }))).status, 400);
  assert.equal((await stateOf('a')).routines[0].name, 'A', 'nothing was saved');
  const saved = await post('trainer-a', PATH, op('ok', sync, plan));
  assert.equal(saved.status, 200);
  const state = await stateOf('a');
  assert.equal(state.routines[0].name, 'A2'); assert.equal(state.coachRaise['0025'].w, 65); assert.equal(state.workouts.length, 4);
  if (state._sync?.enabled) {
    assert.equal((await post('trainer-a', PATH, op('ok', sync, plan))).status, 200, 'the retry of a lost answer');
    assert.equal((await stateOf('a'))._sync.revision, state._sync.revision);
    assert.equal((await post('trainer-a', PATH, op('old', sync, plan))).status, 409);
  }
  const versions = (await api.call('trainer-a', 'GET', '/api/trainer/routine-versions?memberId=a&routineId=r1')).data.versions;
  assert.equal(versions[0].cycle.sessions, 4);
  const back = await post('trainer-a', '/api/trainer/routine-restore', op('back', saved.data.sync, { routineId: 'r1', versionedAt: versions[0].versionedAt }));
  assert.equal(back.status, 200); assert.equal((await stateOf('a')).routines[0].name, 'A');
  assert.equal((await post('trainer-a', '/api/trainer/routine-restore', op('gone', back.data.sync, { routineId: 'r1', versionedAt: 5 }))).status, 404);
});
