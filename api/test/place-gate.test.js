/* Training places V2 on the server: the AI's answer is checked against what the place has, before anyone sees it, and the place never stops an answer. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { tempData, sampleState } from './helpers.mjs';

tempData();
const { generateWithRepair } = await import('../coach/ai-generate.js');
const { POLICIES, makeBudget, setBackoffForTests } = await import('../coach/ai-run.js');
const { placeGate, idsOfReview } = await import('../coach/place-gate.js');
const { buildPrompt } = await import('../coach/jobs.js');
const payloadLib = await import('../coach/payload.js');
const { setOfficialGymInventory, saveGymProfile, savePlaceInventory, selectGymProfile } = await import('../lib/gym-profiles.js');
setBackoffForTests([0]);

const sample = () => { const S = sampleState(); S.coach.profile.daysPerWeek = 1; return S; };
const home = (inventory, cats = ['bodyweight', 'dumbbell']) => {
  const S = sample();
  saveGymProfile(S, { id: 'gym-1', name: 'Casa de Marta', type: 'custom', availableEquipment: cats });
  savePlaceInventory(S, 'gym-1', { availableEquipment: cats, inventory }); selectGymProfile(S, 'gym-1');
  return S;
};
const plan = ids => JSON.stringify({ coach_contract: 1, '2jfitness_plan': 1, name: 'Plan', summary: 's', basedOn: 'b', week: { 1: 'r1' }, customEx: [],
  routines: [{ id: 'r1', name: 'Día A', emoji: '💪', ex: ids.map(id => ({ id, sets: 3, reps: 10, mode: 'reps', why: 'x' })) }] });
async function ask(S, answers) {
  const prompts = [], log = console.log; let i = 0; console.log = () => {};
  const adapter = { id: 'fake', async invoke({ prompt }) { prompts.push(prompt); return { code: 0, text: answers[Math.min(i++, answers.length - 1)], stderr: '', timedOut: false, spawnError: false }; } };
  try { return { prompts, r: await generateWithRepair({ flow: 't', job: 'j', provider: 'fake', adapter, kind: 'create', payload: payloadLib.build(S, 'u', { kind: 'create' }), buildPrompt, args: {}, policy: POLICIES.member_routine, budget: makeBudget(POLICIES.member_routine), place: placeGate(S) }) }; }
  finally { console.log = log; }
}
const BENCH = '0025', DB_BENCH = '0289', DB_ROW = '0293';

test('25 · an exercise the place does not have goes back to the model once, with the reason, and the corrected plan is the one used', async () => {
  const { prompts, r } = await ask(home({ items: { dumbbell: {} } }), [plan([BENCH, DB_ROW]), plan([DB_BENCH, DB_ROW])]);
  assert.equal(r.ok, true); assert.equal(prompts.length, 2);
  assert.match(prompts[1], /Place: \\?"0025\\?"/); assert.deepEqual(r.bundle.routines[0].ex.map(e => e.id), [DB_BENCH, DB_ROW]);
  assert.ok(prompts.every(p => !p.includes('Casa de Marta')), 'the private name never leaves the server');
});

test('a model that insists does not lose the plan: the app offers the swap before the workout', async () => {
  const { prompts, r } = await ask(home({ items: { dumbbell: {} } }), [plan([BENCH, DB_ROW])]);
  assert.equal(prompts.length, 2, 'asked once more, not until the budget runs out');
  assert.equal(r.ok, true); assert.deepEqual(r.bundle.routines[0].ex.map(e => e.id), [BENCH, DB_ROW]);
});

test('what is not confirmed is never an error, and a member who never touched places is not checked', async () => {
  const S = home({ items: { dumbbell: {} } });
  assert.deepEqual(placeGate(S)([DB_BENCH]), []);                       // dumbbells yes, nobody said anything about a bench
  assert.deepEqual(placeGate(S)(['my-own-exercise']), []);
  assert.equal(placeGate(sampleState()), null);
  assert.equal((await ask(sample(), [plan([BENCH, DB_ROW])])).prompts.length, 1);
});

test('at the centre, a machine the admin marked as broken is not proposed', () => {
  try {
    setOfficialGymInventory({ items: { m_leg_extension: { status: 'out' } } });
    const [error] = placeGate(sampleState())(['0585']);
    assert.match(error, /out of service/);
    setOfficialGymInventory({ items: { m_leg_extension: { status: 'ok' } } });
    assert.deepEqual(placeGate(sampleState())(['0585']), []);
  } finally { setOfficialGymInventory(null); }
});

test('a review is checked only for what it brings in', () => {
  assert.deepEqual(idsOfReview({ changes: [{ type: 'sets', target: { exId: 'a' }, after: 4 }, { type: 'swap-exercise', after: { id: 'b' } }, { type: 'add-exercise', after: { id: 'c' } }, { type: 'add-routine', after: { ex: [{ id: 'd' }] } }] }), ['b', 'c', 'd']);
});

test('a review that gives up when asked for another exercise keeps the sound proposal it had', async () => {
  const S = home({ items: { dumbbell: {} } }), r1 = S.routines[0]; let i = 0; const log = console.log; console.log = () => {};
  const answers = [{ coach_contract: 1, summary: 's', evidence: {}, notes: [], changes: [{ id: 'c1', type: 'swap-exercise', target: { routineId: r1.id, exId: '0001' }, before: { id: '0001' }, after: { id: BENCH, sets: 3, reps: 10, mode: 'reps' }, why: 'x' }] },
    { coach_contract: 1, nochange: true, reading: 'Nothing to change.' }];
  const adapter = { id: 'fake', async invoke() { return { code: 0, text: JSON.stringify(answers[Math.min(i++, 1)]), stderr: '', timedOut: false, spawnError: false }; } };
  let r; try { r = await generateWithRepair({ flow: 't', job: 'j', provider: 'fake', adapter, kind: 'review', payload: payloadLib.build(S, 'u', { kind: 'review' }), buildPrompt, args: {}, policy: POLICIES.member_routine, budget: makeBudget(POLICIES.member_routine), place: placeGate(S) }); } finally { console.log = log; }
  assert.equal(i, 2); assert.equal(r.ok, true); assert.equal(r.nochange, undefined); assert.equal(r.proposal.changes[0].after.id, BENCH);
});

test('training somewhere is not choosing a place: the library of who never touched places is not filtered', () => {
  const S = sample(); S.coach.profile.equipment = ['band'];
  const rows = x => payloadLib.build(x, 'u', { kind: 'create' }).library.rows.length, before = rows(S);
  S.gymProfiles = { used: { '2j': 1 }, ask: true };
  assert.ok(before > 0); assert.equal(rows(S), before); assert.equal(placeGate(S), null);
});
