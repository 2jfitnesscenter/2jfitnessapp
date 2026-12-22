// Copyright (C) 2026 Juan Jose Perez Sanchez — 2J Fitness Center
// SPDX-License-Identifier: AGPL-3.0-or-later
// A long address to take somewhere else: selectable, with a copy button that says when copying was not possible.
import { useRef, useState } from 'react'
import { Button } from './ui.jsx'
import { t } from '../lib/i18n.js'

export default function CopyField({ value, label }) {
  const ref = useRef(null)
  const [copy, setCopy] = useState('idle')
  const doCopy = async () => {
    try { await navigator.clipboard.writeText(value); setCopy('done') }
    catch { setCopy('failed'); ref.current?.select() }
  }
  return <div style={{ display: 'grid', gap: 10 }}>
    <input ref={ref} className="input" readOnly value={value} aria-label={label} onFocus={e => e.target.select()} style={{ width: '100%', fontFamily: 'monospace', fontSize: 16 }} />
    <div><Button variant="primary" onClick={doCopy}>{copy === 'done' ? t('Copied') : t('Copy address')}</Button></div>
    <p role="status" className="muted small" style={{ margin: 0 }}>{copy === 'failed' ? t('Could not copy. Select the address and copy it by hand.') : ''}</p>
  </div>
}
