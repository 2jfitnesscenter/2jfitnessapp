// Copyright (C) 2026 Juan Jose Perez Sanchez — 2J Fitness Center
// SPDX-License-Identifier: AGPL-3.0-or-later
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { Authenticator, bootServer } from './webauthn-helper.mjs'

/* Login CSRF: another website must not be able to sign a visitor's browser into an account of its choosing. The attacker prepares a VALID
 * sign-in of their own account and has the visitor's browser send it: with a plain form (text/plain, no CORS preflight) or a cross-origin fetch. */
const key = new Authenticator()
const srv = await bootServer({ db: { users: [{ id: 'evil', name: 'Atacante' }], creds: [key.record('evil')] } })
after(() => srv.stop())

const EVIL = 'https://evil.example'
const send = (route, body, headers) => fetch(srv.base + route, { method: 'POST', headers, body: JSON.stringify(body) })
async function preparedLogin() {
  const o = await (await srv.post('/api/login/options')).json()
  return { cid: o.cid, credential: key.assertion(o.options.challenge, { origin: srv.origin }) }
}
async function preparedLink() {
  const link = await (await srv.post('/api/link/start')).json()
  const o = await (await srv.post('/api/me/step-up/options', {}, srv.cookieFor('evil', { extra: [] }))).json()
  const s = await (await srv.post('/api/me/step-up', { cid: o.cid, purpose: 'device-link', credential: key.assertion(o.options.challenge, { origin: srv.origin }) }, srv.cookieFor('evil'))).json()
  const ok = await srv.post('/api/link/approve', { id: link.id, code: link.code }, srv.cookieFor('evil'), { 'x-step-up': s.token })
  assert.equal(ok.status, 200)
  return { id: link.id, secret: link.secret }
}
async function refused(res) {
  assert.equal(res.status, 403)
  assert.equal(res.headers.get('set-cookie'), null, 'no session is handed out')
  assert.equal((await res.json()).code, 'origin_rejected')
}

test('a form on another site cannot sign the visitor in with a passkey login prepared elsewhere', async () => {
  await refused(await send('/api/login/verify', await preparedLogin(), { 'content-type': 'text/plain', origin: EVIL }))
})

test('a form that hides its Origin is refused too', async () => {
  await refused(await send('/api/login/verify', await preparedLogin(), { 'content-type': 'text/plain' }))
  await refused(await send('/api/login/verify', await preparedLogin(), { 'content-type': 'application/json', origin: 'null' }))
})

test('the QR link claim cannot be sent from another site', async () => {
  await refused(await send('/api/link/claim', await preparedLink(), { 'content-type': 'text/plain', origin: EVIL }))
})

test('creating or recovering an account cannot be finished from another site', async () => {
  for (const route of ['/api/register/verify', '/api/recover/verify']) await refused(await send(route, { cid: 'x' }, { 'content-type': 'text/plain', origin: EVIL }))
})

test('refused cross-site attempts do not use up the visitor’s own login attempts', async () => {
  for (let i = 0; i < 25; i++) await refused(await send('/api/login/verify', { cid: 'x' }, { 'content-type': 'text/plain', origin: EVIL }))
  const res = await send('/api/login/verify', await preparedLogin(), { 'content-type': 'application/json', origin: srv.origin })
  assert.equal(res.status, 200)
})

test('the app itself still signs in, by passkey and by QR', async () => {
  const headers = { 'content-type': 'application/json; charset=utf-8', origin: srv.origin }
  const login = await send('/api/login/verify', await preparedLogin(), headers)
  assert.equal(login.status, 200); assert.match(login.headers.get('set-cookie'), /^gymsid=/)
  const claim = await send('/api/link/claim', await preparedLink(), headers)
  assert.equal(claim.status, 200); assert.match(claim.headers.get('set-cookie'), /^gymsid=/)
})
