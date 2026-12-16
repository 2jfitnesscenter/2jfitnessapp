import { describe, it, expect, beforeAll } from 'vitest'
import { setLang, t } from './i18n.js'
import { referenceRange } from './composition-goals.js'
import { FEATURE_GROUPS } from './features.js'
import es from '../locales/es.js'

beforeAll(() => setLang('es'))
describe('Spanish wording', () => {
  it('uses the singular for one', () => {
    expect(t('{0} workouts', 1)).toBe('1 entrenamiento')
    expect(t('{0} sessions', 1)).toBe('1 sesión')
    expect(t('{0} exercises', 1)).toBe('1 ejercicio')
    expect(t('{0} members in the centre', 1)).toBe('1 miembro en el centro')
    expect(t('Logged {0} sessions in the last 28 days.', 1)).toBe('Registró 1 sesión en los últimos 28 días.')
  })
  it('keeps the plural for every other number', () => {
    expect(t('{0} workouts', 0)).toBe('0 entrenamientos')
    expect(t('{0} workouts', 21)).toBe('21 entrenamientos')
  })
  it('says today and yesterday instead of "0 days ago"', () => {
    expect(t('Last workout was {0} days ago.', 0)).toBe('El último entrenamiento fue hoy.')
    expect(t('Last workout was {0} days ago.', 1)).toBe('El último entrenamiento fue ayer.')
    expect(t('Last workout was {0} days ago.', 2)).toBe('El último entrenamiento fue hace 2 días.')
  })
  it('translates every feature description the administrator sees', () => {
    for (const f of FEATURE_GROUPS.flatMap(g => g.keys)) expect(es[f.sub], f.key).toBeTruthy()
  })
  it('translates the reference bands', () => {
    const at = w => referenceRange({ birthDate: '1990-01-01', height: 170, bodyweight: [{ d: '2026-01-01', w }], body: 'male' }, 'weight', '2026-01-02')
    expect(es[at(45).band.text]).toBeTruthy(); expect(es[at(70).band.text]).toBe('18,5–24,9'); expect(es[at(120).band.text]).toBeTruthy()
    expect(es[at(70).basis]).toBeTruthy()
  })
})
