// Copyright (C) 2026 Juan Jose Perez Sanchez — 2J Fitness Center
// SPDX-License-Identifier: AGPL-3.0-or-later
/* What a connected assistant can read. OWNER-APPROVED SCOPE (2026-12-22): routines, workout history and exercise progress, read only.
   Never body weight, measurements, health, heart rate, notes, photos, chat or Coach data. Every answer is built field by field from an
   allowlist; nothing from the stored state is ever spread or passed through. Widening this list needs a new owner decision.
   The set of tools follows openGym 1.4.7 mcp/src/tools.js, Copyright (C) 2026 Duarte Santos, AGPL-3.0-or-later. */
import { z } from 'zod';
import { addDays, dayIn, plannedRoutineId, records } from '../lib/plan-day.js';
import { exerciseNamer } from '../lib/exercise-names.js';

const text = (v, n = 80) => (typeof v === 'string' ? v.slice(0, n) : '');
const num = v => (Number.isFinite(v) ? v : undefined);
const round = v => Math.round(v * 10) / 10;
/** Keeps only the numbers named here, plus the kind of set or target. */
const pick = (o, keys) => Object.fromEntries(keys.map(k => [k, num(o[k])]).filter(([, v]) => v !== undefined));
const MODES = ['reps', 'time', 'cardio'], SET_TYPES = ['warmup', 'failure', 'drop'];

const doneSets = e => records(e.sets).filter(s => s.done === true);
const working = e => doneSets(e).filter(s => s.type !== 'warmup');
const volumeOf = sets => round(sets.reduce((v, s) => v + (num(s.w) || 0) * (num(s.r) || 0), 0));
// Same rule as bunker/finish-helpers.js: above 12 repetitions an estimate means nothing.
const estimate = s => { const w = num(s.w), r = num(s.r); return w > 0 && r >= 1 && r <= 12 ? (r === 1 ? w : round(w * (1 + r / 30))) : null; };
const history = S => records(S?.workouts).filter(w => /^\d{4}-\d{2}-\d{2}$/.test(w.d)).sort((a, b) => (a.d === b.d ? (num(b.start) || 0) - (num(a.start) || 0) : a.d < b.d ? 1 : -1));
const fold = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const TOOLS = [
  { name: 'list_routines', title: 'Rutinas', description: 'Rutinas del socio con sus ejercicios, series, repeticiones y cargas previstas.', input: {} },
  { name: 'week_plan', title: 'Plan de los próximos 7 días', description: 'Qué rutina toca cada día durante siete días, desde hoy o desde la fecha indicada.', input: { from: day.optional() } },
  { name: 'list_workouts', title: 'Entrenos hechos', description: 'Entrenos terminados, del más reciente al más antiguo. Usa `before` (AAAA-MM-DD) para ver anteriores.', input: { limit: z.number().int().min(1).max(50).optional(), before: day.optional() } },
  { name: 'get_workout', title: 'Un entreno', description: 'Series hechas en un entreno: carga (w), repeticiones (r), segundos (sec), minutos (min) y velocidad (speed).', input: { id: z.string().max(120) } },
  { name: 'trained_exercises', title: 'Ejercicios entrenados', description: 'Ejercicios que el socio ha hecho, con cuántas sesiones y la última fecha.', input: {} },
  { name: 'exercise_progress', title: 'Progreso de un ejercicio', description: 'Mejor carga, volumen y máximo estimado por sesión en un ejercicio, por su id o su nombre. Últimas 50 sesiones.', input: { exercise: z.string().min(1).max(120) } },
];

const HANDLERS = {
  list_routines: ({ S, name, unit }) => ({ unit, routines: records(S?.routines).slice(0, 100).map(r => ({
    id: text(r.id, 120), name: text(r.name),
    exercises: records(r.ex).slice(0, 60).map(e => ({ id: text(e.id, 120), name: name(e.id), ...pick(e, ['sets', 'reps', 'weight', 'min', 'speed', 'sec']), ...(MODES.includes(e.mode) ? { mode: e.mode } : {}) })),
  })) }),
  week_plan: ({ S, args, today }) => {
    const names = new Map(records(S?.routines).map(r => [r.id, text(r.name)])), known = new Set(names.keys());
    return { days: Array.from({ length: 7 }, (_, i) => { const date = addDays(args.from || today, i), id = plannedRoutineId(S, date, known); return { date, routine: id ? { id: text(id, 120), name: names.get(id) } : null }; }) };
  },
  list_workouts: ({ S, args, unit }) => ({ unit, workouts: history(S).filter(w => !args.before || w.d < args.before).slice(0, args.limit || 20).map(w => summary(w)) }),
  get_workout: ({ S, args, name, unit }) => {
    const w = history(S).find(x => x.id === args.id);
    if (!w) return { error: 'No hay ningún entreno con ese id.' };
    return { unit, workout: { ...summary(w), exercises: records(w.entries).slice(0, 60).map(e => ({ id: text(e.id, 120), name: name(e.id),
      sets: doneSets(e).slice(0, 60).map(s => ({ ...pick(s, ['w', 'r', 'sec', 'min', 'speed']), ...(SET_TYPES.includes(s.type) ? { type: s.type } : {}) })) })) } };
  },
  trained_exercises: ({ S, name }) => ({ exercises: [...trained(S)].slice(0, 300).map(([id, x]) => ({ id: text(id, 120), name: name(id), ...x })) }),
  exercise_progress: ({ S, args, name, unit }) => {
    const ids = [...trained(S).keys()], wanted = fold(args.exercise), named = ids.map(id => [id, fold(name(id))]);
    let hits = ids.filter(id => id === args.exercise);
    if (!hits.length) hits = named.filter(([, n]) => n === wanted).map(([id]) => id);
    if (!hits.length) hits = named.filter(([, n]) => n.includes(wanted)).map(([id]) => id);
    if (!hits.length) return { error: 'No hay entrenos con ese ejercicio. Usa trained_exercises para ver los que hay.' };
    if (hits.length > 1) return { message: 'Hay varios ejercicios parecidos; elige uno por su id.', candidates: hits.slice(0, 20).map(id => ({ id: text(id, 120), name: name(id) })) };
    const sessions = [];
    for (const w of history(S)) {
      const sets = records(w.entries).filter(e => e.id === hits[0]).flatMap(working);
      if (!sets.length) continue;
      const top = sets.reduce((a, s) => ((num(s.w) || 0) > (num(a.w) || 0) ? s : a)), max = Math.max(0, ...sets.map(s => estimate(s) || 0)), sec = Math.max(0, ...sets.map(s => num(s.sec) || 0));
      sessions.push({ date: w.d, sets: sets.length, topWeight: num(top.w) ?? null, repsAtTopWeight: num(top.r) ?? null, volume: volumeOf(sets), estimated1RM: max || null, ...(sec ? { longestSeconds: sec } : {}) });
      if (sessions.length === 50) break;
    }
    return { unit, exercise: { id: text(hits[0], 120), name: name(hits[0]) }, sessions: sessions.reverse() };
  },
};
function summary(w) {
  const entries = records(w.entries), minutes = Math.round((num(w.end) - num(w.start)) / 60000);
  return { id: text(w.id, 120), date: w.d, name: text(w.name), ...(minutes > 0 && minutes < 1440 ? { minutes } : {}), exerciseCount: entries.length, sets: entries.reduce((n, e) => n + doneSets(e).length, 0), volume: volumeOf(entries.flatMap(working)) };
}
function trained(S) {
  const out = new Map();
  for (const w of history(S)) for (const id of new Set(records(w.entries).filter(e => typeof e.id === 'string' && doneSets(e).length).map(e => e.id))) {
    if (out.has(id)) out.get(id).sessions++; else out.set(id, { sessions: 1, lastDate: w.d });
  }
  return out;
}

export function runTool(S, tool, args = {}, now = Date.now()) {
  return HANDLERS[tool]({ S, args, name: exerciseNamer(S), today: dayIn(now, S?.reminder?.tz), unit: S?.unit === 'lb' ? 'lb' : 'kg' });
}
