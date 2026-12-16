// Copyright (C) 2026 Juan Jose Perez Sanchez — 2J Fitness Center
// SPDX-License-Identifier: AGPL-3.0-or-later
/* Tidying a member's plan from the trainer panel: take routines or a program off it, and bring
 * routines (and whole programs) together in one program. Pure edits of the state object: the
 * routes in server.js own access, receipts and saving.
 *
 * Only the plan changes. Workouts, marks, progression and stats are never touched, and whatever
 * leaves or changes is first handed to `keep(key, before, after)` (routineVersions / programVersions).
 */
import crypto from 'node:crypto';

const list = x => (Array.isArray(x) ? x : []);
const isGuided = p => p?.source === 'guided-v2';
export const MAX_AT_ONCE = 50;
export const idList = x => [...new Set(list(x).filter(id => typeof id === 'string' && id))].slice(0, MAX_AT_ONCE);

/** Takes routines off the plan, the weekly maps and every program; an active program left empty is deactivated. Returns the ids removed. */
export function dropRoutines(S, ids, keep) {
  const gone = new Set();
  for (const r of list(S.routines)) if (ids.includes(r.id)) { keep('routineVersions', r, { ...r, archivedAt: Date.now() }); gone.add(r.id); }
  if (!gone.size) return [];
  S.routines = S.routines.filter(r => !gone.has(r.id));
  const clear = map => { for (const k of Object.keys(map || {})) if (gone.has(map[k])) delete map[k]; };
  clear(S.week); clear(S.dayPlan);
  S.programs = list(S.programs).map(p => {
    if (!list(p.routineIds).some(id => gone.has(id)) && !Object.values(p.week || {}).some(id => gone.has(id))) return p;
    const q = { ...p, routineIds: list(p.routineIds).filter(id => !gone.has(id)) };
    if (p.week) { q.week = { ...p.week }; clear(q.week); }
    return q;
  });
  const active = S.activeProgramId && S.programs.find(p => p.id === S.activeProgramId);
  if (active && !active.routineIds.length) S.activeProgramId = null;
  return [...gone];
}

/**
 * Takes a program off the plan. Its routines stay as loose ones, or leave with it when
 * `withRoutines` — except those another program still uses. Returns null when it does not exist.
 */
export function dropProgram(S, programId, { withRoutines = false } = {}, keep) {
  const old = list(S.programs).find(p => p.id === programId);
  if (!old) return null;
  keep('programVersions', old, { ...old, archivedAt: Date.now() });
  S.programs = S.programs.filter(p => p.id !== programId);
  if (S.activeProgramId === programId) S.activeProgramId = null;
  if (!withRoutines) return { routinesRemoved: 0 };
  const shared = new Set(S.programs.flatMap(p => [...list(p.routineIds), ...Object.values(p.week || {})]));
  return { routinesRemoved: dropRoutines(S, list(old.routineIds).filter(id => !shared.has(id)), keep).length };
}

/**
 * Brings routines, and/or whole programs, together in one program: `programId` (an existing one)
 * or a new one called `name`. The routines are the same ones — nothing is copied. Programs brought
 * in disappear as such; if one was the member's active program, the result takes its place. Days
 * still free in the result are filled from the weeks the routines already had.
 *
 * Official 2J programs carry their own weeks and progress, so they can be neither side of this.
 * Returns { error, status } or { program, routines } — `check(program, routines)` may veto it
 * (declared restrictions) before anything is written.
 */
export function mergeIntoProgram(S, { programId = null, name = '', routineIds = [], programIds = [] }, keep, check = () => null) {
  const programs = list(S.programs);
  const target = programId ? programs.find(p => p.id === programId) : null;
  if (programId && !target) return { status: 404, error: 'ese programa no existe' };
  const title = String(name || '').trim().slice(0, 60);
  if (!target && !title) return { status: 400, error: 'pon un nombre al programa' };
  const absorbed = idList(programIds).filter(id => id !== programId).map(id => programs.find(p => p.id === id));
  if (absorbed.some(p => !p)) return { status: 404, error: 'uno de los programas ya no existe' };
  if ([target, ...absorbed].some(isGuided)) return { status: 409, error: 'los programas oficiales de 2J no se pueden unir con otros' };
  const byId = new Map(list(S.routines).map(r => [r.id, r]));
  const picked = idList(routineIds);
  if (picked.some(id => !byId.has(id))) return { status: 400, error: 'una de las rutinas no pertenece a este miembro' };
  const ids = [...new Set([...list(target?.routineIds), ...absorbed.flatMap(p => list(p.routineIds)), ...picked])].filter(id => byId.has(id));
  if (!ids.length || (!picked.length && !absorbed.length)) return { status: 400, error: 'elige al menos una rutina' };

  const week = { ...(target?.week || {}) };
  for (const source of [...absorbed.map(p => p.week), S.week]) {
    for (const [day, id] of Object.entries(source || {})) {
      if (!week[day] && ids.includes(id) && !Object.values(week).includes(id)) week[day] = id;
    }
  }
  const program = target
    ? { ...target, routineIds: ids, week }
    : { id: crypto.randomBytes(9).toString('base64url'), name: title, emoji: 'folder', routineIds: ids, week };
  // What a member must not do was declared for the member, not for one program: it follows the routines.
  const metas = [target, ...absorbed, ...ids.map(id => byId.get(id))].map(x => x?.meta).filter(Boolean);
  if (metas.length) {
    const restrictions = [...new Set(metas.flatMap(m => list(m.restrictions)))];
    program.meta = { ...(target?.meta || absorbed.find(p => p.meta)?.meta || metas[0]), restrictions };
  }
  const veto = check(program, ids.map(id => byId.get(id)));
  if (veto) return veto;

  if (target) keep('programVersions', target, program);
  for (const p of absorbed) keep('programVersions', p, { ...p, archivedAt: Date.now() });
  const active = absorbed.find(p => p.id === S.activeProgramId);
  if (active) {
    S.activeProgramId = program.id;
    if (active.activatedAt && !program.activatedAt) program.activatedAt = active.activatedAt;
  }
  const out = new Set(absorbed.map(p => p.id));
  S.programs = programs.filter(p => !out.has(p.id)).map(p => (p.id === program.id ? program : p));
  if (!target) S.programs.push(program);
  return { program };
}
