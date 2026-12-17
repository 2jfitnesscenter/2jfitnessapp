import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

// 2J Hub F35 (decision H-152): while Platform does not answer, Búnker keeps the last level Platform verified for at most 24 h.
// A refusal, a contradiction or a suspension still block at once. Off by default.
const { createCapabilitiesService, baselineCapabilities, validGrant, MAX_OUTAGE_GRACE_MS, GRANT_SAVE_EVERY_MS } = await import('../platform-sso/capabilities.js');
const { createPlatformIntegration, parsePlatformIntegrationEnv } = await import('../platform-sso/index.js');

const HOUR = 60 * 60_000, DAY = 24 * HOUR, T0 = 1_800_000_000_000;
const config = { baseUrl: 'http://127.0.0.1:9', keyId: 'k', secret: Buffer.alloc(32, 3) };

function payload({ personId, trainingUserId, kind, now }) {
  const base = baselineCapabilities(), none = Object.fromEntries(Object.keys(base).map(name => [name, false]));
  const table = {
    baseline: { level: 'baseline', state: 'baseline', reason: 'FREE_BASELINE', caps: base },
    full: { level: 'full', state: 'active', reason: 'ACTIVE_FULL', caps: Object.fromEntries(Object.keys(base).map(name => [name, true])) },
    suspended: { level: 'blocked', state: 'suspended', reason: 'ADMIN_SUSPENDED', caps: none, suspension: 'suspended' },
  }[kind];
  return {
    contract: '2J-CAPABILITIES-V2', version: 2, personId, trainingSubject: { linkStatus: 'active', trainingUserId },
    capabilityLevel: table.level, accessState: table.state, capabilities: table.caps, reasonCode: table.reason,
    suspensionStatus: table.suspension ?? 'none', effectiveFrom: null,
    expiresAt: new Date(now + 60_000).toISOString(), generatedAt: new Date(now).toISOString(), source: { platform: true },
  };
}

/** A Platform double: `answer` is 'full' | 'baseline' | 'suspended' | 'down' | an HTTP status number. */
function setup({ graceMs = DAY, user = { id: 'u-grace', personId: randomUUID() } } = {}) {
  const world = { clock: T0, answer: 'full', calls: 0, saves: [] };
  const fetchImpl = async () => {
    world.calls++;
    if (world.answer === 'down') throw new Error('network down');
    if (typeof world.answer === 'number') return { ok: false, status: world.answer, json: async () => ({}) };
    return { ok: true, status: 200, json: async () => payload({ personId: user.personId, trainingUserId: user.id, kind: world.answer, now: world.clock }) };
  };
  const options = {
    config, now: () => world.clock, fetchImpl, graceMs,
    onRestriction: (u, r) => { if (r) u.platformRestriction = r; else delete u.platformRestriction; },
    onGrant: (u, grant) => { world.saves.push(grant); if (grant) u.platformGrant = grant; else delete u.platformGrant; },
  };
  world.service = createCapabilitiesService(options);
  world.restart = () => { world.service = createCapabilitiesService(options); };
  world.ask = () => world.service.evaluate(user, { mode: 'enforced' });
  world.user = user;
  return world;
}

test('F35: with the Hub down, the last verified level is kept for 24 h after the verification, then only the free baseline', async () => {
  const w = setup();
  assert.equal((await w.ask()).source, 'fresh');
  w.answer = 'down'; w.clock += 2 * 60_000;
  let view = await w.ask();
  assert.equal(view.source, 'degraded'); assert.equal(view.level, 'full'); assert.equal(w.service.allows(view, ['aiCoach', 'guidedTraining', 'professionalFollowUp']), true);
  assert.equal(view.verified, false, 'kept, not verified'); assert.equal(view.graceUntil, new Date(T0 + DAY).toISOString());
  w.clock = T0 + DAY - 1; view = await w.ask();
  assert.equal(view.level, 'full', 'one millisecond before the 24 h it is still the paid level');
  w.clock = T0 + DAY; view = await w.ask();
  assert.equal(view.level, 'baseline'); assert.equal(view.capabilities.aiCoach, false); assert.equal(view.capabilities.workoutRecording, true, 'after the margin, the free baseline as before');
  assert.equal(view.graceUntil, undefined);
});

test('F35: with the Hub up, a suspension blocks at once and keeps blocking in a later outage; a cancelled fee drops the paid level at once', async () => {
  const w = setup();
  await w.ask();
  w.answer = 'suspended'; w.clock += 61_000;
  let view = await w.ask();
  assert.equal(view.level, 'blocked'); assert.equal(view.reasonCode, 'ADMIN_SUSPENDED');
  assert.equal(w.user.platformGrant, undefined, 'a suspension deletes the kept level');
  w.answer = 'down'; w.clock += 61_000;
  assert.equal((await w.ask()).level, 'blocked', 'the outage does not bring back the old paid level');

  const b = setup();
  await b.ask();
  b.answer = 'baseline'; b.clock += 61_000;
  view = await b.ask();
  assert.equal(view.level, 'baseline'); assert.equal(view.capabilities.premiumPrograms, false, 'the fee ended: paid content closes at once');
  b.answer = 'down'; b.clock += 61_000;
  view = await b.ask();
  assert.equal(view.level, 'baseline', 'an outage right after keeps the NEW level, never the old one'); assert.equal(view.capabilities.premiumPrograms, false);
});

test('F35: a refusal or a contradiction from the Hub is not an outage: blocked at once, and the kept level is forgotten', async () => {
  for (const refusal of [401, 403, 404]) {
    const w = setup();
    await w.ask();
    w.answer = refusal; w.clock += 61_000;
    assert.equal((await w.ask()).level, 'blocked', `http ${refusal}`);
    assert.equal(w.user.platformGrant, undefined, `http ${refusal}: nothing kept`);
    w.answer = 'down'; w.clock += 61_000;
    const view = await w.ask();
    assert.equal(view.level, 'baseline', `http ${refusal} then an outage: baseline, never the old paid level`); assert.equal(view.capabilities.aiCoach, false);
  }
});

test('F35: the kept level survives a restart of Búnker, but only for its own person and Training user, with the shape Búnker writes', async () => {
  const w = setup();
  await w.ask();
  assert.equal(w.user.platformGrant.level, 'full'); assert.equal(w.user.platformGrant.verifiedAtMs, T0);
  w.restart(); w.answer = 'down'; w.clock += 3 * HOUR;
  assert.equal((await w.ask()).level, 'full', 'after a restart, the stored level still counts during the margin');

  const tampered = [
    ['another person', { personId: randomUUID() }], ['another Training user', { trainingUserId: 'someone-else' }],
    ['another contract', { contract: '2J-CAPABILITIES-V2.1' }], ['a blocked level', { level: 'blocked' }],
    ['an unknown capability', { capabilities: { ...w.user.platformGrant.capabilities, extra: true } }],
    ['a capability that is not a boolean', { capabilities: { ...w.user.platformGrant.capabilities, aiCoach: 'yes' } }],
    ['no verification time', { verifiedAtMs: 'yesterday' }],
  ];
  const good = { ...w.user.platformGrant };
  for (const [label, change] of tampered) {
    w.user.platformGrant = { ...good, ...change };
    w.restart();
    const view = await w.ask();
    assert.equal(view.level, 'baseline', `${label}: ignored`);
  }
  w.user.platformGrant = { ...good, verifiedAtMs: w.clock + 10 * 60_000 };
  w.restart();
  assert.equal((await w.ask()).level, 'baseline', 'a verification time in the future is ignored (it would stretch the margin)');
  assert.equal(validGrant(good, { personId: w.user.personId, trainingUserId: w.user.id, contract: '2J-CAPABILITIES-V2' }), true);
});

test('F35: off by default and capped at 24 h; an integration that is not configured is not an outage', async () => {
  const off = setup({ graceMs: 0 });
  await off.ask();
  assert.equal(off.saves.length, 0, 'off: nothing is stored');
  off.answer = 'down'; off.clock += 61_000;
  assert.equal((await off.ask()).level, 'baseline', 'off: exactly as before');

  const stale = setup({ graceMs: 0 });
  stale.user.platformGrant = { personId: stale.user.personId, trainingUserId: stale.user.id, contract: '2J-CAPABILITIES-V2', level: 'full', reasonCode: 'ACTIVE_FULL', accessState: 'active', capabilities: payload({ personId: stale.user.personId, trainingUserId: stale.user.id, kind: 'full', now: T0 }).capabilities, verifiedAtMs: T0 };
  stale.answer = 'down';
  assert.equal((await stale.ask()).level, 'baseline', 'off: a level stored while it was on is not used');
  stale.answer = 'full'; stale.clock += 61_000; await stale.ask();
  assert.equal(stale.user.platformGrant, undefined, 'off: the next verification deletes it');

  const huge = setup({ graceMs: 30 * DAY });
  await huge.ask();
  assert.equal(huge.service.status().outageGraceMs, MAX_OUTAGE_GRACE_MS);
  huge.answer = 'down'; huge.clock = T0 + DAY;
  assert.equal((await huge.ask()).level, 'baseline', 'never more than 24 h');

  const user = { id: 'u-nc', personId: randomUUID() };
  const unconfigured = createCapabilitiesService({ config: null, now: () => T0, graceMs: DAY });
  user.platformGrant = { personId: user.personId, trainingUserId: user.id, contract: '2J-CAPABILITIES-V2', level: 'full', reasonCode: 'ACTIVE_FULL', accessState: 'active', capabilities: payload({ personId: user.personId, trainingUserId: user.id, kind: 'full', now: T0 }).capabilities, verifiedAtMs: T0 };
  assert.equal((await unconfigured.evaluate(user, { mode: 'enforced' })).level, 'baseline', 'Platform not configured: no margin');

  for (const [text, hours] of [['24', 24], ['1', 1], ['0', 0], ['', 0], [undefined, 0], ['25', 0], ['-1', 0], ['1.5', 0], ['24h', 0], ['999', 0]]) {
    assert.equal(parsePlatformIntegrationEnv(text === undefined ? {} : { PLATFORM_OUTAGE_GRACE_HOURS: text }).outageGraceMs, hours * HOUR, `PLATFORM_OUTAGE_GRACE_HOURS=${text}`);
  }
});

test('F35: the verification time is written to the database at most every 15 minutes, and at once when the level changes', async () => {
  const w = setup();
  await w.ask();
  assert.equal(w.saves.length, 1);
  for (let i = 0; i < 10; i++) { w.clock += 61_000; await w.ask(); }
  assert.equal(w.saves.length, 1, 'same level, under 15 minutes: no write');
  w.clock = T0 + GRANT_SAVE_EVERY_MS; await w.ask();
  assert.equal(w.saves.length, 2); assert.equal(w.user.platformGrant.verifiedAtMs, T0 + GRANT_SAVE_EVERY_MS);
  w.answer = 'baseline'; w.clock += 61_000; await w.ask();
  assert.equal(w.saves.length, 3); assert.equal(w.user.platformGrant.level, 'baseline', 'a new level is written at once');
  // In memory the exact time counts: the margin runs from the LAST verification, not from the last write.
  w.answer = 'full'; w.clock += 61_000; await w.ask();
  const verified = w.clock;
  w.clock += 10 * 60_000; await w.ask();
  w.answer = 'down'; w.clock = verified + 10 * 60_000 + DAY - 1;
  assert.equal((await w.ask()).level, 'full');
});

test('F35 wiring: the integration stores the kept level on the Training user and the member gate uses it during an outage', async () => {
  const personId = randomUUID();
  const member = { id: 'u-wire', personId, platformEnforcement: 'enforced', platformLink: { state: 'active', personId } };
  const db = { users: [member], deviceSessions: [] };
  let clock = T0, down = false, saves = 0;
  const fetchImpl = async () => {
    if (down) throw new Error('network down');
    return { ok: true, status: 200, json: async () => payload({ personId, trainingUserId: member.id, kind: 'full', now: clock }) };
  };
  const make = env => createPlatformIntegration({
    config: { ...parsePlatformIntegrationEnv(env), client: config }, db, saveDb: () => { saves++; }, secEvent: () => {}, json: () => {}, readBody: async () => ({}),
    readSession: () => null, requireAdmin: () => null, isTrainer: () => false, proofStore: {}, origin: 'http://127.0.0.1', newSsoSession: () => '',
    rateLimit: { gate: () => '127.0.0.1', fail: () => {} }, fetchImpl, now: () => clock, log: { error() {}, warn() {} },
  });
  let integration = make({ PLATFORM_OUTAGE_GRACE_HOURS: '24' });
  assert.deepEqual(await integration.memberGate(member, ['aiCoach']), { allowed: true });
  assert.equal(member.platformGrant.level, 'full'); assert.ok(saves >= 1, 'written to the database');
  integration = make({ PLATFORM_OUTAGE_GRACE_HOURS: '24' });       // Búnker restarts while the Hub is down
  down = true; clock += 5 * HOUR;
  assert.deepEqual(await integration.memberGate(member, ['aiCoach']), { allowed: true }, 'the paid feature keeps working during the outage');
  clock = T0 + DAY;
  assert.equal((await integration.memberGate(member, ['aiCoach'])).allowed, false, 'after 24 h the paid feature closes');
  assert.equal((await integration.memberGate(member, ['workoutRecording'])).allowed, true, 'training itself never stops');
  const off = make({});
  clock = T0 + HOUR;
  assert.equal((await off.memberGate(member, ['aiCoach'])).allowed, false, 'without the setting: as before');
});
