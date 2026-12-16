import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { renderToStaticMarkup } from 'react-dom/server'
import { Row, Switch } from './ui.jsx'

// A switch with no name is read aloud as just "switch, on".
describe('every switch has an accessible name', () => {
  it('takes the title of the row it sits in', () => {
    const html = renderToStaticMarkup(<Row title="Sonido"><Switch checked onChange={() => {}} /></Row>)
    const id = html.match(/<button[^>]*aria-labelledby="([^"]+)"/)?.[1]
    expect(id).toBeTruthy(); expect(html).toContain(`id="${id}">Sonido<`)
  })
  it('takes an explicit label outside a row', () => {
    expect(renderToStaticMarkup(<Switch checked label="Vibración" onChange={() => {}} />)).toContain('aria-label="Vibración"')
  })
  it('no screen uses a switch with neither', () => {
    const root = new URL('../', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
    const files = dir => readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)])
    const nameless = []
    for (const f of files(decodeURIComponent(root)).filter(f => /\.jsx$/.test(f) && !/\.test\./.test(f))) {
      const src = readFileSync(f, 'utf8')
      for (const m of src.matchAll(/<Switch [^\n]*/g)) {
        const before = src.slice(0, m.index)
        const inRow = before.lastIndexOf('<Row ') > Math.max(before.lastIndexOf('</Row>'), before.lastIndexOf('\n}\n'))
        if (!/\blabel=/.test(m[0]) && !inRow) nameless.push(f.split(/[\\/]/).pop() + ': ' + m[0].slice(0, 60))
      }
      for (const m of src.matchAll(/<button className=\{'bkadm-toggle'[^\n]*/g)) if (!/aria-label=/.test(m[0])) nameless.push('bunker toggle')
    }
    expect(nameless).toEqual([])
  })
})
