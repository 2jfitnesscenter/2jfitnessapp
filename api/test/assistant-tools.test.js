// What an assistant can read (assistant/tools.js): training only, by allowlist.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TOOLS, runTool } from '../assistant/tools.js';

const P = 'PRIVATE-CANARY', NOW = Date.parse('2026-11-04T10:00:00Z');
const set = (w, r, over = {}) => ({ w, r, done: true, note: P, hr: P, ...over });
const S = {
  unit: 'kg', lang: 'es', targetW: P, bodyweight: [{ d: '2026-11-01', w: 81.7, n: P }], measurements: [{ x: P }], health: { hr: P }, dayNotes: { '2026-11-04': P },
  coach: { profile: { injuries: P } }, exerciseNotes: { '0025': P }, followUp: P, photos: [P], customEx: [{ id: 'mine', n: 'Remo propio', note: P, img: P }],
  routines: [{ id: 'r', name: 'Empuje', note: P, desc: P, ex: [{ id: '0025', sets: 3, reps: 8, weight: 60, note: P, tip: P }, { id: 'mine', sets: 2, mode: 'time', sec: 40 }] }],
  week: { 3: 'r' }, programs: [], dayPlan: { '2026-11-05': 'r' },
  workouts: [
    { id: 'w1', d: '2026-10-28', name: 'Empuje', start: NOW - 7 * 864e5, end: NOW - 7 * 864e5 + 36e5, note: P, hr: { avg: P }, photos: [P], bw: 81.7, kcal: P, entries: [{ id: '0025', note: P, sets: [set(20, 10, { type: 'warmup' }), set(60, 8), { w: 200, r: 1, done: false }] }] },
    { id: 'w2', d: '2026-11-04', name: 'Empuje', start: NOW - 36e5, end: NOW, entries: [{ id: '0025', sets: [set(62.5, 8), set(62.5, 20)] }] },
  ],
};
const run = (name, args = {}) => runTool(S, name, args, NOW);

test('no tool ever returns body weight, health, notes, photos or personal data', () => {
  const all = [run('list_routines'), run('week_plan'), run('list_workouts'), run('get_workout', { id: 'w1' }), run('trained_exercises'), run('exercise_progress', { exercise: '0025' })];
  assert.equal(all.length, TOOLS.length); const text = JSON.stringify(all);
  assert.ok(!text.includes(P)); assert.ok(!text.includes('81.7'));
});
test('routines and the week plan, with names a person recognises', () => {
  const [r] = run('list_routines').routines;
  assert.match(r.exercises[0].name, /press de banca/i); assert.deepEqual({ ...r.exercises[0], name: 0 }, { id: '0025', name: 0, sets: 3, reps: 8, weight: 60 });
  assert.deepEqual(r.exercises[1], { id: 'mine', name: 'Remo propio', sets: 2, mode: 'time', sec: 40 });
  const { days } = run('week_plan'); assert.equal(days.length, 7); assert.equal(days[0].date, '2026-11-04');
  assert.deepEqual(days.filter(d => d.routine).map(d => d.date), ['2026-11-04', '2026-11-05']);
});
test('workouts: newest first, only done sets, volume without warm-ups, bounded pages', () => {
  const { workouts } = run('list_workouts'); assert.deepEqual(workouts.map(w => w.id), ['w2', 'w1']);
  assert.equal(workouts[1].volume, 480); assert.equal(workouts[1].minutes, 60);
  assert.deepEqual(run('list_workouts', { before: '2026-11-04' }).workouts.map(w => w.id), ['w1']);
  const w = run('get_workout', { id: 'w1' }).workout; assert.deepEqual(w.exercises[0].sets, [{ w: 20, r: 10, type: 'warmup' }, { w: 60, r: 8 }]);
  assert.ok(run('get_workout', { id: 'nope' }).error);
});
test('progress: best set and estimated maximum per session, by id or by name', () => {
  const p = run('exercise_progress', { exercise: 'press de banca con barra' });
  const q = run('exercise_progress', { exercise: '0025' });
  assert.deepEqual(q.sessions.map(s => [s.date, s.topWeight, s.estimated1RM]), [['2026-10-28', 60, 76], ['2026-11-04', 62.5, 79.2]]);
  assert.ok(p.sessions || p.candidates); assert.ok(run('exercise_progress', { exercise: 'zzz' }).error);
  assert.equal(run('trained_exercises').exercises[0].sessions, 2);
});
test('an empty or broken state answers, never throws', () => {
  for (const bad of [null, {}, { workouts: [null, { entries: 3 }, { d: 5, entries: [{ sets: 'x' }] }], routines: {}, customEx: 'x' }]) for (const t of TOOLS) assert.ok(runTool(bad, t.name, { id: 'x', exercise: 'x' }, NOW));
});
