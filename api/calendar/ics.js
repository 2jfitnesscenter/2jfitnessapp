// Copyright (C) 2026 Juan Jose Perez Sanchez — 2J Fitness Center
// SPDX-License-Identifier: AGPL-3.0-or-later
/* The calendar feed's text (RFC 5545): the planned routine of each day and, if the member asked for it, the workouts they finished.
   Derived from openGym 1.4.7 api/integrations/calendar.js, Copyright (C) 2026 Duarte Santos, AGPL-3.0-or-later; changed for 2J's plan
   (one routine a day, programs, moved days) and without notes. Pure: it only reads the state it is given. */
import { addDays, dayIn, plannedRoutineId, records } from '../lib/plan-day.js';
import { exerciseNamer } from '../lib/exercise-names.js';

const PAST_DAYS = 7, AHEAD_DAYS = 56, DONE_DAYS = 90, DAY_MS = 86400000;
const MAX_DONE = 300;       // with the 64 planned days, a feed never passes 400 events
const text = (v, fallback) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 80) : fallback);

/** RFC 5545 text: backslash, semicolon, comma and line breaks escaped, other control characters dropped. */
export function icsText(v) {
  return String(v ?? '').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
}
/** A content line folded at 75 octets, continuation lines starting with a space. */
export function fold(line) {
  const out = [];
  let cur = '', n = 0;
  for (const ch of line) {
    const b = Buffer.byteLength(ch);
    if (n + b > (out.length ? 74 : 75)) { out.push(cur); cur = ''; n = 0; }
    cur += ch; n += b;
  }
  out.push(cur);
  return out.join('\r\n ');
}
const stamp = ms => new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
const dateValue = iso => iso.replace(/-/g, '');

/** `done` adds finished workouts. Every UID is stable, so a calendar updates an event instead of doubling it. */
export function buildIcs(S, { uid, now = Date.now(), done = false }) {
  const today = dayIn(now, S?.reminder?.tz), name = exerciseNamer(S), en = S?.lang === 'en', fallback = en ? 'Workout' : 'Entreno';
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//2J Fitness Center//Calendar//ES', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'X-WR-CALNAME:' + icsText(en ? '2J workouts' : 'Entrenos 2J'), 'X-PUBLISHED-TTL:PT1H', 'REFRESH-INTERVAL;VALUE=DURATION:PT1H'];
  const event = props => lines.push('BEGIN:VEVENT', 'DTSTAMP:' + stamp(now), ...props, 'TRANSP:TRANSPARENT', 'END:VEVENT');
  const namesOf = list => records(list).slice(0, 40).map(e => name(e.id));

  const doneDays = new Set();
  if (done) {
    const recent = records(S?.workouts).filter(w => Number.isFinite(w.start) && w.start >= now - DONE_DAYS * DAY_MS && w.start <= now + DAY_MS);
    for (const w of recent.sort((a, b) => b.start - a.start).slice(0, MAX_DONE)) {
      const end = Number.isFinite(w.end) && w.end > w.start && w.end - w.start < DAY_MS ? w.end : w.start + 3600000;
      const sets = records(w.entries).reduce((n, e) => n + records(e.sets).filter(s => s.done === true).length, 0);
      doneDays.add(w.d);
      event(['UID:' + icsText(`done-${String(w.id).slice(0, 60)}-${uid}@2jfitness`), 'DTSTART:' + stamp(w.start), 'DTEND:' + stamp(end),
        'SUMMARY:' + icsText('✓ ' + text(w.name, fallback)),
        'DESCRIPTION:' + icsText([`${sets} ${en ? (sets === 1 ? 'set' : 'sets') : (sets === 1 ? 'serie' : 'series')}`, ...namesOf(w.entries)].join('\n'))]);
    }
  }
  const routines = new Map(records(S?.routines).map(r => [r.id, r])), known = new Set(routines.keys());
  for (let i = -PAST_DAYS; i <= AHEAD_DAYS; i++) {
    const iso = addDays(today, i);
    if (iso <= today && doneDays.has(iso)) continue;      // a trained day shows the workout, not its plan as well
    const routine = routines.get(plannedRoutineId(S, iso, known));
    if (!routine) continue;
    const exercises = namesOf(routine.ex);
    event([`UID:plan-${iso}-${icsText(uid)}@2jfitness`, 'DTSTART;VALUE=DATE:' + dateValue(iso), 'DTEND;VALUE=DATE:' + dateValue(addDays(iso, 1)),
      'SUMMARY:' + icsText(text(routine.name, fallback)), ...(exercises.length ? ['DESCRIPTION:' + icsText(exercises.join('\n'))] : [])]);
  }
  return [...lines, 'END:VCALENDAR'].map(fold).join('\r\n') + '\r\n';
}
