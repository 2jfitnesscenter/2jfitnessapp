// The calendar feed's text (calendar/ics.js), ported from openGym 1.4.7 api/test/calendar.test.js to 2J's plan rules.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildIcs, icsText, fold } from '../calendar/ics.js';
import { plannedRoutineId } from '../lib/plan-day.js';

const NOW = Date.parse('2026-11-04T10:00:00Z');   // a Wednesday
const S = {
  routines: [{ id: 'a', name: 'Empuje, fuerte', ex: [{ id: '0025', note: 'PRIVATE' }] }, { id: 'c', name: 'Pierna', ex: [] }],
  week: { 3: 'a', 5: 'c' }, programs: [],
  dayPlan: { '2026-11-06': 'rest', '2026-11-07': 'a', '2026-11-11': 'moved:2026-11-12:a', '2026-11-12': 'a', '2026-11-13': 'borrada' },
  workouts: [{ id: 'w1', d: '2026-11-04', name: 'Empuje', note: 'PRIVATE', start: Date.parse('2026-11-04T07:00:00Z'), end: Date.parse('2026-11-04T08:05:00Z'), entries: [{ id: '0025', sets: [{ w: 60, r: 8, done: true }, { w: 60, r: 8, done: false }] }] }],
};
const events = ics => ics.replace(/\r\n /g, '').split('BEGIN:VEVENT').slice(1).map(e => Object.fromEntries(e.split('\r\n').filter(l => l.includes(':')).map(l => [l.slice(0, l.indexOf(':')), l.slice(l.indexOf(':') + 1)])));
const day = (ics, d) => events(ics).filter(e => e['DTSTART;VALUE=DATE'] === d).map(e => e.SUMMARY);

test('a day holds its weekday routine, an override, nothing when rested or moved away, and the weekday when the override no longer exists', () => {
  const got = Object.fromEntries(['04', '05', '06', '07', '11', '12', '13'].map(d => [d, plannedRoutineId(S, '2026-11-' + d)]));
  assert.deepEqual(got, { '04': 'a', '05': null, '06': null, '07': 'a', '11': null, '12': 'a', '13': 'c' });
});
test('an active program is the whole week; a routine that was deleted is no day', () => {
  const P = { ...S, dayPlan: {}, activeProgramId: 'p', programs: [{ id: 'p', week: { 1: 'c', 2: 'gone' } }] };
  assert.equal(plannedRoutineId(P, '2026-11-02'), 'c');
  assert.equal(plannedRoutineId(P, '2026-11-03'), null);
  assert.equal(plannedRoutineId(P, '2026-11-04'), null);
});
test('the feed: all-day events with stable ids, escaped, folded, a week back and eight ahead', () => {
  const ics = buildIcs(S, { uid: 'u1', now: NOW });
  assert.match(ics, /^BEGIN:VCALENDAR\r\nVERSION:2.0\r\n/); assert.ok(ics.endsWith('END:VCALENDAR\r\n'));
  for (const l of ics.split('\r\n')) assert.ok(Buffer.byteLength(l) <= 75, l);
  const e = events(ics).find(x => x['DTSTART;VALUE=DATE'] === '20261104');
  assert.equal(e.SUMMARY, 'Empuje\\, fuerte'); assert.equal(e['DTEND;VALUE=DATE'], '20261105'); assert.equal(e.UID, 'plan-2026-11-04-u1@2jfitness');
  assert.deepEqual(day(ics, '20261106'), []); assert.deepEqual(day(ics, '20261111'), []); assert.deepEqual(day(ics, '20261112'), ['Empuje\\, fuerte']);
  assert.equal(day(ics, '20261230').length, 1); assert.equal(day(ics, '20270106').length, 0);
  assert.ok(!ics.includes('PRIVATE') && !ics.includes('✓'));
});
test('exercise names are Spanish, and the member\'s own exercise wins over the catalogue', () => {
  const name = own => events(buildIcs({ ...S, customEx: own }, { uid: 'u', now: NOW })).find(e => e.DESCRIPTION).DESCRIPTION;
  assert.match(name([]), /press de banca/i);
  assert.equal(name([{ id: '0025', n: 'Mi press' }]), 'Mi press');
});
test('with done: finished workouts as timed events in place of that day\'s plan, never a note', () => {
  const ics = buildIcs(S, { uid: 'u1', now: NOW, done: true });
  const w = events(ics).find(e => e.UID === 'done-w1-u1@2jfitness');
  assert.equal(w.DTSTART, '20261104T070000Z'); assert.equal(w.DTEND, '20261104T080500Z'); assert.equal(w.SUMMARY, '✓ Empuje');
  assert.match(w.DESCRIPTION, /^1 serie\\n/); assert.deepEqual(day(ics, '20261104'), []); assert.ok(!ics.includes('PRIVATE'));
});
test('escaping and folding by RFC 5545', () => {
  assert.equal(icsText('a,b;c\\d\ne\u0007'), 'a\\,b\\;c\\\\d\\ne');
  assert.equal(icsText('a\rBEGIN:VEVENT'), 'aBEGIN:VEVENT');
  const long = 'DESCRIPTION:' + 'ü'.repeat(60), f = fold(long).split('\r\n');
  assert.ok(f.length > 1 && f.every(l => Buffer.byteLength(l) <= 75)); assert.equal(f.map((l, i) => i ? l.slice(1) : l).join(''), long);
});
test('hostile or broken states give a valid, bounded calendar', () => {
  for (const bad of [null, {}, { routines: 'x', week: 3, dayPlan: [], workouts: [null, { start: 'x' }, { start: 1e99, end: 1e99, d: '2026-11-04' }], programs: {} }]) assert.match(buildIcs(bad, { uid: 'u', now: NOW, done: true }), /END:VCALENDAR\r\n$/);
  const many = Array.from({ length: 20000 }, (_, i) => ({ id: 'w' + i, d: '2026-11-01', start: NOW - 9e7, entries: [{ id: 'c' + i, sets: [] }] }));
  const t0 = Date.now(), ics = buildIcs({ customEx: many.map((_, i) => ({ id: 'c' + i, n: 'x' })), workouts: many }, { uid: 'u', now: NOW, done: true });
  assert.ok(Date.now() - t0 < 1500 && events(ics).length <= 400);
});
