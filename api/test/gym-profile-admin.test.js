import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawn } from 'node:child_process'

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gym-profile-admin-'))
const SECRET = 'g'.repeat(64), PORT = 34597, base = `http://localhost:${PORT}`
fs.writeFileSync(path.join(dir, 'secret'), SECRET, { mode: 0o600 })
fs.writeFileSync(path.join(dir, 'db.json'), JSON.stringify({ users: [
  { id: 'member', name: 'Member' }, { id: 'trainer', name: 'Trainer', trainer: true }, { id: 'admin', name: 'Admin', admin: true }
], creds: [], subs: [], invites: [], recoveries: [] }))

let child
async function start() {
  let bootOutput = ''
  child = spawn(process.execPath, ['server.js'], { cwd: path.resolve('.'), env: { ...process.env, PORT: String(PORT), DATA_DIR: dir, RP_ID: 'localhost', ORIGIN: base }, stdio: ['ignore', 'pipe', 'pipe'] })
  child.stdout.on('data', chunk => { bootOutput += chunk })
  child.stderr.on('data', chunk => { bootOutput += chunk })
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch(base + '/api/health')).ok) return } catch { /* waiting for boot */ }
    await new Promise(resolve => setTimeout(resolve, 100))
  }
  throw new Error('server child process never became healthy: ' + bootOutput)
}
const cookieFor = uid => {
  const payload = `${uid}:${Date.now() + 86400000}:0`
  return `gymsid=${payload}.${crypto.createHmac('sha256', SECRET).update(payload).digest('base64url')}`
}
async function req(method, route, uid, body) {
  const r = await fetch(base + route, { method, headers: { 'content-type': 'application/json', ...(uid ? { cookie: cookieFor(uid) } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) })
  return { status: r.status, body: await r.json() }
}

await start()

test('the public config uses canonical defaults; member and trainer cannot write the gym-wide inventory', async () => {
  const initial = (await req('GET', '/api/config')).body.gymProfile.availableEquipment
  assert.deepEqual(initial, ['bodyweight', 'barbell', 'ez_bar', 'dumbbell', 'kettlebell', 'cable', 'weighted', 'selectorized', 'machine', 'plate_loaded', 'smith', 'sled', 'stability_ball', 'roller', 'treadmill', 'bike', 'elliptical', 'stepmill', 'skierg'])
  const endpoint = '/api/admin/gym-profile/official', body = { availableEquipment: ['bodyweight', 'smith'] }
  assert.equal((await req('POST', endpoint, undefined, body)).status, 401)
  assert.equal((await req('POST', endpoint, 'member', body)).status, 403)
  assert.equal((await req('POST', endpoint, 'trainer', body)).status, 403)
  assert.equal(fs.existsSync(path.join(dir, 'gym-profile.json')), false)
})

test('admin changes persist in one global file and are read by every client after server restart', async () => {
  const endpoint = '/api/admin/gym-profile/official'
  assert.equal((await req('POST', endpoint, 'admin', { availableEquipment: ['bodyweight', 'smith'] })).status, 200)
  assert.deepEqual((await req('GET', '/api/config', 'member')).body.gymProfile.availableEquipment, ['bodyweight', 'smith'])
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, 'gym-profile.json'), 'utf8')), { v: 1, availableEquipment: ['bodyweight', 'smith'] })
  assert.equal((await req('POST', endpoint, 'admin', { availableEquipment: ['invented'] })).status, 400)
  assert.deepEqual((await req('GET', '/api/config')).body.gymProfile.availableEquipment, ['bodyweight', 'smith'])
  const stopped = new Promise(resolve => child.once('exit', resolve))
  child.kill(); await stopped; await start()
  assert.deepEqual((await req('GET', '/api/config')).body.gymProfile.availableEquipment, ['bodyweight', 'smith'])
})

test('23 · the detailed inventory: only an admin writes it, everyone reads it, it survives a restart and an older app saving only the categories', async () => {
  const endpoint = '/api/admin/gym-profile/official', body = { availableEquipment: ['bodyweight', 'selectorized'], inventory: { items: { m_leg_press: { status: 'out', min: 10, max: 200, step: 10 }, invented: {} }, plates: { 20: 8 } } }
  for (const [uid, status] of [[undefined, 401], ['member', 403], ['trainer', 403]]) assert.equal((await req('POST', endpoint, uid, body)).status, status)
  assert.equal((await req('GET', '/api/config')).body.gymProfile.inventory, undefined)
  assert.equal((await req('POST', endpoint, 'admin', { ...body, inventory: 'all' })).status, 400)
  const saved = await req('POST', endpoint, 'admin', body)
  assert.equal(saved.status, 200); assert.equal(saved.body.inventory.rev, 1); assert.equal(saved.body.inventory.items.invented, undefined)
  const stopped = new Promise(resolve => child.once('exit', resolve)); child.kill(); await stopped; await start()
  const read = (await req('GET', '/api/config', 'member')).body.gymProfile.inventory
  assert.deepEqual(read.items.m_leg_press, { status: 'out', min: 10, max: 200, step: 10 }); assert.deepEqual(read.plates, { 20: 8 })
  await req('POST', endpoint, 'admin', { availableEquipment: ['bodyweight'] })
  const after = (await req('GET', '/api/config')).body.gymProfile
  assert.deepEqual(after.availableEquipment, ['bodyweight']); assert.equal(after.inventory.items.m_leg_press.status, 'out')
  await req('POST', endpoint, 'admin', { availableEquipment: ['bodyweight'], inventory: null })
  assert.equal((await req('GET', '/api/config')).body.gymProfile.inventory, undefined)
})

test('staff reading a member’s workouts see the kind of place, never the name the member gave it', async () => {
  fs.writeFileSync(path.join(dir, 'state-member.json'), JSON.stringify({ workouts: [
    { id: 'a', d: '2026-12-01', entries: [], gym: { id: 'gym-x', name: 'Casa de mis padres', type: 'custom', rev: 3 } }, { id: 'b', d: '2026-12-02', entries: [], gym: { id: '2j', name: '2J Fitness Center', type: 'official' } }, { id: 'c', d: '2026-12-03', entries: [] }] }))
  const r = await req('GET', '/api/admin/user?id=member', 'admin')
  assert.equal(r.status, 200); assert.ok(!JSON.stringify(r.body).includes('Casa de mis padres'))
  assert.deepEqual(r.body.workouts.map(w => w.gym), [undefined, { id: '2j', name: '2J Fitness Center', type: 'official' }, { id: 'private', type: 'custom' }])
  assert.ok(fs.readFileSync(path.join(dir, 'state-member.json'), 'utf8').includes('Casa de mis padres'), 'the member’s own data is not changed')
})

after(() => { child?.kill() })
