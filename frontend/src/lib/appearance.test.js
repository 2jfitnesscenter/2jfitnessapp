// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { existsSync, readFileSync, readdirSync } from 'node:fs'

const src = new URL('..', import.meta.url), read = f => readFileSync(new URL(f, src), 'utf8')

describe('the look', () => {
  const css = read('appearance.css')
  it('loads after every other sheet, so removing one import brings the previous design back', () => {
    const order = [...read('main.jsx').matchAll(/^import '\.\/([\w-]+\.css)'/gm)].map(m => m[1])
    expect(order.at(-1)).toBe('appearance.css')
  })
  it('its fonts and photo travel with the app: nothing is asked of Google', () => {
    const files = [...css.matchAll(/url\("([^"]+)"\)/g)].map(m => m[1])
    expect(files).toHaveLength(3)
    for (const f of files) expect(existsSync(new URL(f, src)), f).toBe(true)
    const all = readdirSync(src, { recursive: true }).filter(f => /\.(css|jsx?)$/.test(f) && !f.includes('.test.')).map(f => read(f.replaceAll('\\', '/')))
    for (const t of [...all, read('../index.html')]) expect(t).not.toMatch(/fonts\.(googleapis|gstatic)\.com|'Sora'/)
  })
  it('moves nothing for people who asked for less motion', () => {
    const still = css.replace(/@media \(prefers-reduced-motion: no-preference\) \{[\s\S]*?\n\}/g, '')
    expect(still).not.toMatch(/animation|@keyframes/)
  })
  it('keeps button text readable on the lime', () => {
    const lum = h => { const [r, g, b] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(c => c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
    const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05) }
    for (const [fg, bg] of [['#15200b', '#c1fa58'], ['#14200c', '#baf054'], ['#ffffff', '#47760d'], ['#47760d', '#f0f3f4'], ['#657279', '#ffffff'], ['#929ea3', '#181f22']]) expect(ratio(fg, bg), fg + ' on ' + bg).toBeGreaterThan(4.5)
  })
})
