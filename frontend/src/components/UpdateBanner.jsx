// Copyright (C) 2026 Juan Jose Perez Sanchez — 2J Fitness Center
// SPDX-License-Identifier: AGPL-3.0-or-later
import { useState } from 'react'
import { useLocation } from 'react-router-dom'
import { useStore } from '../store/useStore.js'
import { useAppUpdate } from '../lib/app-update-runtime.js'
import { t } from '../lib/i18n.js'

/** Shown only when a new release is waiting and the app could not simply reload by itself (lib/app-update.js). */
export default function UpdateBanner() {
  const { pathname } = useLocation()
  const available = useAppUpdate(s => s.available)
  const inWorkout = useStore(s => !!s.S.active)
  const [later, setLater] = useState('')
  // "Later" lasts for this release and this situation: once the workout ends, the notice may come back with its button.
  const key = available + (inWorkout ? ':workout' : '')
  // The kiosk is a shared screen: members must not be able to reload it.
  if (!available || later === key || pathname === '/bunker' || pathname.startsWith('/bunker/')) return null
  return <div className="narrow"><section className="card update-banner" role="status">
    <div>
      <h2>{t('New version available')}</h2>
      <p>{inWorkout ? t('Finish your workout first. You can update afterwards.') : t('Update to see the latest changes. Save anything you are writing first.')}</p>
    </div>
    <div className="update-actions">
      <button type="button" className="btn plain sm" onClick={() => setLater(key)}>{inWorkout ? t('Got it') : t('Not now')}</button>
      {!inWorkout && <button type="button" className="btn primary sm" onClick={() => window.location.reload()}>{t('Update')}</button>}
    </div>
  </section></div>
}
