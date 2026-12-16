import { describe, it, expect, vi, beforeAll } from 'vitest'
import { readFileSync } from 'node:fs'
import React from 'react'
import { renderToString } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'

vi.mock('../lib/api.js', () => ({ api: vi.fn(() => Promise.reject(new Error('offline'))), IS_APPLE: false, IS_ANDROID: false, BIO: '', VAULT: '', webauthnOK: () => false }))
vi.mock('../lib/sound.js', () => ({ beep: vi.fn(), vibrate: vi.fn() }))
let m
beforeAll(async () => {
  const mem = new Map()
  vi.stubGlobal('document', { addEventListener: vi.fn(), removeEventListener: vi.fn(), body: { classList: { toggle: vi.fn(), remove: vi.fn() } } })
  vi.stubGlobal('window', { addEventListener: vi.fn(), removeEventListener: vi.fn(), matchMedia: () => ({ matches: false }) })
  vi.stubGlobal('localStorage', { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k) })
  await (await import('../lib/i18n.js')).setLang('en')
  m = { ...(await import('../components/ReviewRequest.jsx')), ...(await import('./NewRoutine.jsx')), ...(await import('../components/coach/CoachBoard.jsx')), Card: (await import('../components/RoutineReviewCard.jsx')).default }
})
const html = el => renderToString(<MemoryRouter>{el}</MemoryRouter>).replace(/<!-- -->/g, '')

describe('ask my trainer for a review', () => {
  it('waiting: the date, and a button that cannot be pressed yet', () => {
    const h = html(<m.ReviewRequestBody r={{ state: 'waiting', from: '2027-01-20' }} />)
    expect(h).toMatch(/from .*20/); expect(h).toMatch(/<button[^>]*disabled=""[^>]*>.*Tell my trainer/)
  })
  it('ready: it can be pressed; sent: no button, the day it was sent; no cycle: nothing', () => {
    const ready = html(<m.ReviewRequestBody r={{ state: 'ready' }} />)
    expect(ready).toContain('Tell my trainer'); expect(ready).not.toContain('disabled=""')
    const sent = html(<m.ReviewRequestBody r={{ state: 'sent', at: '2026-12-16' }} />)
    expect(sent).toContain('Sent on'); expect(sent).not.toContain('<button')
    expect(html(<m.ReviewRequestBody r={{ state: 'none' }} />)).toBe(''); expect(html(<m.ReviewRequestBody r={null} />)).toBe('')
  })
  it('the notice of Home carries the same button, and an early notice does not', () => {
    const review = { name: 'A', week: 6, reasons: [] }
    expect(html(<m.Card review={review} request={{ state: 'ready' }} />)).toContain('Tell my trainer')
    expect(html(<m.Card review={review} request={{ state: 'waiting', from: '2027-01-01' }} />)).not.toContain('Tell my trainer')
  })
})

describe('staff side', () => {
  it('says how many can be renewed and how many asked; nothing when there is nobody', () => {
    const h = html(<m.RenewBar d={{ attention: [{ id: 'a', name: 'A', renew: true, requested: '2026-12-16' }, { id: 'b', name: 'B', renew: true }] }} />)
    for (const x of ['2 routines to renew', '1 member has asked for it.', 'Renew one after another']) expect(h).toContain(x)
    expect(html(<m.RenewBar d={{ attention: [] }} />)).toBe('')
  })
  it('every new sentence is in Spanish', async () => {
    const es = (await import('../locales/es.js')).default, read = f => readFileSync(new URL(f, import.meta.url), 'utf8')
    for (const f of ['./NewRoutine.jsx', '../components/ReviewRequest.jsx', '../components/coach/CycleWeeks.jsx', '../components/coach/CoachBoard.jsx', './trainer/NextRoutine.jsx', './Center.jsx', './Profile.jsx']) {
      const src = read(f)
      const keys = [...src.matchAll(/\bt\(\s*'((?:[^'\\]|\\.)*)'/g), ...src.matchAll(/\? '([A-Z{](?:[^'\\]|\\.)*)' : '/g), ...src.matchAll(/\? '[A-Z{](?:[^'\\]|\\.)*' : '([A-Z{](?:[^'\\]|\\.)*)'/g)].map(x => x[1].replace(/\\'/g, "'"))
      for (const k of keys) expect(es[k], f + ': ' + k).toBeTruthy()
    }
    for (const k of ['You are ready for more weight.', 'New in your routine.', 'It stays the same: it is working.', 'You have completed this cycle.']) expect(es[k]).toBeTruthy()
  })
})

describe('your new routine', () => {
  it('shows what was achieved and every change with its reason', () => {
    const n = { at: 1, sessions: 10, from: '2026-11-11', to: '2026-12-16', gains: [{ id: '0025', from: { w: 50, r: 8 }, to: { w: 60, r: 8 }, pct: 20 }],
      routines: [{ id: 'r', name: 'Empuje', gone: ['0031'], lines: [{ id: '0025', kind: 'raise', sets: 3, reps: 8, from: 60, to: 62.5 }, { id: '0043', kind: 'swap', old: '0031', stuck: true, sets: 3, reps: 10 }, { id: '0294', kind: 'same', sets: 3, reps: 8 }] }] }
    const h = html(<m.NewRoutineBody n={n} S={{ unit: 'kg' }} />)
    for (const x of ['What you achieved', '10 workouts', 'Empuje', '62.5 kg', 'You are ready for more weight.', 'instead of', 'It had stopped going up: a new exercise', 'The same:', 'No longer in it:']) expect(h).toContain(x)
    expect(h).not.toMatch(/NaN|undefined/)
  })
})
