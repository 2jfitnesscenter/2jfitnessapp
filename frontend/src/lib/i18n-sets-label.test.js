import { expect, test } from 'vitest'
import { setsLabel, setLang } from './i18n.js'

test('one set is singular in Spanish, several are plural', async () => {
  await setLang('es')
  expect(setsLabel(1)).toBe('1 serie')
  expect(setsLabel(2)).toBe('2 series')
  expect(setsLabel(0)).toBe('0 series')
})
