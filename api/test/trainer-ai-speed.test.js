import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/* What made the trainer panel's AI slow and fragile: the runtime's slowest model by default, a padded prompt, a repair round that saw a third of its own answer, and a
 * whole plan thrown away for one number outside the 2J zone. */
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'trainer-ai-speed-'));
process.env.DATA_DIR = dir;
fs.writeFileSync(path.join(dir, 'secret'), 'd'.repeat(64));
fs.writeFileSync(path.join(dir, 'state-m1.json'), JSON.stringify({ routines: [], programs: [], workouts: [], week: {} }));
const trainerAI = await import('../coach/trainer-ai.js');
const jobs = await import('../coach/trainer-jobs.js');
const { buildPrompt } = await import('../coach/jobs.js');
const { generateWithRepair } = await import('../coach/ai-generate.js');
const { gatePlan } = await import('../coach/protocol-gate.js');
const { buildTrainer } = await import('../coach/payload.js');
const run = await import('../coach/ai-run.js');
const { staffAiJob } = await import('../coach/staff-ai-job.js');
run.setBackoffForTests([0]);

const ex = (id, over = {}) => ({ id, sets: 3, mode: 'reps', reps: 10, rpe: [8, 8, 8], rest: 120, why: 'x', ...over });
const answer = exs => ({ coach_contract: 1, '2jfitness_plan': 1, name: 'P', summary: 's', basedOn: 'b', week: { 1: 'r1' }, routines: [{ id: 'r1', name: 'A', emoji: 'x', ex: exs }] });
const BRIEF = { goal: 'power', experience: 'regular', daysPerWeek: 1, preferredDays: [1], sessionMin: 45 };
const payload = () => buildTrainer({ routines: [], programs: [] }, 'm1', BRIEF);
const generate = (texts, prompts = []) => { let i = 0; const policy = run.POLICIES.trainer_routine;
  return generateWithRepair({ flow: 't', job: 'j', provider: 'x', kind: 'create', payload: payload(), args: {}, policy, budget: run.makeBudget(policy),
    buildPrompt: (...a) => { const p = buildPrompt(...a); prompts.push(p); return p; }, adapter: { invoke: async () => ({ code: 0, text: texts[Math.min(i++, texts.length - 1)] }) } }); };

test('numbers outside the 2J zone are brought inside by the app: one model call, the plan is kept and says how much changed', async () => {
  const prompts = [];
  const r = await generate([JSON.stringify(answer([ex('0043', { reps: 12, targetRepsMin: 8, targetRepsMax: 12, sets: 9, rpe: [8, 9, 10], rest: 20 }), ex('0025', { reps: 5 })]))], prompts);
  assert.equal(r.ok, true, JSON.stringify(r.errors)); assert.equal(prompts.length, 1);
  const e = r.bundle.routines[0].ex[0];
  assert.ok(e.reps <= 6 && e.targetRepsMax <= 6 && e.targetRepsMin <= e.targetRepsMax, JSON.stringify(e));
  assert.ok(e.sets <= 6 && e.rest >= 90); assert.ok(!e.rpe.includes(10) && !e.rpe.includes(9));
  assert.ok(r.bundle.protocol.adjusted >= 1); assert.notEqual(r.bundle.protocol.result, 'FAIL');
});

test('a declared restriction is never "adjusted": it still goes back to the model', () => {
  const bundle = { week: { 1: 'r1' }, routines: [{ id: 'r1', ex: [ex('0043')] }] };
  const g = gatePlan(bundle, { goal: 'hypertrophy', level: 'intermediate', restrictions: ['no-deep-knee-flexion', 'no-spinal-loading'], unavailableEq: [] });
  assert.equal(g.ok, false); assert.match(g.errors.join(' '), /restriction/);
});

test('the repair round sees its whole previous answer, and the payload travels without padding', async () => {
  const prompts = [];
  const bad = answer([ex('nope-1', { why: 'y'.repeat(9000) + 'THE-END' })]);
  await generate([JSON.stringify(bad), JSON.stringify(answer([ex('0025', { reps: 5 })]))], prompts);
  assert.equal(prompts.length, 2); assert.match(prompts[1], /THE-END/);
  assert.ok(prompts[0].includes(JSON.stringify(payload())), 'compact JSON'); assert.ok(prompts[0].length < 52000, String(prompts[0].length));
});

test('the trainer AI asks for a fast model with low effort, and another one takes over after a single timeout', async () => {
  trainerAI.save({ enabled: true }); trainerAI.setSetupToken('tok');
  const seen = [];
  jobs.setAdapterForTests({ invoke: async a => { seen.push({ model: a.model, effort: a.effort, ms: a.timeoutMs }); return seen.length === 1 ? { code: -1, timedOut: true, text: '' } : { code: 0, text: JSON.stringify(answer([ex('0025', { reps: 5 })])) }; } });
  jobs.enqueue('t1', 'm1', BRIEF);
  for (let i = 0; i < 100 && jobs.status('t1', 'm1').job; i++) await new Promise(r => setTimeout(r, 20));
  assert.ok(jobs.status('t1', 'm1').pending, JSON.stringify(jobs.status('t1', 'm1')));
  assert.deepEqual(seen.map(s => s.model), ['sonnet', 'haiku']); assert.ok(seen.every(s => s.effort === 'low'));
  assert.ok(seen[0].ms <= 150000); assert.ok(run.POLICIES.trainer_routine.maxMs <= 6 * 60000);
  trainerAI.save({ model: 'claude-opus-5-5', fallbackModel: 'claude-sonnet-5-5' });
  assert.equal(trainerAI.modelOf(), 'claude-opus-5-5'); assert.equal(trainerAI.fallbackOf(), 'claude-sonnet-5-5');     // the owner's choice wins
  trainerAI.save({ model: null, fallbackModel: null });
});

test('a short staff question whose answer cannot be used is asked once more, with the reason', async () => {
  const prompts = [];
  const job = staffAiJob({ flow: 'q', prompt: 'P', maxPayload: 1000, validate: a => (a.good ? { ok: true, value: { v: 1 } } : { ok: false, error: 'shape' }) });
  job.setAdapterForTests({ invoke: async a => { prompts.push(a); return { code: 0, text: prompts.length === 1 ? 'Claro, aquí tienes' : '{"good":true}' }; } });
  job.enqueue('t', 'm', { a: 1 });
  for (let i = 0; i < 100 && job.status('t', 'm').job; i++) await new Promise(r => setTimeout(r, 20));
  assert.equal(job.status('t', 'm').result?.v, 1); assert.equal(prompts.length, 2); assert.match(prompts[1].prompt, /previous answer could not be used/i);
  assert.equal(prompts[0].model, 'sonnet'); assert.ok(run.POLICIES.staff_question.maxMs <= 110000, 'the panel waits two minutes');
});
