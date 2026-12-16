// Copyright (C) 2026 Juan Jose Perez Sanchez — 2J Fitness Center
// SPDX-License-Identifier: AGPL-3.0-or-later
// "Ask my trainer for a review" (member). The button opens when a cycle set by the trainer is complete and closes again when staff review it: nothing is cleared by
// hand, everything is read from the review cycles (lib/routine-review.js). The only thing stored is the day of the last request, on the roster entry, so it never
// competes with the member's synced state.
import { routineReviews } from './routine-review.js';

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const todayISO = () => new Date().toISOString().slice(0, 10);
const isDue = c => c.status === 'due' || c.status === 'overdue';

/** { state: 'none' } · { state: 'waiting', from } · { state: 'ready', name, week } · { state: 'sent', at }. `cycles` may be passed when already computed. */
export function requestState({ S, u, today, cycles = routineReviews(S || {}, today) }) {
  const due = cycles.filter(isDue);
  if (due.length) {
    const at = ISO.test(u?.reviewRequest?.d || '') ? u.reviewRequest.d : null;
    if (at && due.some(c => at >= c.dueDate && at > c.start)) return { state: 'sent', at };
    const first = due.reduce((a, b) => (b.dueDate < a.dueDate ? b : a));
    return { state: 'ready', name: first.name, week: first.week };
  }
  const next = cycles.filter(c => c.status !== 'idle' && c.dueDate > today).map(c => c.dueDate).sort()[0];
  return next ? { state: 'waiting', from: next } : { state: 'none' };
}

/** Who is told: the member's own trainers, or every trainer and admin when nobody is assigned. */
export function requestRecipients(users, member, isTrainer) {
  const staff = users.filter(u => !u.disabled && isTrainer(u)), own = new Set(Array.isArray(member.assignedTrainers) ? member.assignedTrainers : []);
  const mine = staff.filter(u => own.has(u.id));
  return (mine.length ? mine : staff).map(u => u.id);
}

export function reviewRequestRoutes({ db, json, readSession, isTrainer, readState, saveDb, sendPush }) {
  const read = (req, res) => {
    const session = readSession(req);
    if (!session) { json(res, 401, { error: 'no has iniciado sesión' }); return null; }
    const u = db.users.find(x => x.id === session.id);
    if (!u || isTrainer(u)) { json(res, 200, { state: 'none' }); return null; }      // staff are not reviewed by anybody
    let S = null;
    try { S = readState(u.id); } catch { json(res, 503, { error: 'no se ha podido leer tu plan' }); return null; }
    const today = todayISO();
    return { u, today, now: requestState({ S, u, today }) };
  };
  return {
    'GET /api/review-request': async (req, res) => {
      const r = read(req, res); if (r) json(res, 200, r.now);
    },
    'POST /api/review-request': async (req, res) => {
      const r = read(req, res); if (!r) return;
      if (r.now.state === 'sent') return json(res, 200, r.now);                      // a second tap tells nobody twice
      if (r.now.state !== 'ready') return json(res, 409, { error: 'todavía no has completado el ciclo de tu rutina', ...r.now });
      r.u.reviewRequest = { d: r.today };
      saveDb();
      for (const id of requestRecipients(db.users, r.u, isTrainer)) {
        Promise.resolve(sendPush(id, { title: 'Pide revisión de rutina', body: `${r.u.name} ha completado su ciclo`, tag: 'review-request-' + r.u.id, url: '#/trainer/' + r.u.id + '/review' })).catch(() => {});
      }
      json(res, 200, { state: 'sent', at: r.today });
    },
  };
}
