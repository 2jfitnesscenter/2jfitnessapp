import test from 'node:test';
import assert from 'node:assert/strict';
import { dropProgram, dropRoutines, mergeIntoProgram } from '../lib/plan-organize.js';

const R = (id, over = {}) => ({ id, name: id.toUpperCase(), ex: [{ id: '0025', sets: 3, reps: 8 }], ...over });
const plan = (over = {}) => ({
  routines: [R('a'), R('b'), R('c'), R('d')],
  programs: [
    { id: 'p1', name: 'Uno', routineIds: ['a', 'b'], week: { 1: 'a', 3: 'b' }, activatedAt: 111 },
    { id: 'p2', name: 'Dos', routineIds: ['b', 'c'], week: { 1: 'b', 5: 'c' }, image: 'm2' },
  ],
  activeProgramId: 'p1', week: { 2: 'd' }, dayPlan: { '2026-12-20': 'a', '2026-12-21': 'rest' },
  workouts: [{ id: 'w1', routineId: 'a' }], ...over,
});
const keeper = () => { const kept = []; return Object.assign((key, before) => kept.push([key, before.id]), { kept }); };

test('deleting a program leaves its routines loose and the member without an active one', () => {
  const S = plan(), keep = keeper();
  assert.deepEqual(dropProgram(S, 'p1', {}, keep), { routinesRemoved: 0 });
  assert.deepEqual(S.programs.map(p => p.id), ['p2']);
  assert.equal(S.activeProgramId, null);
  assert.equal(S.routines.length, 4);
  assert.deepEqual(keep.kept, [['programVersions', 'p1']]);
});

test('deleting a program that is not the active one leaves the active one alone', () => {
  const S = plan();
  dropProgram(S, 'p2', {}, keeper());
  assert.equal(S.activeProgramId, 'p1');
});

test('deleting a program with its routines spares the ones another program uses, and the workouts', () => {
  const S = plan();
  assert.deepEqual(dropProgram(S, 'p1', { withRoutines: true }, keeper()), { routinesRemoved: 1 });
  assert.deepEqual(S.routines.map(r => r.id), ['b', 'c', 'd']);
  assert.deepEqual(S.programs[0].routineIds, ['b', 'c']);
  assert.deepEqual(S.dayPlan, { '2026-12-21': 'rest' });
  assert.deepEqual(S.workouts, [{ id: 'w1', routineId: 'a' }]);
});

test('an unknown program is reported, not guessed', () => {
  const S = plan(), before = JSON.stringify(S);
  assert.equal(dropProgram(S, 'nope', { withRoutines: true }, keeper()), null);
  assert.equal(JSON.stringify(S), before);
});

test('several routines leave at once, from the weekly maps and the programs too', () => {
  const S = plan();
  assert.deepEqual(dropRoutines(S, ['a', 'b', 'nope'], keeper()), ['a', 'b']);
  assert.deepEqual(S.programs.map(p => p.routineIds), [[], ['c']]);
  assert.deepEqual(S.programs[1].week, { 5: 'c' });
  assert.equal(S.activeProgramId, null);
});

test('routines become a new program that keeps the days they already had', () => {
  const S = plan();
  const { program } = mergeIntoProgram(S, { name: '  Fuerza ', routineIds: ['d', 'c', 'd'] }, keeper());
  assert.equal(program.name, 'Fuerza');
  assert.deepEqual(program.routineIds, ['d', 'c']);
  assert.deepEqual(program.week, { 2: 'd' });
  assert.equal(S.programs.length, 3);
  assert.equal(S.activeProgramId, 'p1', 'grouping does not change what the member is following');
  assert.equal(S.routines.length, 4, 'the same routines, not copies');
});

test('adding routines to an existing program keeps everything else it had', () => {
  const S = plan(), keep = keeper();
  const { program } = mergeIntoProgram(S, { programId: 'p2', routineIds: ['d'] }, keep);
  assert.deepEqual(program, { id: 'p2', name: 'Dos', routineIds: ['b', 'c', 'd'], week: { 1: 'b', 2: 'd', 5: 'c' }, image: 'm2' });
  assert.deepEqual(keep.kept, [['programVersions', 'p2']]);
});

test('joining two programs: no repeated routine, busy days win, and the result takes over as the active one', () => {
  const S = plan(), keep = keeper();
  const { program } = mergeIntoProgram(S, { programId: 'p2', programIds: ['p1', 'p2'] }, keep);
  assert.deepEqual(program.routineIds, ['b', 'c', 'a']);
  assert.deepEqual(program.week, { 1: 'b', 5: 'c' }, 'Monday was taken, and b already has its day');
  assert.deepEqual(S.programs.map(p => p.id), ['p2']);
  assert.equal(S.activeProgramId, 'p2');
  assert.equal(S.programs[0].activatedAt, 111);
  assert.deepEqual(keep.kept, [['programVersions', 'p2'], ['programVersions', 'p1']]);
});

test('restrictions declared in any part follow into the result, and a veto writes nothing', () => {
  const S = plan(); S.routines[0].meta = { goal: 'strength', level: 'beginner', restrictions: ['knee'] };
  S.programs[1].meta = { goal: 'hypertrophy', level: 'intermediate', restrictions: ['back'] };
  const before = JSON.stringify(S);
  let seen;
  const veto = mergeIntoProgram(S, { programId: 'p2', routineIds: ['a'] }, keeper(), p => { seen = p.meta; return { status: 400, error: 'x' }; });
  assert.deepEqual(seen, { goal: 'hypertrophy', level: 'intermediate', restrictions: ['back', 'knee'] });
  assert.deepEqual(veto, { status: 400, error: 'x' });
  assert.equal(JSON.stringify(S), before);
});

test('what cannot be joined is refused without touching the plan', () => {
  const S = plan(); S.programs.push({ id: 'g', name: 'Oficial', source: 'guided-v2', routineIds: ['d'], weeks: [] });
  const before = JSON.stringify(S);
  for (const [status, body] of [
    [409, { programId: 'g', routineIds: ['a'] }], [409, { programId: 'p1', programIds: ['g'] }],
    [404, { programId: 'nope', routineIds: ['a'] }], [404, { programId: 'p1', programIds: ['nope'] }],
    [400, { name: ' ', routineIds: ['a'] }], [400, { name: 'X', routineIds: ['ajena'] }], [400, { name: 'X' }], [400, { programId: 'p1' }],
  ]) assert.equal(mergeIntoProgram(S, body, keeper()).status, status, JSON.stringify(body));
  assert.equal(JSON.stringify(S), before);
});
