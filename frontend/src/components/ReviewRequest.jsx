// Copyright (C) 2026 Juan Jose Perez Sanchez — 2J Fitness Center
// SPDX-License-Identifier: AGPL-3.0-or-later
import { useState } from 'react'
import { useUI } from '../store/useUI.js'
import { t } from '../lib/i18n.js'
import { fmtDate } from '../lib/format.js'
import { useReviewRequest } from '../lib/review-request.js'
import Icon from './Icon.jsx'
import { Button } from './ui.jsx'
import { Surface } from './v2.jsx'
import './review-request.css'

/** The button alone: open when the cycle is complete, then "sent" until the trainer reviews it. */
export function ReviewRequestAction({ r, onSend }) {
  const toast = useUI(s => s.toast), [busy, setBusy] = useState(false)
  if (!r || r.state === 'none') return null
  if (r.state === 'sent') return <p className="rrq-sent" role="status"><Icon name="checkCircle" />{t('Sent on {0}. Your trainer will look at it.', fmtDate(r.at))}</p>
  const send = async () => { setBusy(true); try { await onSend(); toast(t('Your trainer has been told')) } catch (e) { toast(e.message) } finally { setBusy(false) } }
  return <Button variant="primary" icon="bell" disabled={busy || r.state !== 'ready'} onClick={send}>{t('Tell my trainer')}</Button>
}

const TEXT = { ready: 'You have completed this cycle. Tell your trainer so they can look at your routine.', sent: 'You have completed this cycle.' }
/** The card of Library: always says where the member is in the cycle. */
export function ReviewRequestBody({ r, onSend }) {
  if (!r || r.state === 'none') return null
  return <Surface className={'rrq ' + r.state}>
    <div className="rrq-t"><b>{t('Routine review')}</b><span>{r.state === 'waiting' ? t('You can ask for it when you complete this cycle, from {0}.', fmtDate(r.from)) : t(TEXT[r.state])}</span></div>
    <ReviewRequestAction r={r} onSend={onSend} />
  </Surface>
}
export default function ReviewRequestCard() {
  const [r, send] = useReviewRequest()
  return <ReviewRequestBody r={r} onSend={send} />
}
