// Copyright (C) 2026 Juan Jose Perez Sanchez — 2J Fitness Center
// SPDX-License-Identifier: AGPL-3.0-or-later
// Settings → Assistants: the address to paste into Claude or ChatGPT, and the connections the member has approved.
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Icon from '../components/Icon.jsx'
import CopyField from '../components/CopyField.jsx'
import { Button, Row, Section } from '../components/ui.jsx'
import { t, dateLocale } from '../lib/i18n.js'
import { loadAssistants, disconnectAssistant, phaseOf } from '../lib/connections-api.js'

const day = ms => new Date(ms).toLocaleDateString(dateLocale(), { dateStyle: 'medium' })

export function AssistantPanel({ phase, data, pending, busy, notice, h }) {
  if (phase === 'loading') return <div className="card muted small">{t('Loading…')}</div>
  if (phase === 'disabled') return <div className="card">{t('Assistants are not active on this server.')}</div>
  if (phase === 'passkey') return <div className="card">{t('Sign in with your passkey to use this.')}</div>
  if (phase === 'error') return <div className="card" style={{ display: 'grid', gap: 8 }}>
    <span>{t('Could not load this. Check your connection and try again.')}</span>
    <div><Button onClick={h.reload}>{t('Try again')}</Button></div>
  </div>
  return <>
    {notice && <p role="alert" className="card" style={{ margin: '0 0 12px' }}>{notice}</p>}
    <Section title={t('Connect an assistant')} footer={t('In Claude or ChatGPT, add a custom connector with this address. It will bring you back here to ask for your permission.')}>
      <div style={{ padding: '12px 14px' }}><CopyField value={data.address} label={t('Address for the assistant')} /></div>
    </Section>
    <Section title={t('What it can see')}>
      <Row icon="check" iconTint="var(--acc)" title={t('Your routines, workouts and progress')} subtitle={t('It can only read. It changes nothing.')} />
      <Row icon="shield" iconTint="var(--blue)" title={t('Never your private data')} subtitle={t('It does not see your body weight, measurements, health, notes or photos.')} />
    </Section>
    <Section title={t('Connected assistants')} footer={t('What an assistant has already read stays with the company that runs it.')}>
      {data.connections.length === 0 && <div className="muted small" style={{ padding: '12px 14px' }}>{t('No assistant is connected.')}</div>}
      {data.connections.map(c => <div key={c.id} style={{ padding: '12px 14px', display: 'grid', gap: 8 }}>
        <div><strong style={{ overflowWrap: 'anywhere' }}>{c.name}</strong>
          <div className="muted small">{c.lastUsedAt ? t('Last read: {0}', day(c.lastUsedAt)) : t('It has not read anything yet')} · {t('Ends on {0}', day(c.until))}</div></div>
        {pending === c.id ? <div role="group" aria-label={t('Confirm')} style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <Button variant="danger" disabled={busy} onClick={() => h.disconnect(c.id)}>{t('Yes, disconnect')}</Button>
          <Button autoFocus onClick={() => h.ask(null)}>{t('Cancel')}</Button>
        </div> : <div><Button disabled={busy} onClick={() => h.ask(c.id)}>{t('Disconnect')}</Button></div>}
      </div>)}
    </Section>
  </>
}

export default function AssistantSettings() {
  const nav = useNavigate()
  const [phase, setPhase] = useState('loading')
  const [data, setData] = useState(null)
  const [pending, setPending] = useState(null)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState(null)
  const load = () => { setPhase('loading'); loadAssistants().then(r => { setData(r); setPhase('ready') }, e => setPhase(phaseOf(e))) }
  useEffect(load, [])
  const h = {
    reload: load, ask: setPending,
    disconnect: async id => {
      setBusy(true); setNotice(null); setPending(null)
      try { await disconnectAssistant(id); setData(d => ({ ...d, connections: d.connections.filter(c => c.id !== id) })) }
      catch { setNotice(t('Could not save the change. Try again.')) } finally { setBusy(false) }
    },
  }
  return <div className="narrow">
    <div className="hdr">
      <button className="back" onClick={() => nav('/settings')} aria-label={t('Back')}><Icon name="chevronLeft" /></button>
      <h1>{t('Assistants')}</h1>
    </div>
    <AssistantPanel phase={phase} data={data} pending={pending} busy={busy} notice={notice} h={h} />
  </div>
}
