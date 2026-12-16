import { expect, it, vi } from 'vitest'
import { EXDB } from './exercises-data.js'
import { instrFor, loadSteps, setLang } from './i18n.js'

it('the how-to arrives after the first screen: Spanish where it is translated, the original elsewhere', async () => {
  await setLang('es')
  const light = EXDB.map(({ st, ...e }) => e)                       // as the built app ships the catalogue
  const ex = light.find(e => e.id === '0043')
  expect(instrFor(ex)).toEqual([])                                  // nothing yet, and nothing breaks
  await vi.waitFor(() => expect(instrFor(ex).length).toBeGreaterThan(0), { timeout: 5000 })     // asking for them was enough
  const own = instrFor(ex), original = EXDB.find(e => e.id === '0043').st
  expect(own).not.toEqual(original)
  const untranslated = light.findLast(e => EXDB.find(x => x.id === e.id).st?.length && !/^\d{4}$/.test(e.id))
  expect(instrFor(untranslated)).toEqual(EXDB.find(e => e.id === untranslated.id).st)
  expect(instrFor({ id: 'mine', custom: true })).toEqual([])
  // steps that land before the rest of their language are kept
  await setLang('en'); await loadSteps('en'); expect(instrFor(ex)).toEqual(original)
  let arrive; const slow = setLang('es', () => new Promise(r => { arrive = r }))
  await loadSteps('es'); arrive({ dict: {}, names: null }); await slow
  expect(instrFor(ex)).toEqual(own)
})
