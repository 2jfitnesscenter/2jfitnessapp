// Copyright (C) 2026 Juan Jose Perez Sanchez — 2J Fitness Center
// SPDX-License-Identifier: AGPL-3.0-or-later
// HTTP surface of "Prepare the next routine" (lib/next-routine.js). Staff only, on members they may edit, with the same revision/operationId protection as every other
// staff write on a member's state: an old screen is refused (409) and the retry of a lost answer is not applied twice.
import { nextRoutineFacts, checkNext, applyNext, restoreVersion } from './next-routine.js';
import { trainerReceipt, saveTrainer } from './sync.js';

const todayISO = () => new Date().toISOString().slice(0, 10);
const revision = S => (S?._sync ? { revision: S._sync.revision, generation: S._sync.generation } : null);

export function nextRoutineRoutes({ json, readBody, requireTrainer, memberFor, isTrainer, readState }) {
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
    // body: { id, routineId?, routines: [{ id, name, ex }], starts: [{ id, w }], resets: [id], reason? }
    'POST /api/trainer/next-routine': async (req, res) => {
      const staff = requireTrainer(req, res); if (!staff) return;
      const body = await readBody(req), u = access(res, staff, body.id, true); if (!u) return;
      const S = readState(u.id);
      if (!S) return json(res, 400, { error: 'este socio nunca ha sincronizado' });
      const replay = trainerReceipt(S, body, 'next-routine');
      if (replay) return json(res, 200, replay);
      const today = todayISO(), data = nextRoutineFacts({ S, u, today, routineId: body.routineId || undefined });
      if (data.reason) return json(res, 400, { error: 'este plan no se puede renovar desde aquí' });
      const r = checkNext(S, data, body);
      if (r.error) return json(res, 400, r);
      applyNext(S, data, r.value, { today, by: staff.id, now: Date.now() });
      S._ts = Date.now();
      saveTrainer(u.id, S, body, 'next-routine', { ok: true });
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
