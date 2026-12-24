// Copyright (C) 2026 Juan Jose Perez Sanchez — 2J Fitness Center
// SPDX-License-Identifier: AGPL-3.0-or-later
/* The sign-in an assistant uses (OAuth 2.1, authorization code with PKCE S256), as Claude and ChatGPT custom connectors require.
   Derived from openGym 1.4.7 api/oauth.js, Copyright (C) 2026 Duarte Santos, AGPL-3.0-or-later; reduced to one fixed read-only scope, to
   registered public clients (no metadata documents, so the server never fetches an address a stranger gives it), and to a connection that
   only exists once the code is exchanged. Requests and codes live in memory for ten minutes: a restart just means starting again. */
import crypto from 'node:crypto';
import { GRANT_DAYS } from './store.js';

export const SCOPE = 'training:read';
export const MCP_PATH = '/api/mcp';
const TTL_MS = 10 * 60000, PENDING_MAX = 1000;
const LOOPBACK = ['localhost', '127.0.0.1', '[::1]'];
const random = () => crypto.randomBytes(24).toString('base64url');

export const serverMetadata = origin => ({
  issuer: origin, authorization_endpoint: `${origin}/api/oauth/authorize`, token_endpoint: `${origin}/api/oauth/token`,
  registration_endpoint: `${origin}/api/oauth/register`, revocation_endpoint: `${origin}/api/oauth/revoke`,
  response_types_supported: ['code'], grant_types_supported: ['authorization_code', 'refresh_token'], code_challenge_methods_supported: ['S256'],
  token_endpoint_auth_methods_supported: ['none'], revocation_endpoint_auth_methods_supported: ['none'],
  scopes_supported: [SCOPE, 'offline_access'], authorization_response_iss_parameter_supported: true,
});
export const resourceMetadata = origin => ({ resource: origin + MCP_PATH, authorization_servers: [origin], scopes_supported: [SCOPE], bearer_methods_supported: ['header'], resource_name: '2J Fitness Center' });

/** https anywhere, or http on this same machine (a desktop assistant, RFC 8252); never a fragment or credentials. */
export function redirectOk(raw) {
  try {
    const u = new URL(raw);
    return typeof raw === 'string' && raw.length <= 500 && !u.hash && !u.username && !u.password && (u.protocol === 'https:' || (u.protocol === 'http:' && LOOPBACK.includes(u.hostname)));
  } catch { return false; }
}
// Exact, except that a program on the member's own machine may come back on any port (RFC 8252 7.3).
function sameRedirect(registered, asked) {
  if (registered === asked) return true;
  if (!redirectOk(asked)) return false;
  const a = new URL(registered), b = new URL(asked);
  return a.protocol === 'http:' && b.protocol === 'http:' && a.hostname === b.hostname && a.pathname === b.pathname && a.search === b.search;
}
/** Known only by where the answer goes, never by the name the client gives itself. */
function assistantOf(redirect) {
  const { protocol, hostname } = new URL(redirect), under = d => hostname === d || hostname.endsWith('.' + d);
  if (protocol !== 'https:') return 'local';
  return under('claude.ai') || under('claude.com') ? 'claude' : under('chatgpt.com') || under('openai.com') ? 'chatgpt' : 'other';
}
const withQuery = (base, params) => { const u = new URL(base); for (const [k, v] of Object.entries(params)) if (v) u.searchParams.set(k, v); return u.toString(); };
const live = (map, id, now) => { const r = map.get(id); return r && now - r.at <= TTL_MS ? r : null; };
function park(map, value, now) {
  for (const [k, v] of map) if (now - v.at > TTL_MS) map.delete(k);
  if (map.size >= PENDING_MAX) map.delete(map.keys().next().value);
  const id = random(); map.set(id, { ...value, at: now });
  return id;
}

export function createOauth({ store, origin }) {
  const pending = new Map(), codes = new Map();
  const answer = (r, params) => withQuery(r.redirect, { ...params, state: r.state, iss: origin });
  return {
    register(body) {
      const uris = Array.isArray(body?.redirect_uris) ? body.redirect_uris : [];
      if (!uris.length || uris.length > 10 || !uris.every(redirectOk)) return { status: 400, body: { error: 'invalid_redirect_uri', error_description: 'redirect_uris: 1-10 https addresses (or http on localhost)' } };
      const name = String(body.client_name || '').replace(/[\p{C}]/gu, '').trim().slice(0, 60) || 'Asistente';
      const c = store.addClient({ name, redirects: uris });
      return { status: 201, body: { client_id: c.id, client_id_issued_at: Math.floor(c.createdAt / 1000), client_name: name, redirect_uris: uris, token_endpoint_auth_method: 'none', grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], scope: SCOPE } };
    },
    /** { id } to ask the member, { redirect } to tell the client, or { error } shown here: nothing goes to an address that was not registered. */
    authorize(q, now = Date.now()) {
      const client = store.client(q.get('client_id'));
      if (!client) return { error: 'el asistente no está registrado' };
      const redirect = q.get('redirect_uri') || (client.redirects.length === 1 ? client.redirects[0] : '');
      if (!client.redirects.some(r => sameRedirect(r, redirect))) return { error: 'la dirección de vuelta no es la que registró el asistente' };
      const request = { client: client.id, name: client.name, redirect, state: q.get('state'), challenge: q.get('code_challenge') || '' };
      const back = (error, error_description) => ({ redirect: answer(request, { error, error_description }) });
      if (q.get('response_type') !== 'code') return back('unsupported_response_type', 'response_type must be code');
      if (q.get('code_challenge_method') !== 'S256' || !/^[A-Za-z0-9_-]{43}$/.test(request.challenge)) return back('invalid_request', 'PKCE with S256 is required');
      const resource = q.get('resource');
      if (resource && resource.replace(/\/$/, '') !== origin + MCP_PATH) return back('invalid_target', 'unknown resource');
      return { id: park(pending, request, now) };
    },
    describe(id, now = Date.now()) {
      const r = live(pending, id, now);
      return r && { name: r.name, assistant: assistantOf(r.redirect), redirectHost: new URL(r.redirect).host, days: GRANT_DAYS };
    },
    approve(id, { uid, sv }, now = Date.now()) {
      const r = live(pending, id, now); pending.delete(id);
      return r && answer(r, { code: park(codes, { ...r, uid, sv }, now) });
    },
    deny(id, now = Date.now()) { const r = live(pending, id, now); pending.delete(id); return r && answer(r, { error: 'access_denied' }); },
    /** The token endpoint. `valid({ userId, sv })` says whether the account may still connect. */
    token(form, valid, now = Date.now()) {
      const bad = (error = 'invalid_grant') => ({ status: 400, body: { error } });
      const good = k => ({ status: 200, body: { access_token: k.access, token_type: 'Bearer', expires_in: k.expiresIn, refresh_token: k.refresh, scope: SCOPE } });
      if (form.get('grant_type') === 'refresh_token') { const k = store.refresh({ token: form.get('refresh_token') || '', client: form.get('client_id'), valid, now }); return k ? good(k) : bad(); }
      if (form.get('grant_type') !== 'authorization_code') return bad('unsupported_grant_type');
      const c = live(codes, form.get('code'), now);
      if (!c) return bad();
      // A code is tried once. Trying it again means it leaked, so what it gave ends too.
      if (c.tried) { if (c.grantId) store.end(c.grantId); return bad(); }
      c.tried = true;
      const verifier = form.get('code_verifier') || '';
      if (form.get('client_id') !== c.client || (form.get('redirect_uri') && form.get('redirect_uri') !== c.redirect)) return bad();
      if (!/^[A-Za-z0-9._~-]{43,128}$/.test(verifier) || crypto.createHash('sha256').update(verifier).digest('base64url') !== c.challenge) return bad();
      if (!valid({ userId: c.uid, sv: c.sv })) return bad();
      const k = store.grant({ uid: c.uid, sv: c.sv, client: c.client, name: c.name, assistant: assistantOf(c.redirect), now });
      c.grantId = k.grantId;
      return good(k);
    },
  };
}
