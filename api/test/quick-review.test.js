import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { newInstance } from '../lib/premium-model.js';
import { quickReview, checkRaises, applyReview, reviewedSince } from '../lib/quick-review.js';

const TODAY = '2026-12-16';
const ago = n => new Date(Date.parse(TODAY + 'T12:00:00Z') - n * 86400000).toISOString().slice(0, 10);
const sets = (w, r, n = 3, extra = {}) => Array.from({ length: n }, () => ({ w, r, done: true, ...extra }));
const entry = (id, w, r = 8, extra) => ({ id, target: { sets: 3, reps: 8 }, sets: sets(w, r, 3, extra) });
const day = (n, ...entries) => ({ id: 'w' + n, d: ago(n), routineId: 'r1', entries, prs: [] });
const state = over => ({ unit: 'kg', week: { 1: 'r1', 3: 'r1', 5: 'r1' }, routines: [{ id: 'r1', name: 'A', ex: [{ id: '0025' }, { id: '0043' }] }], workouts: [], ...over });
const u = { id: 'm', name: 'Ana', created: ago(200) + 'T10:00:00Z' };

test('the period starts at the last recorded review, or 28 days back when there is none', () => {
  assert.deepEqual(reviewedSince(state(), u, TODAY), { date: ago(28), reviewed: false });
  assert.deepEqual(reviewedSince(state({ routineReviews: { r1: { reviewedAt: ago(20) } }, coachReview: { d: ago(9) } }), { ...u, followUp: { reviews: [{ d: ago(15) }] } }, TODAY), { date: ago(9), reviewed: true });
  assert.equal(reviewedSince(state({ coachReview: { d: ago(400) } }), u, TODAY).date, ago(120), 'never an endless period');
});

test('each exercise is compared with what it was at the last review', () => {
  const r = quickReview({ S: state({ coachReview: { d: ago(14) }, bodyweight: [{ d: ago(20), w: 80 }, { d: ago(1), w: 78.6 }],
    workouts: [day(20, entry('0025', 60), entry('0043', 100)), day(7, entry('0025', 62.5), entry('0043', 95)), day(2, entry('0025', 65), entry('0043', 90))] }), u, today: TODAY });
  const bench = r.lifts.find(l => l.id === '0025'), squat = r.lifts.find(l => l.id === '0043');
  assert.equal(bench.trend, 'up'); assert.deepEqual([bench.from.w, bench.to.w, bench.sessions], [60, 65, 2]);
  assert.equal(squat.trend, 'down');
  assert.equal(r.sessions.done, 2); assert.equal(r.sessions.planned, 6); assert.equal(r.weight.delta, -1.4);
});

test('only finished, not grinding, current exercises can be raised', () => {
  const S = state({ workouts: [day(2, entry('0025', 60), entry('0043', 100, 6), entry('0099', 20)), day(4, entry('0043', 100))] });
  assert.deepEqual(quickReview({ S, u, today: TODAY }).raisable.map(x => x.id), ['0025'], 'missed reps and exercises outside the plan stay');
  const hard = state({ workouts: [day(2, entry('0025', 60, 8, { rpe: 9.5 }))] });
  assert.deepEqual(quickReview({ S: hard, u, today: TODAY }).raisable, []);
});

test('the suggestion never asks for more when there is nothing to go on', () => {
  assert.deepEqual(quickReview({ S: state(), u, today: TODAY }).suggestion, { choice: 'keep', reason: 'no_sessions' });
  const falling = state({ coachReview: { d: ago(10) }, workouts: [day(12, entry('0025', 70), entry('0043', 110)), day(2, entry('0025', 60), entry('0043', 90))] });
  assert.equal(quickReview({ S: falling, u, today: TODAY }).suggestion.choice, 'change');
});

test('a raise must be for an allowed exercise, upwards and in range', () => {
  const review = { unit: 'kg', raisable: [{ id: '0025', w: 60 }, { id: '0031', w: 8 }] };
  assert.deepEqual(checkRaises(review, [{ id: '0025', w: 65 }]).value, { '0025': { w: 65, from: 60 } });
  assert.ok(checkRaises(review, [{ id: '0031', w: 10 }]).value, 'one real step is fine on light dumbbells');
  for (const bad of [[], null, [{ id: '0025', w: 60 }], [{ id: '0025', w: 90 }], [{ id: 'other', w: 65 }], [{ id: '0025', w: '65' }], [null]]) assert.ok(checkRaises(review, bad).error, JSON.stringify(bad));
});

test('applying a review closes the live cycle and leaves routines and history as they were', () => {
  const S = state({ workouts: [day(30, entry('0025', 60)), day(9, entry('0025', 60)), day(2, entry('0025', 60))] });
  const before = JSON.stringify([S.routines, S.workouts, S.week]);
  applyReview(S, { choice: 'raise', raises: { '0025': { w: 65, from: 60 } }, today: TODAY, by: 'tr' });
  assert.equal(S.routineReviews.r1.reviewedAt, TODAY);
  assert.deepEqual(S.coachReview, { d: TODAY, by: 'tr', choice: 'raise' });
  assert.deepEqual(S.coachRaise, { '0025': { w: 65, from: 60, d: TODAY } });
  assert.equal(JSON.stringify([S.routines, S.workouts, S.week]), before);
});

test('a Premium program is a plan: nothing about having none, and its weights are its own', () => {
  const program = JSON.parse(fs.readFileSync(new URL('../lib/premium-official.json', import.meta.url), 'utf8')).programs.find(p => /531|5-3-1|5\/3\/1/.test(p.slug + p.name));
  const premium = { v: 1, history: [], active: newInstance(program, { id: 'pr-1', now: Date.parse(ago(20)), tm: { squat: 100, bench: 70, deadlift: 120, press: 50 } }) };
  const r = quickReview({ S: { ...state({ workouts: [day(2, entry('0025', 60))] }), routines: [], week: {}, premium }, u, today: TODAY });
  assert.equal(r.prescribed, true); assert.equal(r.hasPlan, true); assert.deepEqual(r.raisable, []);
  assert.ok(!r.signals.some(s => s.id === 'no_program'));
});

test('an overdue review is not listed while it is being answered', () => {
  const S = state({ workouts: [60, 50, 40, 30, 20, 10, 2].map(n => day(n, entry('0025', 60))) });
  assert.ok(!quickReview({ S, u, today: TODAY }).signals.some(s => /^review_|^measurement_review/.test(s.id)));
});
