// Copyright (C) 2026 Juan Jose Perez Sanchez — 2J Fitness Center
// SPDX-License-Identifier: AGPL-3.0-or-later
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useUI } from '../../store/useUI.js'
import { t, nameFor } from '../../lib/i18n.js'
import { fmtDate, fmtNum } from '../../lib/format.js'
import { mediaUrl } from '../../lib/media.js'
import { EXIDX } from '../../lib/exercises.js'
import { stepWeight } from '../../lib/equipment.js'
import { fetchQuickReview, saveQuickReview, signalText, goalName } from '../../lib/coach-followup.js'
import Icon from '../Icon.jsx'
import { Surface, Skeleton } from '../v2.jsx'
import { Avatar, Button } from '../ui.jsx'
import CycleWeeks, { DEFAULT_WEEKS } from './CycleWeeks.jsx'
import './quick-review.css'
import './coach-followup.css'

/* The one-minute review (staff): what changed since the last time, and three answers. The server does the sums (api/lib/quick-review.js). */
const REASON = {
  no_sessions: 'There are no workouts since the last review: first find out what happened.', stuck: 'Several exercises have stopped going up.',
  signals: 'There are signs to look at before asking for more.', ready: 'Reaches the planned repetitions and has room to go up.', steady: 'Everything goes as planned.',
}
export const CHOICE = { keep: ['checkCircle', 'Keep', 'Everything stays the same'], raise: ['arrowUp', 'Raise', 'More weight next session'], change: ['pencil', 'Change', 'Prepare the next routine'] }
const TREND = { up: 'arrowUp', down: 'arrowDown', flat: 'minus', new: 'plus' }
export const exerciseName = x => (EXIDX[x.id] ? nameFor(EXIDX[x.id]) : x.name) || t('Exercise')
const set = (s, unit) => (s.w > 0 ? `${fmtNum(s.w)} ${unit} × ${s.r}` : t('{0} reps', s.r))

/** The next weight the member's equipment really has. */
export const nextWeight = (review, x) => stepWeight({ ...review.gear, ownedDumbbells: review.gear.ownedDumbbells || undefined, customIncrements: review.gear.customIncrements || undefined, unit: review.unit }, EXIDX[x.id]?.eq, x.w, 1)
const inRange = (review, x, w) => w > x.w && w <= Math.max(x.w * 1.2, x.w + (review.unit === 'lb' ? 10 : 5))
export const raiseOptions = review => review.raisable.map(x => ({ ...x, to: nextWeight(review, x) })).filter(x => inRange(review, x, x.to))

function Fact({ icon, title, children, tone }) {
  return <div className={'qr-fact' + (tone ? ' ' + tone : '')}><Icon name={icon} /><div><b>{title}</b>{children && <span>{children}</span>}</div></div>
}

function RaiseSheet({ review, onSave, close }) {
  const options = raiseOptions(review)
  const [on, setOn] = useState(() => new Set(options.map(x => x.id)))
  const [busy, setBusy] = useState(false)
  const toggle = id => setOn(s => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })
  const save = () => { setBusy(true); onSave(options.filter(x => on.has(x.id)).map(x => ({ id: x.id, w: x.to }))).then(ok => { if (ok) close(); else setBusy(false) }) }
  return <>
    <h3>{t('Raise the weights')}</h3>
    <p className="small dim">{t('The next session of each exercise starts from the new weight. The plan itself does not change.')}</p>
    <div className="qr-raises">{options.map(x => <label key={x.id} className="qr-raise">
      <input type="checkbox" checked={on.has(x.id)} onChange={() => toggle(x.id)} />
      <span className="n">{exerciseName(x)}</span><span className="w">{fmtNum(x.w)} → <b>{fmtNum(x.to)} {review.unit}</b></span>
    </label>)}</div>
    <Button variant="primary" className="block" disabled={busy || !on.size} onClick={save}>{t('Raise {0} exercise(s)', on.size)}</Button>
  </>
}

/** The screen from data already loaded, so it renders the same in tests. */
export function ReviewBody({ member, review, busy, onChoose, weeks = DEFAULT_WEEKS, onWeeks = () => {} }) {
  const r = review, s = r.sessions, canRaise = raiseOptions(r).length > 0
  const suggested = r.suggestion.choice === 'raise' && !canRaise ? 'keep' : r.suggestion.choice
  return <>
    <div className="qr-who"><Avatar name={member.name} size={48} image={member.avatar ? mediaUrl(member.avatar) : null} />
      <div><h2>{member.name}</h2><div className="small dim">{goalName(r.goal) || t('No goal set')}</div></div></div>
    {r.answered && <p className="qr-today"><Icon name="checkCircle" /> {t('Already reviewed today: {0}.', t(CHOICE[r.answered][1]))}</p>}
    <p className="qr-since">{r.reviewed ? t('What changed since {0} ({1} days)', fmtDate(r.since), r.days) : t(r.answered ? 'The last {0} days' : 'No review recorded yet. This is the last {0} days.', r.days)}</p>
    <Surface className="qr-facts">
      <Fact icon="calendar" tone={s.planned && s.done < s.planned * 0.6 ? 'warn' : ''} title={s.planned ? t('{0} of {1} sessions', s.done, s.planned) : t('{0} sessions', s.done)}>{s.last ? t('Last one on {0}', fmtDate(s.last)) : t('No workouts yet.')}</Fact>
      {r.weight && <Fact icon="scale" title={`${r.weight.delta > 0 ? '+' : ''}${fmtNum(r.weight.delta)} ${r.unit}`}>{t('Body weight: from {0} to {1}', fmtNum(r.weight.from), fmtNum(r.weight.to))}</Fact>}
      {r.signals.slice(0, 3).map((x, i) => <Fact key={x.id + i} icon="info" tone="warn" title={signalText(x)} />)}
    </Surface>
    {r.lifts.length > 0 && <Surface className="qr-lifts">
      <h3>{t('Exercises')}</h3>
      <ul>{r.lifts.map(l => <li key={l.id} className={l.trend}><Icon name={TREND[l.trend]} /><span className="n">{exerciseName(l)}</span>
        <span className="w">{l.from ? `${set(l.from, r.unit)} → ` : ''}<b>{set(l.to, r.unit)}</b></span></li>)}</ul>
    </Surface>}
    <p className="qr-why"><b>{t('Suggestion: {0}', t(CHOICE[suggested][1]))}.</b> {t(REASON[suggested === r.suggestion.choice ? r.suggestion.reason : 'steady'])}</p>
    <CycleWeeks value={weeks} onChange={onWeeks} />
    <div className="qr-choices">{Object.entries(CHOICE).map(([k, [icon, label, sub]]) => <button key={k} type="button" className={'qr-choice' + (k === suggested ? ' on' : '')} disabled={busy || (k === 'raise' && !canRaise)} onClick={() => onChoose(k)}>
      <Icon name={icon} /><b>{t(label)}</b><span>{t(k === 'raise' && !canRaise ? (r.prescribed ? 'Their program sets the weights' : 'Nothing ready to go up') : sub)}</span></button>)}</div>
  </>
}

export default function QuickReview() {
  const { memberId } = useParams()
  const nav = useNavigate()
  const toast = useUI(s => s.toast), openSheet = useUI(s => s.openSheet)
  const [d, setD] = useState(null)
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [weeks, setWeeks] = useState(DEFAULT_WEEKS)
  const back = () => (window.history.state?.idx > 0 ? nav(-1) : nav('/trainer/' + memberId, { replace: true }))      // opened from a link: there is nothing behind
  const load = () => { setFailed(false); return fetchQuickReview(memberId).then(setD).catch(e => { setFailed(true); toast(e.message || t('Failed to load')) }) }
  useEffect(() => { setD(null); load() }, [memberId])
  // true when it was saved. A plan that changed meanwhile is read again instead of being answered blind.
  const send = async payload => {
    setBusy(true)
    try {
      await saveQuickReview(memberId, { ...payload, weeks }, d.sync)
      toast(t('Review saved'))
      if (payload.choice === 'change') nav('/trainer/' + memberId + '/next', { replace: true }); else back()
      return true
    } catch (e) { toast(e.message); load(); return false } finally { setBusy(false) }
  }
  const choose = k => k === 'raise' ? openSheet(close => <RaiseSheet review={d.review} close={close} onSave={raises => send({ choice: 'raise', raises })} />) : send({ choice: k })
  return <div className="qr">
    <div className="hdr"><button className="iconbtn" onClick={back} aria-label={t('Back')}><Icon name="chevronLeft" /></button>
      <div style={{ flex: 1, marginLeft: 8 }}><h1>{t('One-minute review')}</h1></div></div>
    {failed ? <p className="small dim">{t('This member is not available to you.')}</p>
      : !d ? <Skeleton height={220} />
        : !d.review ? <p className="small dim">{t('This member has not synced any workout yet.')}</p>
          : <ReviewBody member={d.member} review={d.review} busy={busy} onChoose={choose} weeks={weeks} onWeeks={setWeeks} />}
  </div>
}
