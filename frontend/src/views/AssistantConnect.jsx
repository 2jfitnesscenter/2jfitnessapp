// Copyright (C) 2026 Juan Jose Perez Sanchez — 2J Fitness Center
// SPDX-License-Identifier: AGPL-3.0-or-later
// The permission screen an assistant sends the member to (api/assistant/oauth.js). Nothing is granted until they tap Allow.
import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Button, Row, Section } from '../components/ui.jsx'
import { t } from '../lib/i18n.js'
import { loadConsent, answerConsent, phaseOf } from '../lib/connections-api.js'

export function ConsentPanel({ phase, request, busy, notice, h }) {
  if (phase === 'loading') return <div className="card muted small">{t('Loading…')}</div>
  if (phase === 'done') return <div className="card">{t('Done. You can go back to the assistant.')}</div>
  if (phase === 'disabled') return <div className="card">{t('Assistants are not active on this server.')}</div>
  if (phase === 'passkey') return <div className="card">{t('Sign in with your passkey to use this.')}</div>
  if (phase !== 'ready') return <div className="card">{phase === 'expired' ? t('This request has expired. Start again from the assistant.') : t('Could not load this. Check your connection and try again.')}</div>
  const known = request.assistant === 'claude' || request.assistant === 'chatgpt'
  return <>
    {notice && <p role="alert" className="card" style={{ margin: '0 0 12px' }}>{notice}</p>}
    <div className="card" style={{ display: 'grid', gap: 8, marginBottom: 16 }}>
      <strong style={{ overflowWrap: 'anywhere' }}>{known ? t('{0} wants to read your workouts', request.name) : t('A program that calls itself "{0}" wants to read your workouts', request.name)}</strong>
      <span style={{ overflowWrap: 'anywhere' }}>{request.assistant === 'local' ? t('Your data will go to a program on this device.') : t('Your data will go to {0}', request.redirectHost)}</span>
      {!known && <span role="note" style={{ color: 'var(--red)' }}>{t('We do not know this program. Allow it only if you have just started this connection yourself.')}</span>}
    </div>
    <Section title={t('What it can see')} footer={t('The permission ends in {0} days. You can end it before in Settings, Assistants.', request.days)}>
      <Row icon="check" iconTint="var(--acc)" title={t('Your routines, workouts and progress')} subtitle={t('It can only read. It changes nothing.')} />
      <Row icon="shield" iconTint="var(--blue)" title={t('Never your private data')} subtitle={t('It does not see your body weight, measurements, health, notes or photos.')} />
    </Section>
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
      <Button variant="primary" disabled={busy} onClick={() => h.answer(true)}>{t('Allow')}</Button>
      <Button disabled={busy} onClick={() => h.answer(false)}>{t('Do not allow')}</Button>
    </div>
  </>
}

export default function AssistantConnect() {
  const { id } = useParams()
  const [phase, setPhase] = useState('loading')
  const [request, setRequest] = useState(null)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState(null)
  useEffect(() => { loadConsent(id).then(r => { setRequest(r); setPhase('ready') }, e => setPhase(phaseOf(e))) }, [id])
  const answer = async yes => {
    setBusy(true); setNotice(null)
    try { const { redirect } = await answerConsent(id, yes); setPhase('done'); window.location.assign(redirect) }
    catch (e) { if (phaseOf(e) === 'expired') setPhase('expired'); else setNotice(t('Could not save the change. Try again.')) }
    finally { setBusy(false) }
  }
  return <div className="narrow">
    <div className="hdr"><h1>{t('Connect an assistant')}</h1></div>
    <ConsentPanel phase={phase} request={request} busy={busy} notice={notice} h={{ answer }} />
  </div>
}
