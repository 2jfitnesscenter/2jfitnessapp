// Copyright (C) 2026 Juan Jose Perez Sanchez — 2J Fitness Center
// SPDX-License-Identifier: AGPL-3.0-or-later
// F38 · A routine sent from Routine Maker through 2J Hub (2JHub contract routine-transfer-v1 §3, H-157), against the REAL Training server.
// With PLATFORM_HUB_ROUTINES_ENABLED off the route does not exist (same 404 as any unknown route).
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import crypto, { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { tempData } from './helpers.mjs';

const { signHubRequest } = await import('../platform-hub/service-auth.js');
const API_ROOT = path.resolve('.');
const SECRET = 'c'.repeat(64);
const inbound = { keyId: 'platform-out-38', secret: Buffer.alloc(32, 0x38) };   // Platform -> Training
const P = { a: randomUUID(), lb: randomUUID(), fresh: randomUUID(), other: randomUUID(), staff: randomUUID(), off: randomUUID(), r: randomUUID() };
const linked = (id, personId, extra = {}) => ({ id, name: `Member ${id}`, username: id.replace(/[^a-z]/g, ''), personId, platformLink: { personId, state: 'active', origin: 'platform_admin' }, ...extra });
const WORKOUTS = [{ id: 'w-1', date: '2026-12-01', routineId: 'r-old', ex: [{ id: '0025', sets: [{ w: 40, r: 8 }] }] }];
function seed(dir) {
  fs.writeFileSync(path.join(dir, 'secret'), SECRET, { mode: 0o600 });
  fs.writeFileSync(path.join(dir, 'db.json'), JSON.stringify({
    users: [
      linked('u-a', P.a), linked('u-lb', P.lb), linked('u-fresh', P.fresh), linked('u-r', P.r),
      { id: 'u-free', name: 'Free', username: 'free' },
      { ...linked('u-staff', P.staff), trainer: true },
      { ...linked('u-off', P.off), disabled: true },
      { ...linked('u-pending', P.other), platformLink: { personId: P.other, state: 'pending' } },
    ],
    subs: [], invites: [], recoveries: [],
  }));
  // Plain JSON state files are read as-is (and encrypted on the next write).
  const state = (uid, S) => fs.writeFileSync(path.join(dir, `state-${uid}.json`), JSON.stringify(S));
  state('u-a', { unit: 'kg', workouts: WORKOUTS, routines: [{ id: 'r-old', name: 'Mine', emoji: 'dumbbell', ex: [{ id: '0025', sets: 3, reps: 8 }] }],
    programs: [{ id: 'p-old', name: 'Old plan', emoji: 'folder', routineIds: ['r-old'], week: { 2: 'r-old' } }], activeProgramId: 'p-old', week: {} });
  state('u-lb', { unit: 'lb', workouts: [], routines: [], programs: [] });
  state('u-r', { unit: 'kg', workouts: [], routines: [{ id: 'r-k', name: 'Knee', emoji: 'dumbbell', ex: [{ id: '0025', sets: 3, reps: 8 }], meta: { restrictions: ['no-spinal-loading'], v: '1.0' } }], programs: [] });
}
const freePort = () => new Promise(resolve => { const p = http.createServer().listen(0, '127.0.0.1', () => { const { port } = p.address(); p.close(() => resolve(port)); }); });
async function startTraining(extraEnv) {
  const dir = tempData(); seed(dir);
  const port = await freePort(), base = `http://localhost:${port}`;
  const child = spawn(process.execPath, ['server.js'], { cwd: API_ROOT, env: { ...process.env, PORT: String(port), DATA_DIR: dir, SECRET_FILE: path.join(dir, 'secret'), RP_ID: 'localhost', ORIGIN: base, ...extraEnv }, stdio: ['ignore', 'ignore', 'ignore'], windowsHide: true });
  for (let i = 0; i < 100; i++) { try { if ((await fetch(base + '/api/health')).ok) break; } catch { /* starting */ } await new Promise(r => setTimeout(r, 100)); }
  return { base, dir, stop: () => child.kill() };
}
const BRIDGE = { PLATFORM_TRAINING_BRIDGE_ENABLED: 'true', PLATFORM_HUB_INBOUND_KEYS: JSON.stringify({ [inbound.keyId]: inbound.secret.toString('base64url') }) };
const on = await startTraining({ ...BRIDGE, PLATFORM_HUB_ROUTINES_ENABLED: 'true' });
const off = await startTraining(BRIDGE);
const noBridge = await startTraining({ PLATFORM_HUB_ROUTINES_ENABLED: 'true', PLATFORM_HUB_INBOUND_KEYS: BRIDGE.PLATFORM_HUB_INBOUND_KEYS });
after(() => { on.stop(); off.stop(); noBridge.stop(); });

async function service(t, method, route, payload, { key = inbound, at = Date.now(), requestId = randomUUID(), raw } = {}) {
  const body = raw ?? (payload === undefined ? '' : JSON.stringify(payload));
  const timestamp = new Date(at).toISOString();
  const { signature } = signHubRequest({ keyId: key.keyId, secret: key.secret, timestamp, requestId, method, target: route, body });
  const r = await fetch(t.base + route, { method, body: body || undefined, headers: { ...(body ? { 'content-type': 'application/json' } : {}), 'x-2j-key-id': key.keyId, 'x-2j-timestamp': timestamp, 'x-2j-request-id': requestId, 'x-2j-signature': signature } });
  let json = null; try { json = await r.json(); } catch { /* not json */ }
  return { status: r.status, json };
}
const routinesPath = uid => `/api/internal/platform/v1/training-users/${uid}/routines`;
const cookie = uid => { const payload = `${uid}:${Date.now() + 86400000}:0`; return `gymsid=${payload}.${crypto.createHmac('sha256', SECRET).update(payload).digest('base64url')}`; };
const stateOf = async (t, uid) => {
  const r = await fetch(`${t.base}/api/sync?owner=${uid}`, { headers: { cookie: cookie(uid) } });
  return (await r.json());
};
const readDb = t => JSON.parse(fs.readFileSync(path.join(t.dir, 'db.json'), 'utf8'));

const ex = (ref, extra = {}) => ({ ref, sets: 4, reps: { kind: 'reps', min: 8, max: 10 }, weightKg: 42.5, restSec: 90, superset: null, note: 'Cargas: S1 40 · S2 42,5 kg', ...extra });
const transfer = (personId, { version = 1, revision = 1, root = 'root-ana-1', days, key = `key-${randomUUID()}` } = {}) => ({
  v: 1,
  source: { app: 'routine-maker', routineRootId: root, routineVersion: version, revision, label: 'Rutina 3 de Ana' },
  program: {
    name: 'Rutina 3 de Ana', cycleWeeks: 4, weekOfCycle: 2, startDate: '2026-12-14',
    days: days || [
      { index: 1, name: 'Día 1 · Torso', exercises: [
        ex({ catalogId: '0025' }),
        ex({ custom: { key: 'ex-landmine-1', name: 'Press Landmine' } }, { superset: 'A', weightKg: null }),
        ex({ catalogId: '0001' }, { superset: 'A', reps: { kind: 'time', seconds: 30 }, weightKg: null, restSec: null, note: null }),
      ] },
      { index: 2, name: 'Día 2 · Pierna', exercises: [ex({ catalogId: '0007' }, { reps: { kind: 'reps', min: 12, max: 12 } }), ex({ custom: { key: 'ex-landmine-1', name: 'Press Landmine' } })] },
      { index: 3, name: 'Día 3 · Full', exercises: [ex({ catalogId: '0003' }, { reps: null, weightKg: 0 })] },
    ],
  },
  personId, idempotencyKey: key, trainer: { personId: randomUUID(), name: 'Entrenador Uno' },
});

/* ------------------------------------------------------------------ tests */
test('switch off (or bridge off) → the same 404 as a route that does not exist', async () => {
  for (const t of [off, noBridge]) {
    const r = await service(t, 'POST', routinesPath('u-a'), transfer(P.a));
    assert.equal(r.status, 404); assert.deepEqual(r.json, { error: 'no encontrado' });
  }
  const unknown = await fetch(off.base + '/api/internal/platform/v1/training-users/u-a/nothing', { method: 'POST' });
  assert.equal(unknown.status, 404);
});

test('signature: bad key, altered body, replay, stale time → generic 401; nothing applied', async () => {
  const route = routinesPath('u-a');
  assert.equal((await service(on, 'POST', route, transfer(P.a), { key: { keyId: 'stranger', secret: Buffer.alloc(32, 9) } })).status, 401);
  assert.equal((await service(on, 'POST', route, transfer(P.a), { at: Date.now() - 31_000 })).status, 401);
  const timestamp = new Date().toISOString(), rid = randomUUID();
  const { signature } = signHubRequest({ keyId: inbound.keyId, secret: inbound.secret, timestamp, requestId: rid, method: 'POST', target: route, body: JSON.stringify(transfer(P.a)) });
  const tampered = await fetch(on.base + route, { method: 'POST', body: JSON.stringify(transfer(P.a, { root: 'evil' })), headers: { 'content-type': 'application/json', 'x-2j-key-id': inbound.keyId, 'x-2j-timestamp': timestamp, 'x-2j-request-id': rid, 'x-2j-signature': signature } });
  assert.equal(tampered.status, 401);
  // Replay of a request id already used (the first use is refused as invalid body, but the id is spent).
  const requestId = randomUUID();
  assert.equal((await service(on, 'POST', route, { v: 1 }, { requestId })).status, 400);
  assert.equal((await service(on, 'POST', route, transfer(P.a), { requestId })).status, 401, 'replay');
  const S = (await stateOf(on, 'u-a')).state;
  assert.equal(S.programs.some(p => p.source === 'routine-maker'), false);
});

test('destination: staff, unlinked, pending, disabled, unknown or another person → the same 404', async () => {
  for (const [uid, personId] of [['u-staff', P.staff], ['u-free', P.a], ['u-pending', P.other], ['u-off', P.off], ['u-nobody', P.a], ['u-lb', P.a], ['u-a', P.lb]]) {
    const r = await service(on, 'POST', routinesPath(uid), transfer(personId));
    assert.equal(r.status, 404, uid); assert.deepEqual(r.json, { error: 'no encontrado' });
  }
});

test('body: strict (extra field, bad values) → 400; over 128 KB → 413; unknown catalogue number → 422, nothing written', async () => {
  const route = routinesPath('u-a');
  const good = transfer(P.a);
  const bad = [
    { ...good, extra: 1 },
    { ...good, source: { ...good.source, routineVersion: 0 } },
    { ...good, program: { ...good.program, days: [] } },
    { ...good, program: { ...good.program, days: [good.program.days[1], good.program.days[0]] } },
    { ...good, program: { ...good.program, weekOfCycle: 5 } },
    { ...good, program: { ...good.program, days: [{ ...good.program.days[0], exercises: [ex({ catalogId: '0025' }, { weightKg: 42.3 })] }] } },
    { ...good, program: { ...good.program, days: [{ ...good.program.days[0], exercises: [ex({ catalogId: '0025' }, { health: 'x' })] }] } },
    { ...good, program: { ...good.program, days: [{ ...good.program.days[0], exercises: [ex({ catalogId: '0025' }, { note: 'x'.repeat(201) })] }] } },
    { ...good, idempotencyKey: 'short' },
    { ...good, trainer: { personId: randomUUID() } },
  ];
  for (const body of bad) assert.equal((await service(on, 'POST', route, body)).status, 400, JSON.stringify(body).slice(0, 200));
  const big = { ...good, source: { ...good.source, label: 'x'.repeat(140 * 1024) } };
  assert.equal((await service(on, 'POST', route, big)).status, 413);
  // Between 16 KB (the other signed routes) and 128 KB is accepted: 5 days × 40 exercises with notes.
  const many = Array.from({ length: 5 }, (_, i) => ({ index: i + 1, name: `Día ${i + 1}`, exercises: Array.from({ length: 40 }, () => ex({ catalogId: '0025' }, { note: 'n'.repeat(150) })) }));
  const largeBody = transfer(P.a, { root: 'root-large', days: many });
  assert.ok(JSON.stringify(largeBody).length > 16 * 1024 && JSON.stringify(largeBody).length < 128 * 1024);
  const large = await service(on, 'POST', route, largeBody);
  assert.equal(large.status, 201, JSON.stringify(large.json));
  const unknown = await service(on, 'POST', route, transfer(P.a, { root: 'root-unknown', days: [{ index: 1, name: 'D', exercises: [ex({ catalogId: '0000' })] }] }));
  assert.equal(unknown.status, 422); assert.equal(unknown.json.error, 'unknown_exercise');
  const S = (await stateOf(on, 'u-a')).state;
  assert.equal(S.programs.some(p => p.external?.routineRootId === 'root-unknown'), false);
});

test('creates the program, translates every field and activates it with the default week; history untouched', async () => {
  const before = await stateOf(on, 'u-lb');
  const body = transfer(P.lb, { root: 'root-create' });
  const r = await service(on, 'POST', routinesPath('u-lb'), body);
  assert.equal(r.status, 201, JSON.stringify(r.json));
  assert.equal(r.json.v, 1); assert.equal(r.json.status, 'created'); assert.equal(r.json.routineIds.length, 3);
  const { state: S, meta } = await stateOf(on, 'u-lb');
  assert.ok(meta.revision > before.meta.revision, 'a server-side write bumps the sync revision');
  const program = S.programs.find(p => p.id === r.json.programId);
  assert.equal(S.activeProgramId, program.id);
  assert.equal(program.name, 'Rutina 3 de Ana'); assert.equal(program.source, 'routine-maker');
  assert.deepEqual(program.routineIds, r.json.routineIds);
  assert.deepEqual(program.week, { 1: r.json.routineIds[0], 3: r.json.routineIds[1], 5: r.json.routineIds[2] });
  assert.equal(typeof program.activatedAt, 'number');
  assert.equal(program.external.app, 'routine-maker'); assert.equal(program.external.routineRootId, 'root-create'); assert.equal(program.external.routineVersion, 1);
  const [d1, d2, d3] = r.json.routineIds.map(id => S.routines.find(x => x.id === id));
  assert.equal(d1.name, 'Día 1 · Torso'); assert.equal(d1.prog, 'off');
  // Catalogue by number; weight in the member's unit (lb, one decimal like Búnker's own conversions).
  assert.deepEqual(d1.ex[0], { id: '0025', sets: 4, mode: 'reps', reps: 10, targetRepsMin: 8, targetRepsMax: 10, weight: 93.7, rest: 90, note: 'Cargas: S1 40 · S2 42,5 kg', prog: 'off' });
  // Hand-made exercise → the member's custom exercise, reused by key across days; superset letters → sg.
  const custom = S.customEx.filter(c => c.ext?.key === 'ex-landmine-1');
  assert.equal(custom.length, 1); assert.equal(custom[0].n, 'Press Landmine'); assert.match(custom[0].id, /^c/);
  assert.equal(d1.ex[1].id, custom[0].id); assert.equal(d1.ex[1].sg, 'A'); assert.equal('weight' in d1.ex[1], false);
  assert.equal(d2.ex[1].id, custom[0].id);
  // Time instead of reps.
  assert.deepEqual(d1.ex[2], { id: '0001', sets: 4, mode: 'time', sec: 30, sg: 'A', prog: 'off' });
  // A single number of reps is no range; no reps at all → Búnker's default 10; weight 0 → none.
  assert.equal(d2.ex[0].reps, 12); assert.equal('targetRepsMin' in d2.ex[0], false);
  assert.equal(d3.ex[0].reps, 10); assert.equal('weight' in d3.ex[0], false);
  // Audited with numbers only.
  const ev = readDb(on).securityEvents.filter(e => e.event === 'platform_hub_routine_applied' && e.userId === 'u-lb');
  assert.equal(ev.length, 1); assert.equal(ev[0].meta.status, 'created'); assert.equal(ev[0].meta.days, 3); assert.equal(ev[0].meta.exercises, 6); assert.equal(ev[0].meta.customExercises, 1);
  for (const secret of ['Landmine', 'Torso', 'Cargas', 'Ana', 'Entrenador']) assert.equal(JSON.stringify(ev).includes(secret), false, secret);
});

test('kg member: weight as sent; the previous program stays saved; workouts never touched', async () => {
  const r = await service(on, 'POST', routinesPath('u-a'), transfer(P.a, { root: 'root-kg' }));
  assert.equal(r.status, 201);
  const S = (await stateOf(on, 'u-a')).state;
  assert.equal(S.activeProgramId, r.json.programId);
  assert.ok(S.programs.some(p => p.id === 'p-old'), 'the previous program stays');
  assert.deepEqual(S.workouts, WORKOUTS);
  assert.equal(S.routines.find(x => x.id === r.json.routineIds[0]).ex[0].weight, 42.5);
});

test('resend: a newer version updates the same program in place, keeps versions, drops days no longer sent; workouts intact', async () => {
  const root = 'root-resend';
  const first = await service(on, 'POST', routinesPath('u-a'), transfer(P.a, { root }));
  assert.equal(first.status, 201);
  const two = [
    { index: 1, name: 'Día 1 · Torso v2', exercises: [ex({ catalogId: '0025' }, { sets: 5 }), ex({ custom: { key: 'ex-landmine-1', name: 'Press landmine a una mano' } })] },
    { index: 2, name: 'Día 2 · Pierna', exercises: [ex({ catalogId: '0007' }, { reps: { kind: 'reps', min: 12, max: 12 } }), ex({ custom: { key: 'ex-landmine-1', name: 'Press landmine a una mano' } })] },
  ];
  const second = await service(on, 'POST', routinesPath('u-a'), transfer(P.a, { root, version: 2, days: two }));
  assert.equal(second.status, 200, JSON.stringify(second.json));
  assert.equal(second.json.status, 'updated'); assert.equal(second.json.programId, first.json.programId);
  assert.deepEqual(second.json.routineIds, first.json.routineIds.slice(0, 2), 'same day → same routine id');
  const S = (await stateOf(on, 'u-a')).state;
  const program = S.programs.find(p => p.id === first.json.programId);
  assert.equal(program.external.routineVersion, 2); assert.deepEqual(program.week, { 1: first.json.routineIds[0], 4: first.json.routineIds[1] });
  assert.equal(S.programs.filter(p => p.external?.routineRootId === root).length, 1);
  assert.equal(S.routines.find(x => x.id === first.json.routineIds[0]).ex[0].sets, 5);
  assert.equal(S.routineVersions[first.json.routineIds[0]].length, 1, 'the old day 1 is kept as a version');
  assert.equal(S.routineVersions[first.json.routineIds[0]][0].name, 'Día 1 · Torso');
  assert.equal(S.programVersions[first.json.programId].length, 1);
  // Day 3 left the plan; its content stays in the versions trace.
  assert.equal(S.routines.some(x => x.id === first.json.routineIds[2]), false);
  assert.ok(S.routineVersions[first.json.routineIds[2]].length >= 1);
  // The custom exercise is the same one, renamed.
  const custom = S.customEx.filter(c => c.ext?.key === 'ex-landmine-1');
  assert.equal(custom.length, 1); assert.equal(custom[0].n, 'Press landmine a una mano');
  assert.deepEqual(S.workouts, WORKOUTS);
});

test('idempotency: same key and body → already_applied with nothing duplicated; same key other body → 409', async () => {
  const body = transfer(P.a, { root: 'root-idem' });
  const first = await service(on, 'POST', routinesPath('u-a'), body);
  assert.equal(first.status, 201);
  const count = (await stateOf(on, 'u-a')).state.routines.length;
  const again = await service(on, 'POST', routinesPath('u-a'), body);
  assert.equal(again.status, 200); assert.deepEqual(again.json, { v: 1, status: 'already_applied', programId: first.json.programId, routineIds: first.json.routineIds });
  assert.equal((await stateOf(on, 'u-a')).state.routines.length, count);
  const other = await service(on, 'POST', routinesPath('u-a'), { ...body, program: { ...body.program, name: 'Otra' } });
  assert.equal(other.status, 409); assert.equal(other.json.error, 'idempotency_conflict');
  // The same key aimed at another member is a conflict too.
  assert.equal((await service(on, 'POST', routinesPath('u-lb'), { ...body, personId: P.lb })).status, 409);
});

test('order (routineVersion, revision): newer revision updates with a version; the same pair re-applies and re-activates; an older pair is stale', async () => {
  const root = 'root-order';
  const first = await service(on, 'POST', routinesPath('u-a'), transfer(P.a, { root, version: 2, revision: 3 }));
  assert.equal(first.status, 201);
  const dayOne = first.json.routineIds[0];
  // Same version, higher revision (the trainer edited and saved again) → updated, the old content kept as a version.
  const edited = transfer(P.a, { root, version: 2, revision: 4 });
  edited.program.days[0].exercises[0].sets = 6;
  const r4 = await service(on, 'POST', routinesPath('u-a'), edited);
  assert.equal(r4.status, 200); assert.equal(r4.json.status, 'updated'); assert.equal(r4.json.programId, first.json.programId);
  let S = (await stateOf(on, 'u-a')).state;
  assert.equal(S.routines.find(x => x.id === dayOne).ex[0].sets, 6);
  assert.equal(S.routineVersions[dayOne].length, 1);
  const programVersions = S.programVersions[first.json.programId].length;
  assert.equal(S.programs.find(p => p.id === first.json.programId).external.revision, 4);
  // Another program becomes active; then the same pair is sent again with another key → applied again, active again, nothing versioned.
  assert.equal((await service(on, 'POST', routinesPath('u-a'), transfer(P.a, { root: 'root-order-other' }))).status, 201);
  assert.notEqual((await stateOf(on, 'u-a')).state.activeProgramId, first.json.programId);
  const same = await service(on, 'POST', routinesPath('u-a'), { ...edited, idempotencyKey: `key-${randomUUID()}` });
  assert.equal(same.status, 200, JSON.stringify(same.json)); assert.equal(same.json.status, 'updated'); assert.equal(same.json.programId, first.json.programId);
  S = (await stateOf(on, 'u-a')).state;
  assert.equal(S.activeProgramId, first.json.programId);
  assert.equal(S.routineVersions[dayOne].length, 1, 'nothing changed → no new routine version');
  assert.equal(S.programVersions[first.json.programId].length, programVersions, 'nothing changed → no new program version');
  const count = S.routines.length;
  // Strictly older pairs: same version lower revision, lower version higher revision.
  for (const [version, revision] of [[2, 3], [1, 9]]) {
    const stale = await service(on, 'POST', routinesPath('u-a'), transfer(P.a, { root, version, revision }));
    assert.equal(stale.status, 409, `${version}.${revision}`); assert.equal(stale.json.error, 'stale_version');
  }
  assert.equal((await stateOf(on, 'u-a')).state.routines.length, count);
  // A body without revision is refused.
  const noRevision = transfer(P.a, { root }); delete noRevision.source.revision;
  assert.equal((await service(on, 'POST', routinesPath('u-a'), noRevision)).status, 400);
});

test('never-synced member: the plan becomes the first thing on the state', async () => {
  const r = await service(on, 'POST', routinesPath('u-fresh'), transfer(P.fresh, { root: 'root-fresh' }));
  assert.equal(r.status, 201, JSON.stringify(r.json));
  const S = (await stateOf(on, 'u-fresh')).state;
  assert.equal(S.activeProgramId, r.json.programId); assert.equal(S.routines.length, 3);
});

test('2J protocol: a plan the declared restrictions would refuse is saved anyway and marked for review', async () => {
  // u-r declared "no spinal loading"; a deadlift breaks it. member-routine would answer 400; a send from Routine Maker is never blocked.
  const days = [{ index: 1, name: 'Pierna', exercises: [ex({ catalogId: '0032' }), ex({ catalogId: '0025' })] }];
  const r = await service(on, 'POST', routinesPath('u-r'), transfer(P.r, { root: 'root-policy', days }));
  assert.equal(r.status, 201, JSON.stringify(r.json));
  const S = (await stateOf(on, 'u-r')).state;
  const program = S.programs.find(p => p.id === r.json.programId);
  assert.equal(S.activeProgramId, program.id);
  assert.deepEqual(program.week, { 1: r.json.routineIds[0] });
  assert.equal(program.external.review, 'policy');
  const ev = readDb(on).securityEvents.filter(e => e.event === 'platform_hub_routine_applied' && e.userId === 'u-r');
  assert.equal(ev[0].meta.review, true);
  // Without declared restrictions nothing is marked (same as member-routine without plan context).
  const lb = (await stateOf(on, 'u-lb')).state.programs.find(p => p.external?.routineRootId === 'root-create');
  assert.equal('review' in lb.external, false);
});
