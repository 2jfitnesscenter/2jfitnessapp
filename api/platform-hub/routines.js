// Copyright (C) 2026 Juan Jose Perez Sanchez — 2J Fitness Center
// SPDX-License-Identifier: AGPL-3.0-or-later
import crypto from 'node:crypto';
import { z } from 'zod';
import { libraryHas } from '../coach/payload.js';
import { dropRoutines } from '../lib/plan-organize.js';
import { enforcePlanPolicy, sanitizePlanMeta } from '../lib/plan-meta.js';
import { snapshotVersionIfChanged } from '../lib/plan-versions.js';

// F38 · A routine sent by a trainer from Routine Maker through 2J Hub (2JHub contract routine-transfer-v1 §1 and §3, decision H-157).
// Signed POST {directory}/{trainingUserId}/routines (service-routes.js does the signature, the allowlist, single use and the destination).
// Here: strict body, idempotency by `idempotencyKey` + body hash, translation to Búnker's own routine/program shape and ONE synchronous
// read-modify-write of the member's state through readState/writeState (the same path every server-side write uses: it bumps the sync
// revision, so a device holding an older copy gets SYNC_CONFLICT and re-reads instead of silently undoing the new plan).
// Never the member's workout history: `S.workouts` is not read or written here.

export const ROUTINES_MAX_BYTES = 128 * 1024;
const UUID = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
const text = (min, max) => z.string().min(min).max(max).refine(v => v.trim().length >= min);
const exerciseSchema = z.object({
  ref: z.union([
    z.object({ catalogId: z.string().regex(/^[0-9]{4,6}$/) }).strict(),
    z.object({ custom: z.object({ key: z.string().min(1).max(64).regex(/^[\x21-\x7e]+$/), name: text(1, 80) }).strict() }).strict(),
  ]),
  sets: z.number().int().min(1).max(20),
  reps: z.union([
    z.object({ kind: z.literal('reps'), min: z.number().int().min(1).max(100), max: z.number().int().min(1).max(100) }).strict().refine(r => r.min <= r.max),
    z.object({ kind: z.literal('time'), seconds: z.number().int().min(1).max(3600) }).strict(),
  ]).nullable().optional(),
  weightKg: z.number().min(0).max(1000).refine(w => Number.isInteger(w * 4)).nullable().optional(),
  restSec: z.number().int().min(0).max(600).nullable().optional(),
  superset: z.string().min(1).max(10).nullable().optional(),
  note: z.string().max(200).nullable().optional(),
}).strict();
const daySchema = z.object({ index: z.number().int().min(1).max(5), name: text(1, 60), exercises: z.array(exerciseSchema).min(1).max(40) }).strict();
export const routineTransferSchema = z.object({
  v: z.literal(1),
  source: z.object({
    app: z.string().regex(/^[a-z0-9-]{1,40}$/), routineRootId: z.string().min(1).max(128).regex(/^[\x21-\x7e]+$/),
    routineVersion: z.number().int().min(1).max(1_000_000), revision: z.number().int().min(1).max(1_000_000_000), label: z.string().max(80).optional(),
  }).strict(),
  program: z.object({
    name: text(1, 60), cycleWeeks: z.number().int().min(1).max(8), weekOfCycle: z.number().int().min(1).max(8),
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
    days: z.array(daySchema).min(1).max(5).refine(days => days.every((d, i) => i === 0 || d.index > days[i - 1].index)),
  }).strict().refine(p => p.weekOfCycle <= p.cycleWeeks),
  personId: UUID,
  idempotencyKey: z.string().min(16).max(128).regex(/^[\x21-\x7e]+$/),
  trainer: z.object({ personId: UUID, name: text(1, 120) }).strict(),
}).strict();

/** Default weekday spread (H-157.4), keys = JS getDay() like every `week` map in Búnker (1 = Monday … 5 = Friday). */
export const ROUTINE_WEEKDAYS = Object.freeze({ 1: [1], 2: [1, 4], 3: [1, 3, 5], 4: [1, 2, 4, 5], 5: [1, 2, 3, 4, 5] });
const LB_PER_KG = 2.20462;
const KEEP_MS = 90 * 24 * 3600_000, KEEP_MAX = 5000;

export function createHubRoutines({ db, saveDb, secEvent, json, readState, writeState, now = Date.now, newId = () => crypto.randomBytes(9).toString('base64url') }) {
  db.platformHubRoutines = db.platformHubRoutines && typeof db.platformHubRoutines === 'object' && !Array.isArray(db.platformHubRoutines) ? db.platformHubRoutines : {};
  const notFound = res => json(res, 404, { error: 'no encontrado' });

  function prune() {
    const limit = now() - KEEP_MS;
    const entries = Object.entries(db.platformHubRoutines).filter(([, r]) => Date.parse(r.at) >= limit).sort((a, b) => (a[1].at < b[1].at ? -1 : 1)).slice(-KEEP_MAX);
    db.platformHubRoutines = Object.fromEntries(entries);
  }

  /** Búnker exercise entry (same fields the Constructor / validate.js use). `customId` resolves a custom ref to its S.customEx id. */
  function exerciseOf(e, unit, customId) {
    const out = { id: e.ref.catalogId ?? customId(e.ref.custom), sets: e.sets };
    if (e.reps?.kind === 'time') { out.mode = 'time'; out.sec = e.reps.seconds; }
    else {
      out.mode = 'reps';
      // No usable reps in Routine Maker (the text went to the note): Búnker's default of 10, like validate.js.
      out.reps = e.reps ? e.reps.max : 10;
      if (e.reps && e.reps.min < e.reps.max) { out.targetRepsMin = e.reps.min; out.targetRepsMax = e.reps.max; }
    }
    if (e.weightKg > 0) out.weight = unit === 'lb' ? Math.round(e.weightKg * LB_PER_KG * 10) / 10 : e.weightKg;
    if (Number.isInteger(e.restSec)) out.rest = e.restSec;
    if (e.superset) out.sg = e.superset;
    if (e.note && e.note.trim()) out.note = e.note.slice(0, 200);
    out.prog = 'off';
    return out;
  }

  /** Everything is computed on `S` in memory; nothing is written unless the whole transfer is valid. */
  function applyToState(S, body, at) {
    const { app, routineRootId, routineVersion, revision } = body.source;
    S.routines = Array.isArray(S.routines) ? S.routines : [];
    S.programs = Array.isArray(S.programs) ? S.programs : [];
    S.customEx = Array.isArray(S.customEx) ? S.customEx : [];
    const existing = S.programs.find(p => p?.source === 'routine-maker' && p.external?.app === app && p.external?.routineRootId === routineRootId);
    // Order = the pair (routineVersion, revision), compared lexicographically. Only a STRICTLY older pair is stale; the same pair sent again
    // (another key) is applied again: nothing new is versioned if nothing changed, and the program becomes the active one again.
    if (existing) {
      const [v0, r0] = [existing.external.routineVersion || 0, existing.external.revision || 0];
      if (routineVersion < v0 || (routineVersion === v0 && revision < r0)) return { error: 409, code: 'stale_version' };
    }

    // Hand-made exercises → the member's own custom exercises, reused by key (the name follows Routine Maker).
    let customCount = 0;
    const customId = custom => {
      let def = S.customEx.find(c => c?.ext?.app === app && c.ext.key === custom.key);
      if (!def) { def = { id: 'c' + newId(), n: custom.name.trim(), ext: { app, key: custom.key } }; S.customEx.push(def); customCount++; }
      else if (def.n !== custom.name.trim()) def.n = custom.name.trim();
      return def.id;
    };
    const unit = S.unit === 'lb' ? 'lb' : 'kg';
    const days = body.program.days.map(d => ({ index: d.index, name: d.name.trim(), ex: d.exercises.map(e => exerciseOf(e, unit, customId)) }));

    // Same day index → same routine id (a program's week and the member's history keep pointing at it). Days no longer sent leave the
    // plan (their last content stays in routineVersions); a routine another program also uses is only taken off this one.
    const previous = existing ? (existing.external.days || []) : [];
    const live = new Set(S.routines.map(r => r.id));
    const kept = new Map(previous.filter(p => live.has(p.routineId) && days.some(d => d.index === p.index)).map(p => [p.index, p.routineId]));
    if (existing) {
      const others = new Set(S.programs.filter(p => p.id !== existing.id).flatMap(p => [...(p.routineIds || []), ...Object.values(p.week || {})]));
      const gone = previous.filter(p => live.has(p.routineId) && !kept.has(p.index) && !others.has(p.routineId)).map(p => p.routineId);
      if (gone.length) dropRoutines(S, gone, (key, before, after) => snapshotVersionIfChanged(S, key, before, after));
    }
    const routineIds = [];
    for (const d of days) {
      const id = kept.get(d.index) || newId();
      const routine = { id, name: d.name, emoji: 'dumbbell', ex: d.ex, prog: 'off' };
      const idx = S.routines.findIndex(r => r.id === id);
      if (idx >= 0) { snapshotVersionIfChanged(S, 'routineVersions', S.routines[idx], routine); S.routines[idx] = routine; }
      else S.routines.push(routine);
      routineIds.push(id);
    }

    // The 2J protocol is checked as member-routine would with the member's declared restrictions, but it never blocks a trainer's send:
    // a plan it would refuse is saved and marked for review (the trainer decides in Routine Maker).
    const restrictions = [...new Set([...S.programs, ...S.routines].flatMap(x => (Array.isArray(x?.meta?.restrictions) ? x.meta.restrictions : [])))];
    let review = false;
    const meta = sanitizePlanMeta({ restrictions });
    if (meta) { try { review = Boolean(enforcePlanPolicy(days.map(d => d.ex), meta, {})); } catch { review = true; } }

    const weekdays = ROUTINE_WEEKDAYS[routineIds.length];
    const program = {
      id: existing ? existing.id : newId(), name: body.program.name.trim(), emoji: 'folder', routineIds,
      week: Object.fromEntries(weekdays.map((day, i) => [String(day), routineIds[i]])), activatedAt: at, source: 'routine-maker',
      external: {
        app, routineRootId, routineVersion, revision, ...(body.source.label ? { label: body.source.label } : {}),
        cycleWeeks: body.program.cycleWeeks, weekOfCycle: body.program.weekOfCycle, startDate: body.program.startDate ?? null,
        days: days.map((d, i) => ({ index: d.index, routineId: routineIds[i] })), appliedAt: at, ...(review ? { review: 'policy' } : {}),
      },
    };
    const programIdx = existing ? S.programs.findIndex(p => p.id === existing.id) : -1;
    if (programIdx >= 0) {
      // When it was applied is not content: re-applying the same plan never adds a program version.
      const content = p => { const { activatedAt, external, ...rest } = p; const { appliedAt, ...ext } = external || {}; return JSON.stringify({ ...rest, external: ext }); };
      if (content(S.programs[programIdx]) !== content(program)) snapshotVersionIfChanged(S, 'programVersions', S.programs[programIdx], program);
      S.programs[programIdx] = program;
    }
    else S.programs.push(program);
    // Activated straight away (H-157.4); the previous program stays in S.programs. A guided program that was running is paused, as
    // starting another guided program does on the member's device (lib/guided-programs.js).
    const before = S.programs.find(p => p.id === S.activeProgramId && p.id !== program.id);
    if (before && before.source === 'guided-v2' && before.status === 'active') before.status = 'paused';
    S.activeProgramId = program.id;
    S._ts = at;
    return {
      status: existing ? 'updated' : 'created', programId: program.id, routineIds, review,
      counts: { days: days.length, exercises: days.reduce((n, d) => n + d.ex.length, 0), customExercises: customCount },
    };
  }

  return {
    maxBytes: ROUTINES_MAX_BYTES,
    /** `user` = a live member whose active link names `user.personId` (checked by the caller). */
    apply(req, res, user, raw) {
      if (String(req.headers['content-type'] || '').split(';', 1)[0].trim().toLowerCase() !== 'application/json') return json(res, 400, { error: 'invalid_request' });
      let parsed, body;
      try { parsed = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(raw)); body = routineTransferSchema.parse(parsed); } catch { return json(res, 400, { error: 'invalid_request' }); }
      // The routine is for the person whose link this account carries, never another one (same 404 as an unknown account).
      if (body.personId !== user.personId) return notFound(res);
      const hash = crypto.createHash('sha256').update(JSON.stringify(parsed)).digest('hex');
      const seen = db.platformHubRoutines[body.idempotencyKey];
      if (seen) {
        if (seen.hash !== hash || seen.trainingUserId !== user.id) return json(res, 409, { error: 'idempotency_conflict' });
        return json(res, 200, { v: 1, status: 'already_applied', programId: seen.programId, routineIds: seen.routineIds });
      }
      if (body.program.days.some(d => d.exercises.some(e => e.ref.catalogId !== undefined && !libraryHas(e.ref.catalogId)))) return json(res, 422, { error: 'unknown_exercise' });
      const at = now();
      let result;
      try {
        const S = readState(user.id) || {};   // never synced: the plan is the first thing on it (as Settings from 2J Home does)
        result = applyToState(S, body, at);
        if (!result.error) writeState(user.id, S);
      } catch (error) {
        if (error?.status) return json(res, 503, { error: 'unavailable' });   // unreadable state or a concurrent change: nothing written
        throw error;
      }
      if (result.error) return json(res, result.error, { error: result.code });
      db.platformHubRoutines[body.idempotencyKey] = { hash, trainingUserId: user.id, programId: result.programId, routineIds: result.routineIds, status: result.status, at: new Date(at).toISOString() };
      prune();
      // Numbers and status only: never names, exercises, loads or notes.
      secEvent('platform_hub_routine_applied', { userId: user.id, meta: { status: result.status, version: body.source.routineVersion, ...result.counts, review: result.review } });
      saveDb();
      return json(res, result.status === 'created' ? 201 : 200, { v: 1, status: result.status, programId: result.programId, routineIds: result.routineIds });
    },
    /** Account erasure: drop the idempotency records that name the account. */
    forget(uid) {
      for (const [key, record] of Object.entries(db.platformHubRoutines)) if (record?.trainingUserId === uid) delete db.platformHubRoutines[key];
    },
  };
}
