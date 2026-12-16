// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { HOME_IDS, HOME_NOTICES } from '../lib/home-blocks.js'
import { canCalibrateVolume, manualVolumeOn } from '../lib/rp-volume.js'

vi.mock('../lib/api.js', () => ({ api: vi.fn(() => Promise.reject(new Error('offline'))), IS_APPLE: false, IS_ANDROID: false, BIO: '', VAULT: '', webauthnOK: () => false, passkeyRegister: vi.fn(), passkeyLogin: vi.fn(), passkeyRecover: vi.fn(), passkeyDeleteAccount: vi.fn() }))
vi.mock('../lib/sound.js', () => ({ beep: vi.fn(), vibrate: vi.fn() }))
const memory = new Map()
async function boot(user, over = {}, config = null) {
  vi.resetModules()
  memory.clear()
  vi.stubGlobal('localStorage', { getItem: k => memory.get(k) ?? null, setItem: (k, v) => memory.set(k, String(v)), removeItem: k => memory.delete(k), get length() { return memory.size }, key: i => [...memory.keys()][i] ?? null })
  vi.stubGlobal('navigator', {})
  vi.stubGlobal('document', { addEventListener: vi.fn(), removeEventListener: vi.fn(), body: { classList: { toggle: vi.fn(), remove: vi.fn() } } })
  vi.stubGlobal('window', { addEventListener: vi.fn(), removeEventListener: vi.fn(), matchMedia: () => ({ matches: false }), localStorage: globalThis.localStorage, open: vi.fn() })
  memory.set('gym_user', JSON.stringify(user)); memory.set('gym_state_v1', JSON.stringify({ onboarded: true, enableRpVolumeZones: true, ...over }))
  const { useUI } = await import('../store/useUI.js')
  ;(await import('../components/ui.jsx')).bindUI(useUI)
  const { useStore } = await import('../store/useStore.js')
  Object.assign(useStore.getInitialState(), { config }); useStore.setState({ config })
}
const html = el => renderToStaticMarkup(<MemoryRouter initialEntries={['/settings/training#more']}>{el}</MemoryRouter>)      // with "More options" open
afterEach(() => vi.unstubAllGlobals())

describe('manual volume', () => {
  it('belongs to staff, or to a member who switched it on (or had already tuned a muscle)', () => {
    const member = { id: 'm' }
    expect(canCalibrateVolume({}, member)).toBe(false)
    expect(canCalibrateVolume({ rpVolumeManual: true }, member)).toBe(true)
    expect(canCalibrateVolume({ rpVolumeOverrides: { chest: {} } }, member)).toBe(true)
    expect(manualVolumeOn({ rpVolumeManual: false, rpVolumeOverrides: { chest: {} } })).toBe(false)
    expect(canCalibrateVolume({}, { trainer: true }) && canCalibrateVolume({}, { admin: true })).toBe(true)
  })
  it('the settings offer the switch to a member and the screen only once it is on', async () => {
    await boot({ id: 'm' })
    const View = (await import('./TrainingSettings.jsx')).default
    expect(html(<View />)).toContain('Manual adjustment (advanced)'); expect(html(<View />)).not.toContain('Calibrate per muscle')
    await boot({ id: 'm' }, { rpVolumeManual: true })
    const On = (await import('./TrainingSettings.jsx')).default
    expect(html(<On />)).toContain('Calibrate per muscle')
    await boot({ id: 't', trainer: true })
    const Staff = (await import('./TrainingSettings.jsx')).default
    expect(html(<Staff />)).toContain('Calibrate per muscle'); expect(html(<Staff />)).not.toContain('Manual adjustment (advanced)')
  })
  it('a link to the screen does not open it for a member without the switch', async () => {
    await boot({ id: 'm' })
    const Cal = (await import('./RpVolumeCalibration.jsx')).default
    const out = renderToStaticMarkup(<MemoryRouter initialEntries={['/c']}><Routes><Route path="/c" element={<Cal />} /></Routes></MemoryRouter>)
    expect(out).not.toContain('MEV min')
  })
})

describe('AI buttons', () => {
  it('a scan button exists only when the gym has that AI connected', async () => {
    await boot({ id: 'm' })
    const Off = (await import('../components/ScanUpload.jsx')).default
    expect(html(<Off onResult={() => {}} />)).toBe('')
    await boot({ id: 'm' }, {}, { ai: { scan: true, trainer: false } })
    const On = (await import('../components/ScanUpload.jsx')).default
    expect(html(<On onResult={() => {}} />)).toContain('Scan report')
  })
})

describe('Home notices', () => {
  it('every notice of the stack is a Home block, and the calendar and the program are not notices', () => {
    for (const id of HOME_NOTICES) expect(HOME_IDS).toContain(id)
    for (const id of ['week', 'premium', 'train2j', 'intelligence']) expect(HOME_NOTICES).not.toContain(id)
  })
})
