// Copyright (C) 2026 Juan Jose Perez Sanchez — 2J Fitness Center
// SPDX-License-Identifier: AGPL-3.0-or-later
// HTTP surface of "Prepare the next routine" (lib/next-routine.js). Staff only, on members they may edit, with the same revision/operationId protection as every other
// staff write on a member's state: an old screen is refused (409) and the retry of a lost answer is not applied twice.
import { nextRoutineFacts, checkNext, applyNext, restoreVersion } from './next-routine.js';
import { cycleWeeks } from './quick-review.js';
import { trainerReceipt, saveTrainer } from './sync.js';

const todayISO = () => new Date().toISOString().slice(0, 10);
const revision = S => (S?._sync ? { revision: S._sync.revision, generation: S._sync.generation } : null);

export function nextRoutineRoutes({ json, readBody, requireTrainer, memberFor, isTrainer, readState, ai, sendPush = () => {} }) {
  function access(res, staff, id, write) {
    const u = memberFor(res, staff, String(id || ''), 'ese miembro no existe'); if (!u) return null;
    if (isTrainer(u)) { json(res, 403, { error: 'prohibido' }); return null; }
    if (write && u.disabled) { json(res, 409, { error: 'esta cuenta está desactivada' }); return null; }
    return u;
  }
  return {
    'GET /api/trainer/next-routine': async (req, res) => {
      const staff = requireTrainer(req, res); if (!staff) return;
      const q = new URL(req.url, 'http://x').searchParams, u = access(res, staff, q.get('id')); if (!u) return;
      const S = readState(u.id);
      json(res, 200, { member: { id: u.id, name: u.name }, next: S ? nextRoutineFacts({ S, u, today: todayISO(), routineId: q.get('routineId') || undefined }) : { reason: 'no_routine' }, sync: revision(S) });
    },
    // Claude's corrections of the draft on the screen. Nothing is stored; the answer waits in memory for the trainer who asked.
    'POST /api/trainer/next-routine/ai': async (req, res) => {
      const staff = requireTrainer(req, res); if (!staff) return;
      const body = await readBody(req), u = access(res, staff, body.id, true); if (!u) return;
      const S = readState(u.id), data = S && nextRoutineFacts({ S, u, today: todayISO(), routineId: body.routineId || undefined });
      if (!data || data.reason) return json(res, 400, { error: 'este plan no se puede renovar desde aquí' });
      const { facts, keys } = ai.buildFacts({ data, rows: body.rows, request: body.request, member: u });
      if (!facts.rows.length) return json(res, 400, { error: 'no hay ninguna rutina que mejorar' });
      try { json(res, 202, ai.enqueue(staff.id, u.id, facts, body.lang === 'en' ? 'en' : 'es', keys)); }
      catch (e) {
        if (!['off', 'busy', 'cap', 'size'].includes(e.code)) throw e;
        json(res, e.code === 'busy' ? 409 : e.code === 'cap' ? 429 : e.code === 'off' ? 503 : 400, { error: e.message, code: e.code });
      }
    },
    'GET /api/trainer/next-routine/ai': async (req, res) => {
      const staff = requireTrainer(req, res); if (!staff) return;
      const u = access(res, staff, new URL(req.url, 'http://x').searchParams.get('id')); if (!u) return;
      json(res, 200, ai.status(staff.id, u.id));
    },
    // body: { id, routineId?, routines: [{ id, name, ex }], starts: [{ id, w }], resets: [id], swaps?: [{ from, to }], weeks?, reason? }
    'POST /api/trainer/next-routine': async (req, res) => {
      const staff = requireTrainer(req, res); if (!staff) return;
      const body = await readBody(req), u = access(res, staff, body.id, true); if (!u) return;
      const S = readState(u.id);
      if (!S) return json(res, 400, { error: 'este socio nunca ha sincronizado' });
      const weeks = cycleWeeks(body.weeks);
      if (weeks === null) return json(res, 400, { error: 'la duración del ciclo va de 2 a 16 semanas' });
      const replay = trainerReceipt(S, body, 'next-routine');
      if (replay) return json(res, 200, replay);
      const today = todayISO(), data = nextRoutineFacts({ S, u, today, routineId: body.routineId || undefined });
      if (data.reason) return json(res, 400, { error: 'este plan no se puede renovar desde aquí' });
      const r = checkNext(S, data, body);
      if (r.error) return json(res, 400, r);
      applyNext(S, data, { ...r.value, weeks }, { today, by: staff.id, now: Date.now() });
      S._ts = Date.now();
      saveTrainer(u.id, S, body, 'next-routine', { ok: true });
      Promise.resolve(sendPush(u.id, { title: 'Tu nueva rutina está lista', body: 'Mira qué cambia y por qué.', tag: 'new-routine', url: '#/new-routine' })).catch(() => {});
      json(res, 200, { ok: true, sync: revision(S) });
    },
    'POST /api/trainer/routine-restore': async (req, res) => {
      const staff = requireTrainer(req, res); if (!staff) return;
      const body = await readBody(req), u = access(res, staff, body.id, true); if (!u) return;
      const S = readState(u.id);
      if (!S) return json(res, 400, { error: 'este socio nunca ha sincronizado' });
      const replay = trainerReceipt(S, body, 'routine-restore');
      if (replay) return json(res, 200, replay);
      if (!restoreVersion(S, { routineId: body.routineId, versionedAt: body.versionedAt, now: Date.now() })) return json(res, 404, { error: 'esa versión ya no existe' });
      S._ts = Date.now();
      saveTrainer(u.id, S, body, 'routine-restore', { ok: true });
      json(res, 200, { ok: true, sync: revision(S) });
    },
  };
}
