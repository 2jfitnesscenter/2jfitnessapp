import test from 'node:test';
import assert from 'node:assert/strict';
import { applyNotGymSeed, NOT_GYM_IDS, NOT_GYM_SEED_VERSION } from '../lib/not-gym-seed.js';
import { createRequire } from 'node:module';

const require_ = createRequire(import.meta.url);
const LIB = new Map(require_('../coach/library.json').exercises.map(e => [e.id, e]));
const official = new Set([
  ...require_('../lib/blocks-official.json').blocks.flatMap(b => b.ex.map(e => e.id)),
  ...require_('../lib/guided-official.json').routines.flatMap(r => r.ex.map(e => e.id)),
]);

test('first run hides the list once and keeps what the admin already hid', () => {
  const r = applyNotGymSeed(['0001'], {}, ['0002', '0001', '0003'], 1);
  assert.equal(r.changed, true);
  assert.deepEqual(r.hidden, ['0001', '0002', '0003']);
  assert.equal(r.added, 2);
  assert.deepEqual(r.seed, { notGym: 1 });
});

test('a seed that already ran changes nothing, so an id the admin showed again stays visible', () => {
  const r = applyNotGymSeed(['0001'], { notGym: 1 }, ['0002'], 1);
  assert.equal(r.changed, false);
  assert.deepEqual(r.hidden, ['0001']);
});

test('the list only holds real, non-recommended, non-official exercises without repeats', () => {
  assert.ok(NOT_GYM_SEED_VERSION >= 1);
  assert.equal(new Set(NOT_GYM_IDS).size, NOT_GYM_IDS.length);
  for (const id of NOT_GYM_IDS) {
    assert.ok(LIB.has(id), `${id} exists`);
    assert.ok(!LIB.get(id).rec, `${id} is not Recommended 2J`);
    assert.ok(!official.has(id), `${id} is not in an official block or routine`);
  }
});

import { withoutRemoved, REMOVED_2J } from '../lib/gym-profile-config.js';

test('2J inventory drops bands, BOSU, kettlebells, maces, ropes, sandbags and medicine balls; the rest stays', () => {
  const r = withoutRemoved(['bodyweight', 'barbell', 'dumbbell', 'kettlebell', 'band', 'medicine_ball', 'machine'],
    { items: { kettlebell: { q: 6 }, dumbbell: { loads: [2, 4] }, rope: {} }, known: ['free'] });
  assert.deepEqual(r.availableEquipment, ['bodyweight', 'barbell', 'dumbbell', 'machine']);
  assert.equal(r.inventory.items.kettlebell.status, 'off');
  assert.equal(r.inventory.items.rope.status, 'off');
  assert.equal(r.inventory.items.dumbbell.status, undefined);
  assert.deepEqual(r.inventory.known, ['free']);
  assert.ok(REMOVED_2J.equipment.includes('bosu'));
});
