// Copyright (C) 2026 Juan Jose Perez Sanchez — 2J Fitness Center
// SPDX-License-Identifier: AGPL-3.0-or-later
/* The member's private calendar address and the feed behind it. Off unless the server runs with CALENDAR_FEED_ENABLED=1.
   The settings routes need the member's own session. The feed has no session: its key is the address, it is read-only and it only ever
   yields calendar/ics.js text. docs/CALENDAR.md */
import { buildIcs } from './ics.js';

export const CALENDAR_FEED_KEY = 'GET /api/calendar/{token}.ics';
const FEED_PATH = /^\/api\/calendar\/(c2j_[A-Za-z0-9_-]{43})\.ics$/;
/** The dispatcher's table has exact paths only: this names the feed's route without its key, so no log ever carries it. */
export const calendarRouteKey = (method, pathname) => (method === 'GET' && FEED_PATH.test(pathname) ? CALENDAR_FEED_KEY : null);

export function calendarRoutes({ json, readBody, readSession, enabled, store, origin, userById, sessionVersion, readState, memberGate, limiter }) {
  const guard = (req, res) => {
    const u = readSession(req);
    if (!u) { json(res, 401, { error: 'no has iniciado sesión' }); return null; }
    if (!enabled) { json(res, 403, { error: 'el calendario está desactivado en este servidor', code: 'calendar_disabled' }); return null; }
    return u;
  };
  const view = feed => ({ url: feed ? `${origin}/api/calendar/${feed.token}.ics` : null, done: feed?.done === true });
  return {
    'GET /api/calendar': async (req, res) => {
      const u = guard(req, res); if (!u) return;
      json(res, 200, view(store.forOwner(u.id, sessionVersion(u))));
    },
    'POST /api/calendar': async (req, res) => {
      const u = guard(req, res); if (!u) return;
      const done = (await readBody(req, 1024)).done === true;
      json(res, 201, view({ token: store.create({ uid: u.id, sv: sessionVersion(u), done }), done }));
    },
    'POST /api/calendar/revoke': async (req, res) => {
      const u = guard(req, res); if (!u) return;
      store.removeUser(u.id);
      json(res, 200, { url: null, done: false });
    },
    [CALENDAR_FEED_KEY]: async (req, res) => {
      const token = FEED_PATH.exec(new URL(req.url, 'http://x').pathname)?.[1];
      const feed = enabled && token ? store.byToken(token) : null, user = feed && userById(feed.userId);
      if (!user || user.disabled || feed.sv !== sessionVersion(user)) return json(res, 404, { error: 'no encontrado' });
      if (!limiter.check(feed.hash).allowed) return json(res, 429, { error: 'demasiadas peticiones' }, { 'Retry-After': '60' });
      limiter.fail(feed.hash);
      if (!(await memberGate(user, ['workoutHistory'])).allowed) return json(res, 403, { error: 'tu cuenta no tiene acceso a esta función', code: 'capability_required' });
      const body = buildIcs(readState(user.id), { uid: user.id, done: feed.done });
      res.writeHead(200, { 'Content-Type': 'text/calendar; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Disposition': 'inline; filename="2jfitness.ics"', 'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex' });
      res.end(body);
    },
  };
}
