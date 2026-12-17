import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { tempData, writeState } from './helpers.mjs';

tempData();
const { bunkerRoutes } = await import('../bunker/routes.js');

/* Health V2 privacy invariant — the shared gym screen (Bunker) never receives health data: no
 * watch/strap cardio on workouts, no weigh-ins, measurements, check-ins or imported series.
 * Same in-process factory as bunker-multi-session.test.js. */
const SECRET = 'bunker-health-privacy-secret';
const sign = p => p + '.' + crypto.createHmac('sha256', SECRET).update(p).digest('base64url');
function verifySig(token) {
  const i = token.lastIndexOf('.');
  if (i < 0) return null;
  const payload = token.slice(0, i), mac = token.slice(i + 1);
  const expect = crypto.createHmac('sha256', SECRET).update(payload).digest('base64url');
  try { if (!crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(expect))) return null; } catch { return null; }
  return payload;
}
const routes = bunkerRoutes({
  json: (res, status, body) => { res.status = status; res.body = body; },
  readBody: async req => req._body, readSession: () => null, sign, verifySig,
  users: () => [{ id: 'u_h', name: 'Hana' }], isTrainer: () => false,
});
async function call(handler, { token, body } = {}) {
  const res = {};
  await handler({ headers: token ? { authorization: 'Bearer ' + token } : {}, url: '/x', _body: body }, res);
  return res;
}

test('the Bunker session carries no health data', async () => {
  writeState(process.env.DATA_DIR, 'u_h', {
    unit: 'kg', routines: [], programs: [], week: {}, dayPlan: {}, customEx: [], exWeights: {}, tests: [], badges: {}, active: null,
    workouts: [{ id: 'w1', d: '2026-09-20', start: 1, end: 2, name: 'Push', entries: [], prs: [],
      fitness: { primary: { source: 'whoop', kcal: 480, avgHr: 138, maxHr: 176 } }, hrZones: { avg: 130, max: 170, z: [1, 2, 3, 4, 5] } }],
    bodyweight: [{ d: '2026-09-20', w: 81.2 }], measurements: { bodyFat: [{ d: '2026-09-20', v: 18 }] },
    checkins: [{ d: '2026-09-20', energy: 2, fatigue: 5, pain: true, zones: ['knee'], note: 'private' }],
    shareCheckins: true, sleep: [{ d: '2026-09-20', v: 400 }], restingHR: [{ d: '2026-09-20', v: 55 }], steps: [{ d: '2026-09-20', v: 9000 }], hrMax: 190,
  });
  const store = await import('../bunker/store.js');
  const { body: { token } } = await call(routes['POST /api/bunker/checkin'], { body: { pin: store.pinFor('u_h') } });
  const s = await call(routes['GET /api/bunker/session'], { token });
  assert.equal(s.status, 200);
  const text = JSON.stringify(s.body);
  assert.equal(s.body.recentWorkouts[0].id, 'w1', 'last-time data still there');
  for (const leak of ['fitness', 'hrZones', 'avgHr', 'kcal', 'checkins', 'measurements', 'bodyweight', 'restingHR', 'hrMax', 'private', 'shareCheckins'])
    assert.equal(text.includes(leak), false, leak);
});

test('the name of a private place never reaches the room screen, and is not lost when the kiosk saves or finishes', async () => {
  const gym = { id: 'gym-1', name: 'Casa de Marta', type: 'custom', temp: true }, entry = { id: '0289', sets: [{ w: 10, r: 10, done: true }], target: { sets: 1, reps: 10 } };
  writeState(process.env.DATA_DIR, 'u_h', { unit: 'kg', routines: [], workouts: [], exWeights: {}, active: { id: 'a1', d: '2026-12-10', start: 1, name: 'A', gym, entries: [entry] } });
  const store = await import('../bunker/store.js'), { readState } = await import('../lib/state-store.js');
  const { body: { token } } = await call(routes['POST /api/bunker/checkin'], { body: { pin: store.pinFor('u_h') } });
  const s = await call(routes['GET /api/bunker/session'], { token });
  assert.equal(JSON.stringify(s.body).includes('Marta'), false);
  assert.deepEqual(s.body.active.gym, { id: 'gym-1', type: 'custom', temp: true });
  const saved = await call(routes['POST /api/bunker/active'], { token, body: { active: { ...s.body.active, cur: 0 }, operationId: 'op1', expectedActiveRevision: s.body.activeRevision } });
  assert.equal(saved.status, 200); assert.deepEqual(readState('u_h').active.gym, gym);
  const stale = await call(routes['POST /api/bunker/active'], { token, body: { active: s.body.active, operationId: 'op2', expectedActiveRevision: 999 } });
  assert.equal(stale.status, 409); assert.equal(JSON.stringify(stale.body).includes('Marta'), false);
  const done = await call(routes['POST /api/bunker/finish'], { token, body: { workout: { ...s.body.active, end: 2, prs: [] }, operationId: 'op3', expectedActiveRevision: saved.body.activeRevision } });
  assert.equal(done.status, 200); assert.equal(readState('u_h').workouts[0].gym.name, 'Casa de Marta');
});
