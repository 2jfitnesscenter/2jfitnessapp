// Connecting an assistant through the real HTTP API: discovery, registration, consent, PKCE, reading, refresh, revocation.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { startServer } from './server-process.mjs';

const env = { ASSISTANTS_ENABLED: '1' };
const states = { 'member-a': { lang: 'es', routines: [{ id: 'r', name: 'RUTINA A', ex: [] }], workouts: [], bodyweight: [{ d: '2026-01-01', w: 81.7 }] }, 'member-b': { routines: [{ id: 'r', name: 'RUTINA B', ex: [] }], workouts: [] } };
const CB = 'https://claude.ai/api/mcp/auth_callback';
const form = (s, p, fields) => fetch(s.base + p, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(fields) });
const pkce = () => { const verifier = crypto.randomBytes(32).toString('base64url'); return { verifier, challenge: crypto.createHash('sha256').update(verifier).digest('base64url') }; };
const register = async (s, redirect = CB) => (await s.call(null, 'POST', '/api/oauth/register', { client_name: 'Claude', redirect_uris: [redirect] }));
const authorize = (s, q) => fetch(`${s.base}/api/oauth/authorize?${new URLSearchParams(q)}`, { redirect: 'manual' });
async function begin(s) {
  const client = (await register(s)).data.client_id, { verifier, challenge } = pkce();
  const r = await authorize(s, { response_type: 'code', client_id: client, redirect_uri: CB, code_challenge: challenge, code_challenge_method: 'S256', state: 'st', resource: s.base + '/api/mcp' });
  assert.equal(r.status, 302); return { client, verifier, id: r.headers.get('location').split('#/connect/')[1] };
}
async function connect(s, uid = 'member-a') {
  const b = await begin(s), ok = await s.call(uid, 'POST', '/api/oauth/approve', { id: b.id });
  assert.equal(ok.status, 200); const back = new URL(ok.data.redirect);
  assert.equal(back.origin + back.pathname, CB); assert.equal(back.searchParams.get('state'), 'st'); assert.equal(back.searchParams.get('iss'), s.base);
  const fields = { grant_type: 'authorization_code', code: back.searchParams.get('code'), client_id: b.client, redirect_uri: CB, code_verifier: b.verifier };
  const r = await form(s, '/api/oauth/token', fields); assert.equal(r.status, 200);
  return { ...b, fields, tokens: await r.json() };
}
const mcp = (s, token, body = { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'list_routines', arguments: {} } }, headers = {}) =>
  fetch(s.base + '/api/mcp', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...(token ? { authorization: 'Bearer ' + token } : {}), ...headers }, body: JSON.stringify(body) });

test('off by default: no discovery, no sign-in, no data', async t => {
  const s = await startServer(t, { states });
  for (const p of ['/.well-known/oauth-authorization-server', '/.well-known/oauth-protected-resource/api/mcp']) assert.equal((await s.call(null, 'GET', p)).status, 404);
  assert.equal((await register(s)).status, 404); assert.equal((await mcp(s, 'x')).status, 404);
  const r = await s.call('member-a', 'GET', '/api/assistants'); assert.equal(r.status, 403); assert.equal(r.data.code, 'assistants_disabled');
  assert.equal(fs.existsSync(path.join(s.dir, 'assistants.json')), false);
});
test('a real MCP client reads the training of the member who said yes, and only theirs', async t => {
  const s = await startServer(t, { env, states });
  const no = await mcp(s); assert.equal(no.status, 401); assert.match(no.headers.get('www-authenticate'), /resource_metadata="[^"]+\/\.well-known\/oauth-protected-resource\/api\/mcp"/);
  const resource = (await s.call(null, 'GET', '/.well-known/oauth-protected-resource/api/mcp')).data; assert.equal(resource.resource, s.base + '/api/mcp');
  const meta = (await s.call(null, 'GET', '/.well-known/oauth-authorization-server')).data; assert.equal(meta.issuer, s.base); assert.deepEqual(meta.code_challenge_methods_supported, ['S256']);
  const { tokens } = await connect(s);
  const client = new Client({ name: 'test', version: '1' });
  await client.connect(new StreamableHTTPClientTransport(new URL(s.base + '/api/mcp'), { requestInit: { headers: { authorization: 'Bearer ' + tokens.access_token } } }));
  const { tools } = await client.listTools(); assert.equal(tools.length, 6); assert.ok(tools.every(x => x.annotations.readOnlyHint === true));
  const out = JSON.stringify(await client.callTool({ name: 'list_routines', arguments: {} })); assert.ok(out.includes('RUTINA A') && !out.includes('RUTINA B') && !out.includes('81.7'));
  await client.close();
  const disk = fs.readFileSync(path.join(s.dir, 'assistants.json'), 'utf8'); assert.ok(!disk.includes(tokens.access_token) && !disk.includes(tokens.refresh_token));
  assert.equal((await s.call('member-a', 'GET', '/api/assistants')).data.connections.length, 1); assert.equal((await s.call('member-b', 'GET', '/api/assistants')).data.connections.length, 0);
  assert.equal((await fetch(s.base + '/api/mcp')).status, 405); assert.equal((await mcp(s, tokens.access_token, undefined, { origin: 'https://evil.example' })).status, 403);
});
test('the assistant\'s key opens nothing else in the API', async t => {
  const s = await startServer(t, { env, states }), { tokens } = await connect(s);
  for (const p of ['/api/data', '/api/me', '/api/sync', '/api/me/export', '/api/assistants']) assert.equal((await fetch(s.base + p, { headers: { authorization: 'Bearer ' + tokens.access_token } })).status, 401, p);
});
test('nothing is granted without a signed-in person, and the consent names where it goes', async t => {
  const s = await startServer(t, { env, states }), b = await begin(s);
  assert.equal((await s.call(null, 'GET', '/api/oauth/request?id=' + b.id)).status, 401); assert.equal((await s.call(null, 'POST', '/api/oauth/approve', { id: b.id })).status, 401);
  const d = (await s.call('member-a', 'GET', '/api/oauth/request?id=' + b.id)).data; assert.equal(d.redirectHost, 'claude.ai'); assert.equal(d.assistant, 'claude'); assert.equal(d.days, 90);
  const no = await s.call('member-a', 'POST', '/api/oauth/deny', { id: b.id }); assert.match(no.data.redirect, /error=access_denied/);
  assert.equal((await s.call('member-a', 'POST', '/api/oauth/approve', { id: b.id })).status, 400); assert.equal((await s.call('member-a', 'GET', '/api/assistants')).data.connections.length, 0);
});
test('bad requests: redirect, PKCE and resource are checked, and an unknown client never redirects', async t => {
  const s = await startServer(t, { env, states });
  for (const uri of ['http://evil.example/cb', 'javascript:alert(1)', 'https://u:p@x.example/', 'https://x.example/#f']) assert.equal((await register(s, uri)).status, 400, uri);
  const client = (await register(s)).data.client_id, good = { response_type: 'code', client_id: client, redirect_uri: CB, code_challenge: pkce().challenge, code_challenge_method: 'S256' };
  for (const bad of [{ client_id: 'nope' }, { redirect_uri: 'https://evil.example/cb' }, { redirect_uri: CB + '/x' }]) { const r = await authorize(s, { ...good, ...bad }); assert.equal(r.status, 400); assert.equal(r.headers.get('location'), null); }
  for (const bad of [{ code_challenge_method: 'plain' }, { code_challenge: 'x' }, { resource: 'https://other.example/mcp' }, { response_type: 'token' }]) assert.match((await authorize(s, { ...good, ...bad })).headers.get('location'), /^https:\/\/claude\.ai\/.*error=/);
});
test('a code works once and only with its verifier; a replayed refresh ends the connection', async t => {
  const s = await startServer(t, { env, states }), a = await connect(s);
  assert.equal((await form(s, '/api/oauth/token', a.fields)).status, 400, 'code used twice');
  assert.equal((await mcp(s, a.tokens.access_token)).status, 401, 'a replayed code also ends what it had issued');
  const b = await begin(s), ok = await s.call('member-a', 'POST', '/api/oauth/approve', { id: b.id }), code = new URL(ok.data.redirect).searchParams.get('code');
  assert.equal((await form(s, '/api/oauth/token', { grant_type: 'authorization_code', code, client_id: b.client, redirect_uri: CB, code_verifier: pkce().verifier })).status, 400);
  const c = await connect(s), refresh = token => form(s, '/api/oauth/token', { grant_type: 'refresh_token', refresh_token: token, client_id: c.client });
  assert.equal((await form(s, '/api/oauth/token', { grant_type: 'refresh_token', refresh_token: c.tokens.refresh_token, client_id: 'other' })).status, 400);
  const two = await (await refresh(c.tokens.refresh_token)).json(); assert.equal((await mcp(s, c.tokens.access_token)).status, 401); assert.equal((await mcp(s, two.access_token)).status, 200);
  const three = await (await refresh(two.refresh_token)).json(); assert.equal((await mcp(s, three.access_token)).status, 200);
  assert.equal((await refresh(c.tokens.refresh_token)).status, 400); assert.equal((await mcp(s, three.access_token)).status, 200, 'a key two generations old is simply unknown');
});
test('disconnecting, revoking, signing out everywhere and erasing end it; other members cannot', async t => {
  const s = await startServer(t, { env, states }), a = await connect(s), id = (await s.call('member-a', 'GET', '/api/assistants')).data.connections[0].id;
  assert.equal((await s.call('member-b', 'POST', '/api/assistants/disconnect', { id })).status, 404); assert.equal((await mcp(s, a.tokens.access_token)).status, 200);
  assert.equal((await s.call('member-a', 'POST', '/api/assistants/disconnect', { id })).status, 200); assert.equal((await mcp(s, a.tokens.access_token)).status, 401);
  const b = await connect(s); assert.equal((await form(s, '/api/oauth/revoke', { token: b.tokens.refresh_token })).status, 200); assert.equal((await mcp(s, b.tokens.access_token)).status, 401);
  const c = await connect(s); const exported = await s.call('member-a', 'GET', '/api/me/export'); assert.equal(exported.data.assistants.length, 1); assert.ok(!/a2j_|r2j_/.test(exported.text));
  await s.call('member-a', 'POST', '/api/logout/all', {}); assert.equal((await mcp(s, c.tokens.access_token)).status, 401);
  assert.equal((await form(s, '/api/oauth/token', { grant_type: 'refresh_token', refresh_token: c.tokens.refresh_token, client_id: c.client })).status, 400);
});
