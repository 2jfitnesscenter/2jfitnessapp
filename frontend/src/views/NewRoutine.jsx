// Copyright (C) 2026 Juan Jose Perez Sanchez — 2J Fitness Center
// SPDX-License-Identifier: AGPL-3.0-or-later
// "Your new routine" (member): the screen and its notice on Home. What changes and why, and what the previous one achieved (lib/new-routine.js).
import { useEffect, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { useStore } from '../store/useStore.js'
import { t, nameFor } from '../lib/i18n.js'
import { fmtDate, fmtNum } from '../lib/format.js'
import { EXIDX } from '../lib/exercises.js'
import { newRoutine, newRoutineNotice } from '../lib/new-routine.js'
import Icon from '../components/Icon.jsx'
import { Surface, EmptyState } from '../components/v2.jsx'
import { Button } from '../components/ui.jsx'
import './new-routine.css'

const ICON = { raise: 'arrowUp', ease: 'reset', swap: 'shuffle', added: 'plus', scheme: 'sparkles', same: 'check' }
const WHY = { raise: 'You are ready for more weight.', added: 'New in your routine.', scheme: 'Different sets or repetitions, to keep progressing.', same: 'It stays the same: it is working.' }
const nameOf = (id, S) => (EXIDX[id] ? nameFor(EXIDX[id]) : (S.customEx || []).find(x => x.id === id)?.n || t('Exercise'))
const why = l => l.kind === 'ease' ? t(l.stuck ? 'It had stopped going up: less weight now, to move on again.' : 'A little less weight to start this stage.')
  : l.kind === 'swap' ? t(l.stuck ? 'It had stopped going up: a new exercise for the same work.' : 'A change of exercise for this stage.') : t(WHY[l.kind])

export function Change({ line: l, S }) {
  return <li className={l.kind}><Icon name={ICON[l.kind]} /><div>
    <b>{nameOf(l.id, S)}</b>{l.kind === 'swap' && <span className="old"> {t('instead of {0}', nameOf(l.old, S))}</span>}
    <span className="num">{l.reps ? `${l.sets || 3} × ${l.reps}` : t('{0} sets', l.sets || 1)}{l.to > 0 && <> · {fmtNum(l.from)} → <b>{fmtNum(l.to)} {S.unit}</b></>}</span>
    <span className="why">{why(l)}</span>
  </div></li>
}

/** The screen from the data, so it renders the same in tests. */
export function NewRoutineBody({ n, S }) {
  const set = x => (x.w > 0 ? `${fmtNum(x.w)} ${S.unit} × ${x.r}` : t('{0} reps', x.r))
  return <>
    {(n.sessions > 0 || n.gains.length > 0) && <Surface className="nwr-gains">
      <h2>{t('What you achieved')}</h2>
      {n.sessions > 0 && <p>{n.from ? t('{0} workouts, from {1} to {2}.', n.sessions, fmtDate(n.from), fmtDate(n.to)) : t('{0} workouts', n.sessions)}</p>}
      {n.gains.length > 0 && <ul>{n.gains.slice(0, 5).map(g => <li key={g.id}><span>{nameOf(g.id, S)}</span><span className="num">{set(g.from)} → <b>{set(g.to)}</b></span></li>)}</ul>}
    </Surface>}
    {n.routines.map(r => { const changed = r.lines.filter(l => l.kind !== 'same'), same = r.lines.filter(l => l.kind === 'same'); return <section key={r.id} className="nwr-r">
      <h2>{r.name}</h2>
      <Surface className="nwr-list">
        {changed.length > 0 && <ul>{changed.map((l, i) => <Change key={l.id + i} line={l} S={S} />)}</ul>}
        {same.length > 0 && <p>{t('The same: {0}', same.map(l => nameOf(l.id, S)).join(', '))}</p>}
        {r.gone.length > 0 && <p>{t('No longer in it: {0}', r.gone.map(id => nameOf(id, S)).join(', '))}</p>}
      </Surface>
    </section> })}
  </>
}

export function NewRoutineNotice() {
  const S = useStore(s => s.S), nav = useNavigate()
  const n = useMemo(() => newRoutineNotice(S), [S.routines, S.routineVersions, S.newRoutineSeen])
  if (!n) return null
  const changes = n.routines.flatMap(r => r.lines).filter(l => l.kind !== 'same').length
  return <Surface className="v3-rr" role="status" aria-label={t('Your new routine')}>
    <div className="v2-eyebrow"><Icon name="sparkles" /> {t('Your new routine')}</div>
    <div className="v3-rr-t"><b>{n.routines.map(r => r.name).join(' · ')}</b><small>{t(changes === 1 ? '{0} change from your trainer' : '{0} changes from your trainer', changes)}</small></div>
    <div className="v3-rr-acts"><Button size="sm" variant="primary" onClick={() => nav('/new-routine')}>{t('See what changes')}</Button></div>
  </Surface>
}

export default function NewRoutine() {
  const S = useStore(s => s.S), update = useStore(s => s.update), nav = useNavigate()
  const n = useMemo(() => newRoutine(S), [S.routines, S.routineVersions])
  useEffect(() => { if (n && n.at > (S.newRoutineSeen || 0)) update(s => { s.newRoutineSeen = n.at }) }, [n?.at])
  return <div className="narrow nwr">
    <div className="hdr"><button className="iconbtn" onClick={() => nav('/home')} aria-label={t('Back')}><Icon name="chevronLeft" /></button>
      <div style={{ flex: 1, marginLeft: 8 }}><h1>{t('Your new routine')}</h1>{n && <div className="sub">{t('What changes, and why')}</div>}</div></div>
    {n ? <><NewRoutineBody n={n} S={S} /><Button variant="primary" className="block" onClick={() => nav('/plan')}>{t('View routine')}</Button></>
      : <EmptyState icon="clipboard" title={t('No new routine yet')}><div className="muted small">{t('When your trainer renews it, the changes are explained here.')}</div></EmptyState>}
  </div>
}
