import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { bootSocial, PEOPLE } from './social-http.mjs';

const today = () => new Date().toISOString().slice(0, 10);
const ago = n => new Date(Date.parse(today() + 'T12:00:00Z') - n * 86400000).toISOString().slice(0, 10);
const S = () => ({ unit: 'kg', week: { 1: 'r1' }, routines: [{ id: 'r1', name: 'A', ex: [{ id: '0025' }] }], programs: [],
  workouts: [9, 2].map(n => ({ id: 'w' + n, d: ago(n), routineId: 'r1', prs: [], entries: [{ id: '0025', target: { sets: 1, reps: 8 }, sets: [{ w: 60, r: 8, done: true }] }] })) });
const api = await bootSocial({ tag: 'quick-review', states: Object.fromEntries(PEOPLE.map(p => [p.id, S()])) });
after(() => api.stop());
const get = async (p, uid) => { const r = await api.call(uid, 'GET', p); return { status: r.status, body: r.data }; };
const post = async (p, uid, b) => { const r = await api.call(uid, 'POST', p, b); return { status: r.status, body: r.data }; };
const stateOf = async uid => { const r = (await get('/api/sync', uid)).body; return { ...r.state, _sync: r.meta }; };
const PATH = '/api/trainer/followup/quick-review';
const read = uid => get(PATH + '?id=a', uid);
const op = (n, sync, extra) => ({ id: 'a', operationId: 'quick-review-' + n, sync, ...extra });

test('only staff can read or answer a review', async () => {
  for (const [uid, want] of [['a', 403], ['b', 403]]) {
    assert.equal((await read(uid)).status, want);
    assert.equal((await post(PATH, uid, op('x', null, { choice: 'keep' }))).status, want);
  }
  assert.equal((await get(PATH + '?id=admin', 'trainer-a')).status, 403, 'staff are not members');
});

test('raise: saved once, the retry of a lost answer is not applied twice, and an old screen is refused', async () => {
  const first = await read('trainer-a');
  assert.equal(first.status, 200); assert.deepEqual(first.body.review.raisable.map(x => x.id), ['0025']);
  const sync = first.body.sync;
  assert.equal((await post(PATH, 'trainer-a', op('bad1', sync, { choice: 'nothing' }))).status, 400);
  assert.equal((await post(PATH, 'trainer-a', op('bad2', sync, { choice: 'raise', raises: [{ id: '0025', w: 200 }] }))).status, 400);
  const body = op('ok1', sync, { choice: 'raise', raises: [{ id: '0025', w: 65 }] });
  const saved = await post(PATH, 'trainer-a', body);
  assert.equal(saved.status, 200); assert.equal(saved.body.raised, 1);
  const state = await stateOf('a');
  assert.equal(state.coachRaise['0025'].w, 65); assert.equal(state.coachReview.choice, 'raise'); assert.equal(state.workouts.length, 2);
  if (state._sync?.enabled) {
    assert.equal((await post(PATH, 'trainer-a', body)).status, 200);
    assert.equal((await stateOf('a'))._sync.revision, state._sync.revision);
    assert.equal((await post(PATH, 'trainer-a', op('old', sync, { choice: 'keep' }))).status, 409);
  }
});

test('with an active follow-up the answer is also part of its history', async () => {
  assert.equal((await post('/api/trainer/followup/start', 'trainer-x', { id: 'b' })).status, 200);
  const d = (await get(PATH + '?id=b', 'trainer-x')).body;
  assert.equal((await post(PATH, 'trainer-x', { ...op('b1', d.sync, { choice: 'keep', note: 'Va bien' }), id: 'b' })).status, 200);
  const m = (await get('/api/trainer/followup/member?id=b', 'trainer-x')).body;
  const event = m.timeline.find(e => e.kind === 'review_keep');
  assert.equal(event?.text, 'Va bien');
  assert.equal(m.followUp.reviews.at(-1).d, today());
});
