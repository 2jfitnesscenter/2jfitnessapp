// Copyright (C) 2026 Juan Jose Perez Sanchez — 2J Fitness Center
// SPDX-License-Identifier: AGPL-3.0-or-later
// Settings → My calendar: a private address that Google, Apple or Outlook read to show the member's planned workouts.
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Icon from '../components/Icon.jsx'
import CopyField from '../components/CopyField.jsx'
import { Button, Row, Section, Switch } from '../components/ui.jsx'
import { t } from '../lib/i18n.js'
import { loadCalendar, createCalendar, revokeCalendar, phaseOf } from '../lib/connections-api.js'

const isApple = () => typeof navigator !== 'undefined' && /iPhone|iPad|Macintosh/.test(navigator.userAgent)

export function CalendarPanel({ phase, feed, pending, busy, notice, h }) {
  if (phase === 'loading') return <div className="card muted small">{t('Loading…')}</div>
  if (phase === 'disabled') return <div className="card">{t('The calendar is not active on this server.')}</div>
  if (phase === 'passkey') return <div className="card">{t('Sign in with your passkey to use this.')}</div>
  if (phase === 'error') return <div className="card" style={{ display: 'grid', gap: 8 }}>
    <span>{t('Could not load this. Check your connection and try again.')}</span>
    <div><Button onClick={h.reload}>{t('Try again')}</Button></div>
  </div>
  const alert = notice && <p role="alert" className="card" style={{ margin: '0 0 12px' }}>{notice}</p>
  if (!feed.url) return <>{alert}<div className="card" style={{ display: 'grid', gap: 12 }}>
    <span>{t('See your planned workouts next to the rest of your day. Your calendar updates by itself when your plan changes.')}</span>
    <div><Button variant="primary" disabled={busy} onClick={h.create}>{t('Create my address')}</Button></div>
  </div></>
  return <>
    {alert}
    <Section title={t('Your private address')} footer={t('Anyone with this address can see your planned workouts. Do not share it. It never includes your weight, health or notes.')}>
      <div style={{ padding: '12px 14px', display: 'grid', gap: 10 }}>
        <CopyField value={feed.url} label={t('Your private address')} />
        {isApple() && <a href={feed.url.replace(/^https?:/, 'webcal:')}>{t('Add to Apple Calendar')}</a>}
      </div>
    </Section>
    <Section title={t('How to add it')} footer={t('Each calendar decides how often it updates. Google can take up to a day.')}>
      <Row title={t('Google Calendar')} subtitle={t('On a computer: Other calendars, +, From URL. Then it appears on your phone too.')} />
      <Row title={t('iPhone')} subtitle={t('Calendar app: Calendars, Add calendar, Add subscription calendar.')} />
      <Row title={t('Outlook')} subtitle={t('Add calendar, Subscribe from web.')} />
    </Section>
    <Section footer={t('Changing this creates a new address: you will have to add it to your calendar again.')}>
      <Row title={t('Include finished workouts')} subtitle={t('With their exercises and number of sets')}><Switch checked={feed.done} disabled={busy} onChange={() => h.ask('done')} /></Row>
    </Section>
    {pending ? <div className="card" role="group" aria-label={t('Confirm')} style={{ display: 'grid', gap: 10 }}>
      <span>{t('Calendars that use the current address will stop updating. Continue?')}</span>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        <Button variant={pending === 'revoke' ? 'danger' : 'primary'} disabled={busy} onClick={h.confirm}>{pending === 'revoke' ? t('Turn off') : t('Create new address')}</Button>
        <Button autoFocus onClick={() => h.ask(null)}>{t('Cancel')}</Button>
      </div>
    </div> : <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
      <Button disabled={busy} onClick={() => h.ask('renew')}>{t('New address')}</Button>
      <Button disabled={busy} onClick={() => h.ask('revoke')}>{t('Turn off')}</Button>
    </div>}
  </>
}

export default function CalendarSettings() {
  const nav = useNavigate()
  const [phase, setPhase] = useState('loading')
  const [feed, setFeed] = useState({ url: null, done: false })
  const [pending, setPending] = useState(null)   // 'done' | 'renew' | 'revoke'
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState(null)
  const load = () => { setPhase('loading'); loadCalendar().then(r => { setFeed(r); setPhase('ready') }, e => setPhase(phaseOf(e))) }
  useEffect(load, [])
  const run = async job => {
    setBusy(true); setNotice(null); setPending(null)
    try { setFeed(await job()) } catch { setNotice(t('Could not save the change. Try again.')) } finally { setBusy(false) }
  }
  const h = {
    reload: load, ask: setPending, create: () => run(() => createCalendar(false)),
    confirm: () => run(() => (pending === 'revoke' ? revokeCalendar() : createCalendar(pending === 'done' ? !feed.done : feed.done))),
  }
  return <div className="narrow">
    <div className="hdr">
      <button className="back" onClick={() => nav('/settings')} aria-label={t('Back')}><Icon name="chevronLeft" /></button>
      <h1>{t('My calendar')}</h1>
    </div>
    <CalendarPanel phase={phase} feed={feed} pending={pending} busy={busy} notice={notice} h={h} />
  </div>
}
