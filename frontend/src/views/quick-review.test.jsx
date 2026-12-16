import { afterAll, beforeAll, describe, it, expect, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'

vi.mock('../lib/api.js', () => ({ api: vi.fn(() => Promise.reject(new Error('offline'))), IS_APPLE: false, IS_ANDROID: false, BIO: '', VAULT: '', webauthnOK: () => false }))
let ReviewBody, raiseOptions
beforeAll(async () => {
  const listen = { addEventListener: vi.fn(), removeEventListener: vi.fn() }
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: vi.fn(), removeItem: vi.fn(), length: 0, key: () => null })
  vi.stubGlobal('navigator', {})
  vi.stubGlobal('document', { ...listen, body: { classList: { toggle: vi.fn(), remove: vi.fn() } }, documentElement: { lang: 'en' } })
  vi.stubGlobal('window', { ...listen, matchMedia: () => ({ matches: false }), localStorage: globalThis.localStorage })
  ;({ ReviewBody, raiseOptions } = await import('../components/coach/QuickReview.jsx'))
  await (await import('../lib/i18n.js')).setLang('en')
})
afterAll(() => vi.unstubAllGlobals())

const review = over => ({ today: '2026-12-16', since: '2026-12-01', reviewed: true, days: 15, unit: 'kg', sessions: { done: 5, other: 0, planned: 6, last: '2026-12-14' },
  lifts: [{ id: '0025', sessions: 3, from: { w: 60, r: 8 }, to: { w: 65, r: 8 }, pct: 8, trend: 'up' }], trends: { up: 1, flat: 0, down: 0 }, weight: null, signals: [], goal: { key: null },
  raisable: [{ id: '0025', w: 65, r: 8 }], prescribed: false, hasPlan: true, suggestion: { choice: 'raise', reason: 'ready' }, gear: { use2JRoomEquipment: true, customIncrements: null, ownedDumbbells: null }, ...over })
const html = r => renderToStaticMarkup(<ReviewBody member={{ name: 'Ana' }} review={r} onChoose={() => {}} />)

describe('one-minute review', () => {
  it('shows the three answers, with the suggested one marked', () => {
    const out = html(review())
    for (const label of ['Keep', 'Raise', 'Change']) expect(out).toContain(`<b>${label}</b>`)
    expect(out.match(/qr-choice on/g)).toHaveLength(1)
    expect(out).toContain('5 of 6 sessions')
  })
  it('offers the next weight the equipment has', () => expect(raiseOptions(review())[0].to).toBe(70))
  it('raise is off when nothing can go up, and is never the suggestion then', () => {
    const out = html(review({ raisable: [] }))
    expect(out).toContain('disabled')
    expect(out).toContain('Suggestion: Keep')
  })
  it('says so when it was already answered today', () => {
    expect(html(review({ answered: 'raise' }))).toContain('Already reviewed today: Raise.')
    expect(html(review())).not.toContain('Already reviewed today')
  })
  it('a step that would be too big is not offered', () => expect(raiseOptions(review({ raisable: [{ id: '0025', w: 10, r: 8 }], gear: { use2JRoomEquipment: false, customIncrements: { barbell: 10, dumbbell: 10, machineOther: 10 } } }))).toEqual([]))
})
