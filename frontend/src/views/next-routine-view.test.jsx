import { afterAll, beforeAll, describe, it, expect, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'

vi.mock('../lib/api.js', () => ({ api: vi.fn(() => Promise.reject(new Error('offline'))), IS_APPLE: false, IS_ANDROID: false, BIO: '', VAULT: '', webauthnOK: () => false }))
let NextBody, buildDraft, editRow
beforeAll(async () => {
  const listen = { addEventListener: vi.fn(), removeEventListener: vi.fn() }
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: vi.fn(), removeItem: vi.fn(), length: 0, key: () => null })
  vi.stubGlobal('navigator', {})
  vi.stubGlobal('document', { ...listen, body: { classList: { toggle: vi.fn(), remove: vi.fn() } }, documentElement: { lang: 'en' } })
  vi.stubGlobal('window', { ...listen, matchMedia: () => ({ matches: false }), localStorage: globalThis.localStorage })
  ;({ NextBody } = await import('./trainer/NextRoutine.jsx'));
  ({ buildDraft, editRow } = await import('../lib/next-routine.js'))
  await (await import('../lib/i18n.js')).setLang('en')
})
afterAll(() => vi.unstubAllGlobals())

const fact = (status, w, r, over) => ({ status, n: 6, first: { w, r }, last: { w, r, d: '2026-12-10', rpe: 8 }, load: w, pct: 0, ready: false, again: false, ...over })
const data = { kind: 'routines', unit: 'kg', from: '2026-11-01', to: '2026-12-16', sessions: 14, customEx: [], gear: { use2JRoomEquipment: true }, equipment: ['barbell', 'dumbbell', 'cable'],
  routines: [{ id: 'r1', name: 'Torso', ex: [{ id: '0025', sets: 4, reps: 8 }, { id: '0031', sets: 3, reps: 10 }, { id: '0043', sets: 4, reps: 8 }] }],
  facts: { '0025': fact('up', 60, 8, { ready: true }), '0031': fact('stalled', 30, 8), '0043': fact('stalled', 100, 7) }, loads: { '0025': { w: 60, r: 8 }, '0031': { w: 30, r: 8 }, '0043': { w: 100, r: 7 } } }
const html = rows => renderToStaticMarkup(<NextBody member={{ name: 'Ana' }} data={data} rows={rows} names={{}} onName={() => {}} onOpen={() => {}} />)

describe('preparing the next routine', () => {
  it('says for each exercise what was, what comes and why', () => {
    const out = html(buildDraft(data))
    expect(out).toContain('14 sessions'); expect(out).toContain('value="Torso"')
    for (const s of ['1 go up', '1 are adjusted', '1 are replaced']) expect(out).toContain(s)
    expect(out).toContain('4 × 8 · 60 kg → <b>4 × 8 · 65 kg</b>'); expect(out).toMatch(/5 × 5 · \d+ kg<\/b>/)
    expect(out).toContain('instead of Barbell Curl'.slice(0, 10)); expect(out).toContain('New for this member')
  })
  it('a removed exercise stays visible, so it can be put back', () => {
    const rows = buildDraft(data), out = html(editRow(rows, rows[0].key, { remove: true }, data))
    expect(out).toContain('It leaves the routine.'); expect(out).not.toContain('1 go up')
  })
})
