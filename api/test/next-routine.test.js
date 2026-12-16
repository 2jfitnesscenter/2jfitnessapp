// Copyright (C) 2026 Juan Jose Perez Sanchez — 2J Fitness Center
// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import { nextRoutineFacts, checkNext, applyNext, restoreVersion, VERSION_CAP } from '../lib/next-routine.js';
import { quickReview, applyReview } from '../lib/quick-review.js';

const TODAY = '2026-12-16', NOW = Date.parse(TODAY + 'T12:00:00Z');
const ago = n => new Date(NOW - n * 86400000).toISOString().slice(0, 10);
const sets = (w, r, extra = {}) => Array.from({ length: 3 }, () => ({ w, r, done: true, ...extra }));
const entry = (id, w, r = 8, extra) => ({ id, target: { sets: 3, reps: 8 }, sets: sets(w, r, extra) });
const day = (n, ...entries) => ({ id: 'w' + n, d: ago(n), routineId: 'r1', entries, prs: [] });
const weeks = [28, 24, 20, 16, 12, 8, 4];
const cfg = id => ({ id, sets: 3, reps: 8, mode: 'reps' });
const state = over => ({ unit: 'kg', week: { 1: 'r1' }, programs: [], routines: [{ id: 'r1', name: 'A', ex: [cfg('0025'), cfg('0031')] }],
  workouts: weeks.map((n, i) => day(n, entry('0025', 60 + i * 2.5), entry('0031', 30, 7))), ...over });
const u = { id: 'm', name: 'Ana', created: ago(200) + 'T10:00:00Z' };
const facts = (S, routineId) => nextRoutineFacts({ S, u, today: TODAY, routineId });
const body = (d, over = {}) => ({ routines: d.routines.map(r => ({ id: r.id, name: r.name, ex: r.ex })), starts: [], resets: [], ...over });

test('each exercise is told apart: going up, stuck, or too few sessions to say', () => {
  const S = state(); S.routines[0].ex.push(cfg('0043')); S.workouts.at(-1).entries.push(entry('0043', 100));
  const d = facts(S);
  assert.equal(d.kind, 'routines'); assert.equal(d.sessions, 7); assert.equal(d.from, ago(28));
  assert.equal(d.facts['0025'].status, 'up'); assert.equal(d.facts['0025'].ready, true);
  assert.deepEqual([d.facts['0025'].first.w, d.facts['0025'].last.w], [60, 75]);
  assert.equal(d.facts['0031'].status, 'stalled'); assert.equal(d.facts['0031'].ready, false, 'one rep short in every set');
  assert.equal(d.facts['0043'].status, 'few');
  assert.equal(d.loads['0043'].w, 100);
});

test('a lift that goes down is stuck, and one with no sessions says so', () => {
  const S = state({ workouts: [12, 8, 4].map((n, i) => day(n, entry('0025', 70 - i * 5))) });
  assert.equal(facts(S).facts['0025'].status, 'stalled');
  assert.equal(facts(S).facts['0031'].status, 'none');
});

test('answering the one-minute review first does not hide the stage', () => {
  const S = state();
  applyReview(S, { choice: 'change', today: TODAY, by: 't' });
  assert.ok(quickReview({ S, u, today: TODAY }));
  assert.equal(facts(S).sessions, 7); assert.equal(facts(S).facts['0031'].status, 'stalled');
});

test('it covers the active program, or the one routine asked for', () => {
  const S = state({ activeProgramId: 'p', programs: [{ id: 'p', name: 'Plan', routineIds: ['r2', 'r1'] }] });
  S.routines.push({ id: 'r2', name: 'B', ex: [cfg('0043')] }, { id: 'r3', name: 'Suelta', ex: [cfg('0043')] });
  const d = facts(S);
  assert.deepEqual([d.kind, d.planId, d.name, d.routines.map(r => r.id)], ['program', 'p', 'Plan', ['r2', 'r1']]);
  assert.deepEqual(facts(S, 'r3').routines.map(r => r.id), ['r3']);
  assert.deepEqual(facts(S, 'zz'), { reason: 'no_routine' });
});

test('programs that set their own weights are left alone', () => {
  const official = state({ activeProgramId: 'p', programs: [{ id: 'p', name: 'Plan', routineIds: ['r1'], routineSnapshots: { x: {} }, weeks: [{ sessions: [] }] }] });
  assert.deepEqual(facts(official), { reason: 'prescribed' });
  assert.deepEqual(facts(state({ routines: [] })), { reason: 'no_routine' });
});

test('approving keeps the old routine with its dates and results, and starts the new one', () => {
  const S = state(), d = facts(S), old = structuredClone(S.routines[0]), log = structuredClone(S.workouts);
  const ex = [{ ...cfg('0025'), sets: 4, reps: 5 }, cfg('0294')];
  const r = checkNext(S, d, body(d, { routines: [{ id: 'r1', name: 'A2', ex }], starts: [{ id: '0025', w: 67.5 }], resets: ['0025'] }));
  assert.equal(r.error, undefined);
  applyNext(S, d, r.value, { today: TODAY, by: 'trainer-a', now: NOW });
  assert.equal(S.routines[0].id, 'r1'); assert.equal(S.routines[0].name, 'A2'); assert.deepEqual(S.routines[0].ex, ex);
  const v = S.routineVersions.r1.at(-1);
  assert.deepEqual(v.ex, old.ex); assert.equal(v.versionedAt, NOW);
  assert.deepEqual([v.cycle.from, v.cycle.to, v.cycle.sessions, v.cycle.by, v.cycle.resets], [ago(28), TODAY, 7, 'trainer-a', ['0025']]);
  assert.deepEqual(v.cycle.results['0031'], { status: 'stalled', first: { w: 30, r: 7 }, last: { w: 30, r: 7 } });
  assert.deepEqual(S.coachRaise['0025'], { w: 67.5, from: 75, d: TODAY, exact: true });
  assert.equal(S.coachReview.choice, 'change'); assert.deepEqual(S.workouts, log, 'the history is never touched');
  const again = facts(S);
  assert.equal(again.sessions, 0, 'a new stage starts'); assert.equal(again.facts['0025'].status, 'none');
});

test('a lift that was already eased in the last stage is marked', () => {
  const S = state({ routineVersions: { r1: [{ id: 'r1', ex: [], versionedAt: NOW - 30 * 86400000, cycle: { resets: ['0031'] } }] } });
  assert.equal(facts(S).facts['0031'].again, true); assert.equal(facts(S).facts['0025'].again, false);
});

test('an unspent weight of an exercise that leaves the plan is dropped', () => {
  const S = state({ coachRaise: { '0031': { w: 35, from: 30, d: ago(1) } } }), d = facts(S);
  applyNext(S, d, checkNext(S, d, body(d, { routines: [{ id: 'r1', name: 'A', ex: [cfg('0025')] }] })).value, { today: TODAY, by: 't', now: NOW });
  assert.equal(S.coachRaise['0031'], undefined);
});

test('nothing outside the plan, the library or a sane range gets in', () => {
  const S = state(), d = facts(S), bad = over => checkNext(S, d, body(d, over)).error;
  assert.ok(bad({ routines: [] }));
  assert.ok(bad({ routines: [{ id: 'zz', name: 'A', ex: [cfg('0025')] }] }), 'a routine of nobody');
  assert.ok(bad({ routines: [{ id: 'r1', name: 'A', ex: [] }] }));
  assert.ok(bad({ routines: [{ id: 'r1', name: 'A', ex: [cfg('nope')] }] }));
  assert.ok(bad({ routines: [{ id: 'r1', name: 'A', ex: [{ ...cfg('0025'), sets: 99 }] }] }));
  assert.ok(bad({ routines: [{ id: 'r1', name: 'A', ex: [{ ...cfg('0025'), reps: 0 }] }] }));
  assert.ok(bad({ starts: [{ id: '0025', w: 200 }] }));
  assert.ok(bad({ starts: [{ id: '0043', w: 50 }] }), 'never trained: there is nothing to start from');
  assert.equal(bad({ starts: [{ id: '0025', w: 65 }] }), undefined);
});

test('a declared restriction still wins', () => {
  const S = state(); S.routines[0].meta = { goal: 'hypertrophy', level: 'intermediate', restrictions: ['no-overhead'] };
  const d = facts(S), r = checkNext(S, d, body(d, { routines: [{ id: 'r1', name: 'A', ex: [cfg('0025'), cfg('1456')] }] }));
  assert.match(r.error || '', /restricci/);
});

test('an earlier routine can be recovered, and what it replaces is kept too', () => {
  const S = state(), d = facts(S), ex = structuredClone(S.routines[0].ex);
  applyNext(S, d, checkNext(S, d, body(d, { routines: [{ id: 'r1', name: 'A2', ex: [cfg('0025')] }], starts: [{ id: '0025', w: 65 }] })).value, { today: TODAY, by: 't', now: NOW });
  assert.equal(restoreVersion(S, { routineId: 'r1', versionedAt: 1, now: NOW + 1 }), false);
  assert.equal(restoreVersion(S, { routineId: 'r1', versionedAt: NOW, now: NOW + 1 }), true);
  assert.deepEqual(S.routines[0].ex, ex); assert.equal(S.routines[0].name, 'A'); assert.equal(S.routines[0].cycle, undefined); assert.equal(S.routines[0].versionedAt, undefined);
  assert.equal(S.routineVersions.r1.at(-1).name, 'A2'); assert.equal(S.coachRaise['0025'], undefined);
  S.routineVersions.r1 = Array.from({ length: VERSION_CAP }, (_, i) => ({ id: 'r1', name: 'v' + i, ex, versionedAt: i + 1 }));
  restoreVersion(S, { routineId: 'r1', versionedAt: 1, now: NOW });
  assert.equal(S.routineVersions.r1.length, VERSION_CAP);
});
