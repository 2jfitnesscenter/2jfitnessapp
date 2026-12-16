// Copyright (C) 2026 Juan Jose Perez Sanchez — 2J Fitness Center
// SPDX-License-Identifier: AGPL-3.0-or-later
/* Claude on the draft of a member's next routine (lib/next-routine.js). It is sent the exercises, their sets, repetitions, weights and perceived effort, and what the
 * trainer asks for: no name, no ids of the member or of their routines, no dates, notes, body data or health answers; an exercise the member created goes without its
 * name. It can only correct rows of that draft, with exercises the app itself offered, and the trainer approves the result. */
import fs from 'node:fs';
import * as trainerAI from './trainer-ai.js';
import { staffAiJob } from './staff-ai-job.js';
import { startRange } from '../lib/next-routine.js';
import { lookup } from '../lib/blocks-store.js';

const MAX_ROWS = 80, MAX_CHANGES = 12, MAX_OPTIONS = 8, MAX_REQUEST = 300;
const int = (x, a, b) => (Number.isInteger(x) && x >= a && x <= b ? x : undefined);
const text = (x, max) => (typeof x === 'string' ? x.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const set = s => s && { ...(s.w > 0 ? { weight: s.w } : {}), reps: s.r, ...(s.rpe ? { effort: s.rpe } : {}) };

/** What the trainer wrote, without the member's name. */
function cleanRequest(request, member) {
  const words = new Set(String(member?.name || '').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(w => w.length > 2));
  return text(text(request, MAX_REQUEST).replace(/[\p{L}\p{N}]+/gu, w => (words.has(w.toLowerCase()) ? '' : w)), MAX_REQUEST);
}

/** data = nextRoutineFacts; rows = the draft as it is on the trainer's screen. Returns { facts, keys }: short row names for the AI and the real ones for us. */
export function buildFacts({ data, rows, request, member }) {
  const custom = new Set(data.customEx.map(e => e.id)), keys = {}, out = [];
  for (const r of (Array.isArray(rows) ? rows : []).slice(0, MAX_ROWS)) {
    const at = String(r?.key || '').lastIndexOf(':'), day = data.routines.findIndex(x => x.id === String(r?.key).slice(0, at)), slot = String(r?.key).slice(at + 1);
    const ex = lookup(r?.id);
    if (day < 0 || !/^n?\d{1,6}$/.test(slot) || (!ex && !custom.has(r.id))) continue;
    const was = data.routines[day].ex[slot], fact = was && data.facts[was.id], before = was && lookup(was.id), from = data.loads[r.id]?.w, key = 'a' + (out.length + 1);
    keys[key] = r.key;
    out.push({
      key, day: day + 1, exercise: ex ? ex.n : 'exercise created by the member', ...(ex ? { muscle: ex.tg, equipment: ex.eq } : {}),
      now: { sets: int(r.sets, 1, 12), reps: int(r.reps, 1, 100), ...(r.w > 0 && r.w <= 1000 ? { weight: r.w } : {}) },
      draft: ['raise', 'reset', 'swap', 'change', 'keep'].includes(r.action) ? r.action : 'keep',
      ...(was ? { was: { ...(was.id !== r.id ? { exercise: before ? before.n : 'exercise created by the member' } : {}), sets: was.sets, reps: was.reps } } : {}),
      ...(fact?.n ? { result: { status: fact.status, sessions: fact.n, first: set(fact.first), last: set(fact.last) } } : {}),
      ...(from > 0 ? { weightRange: startRange(from, data.unit).map(w => Math.round(w * 10) / 10) } : {}),
      options: (Array.isArray(r.options) ? r.options : []).slice(0, MAX_OPTIONS).map(id => lookup(id)).filter(Boolean).map(x => ({ id: x.id, name: x.n, equipment: x.eq })),
    });
  }
  const weeks = data.from ? Math.max(1, Math.round((Date.parse(data.to) - Date.parse(data.from)) / (7 * 86400000))) : 0;
  return { facts: { unit: data.unit, days: data.routines.length, stage: { weeks, sessions: data.sessions }, request: cleanRequest(request, member), rows: out }, keys };
}

/** Throws away anything that is not a possible change of an existing row. */
export function validateNext(answer, facts, keys) {
  if (!answer || answer.next_routine !== 1 || !Array.isArray(answer.changes)) return { ok: false, error: 'shape' };
  const byKey = new Map(facts.rows.map(r => [r.key, r])), seen = new Set(), changes = [];
  for (const c of answer.changes) {
    const row = byKey.get(c?.key), why = text(c?.why, 160);
    if (!row || !why || seen.has(c.key) || changes.length >= MAX_CHANGES) continue;
    if (c.remove === true) { seen.add(c.key); changes.push({ row, out: { key: keys[c.key], remove: true, why } }); continue; }
    if (c.id != null && !row.options.some(o => o.id === c.id)) continue;
    const sets = int(c.sets, 1, 10), reps = int(c.reps, 1, 50), [min, max] = row.weightRange || [1, 0];
    const w = !c.id && typeof c.weight === 'number' && c.weight >= min && c.weight <= max ? c.weight : undefined;
    if (!c.id && !sets && !reps && !w) continue;
    seen.add(c.key);
    changes.push({ row, out: { key: keys[c.key], ...(c.id ? { id: c.id } : {}), ...(sets ? { sets } : {}), ...(reps ? { reps } : {}), ...(w ? { w } : {}), why } });
  }
  // A day is never left without exercises.
  const emptied = new Set(facts.rows.map(r => r.day).filter(d => facts.rows.filter(r => r.day === d).length <= changes.filter(c => c.out.remove && c.row.day === d).length));
  return { ok: true, value: { summary: text(answer.summary, 400), changes: changes.filter(c => !(c.out.remove && emptied.has(c.row.day))).map(c => c.out) } };
}

export const { available, status, discard, enqueue, setAdapterForTests } = staffAiJob({
  flow: 'next-routine', prompt: fs.readFileSync(new URL('./prompts/next-routine.md', import.meta.url), 'utf8'), maxPayload: 40000, validate: validateNext, model: () => trainerAI.load().model || null });
