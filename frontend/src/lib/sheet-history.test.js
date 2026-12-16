import { describe, it, expect } from 'vitest'
import { createSheetHistory } from './sheet-history.js'

// A browser history small enough to reason about: entries, a cursor and popstate on every move.
function fakeWindow() {
  const entries = [{ state: { idx: 0 }, url: '#/home' }]
  let at = 0
  const listeners = [], tasks = []
  const win = {
    get location() { return { href: entries[at].url } },
    history: {
      get state() { return entries[at].state },
      pushState(state, _t, url) { entries.splice(at + 1); entries.push({ state, url }); at++ },
      back() { if (at > 0) { at--; listeners.forEach(fn => fn({ state: entries[at].state })) } },
    },
    addEventListener: (_e, fn) => { listeners.push(fn) },
    removeEventListener: () => {},
    setTimeout: (fn, ms) => { if (!ms) tasks.push(fn); return 0 }, clearTimeout: () => {},
  }
  const settle = () => { while (tasks.length) tasks.shift()() }
  // <a href="#/x">: the browser adds an entry without a state AND fires popstate, like a Back would
  const link = url => { win.history.pushState(null, '', url); listeners.forEach(fn => fn({ state: null })); settle() }
  return { win, settle, link, go: url => win.history.pushState({ idx: entries.length }, '', url), url: () => entries[at].url }
}
function setup() {
  const w = fakeWindow()
  let sheets = [], h = null
  w.win.addEventListener('popstate', () => h.sync())      // the router: it hears the pop before we were mounted and re-renders at once
  h = createSheetHistory(w.win, { getSheets: () => sheets, closeSheet: id => { sheets = sheets.filter(s => s.id !== id); h.sync() } })
  return { ...w, h, open: (id, extra = {}) => { sheets = [...sheets, { id, ...extra }]; h.sync() }, closeAll: () => { sheets = []; h.sync() }, ids: () => sheets.map(s => s.id), back: () => { w.settle(); w.win.history.back(); w.settle() } }
}

describe('the Back button with a sheet open', () => {
  it('closes the sheet and stays on the screen', () => {
    const a = setup(); a.go('#/workout'); a.open('pad')
    a.back()
    expect(a.ids()).toEqual([]); expect(a.url()).toBe('#/workout')
  })
  it('closes stacked sheets one at a time, then leaves the screen', () => {
    const a = setup(); a.go('#/workout'); a.open('pad'); a.open('plates')
    a.back(); expect(a.ids()).toEqual(['pad'])
    a.back(); expect(a.ids()).toEqual([]); expect(a.url()).toBe('#/workout')
    a.back(); expect(a.url()).toBe('#/home')
  })
  it('never dismisses a locked sheet', () => {
    const a = setup(); a.go('#/workout'); a.open('summary', { locked: true })
    a.back(); a.back()
    expect(a.ids()).toEqual(['summary']); expect(a.url()).toBe('#/workout')
  })
  it('costs no extra press after the sheet was closed on screen', () => {
    const a = setup(); a.go('#/workout'); a.open('pad'); a.closeAll()
    a.back(); expect(a.url()).toBe('#/home')
  })
  it('skips the leftover entry when coming back from the screen the sheet led to', () => {
    const a = setup(); a.go('#/stats'); a.open('menu'); a.closeAll(); a.go('#/history')
    a.back(); expect(a.url()).toBe('#/stats')
    a.back(); expect(a.url()).toBe('#/home')
  })
  it('lets a plain link leave the screen after a sheet was closed on it', () => {
    const a = setup(); a.go('#/trainer'); a.open('menu'); a.closeAll(); a.settle()
    a.link('#/center'); expect(a.url()).toBe('#/center')
    a.back(); expect(a.url()).toBe('#/trainer')
  })
  it('protects a sheet that stays open while the route changes under it', () => {
    const a = setup(); a.open('guide'); a.go('#/workout'); a.h.sync()
    a.back(); expect(a.ids()).toEqual([]); expect(a.url()).toBe('#/workout')
  })
})
