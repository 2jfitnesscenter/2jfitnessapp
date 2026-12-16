// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { readFileSync, readdirSync } from 'node:fs'
import { screen, warmScreens } from './screen.jsx'

describe('screens in their own file', () => {
  it('render at once when their file is already here', async () => {
    const S = screen(async () => ({ default: ({ who }) => <b>{who}</b>, Other: () => <i>other</i> }), 'default')
    await S.warm()
    expect(renderToStaticMarkup(<S who="ok" />)).toBe('<b>ok</b>')
  })
  it('are fetched in order after the start; one that fails does not stop the rest, and leaving cancels', async () => {
    vi.useFakeTimers()
    const seen = [], s = (n, bad) => ({ warm: async () => { seen.push(n); if (bad) throw new Error('offline') } })
    warmScreens([s(1), s(2, true), s(3)], 100)
    expect(seen).toEqual([])
    await vi.advanceTimersByTimeAsync(100)
    expect(seen).toEqual([1, 2, 3])
    warmScreens([s(4)], 100)(); await vi.advanceTimersByTimeAsync(200)
    expect(seen).toEqual([1, 2, 3])
    vi.useRealTimers()
  })
  it('their styles live only in screen-styles.js, so index.css keeps the last word', () => {
    const own = [...readFileSync(new URL('../screen-styles.js', import.meta.url), 'utf8').matchAll(/([\w-]+\.css)'/g)].map(m => m[1])
    expect(own.length).toBeGreaterThan(15)
    for (const f of readdirSync(new URL('..', import.meta.url), { recursive: true }).filter(f => /\.jsx?$/.test(f) && !f.endsWith('screen-styles.js') && !f.includes('.test.'))) {
      const text = readFileSync(new URL('../' + f.replaceAll('\\', '/'), import.meta.url), 'utf8')
      for (const css of own) expect(text.includes(`/${css}'`) && /^import '[^']+\.css'/m.test(text) && new RegExp(`^import '[^']*/${css}'`, 'm').test(text), `${f} ${css}`).toBe(false)
    }
  })
  it('the admin studio screens are declared by the app itself, not behind another screen', () => {
    const app = readFileSync(new URL('../App.jsx', import.meta.url), 'utf8')
    for (const s of ['StudioAdmin', 'ProgramEditor', 'LibraryQuality']) expect(app).toContain(`screen(() => import('./views/trainer/studio/${s}.jsx'))`)
    expect(app).toContain('path="/trainer/guided" element={user?.admin ? <StudioAdmin /> : <GuidedAdmin />}')
  })
})
