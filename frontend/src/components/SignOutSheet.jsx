// Copyright (C) 2026 Juan Jose Perez Sanchez — 2J Fitness Center
// SPDX-License-Identifier: AGPL-3.0-or-later
import { useState } from 'react'
import { t } from '../lib/i18n.js'
import { Button, Row, Switch } from './ui.jsx'

/* Signing out, with the choice that matters on a phone other people use: leave this account's copy (it opens at once next time) or remove it. If something has not
   reached the server yet, removing it would lose it for good, so that is asked apart. */
export default function SignOutSheet({ close, signOut, onDone }) {
  const [forget, setForget] = useState(false)
  const [pending, setPending] = useState(false)
  const [busy, setBusy] = useState(false)
  const leave = async opts => {
    setBusy(true)
    const result = await signOut(opts)
    if (result === 'pending') { setPending(true); setBusy(false); return }
    close(); onDone()
  }
  if (pending) return <>
    <h3>{t('Some changes have not been uploaded')}</h3>
    <p className="muted" style={{ lineHeight: 1.5, margin: '0 0 18px' }}>{t('They are only on this phone. If you remove your data now, they are lost. Connect to the internet and try again, or keep the copy on this phone.')}</p>
    <div style={{ display: 'grid', gap: 8 }}>
      <Button variant="primary" disabled={busy} onClick={() => leave({ forget: true })}>{t('Try again')}</Button>
      <Button variant="tinted" disabled={busy} onClick={() => leave({})}>{t('Sign out and keep the copy')}</Button>
      <Button variant="danger" disabled={busy} onClick={() => leave({ forget: true, force: true })}>{t('Remove everything and lose those changes')}</Button>
    </div>
  </>
  return <>
    <h3>{t('Sign out?')}</h3>
    <p className="muted" style={{ lineHeight: 1.5, margin: '0 0 12px' }}>{t('Your training stays safe in your profile. This phone keeps a copy so it opens at once when you come back.')}</p>
    <div className="list" style={{ marginBottom: 18 }}>
      <Row icon="trash" iconTint="var(--red)" title={t('Remove my data from this phone')} subtitle={t('Turn it on if other people use this phone.')}>
        <Switch label={t('Remove my data from this phone')} checked={forget} onChange={setForget} />
      </Row>
    </div>
    <div style={{ display: 'grid', gap: 8 }}>
      <Button variant="danger" disabled={busy} onClick={() => leave({ forget })}>{t('Sign out')}</Button>
      <Button variant="ghost" className="dim" disabled={busy} onClick={close}>{t('Cancel')}</Button>
    </div>
  </>
}
