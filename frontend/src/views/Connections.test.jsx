// Copyright (C) 2026 Juan Jose Perez Sanchez — 2J Fitness Center
// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { readFileSync } from 'node:fs'
import { CalendarPanel } from './CalendarSettings.jsx'
import { AssistantPanel } from './AssistantSettings.jsx'
import { ConsentPanel } from './AssistantConnect.jsx'
import es from '../locales/es.js'

const text = html => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\s+/g, ' ')
const h = new Proxy({}, { get: () => () => {} })
const show = (Panel, props) => renderToStaticMarkup(<Panel h={h} busy={false} notice={null} {...props} />)

describe('calendar', () => {
  const url = 'https://app.example/api/calendar/c2j_x.ics'
  it('without an address: explains it and offers to create it', () => {
    const out = show(CalendarPanel, { phase: 'ready', feed: { url: null, done: false } })
    expect(text(out)).toContain('Create my address'); expect(out).not.toContain('.ics')
  })
  it('with an address: shows it, warns that it is private, and offers a new one and to turn it off', () => {
    const out = show(CalendarPanel, { phase: 'ready', feed: { url, done: true } })
    expect(out).toContain(url)
    for (const s of ['Anyone with this address can see your planned workouts', 'New address', 'Turn off']) expect(text(out)).toContain(s)
    expect(out).toContain('aria-checked="true"')
  })
  it('asks before an action that breaks the calendars already using it', () => {
    expect(text(show(CalendarPanel, { phase: 'ready', feed: { url, done: false }, pending: 'revoke' }))).toContain('stop updating')
  })
  it('shows no action when the server has it off or cannot be reached', () => {
    expect(show(CalendarPanel, { phase: 'disabled' })).not.toContain('<button')
    expect(text(show(CalendarPanel, { phase: 'error' }))).toContain('Try again')
  })
})

describe('assistants', () => {
  const data = { address: 'https://app.example/api/mcp', connections: [{ id: 'g', name: 'Claude', assistant: 'claude', createdAt: 1, lastUsedAt: null, until: 9e12 }] }
  it('shows the address to paste, who is connected and what they cannot see', () => {
    const out = text(show(AssistantPanel, { phase: 'ready', data }))
    for (const s of ['Claude', 'Disconnect', 'body weight, measurements, health, notes or photos']) expect(out).toContain(s)
    expect(show(AssistantPanel, { phase: 'ready', data })).toContain(data.address)
  })
})

describe('consent', () => {
  const request = { name: 'Claude', assistant: 'other', redirectHost: 'evil.example', days: 90 }
  it('names the real destination, not only the name the program gives itself', () => {
    const out = text(show(ConsentPanel, { phase: 'ready', request }))
    expect(out).toContain('evil.example'); expect(out).toContain('We do not know this program'); expect(out).toContain('A program that calls itself "Claude"'); expect(out).toContain('Allow'); expect(out).toContain('Do not allow')
    expect(text(show(ConsentPanel, { phase: 'ready', request: { ...request, assistant: 'claude', redirectHost: 'claude.ai' } }))).not.toContain('We do not know this program')
  })
  it('an expired request offers nothing to allow', () => expect(text(show(ConsentPanel, { phase: 'expired' }))).not.toContain('Allow'))
})

it('every text of the three screens has its Spanish translation', () => {
  for (const f of ['CalendarSettings', 'AssistantSettings', 'AssistantConnect']) {
    const src = readFileSync(new URL(`./${f}.jsx`, import.meta.url), 'utf8') + readFileSync(new URL('../components/CopyField.jsx', import.meta.url), 'utf8')
    for (const [, key] of src.matchAll(/\bt\('((?:[^'\\]|\\.)+)'/g)) expect(es[key.replace(/\\'/g, "'")], key).toBeTruthy()
  }
})
