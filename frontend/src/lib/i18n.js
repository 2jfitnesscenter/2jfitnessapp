// Tiny dependency-free i18n. English source strings are the keys; locale files in
// src/locales/ map them to translations and are lazy-loaded (Vite code-splits each
// import.meta.glob entry), so the initial bundle stays English-only.
// Exercise instructions come from separately generated packs in src/instr/ (one per
// language, from the upstream dataset) — also lazy-loaded on language switch.
import { useSyncExternalStore } from 'react'

// The languages 2J keeps complete. A profile saved with one that was withdrawn opens in Spanish.
export const LANGS = { es: 'Español', en: 'English' }
const DATE_LOCALES = { en: 'en-GB', es: 'es-ES' }

const localePacks = import.meta.glob('../locales/*.js')
const instrPacks = import.meta.glob('../instr/*.js')
const namePacks = import.meta.glob('../names/*.js')

let lang = 'es'
let dict = {}
let instr = null            // { exId: [steps] } for the current language, null = not loaded yet or English
let names = null            // { exId: 'translated name' } for the current language, null = English
let loadedLang = null       // language whose complete packs are currently installed
let loadRequest = 0          // prevents an older async pack load from replacing the latest choice
let version = 0
const subs = new Set()
const notify = () => { version++; subs.forEach(f => f()) }

export const getLang = () => lang
export const dateLocale = () => DATE_LOCALES[lang] || 'es-ES'

// Counts whose wording changes with the number. Same rule as setsLabel: used only where the language has that wording.
const COUNTS = {
  '{0} workouts': { 1: '{0} workout' }, '{0} sessions': { 1: '{0} session' }, '{0} exercises': { 1: '{0} exercise' },
  '{0} members in the centre': { 1: '{0} member in the centre' }, '{0} members assigned to you': { 1: '{0} member assigned to you' },
  'Logged {0} sessions in the last 28 days.': { 1: 'Logged {0} session in the last 28 days.' },
  'Last workout was {0} days ago.': { 0: 'Last workout was today.', 1: 'Last workout was yesterday.' },
}
// Translate a source string; {0},{1}… are replaced with args (also on the English fallback).
export function t(s, ...args) {
  const exact = args.length && COUNTS[s]?.[args[0]]
  if (exact && (lang === 'en' || dict[exact])) s = exact
  let v = dict[s] || s
  if (typeof v !== 'string') return ''     // never "undefined" on screen: a missing key falls back to its English source, a missing source to nothing
  for (let i = 0; i < args.length; i++) v = v.replaceAll('{' + i + '}', args[i])
  return v
}
// "1 series" is wrong in Spanish (and "1 sets" in English): one set uses the singular where the language has one.
export const setsLabel = n => (Number(n) === 1 && (lang === 'en' || dict['{0} set']) ? t('{0} set', n) : t('{0} sets', n))
// Instructions for an exercise in the current language (English steps as fallback).
// They are large and only a detail shows them, so they arrive after the first screen (loadSteps); until then this is empty and the screen redraws when they do.
export const instrFor = ex => {
  if (stepsFor !== lang && !ex.custom) loadSteps()
  return (instr && instr[ex.id]) || ex.st || english?.[ex.id] || []
}
let english = null          // the original steps, for English and for the exercises a language has not translated
let stepsFor = null         // the language whose steps were asked for
let instrLang = null        // the language `instr` is in: the steps may land before the rest of a language does
export async function loadSteps(l = lang) {
  if (stepsFor === l) return
  stepsFor = l
  try {
    const [own, en] = await Promise.all([instrPacks['../instr/' + l + '.js']?.(), instrPacks['../instr/en.js']()])
    if (stepsFor !== l) return
    instr = own?.default || null; instrLang = l
    english = en.default
    notify()
  } catch { stepsFor = null }   // offline: asked for again the next time a detail opens
}
// Display name for an exercise in the current language — `ex.n` (always English, and the
// field search/import matching keys off) stays untouched; this is presentation-only. A custom
// exercise's id is never in a names pack, so it falls through to its own `n` automatically.
// An admin-set Spanish name (library admin overlay) beats the Spanish pack; any other language
// keeps its pack, then the English name. The overlay lives in lib/library/core.js (ES_NAME).
let nameOverrides = {}
export const setNameOverrides = map => { nameOverrides = map || {}; notify() }
const ownName = ex => (ex && lang === 'es' && nameOverrides[ex.id]) || (ex && names && names[ex.id]) || (ex && ex.n) || ''
// Catalogue names and muscle/equipment words are stored in lower case; on screen only the first letter is capital ("Press de banca con mancuernas").
export const cap = s => (typeof s === 'string' && s ? s.charAt(0).toLocaleUpperCase(dateLocale()) + s.slice(1) : s || '')
export const nameFor = ex => cap(ownName(ex))

async function loadLocale(l) {
  if (l === 'en') return { dict: {}, instr: null, names: null }
  const [locale, exerciseNames] = await Promise.all([
    localePacks['../locales/' + l + '.js'](),
    namePacks['../names/' + l + '.js'] ? namePacks['../names/' + l + '.js']() : Promise.resolve(null),
  ])
  return { dict: locale.default, instr: null, names: exerciseNames?.default || null }
}

export async function setLang(l, loadPacks = loadLocale) {
  if (!LANGS[l]) l = 'es'
  if (l === lang && l === loadedLang && version > 0) return
  const request = ++loadRequest
  lang = l
  try {
    const packs = await loadPacks(l)
    if (request !== loadRequest) return
    dict = packs.dict
    if (packs.instr || instrLang !== l) instr = packs.instr || null
    names = packs.names
    loadedLang = l
  } catch (e) {
    if (request !== loadRequest) return
    dict = {}; instr = null; names = null; loadedLang = null; stepsFor = instrLang = null
  }
  notify()
}

/** Load the persisted UI pack before mounting React, so the first visible frame is localized. */
export async function loadStartupLanguage(state, loadPacks = loadLocale) {
  const saved = state && typeof state.lang === 'string' ? state.lang : 'es'
  const selected = LANGS[saved] ? saved : 'es'
  await setLang(selected, loadPacks)
  return selected
}

// Re-renders the subscribing component (and its children) whenever the language changes.
export function useLang() {
  return useSyncExternalStore(fn => { subs.add(fn); return () => subs.delete(fn) }, () => version)
}
