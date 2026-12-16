// Copyright (C) 2026 Juan Jose Perez Sanchez — 2J Fitness Center
// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import { tempData } from './helpers.mjs';

/* Claude on the next routine: what it is sent, what may come back and what is thrown away. The provider is a fake. */
tempData();
const trainerAI = await import('../coach/trainer-ai.js');
const ai = await import('../coach/next-routine-ai.js');
const fact = (status, w) => ({ status, n: 6, first: { w, r: 8 }, last: { w, r: 7, d: '2026-12-10', rpe: 9 }, load: w, pct: 0, ready: false, again: false });
const data = { unit: 'kg', sessions: 14, from: '2026-11-01', to: '2026-12-16', customEx: [{ id: 'cx1', n: 'Remo de LAURA' }],
  routines: [{ id: 'secret-routine-id', name: 'Rutina de Laura', ex: [{ id: '0025', sets: 4, reps: 8, note: 'hernia' }, { id: '0031', sets: 3, reps: 10 }, { id: 'cx1', sets: 3, reps: 10 }] }],
  facts: { '0025': fact('stalled', 60), '0031': fact('up', 30), cx1: { status: 'none', n: 0 } }, loads: { '0025': { w: 60, r: 7 }, '0031': { w: 30, r: 10 } } };
const K = i => 'secret-routine-id:' + i;
const rows = [{ key: K(0), id: '0025', sets: 5, reps: 5, w: 55, action: 'reset', options: ['0289', 'no-existe'] }, { key: K(1), id: '0031', sets: 3, reps: 10, w: null, action: 'keep', options: ['0294'] }, { key: K(2), id: 'cx1', sets: 3, reps: 10, action: 'keep', options: [] }];
const member = { name: 'Laura Gómez' };
const build = over => ai.buildFacts({ data, rows, request: 'Laura quiere sesiones más cortas', member, ...over });

test('the payload has exercises and results, and nothing that says who it is', () => {
  const { facts } = build(), text = JSON.stringify(facts);
  assert.equal(facts.rows.length, 3); assert.deepEqual(facts.rows[0].now, { sets: 5, reps: 5, weight: 55 }); assert.equal(facts.rows[0].was.sets, 4);
  assert.deepEqual(facts.rows[0].options.map(o => o.id), ['0289']); assert.equal(facts.rows[0].result.status, 'stalled');
  assert.equal(facts.request, 'quiere sesiones más cortas');
  for (const s of ['Laura', 'LAURA', 'Gómez', 'secret-routine-id', 'hernia', '2026-']) assert.equal(text.includes(s), false, s);
});

test('rows that are not in the plan do not get in', () => {
  assert.equal(build({ rows: [{ key: 'otra:0', id: '0025', sets: 1, reps: 1 }, { key: K(0), id: 'nope', sets: 1, reps: 1 }] }).facts.rows.length, 0);
  assert.equal(build({ rows: null }).facts.rows.length, 0);
});

test('only real, offered and sane changes come back', () => {
  const { facts, keys } = build(), v = changes => ai.validateNext({ next_routine: 1, summary: 'Listo', changes }, facts, keys);
  assert.deepEqual(v([{ key: 'a1', sets: 3, reps: 6, why: 'Menos tiempo' }]).value.changes, [{ key: K(0), sets: 3, reps: 6, why: 'Menos tiempo' }]);
  assert.deepEqual(v([{ key: 'a2', id: '0294', why: 'Variedad' }, { key: 'a3', remove: true, why: 'Sobra' }]).value.changes, [{ key: K(1), id: '0294', why: 'Variedad' }, { key: K(2), remove: true, why: 'Sobra' }]);
  assert.deepEqual(v([{ key: 'a1', id: '0043', why: 'x' }, { key: 'zz', sets: 2, why: 'x' }, { key: 'a1', sets: 30, why: 'x' }, { key: 'a1', weight: 300, why: 'x' }, { key: 'a1', sets: 3 }, { key: 'a1', why: 'nada' }]).value.changes, []);
  assert.deepEqual(v([{ key: 'a1', weight: 50, why: 'Más suave' }]).value.changes, [{ key: K(0), w: 50, why: 'Más suave' }]);
  assert.deepEqual(v([{ key: 'a2', id: '0294', weight: 20, why: 'x' }]).value.changes, [{ key: K(1), id: '0294', why: 'x' }], 'no invented weight for a new exercise');
  assert.equal(ai.validateNext({ changes: [] }, facts, keys).ok, false); assert.equal(ai.validateNext({ next_routine: 1, changes: 'x' }, facts, keys).ok, false);
  assert.deepEqual(v([1, 2, 3].map(i => ({ key: 'a' + i, remove: true, why: 'x' }))).value.changes, [], 'it cannot empty a routine');
});

test('off until connected; then it uses the model chosen for the trainer panel', async () => {
  const { facts, keys } = build();
  assert.throws(() => ai.enqueue('tr', 'u1', facts, 'es', keys), e => e.code === 'off');
  trainerAI.save({ enabled: true, model: 'claude-test' }); trainerAI.setSetupToken('fake-token');
  const calls = [];
  ai.setAdapterForTests({ invoke: async a => { calls.push(a); return { code: 0, text: 'x {"next_routine":1,"summary":"Más corta","changes":[{"key":"a1","sets":3,"why":"Menos tiempo"}]}', stderr: '' }; } });
  const { id } = ai.enqueue('tr', 'u1', facts, 'es', keys);
  assert.throws(() => ai.enqueue('tr', 'u1', facts, 'es', keys), e => e.code === 'busy');
  let s; for (let i = 0; i < 200 && (s = ai.status('tr', 'u1')).job; i++) await new Promise(r => setTimeout(r, 15));
  assert.equal(s.result.id, id); assert.equal(s.result.summary, 'Más corta'); assert.deepEqual(s.result.changes, [{ key: K(0), sets: 3, why: 'Menos tiempo' }]);
  assert.equal(calls[0].model, 'claude-test'); assert.equal(calls[0].prompt.includes('Laura'), false);
});
