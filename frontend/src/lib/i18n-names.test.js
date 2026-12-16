import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { cap, LANGS, loadStartupLanguage, getLang, nameFor, setLang, setNameOverrides } from './i18n.js'
import { bodyFatBand } from './measurements.js'

describe('names on screen', () => {
  beforeAll(() => setLang('es')); afterAll(() => setLang('es'))
  it('an exercise has one capital letter, keeping the ones that belong to it', () => {
    setNameOverrides({ x1: 'press de banca con mancuernas', x2: 'curl con barra EZ', x3: 'ángulo' })
    expect(['x1', 'x2', 'x3'].map(id => nameFor({ id, n: 'x' }))).toEqual(['Press de banca con mancuernas', 'Curl con barra EZ', 'Ángulo'])
    expect(nameFor({ id: 'own', n: 'mi ejercicio' })).toBe('Mi ejercicio')
    expect(cap('')).toBe(''); expect(nameFor(null)).toBe('')
    setNameOverrides({})
  })
  it('only complete languages are offered; a profile saved in a withdrawn one opens in Spanish', async () => {
    expect(Object.keys(LANGS)).toEqual(['es', 'en'])
    await loadStartupLanguage({ lang: 'fr' }); expect(getLang()).toBe('es')
  })
})
it('an unknown sex gives no body-fat verdict instead of the male one', () => {
  expect(bodyFatBand(25, null, 30)).toBeNull(); expect(bodyFatBand(15, 'male', 30)).toBe('good')
})
