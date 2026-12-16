// Copyright (C) 2026 Juan Jose Perez Sanchez — 2J Fitness Center
// SPDX-License-Identifier: AGPL-3.0-or-later
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { requestState, requestRecipients } from '../lib/review-request.js';
import { applyReview, cycleWeeks } from '../lib/quick-review.js';
import { nextRoutineFacts, checkNext, applyNext } from '../lib/next-routine.js';
import { overviewRow, bucketRows } from '../lib/coach-followup.js';
import { bootSocial, PEOPLE } from './social-http.mjs';

const TODAY = '2026-12-16', NOW = Date.parse(TODAY + 'T12:00:00Z');
const at = (base, n) => new Date(Date.parse(base + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const cfg = id => ({ id, sets: 3, reps: 8, mode: 'reps' });
const work = (d, id = 'r1') => ({ id: 'w' + d + id, d, routineId: id, prs: [], entries: [{ id: '0025', target: { sets: 1, reps: 8 }, sets: [{ w: 60, r: 8, done: true }] }] });
const state = first => ({ unit: 'kg', week: { 1: 'r1' }, programs: [], routines: [{ id: 'r1', name: 'A', ex: [cfg('0025')] }], workouts: [0, 3, 7, 10].map(n => work(at(first, n))) });
const ask = (S, today, u = {}) => requestState({ S, u, today });

test('the button opens when the weeks the trainer set are complete, and not a day before', () => {
  const S = state(at(TODAY, -14));
  applyReview(S, { choice: 'keep', today: TODAY, by: 't', weeks: 5 });
  assert.deepEqual(ask(S, TODAY), { state: 'waiting', from: at(TODAY, 35) });
  assert.equal(ask(S, at(TODAY, 34)).state, 'waiting');
  assert.equal(ask(S, at(TODAY, 35)).state, 'ready');
});

test('it is asked once, and the next review closes it until the following cycle ends', () => {
  const S = state(at(TODAY, -60)), u = {};
  assert.equal(ask(S, TODAY, u).state, 'ready', 'nobody has reviewed it yet: the first cycle counts from the first workout');
  u.reviewRequest = { d: TODAY };
  assert.deepEqual(ask(S, at(TODAY, 3), u), { state: 'sent', at: TODAY });
  applyReview(S, { choice: 'keep', today: TODAY, by: 't', weeks: 6 });
  assert.equal(ask(S, TODAY, u).state, 'waiting', 'reviewed the very same day');
  assert.equal(ask(S, at(TODAY, 42), u).state, 'ready', 'the old request does not count for the new cycle');
});

test('without a started plan there is nothing to ask for', () => {
  assert.deepEqual(ask(null, TODAY), { state: 'none' });
  assert.deepEqual(ask({ routines: [{ id: 'r1', ex: [] }], workouts: [] }, TODAY), { state: 'none' });
});

test('the next routine also starts a cycle of the weeks chosen, even for a routine hardly trained', () => {
  const S = state(at(TODAY, -20)); S.routines.push({ id: 'r2', name: 'B', ex: [cfg('0043')] }); S.week[3] = 'r2';
  const data = nextRoutineFacts({ S, u: { id: 'm' }, today: TODAY });
  const r = checkNext(S, data, { routines: data.routines, starts: [{ id: '0025', w: 62.5 }], swaps: [{ from: '0025', to: '0043' }, { from: 'zz', to: '0025' }] });
  applyNext(S, data, { ...r.value, weeks: 5 }, { today: TODAY, by: 't', now: NOW });
  for (const id of ['r1', 'r2']) assert.equal(S.routineReviews[id].dueOverride, at(TODAY, 35));
  const { cycle } = S.routineVersions.r1.at(-1);
  assert.deepEqual(cycle.starts, { '0025': { w: 62.5, from: 60 } }); assert.deepEqual(cycle.swaps, [{ from: '0025', to: '0043' }]);
  assert.equal(ask(S, at(TODAY, 35)).state, 'ready');
});

test('weeks: whole numbers from 2 to 16; nothing sent keeps the automatic date', () => {
  assert.equal(cycleWeeks(undefined), undefined); assert.equal(cycleWeeks(5), 5);
  for (const bad of [1, 17, 4.5, '5', NaN]) assert.equal(cycleWeeks(bad), null);
});

test('staff see who asked first of all, and who can be renewed', () => {
  const S = state(at(TODAY, -60)), away = structuredClone(S), row = (id, extra, s = S) => overviewRow({ S: s, u: { id, name: id, created: '2026-01-01', ...extra }, today: TODAY });
  S.workouts.push(work(at(TODAY, -2)));
  const asked = row('zoe', { reviewRequest: { d: TODAY } }), other = row('ana');
  assert.equal(row('eva', {}, away).renew, false, 'has not trained for weeks: there is nothing to renew from');
  assert.equal(row('eva', { reviewRequest: { d: TODAY } }, away).renew, true, 'unless they ask for it');
  assert.equal(asked.requested, TODAY); assert.equal(other.requested, null); assert.equal(other.renew, true);
  assert.equal(bucketRows([other, asked]).attention[0].id, 'zoe');
});

test('the member’s trainers are told; with nobody assigned, all of them', () => {
  const users = [{ id: 'm' }, { id: 't1', s: 1 }, { id: 't2', s: 1 }, { id: 't3', s: 1, disabled: true }], staff = u => !!u.s;
  assert.deepEqual(requestRecipients(users, { assignedTrainers: ['t2'] }, staff), ['t2']);
  assert.deepEqual(requestRecipients(users, {}, staff), ['t1', 't2']);
  assert.deepEqual(requestRecipients(users, { assignedTrainers: ['t3'] }, staff), ['t1', 't2'], 'the one they had is gone');
});

const real = new Date().toISOString().slice(0, 10);
const api = await bootSocial({ tag: 'review-request', states: Object.fromEntries(PEOPLE.map(p => [p.id, state(at(real, p.id === 'b' ? -12 : -60))])) });
after(() => api.stop());
const PATH = '/api/review-request', board = async () => { const d = (await api.call('trainer-a', 'GET', '/api/trainer/followup/overview')).data; return [...d.attention, ...d.upcoming, ...d.stable]; };

test('over HTTP: ask, see it on the board, review, and wait again', async () => {
  assert.equal((await api.call(null, 'POST', PATH, {})).status, 401);
  assert.equal((await api.call('b', 'GET', PATH)).data.state, 'waiting');
  assert.equal((await api.call('b', 'POST', PATH, {})).status, 409, 'a member cannot skip the cycle');
  assert.equal((await api.call('trainer-a', 'GET', PATH)).data.state, 'none');
  assert.equal((await api.call('a', 'GET', PATH)).data.state, 'ready');
  assert.deepEqual((await api.call('a', 'POST', PATH, {})).data, { state: 'sent', at: real });
  assert.equal((await api.call('a', 'POST', PATH, {})).data.state, 'sent');
  assert.equal((await board()).find(r => r.id === 'a').requested, real);
  await api.call('a', 'GET', '/api/sync');
  const sync = (await api.call('trainer-a', 'GET', '/api/trainer/followup/quick-review?id=a')).data.sync;
  const send = (n, weeks) => api.call('trainer-a', 'POST', '/api/trainer/followup/quick-review', { id: 'a', choice: 'keep', weeks, operationId: 'review-request-' + n, sync });
  assert.equal((await send(1, 40)).status, 400);
  assert.equal((await send(2, 6)).status, 200);
  assert.deepEqual((await api.call('a', 'GET', PATH)).data, { state: 'waiting', from: at(real, 42) });
  assert.equal((await board()).find(r => r.id === 'a').requested, null);
});
