// Copyright (C) 2026 Juan Jose Perez Sanchez — 2J Fitness Center
// SPDX-License-Identifier: AGPL-3.0-or-later
import { useMemo, useState } from 'react'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { cap, dateLocale, nameFor, t } from '../lib/i18n.js'
import { fmtDate, fmtNum, fmtVol, todayISO } from '../lib/format.js'
import { exOr } from '../lib/exercises.js'
import { uxOn } from '../lib/features.js'
import { firstMonth, monthOf, monthSummary, monthToShow, shiftMonth } from '../lib/month-summary.js'
import { openStory } from './StorySheet.jsx'
import { Pill, Stat } from './v2.jsx'
import { Button } from './ui.jsx'
import Icon from './Icon.jsx'
import './month-summary.css'

export const monthName = ym => cap(new Date(ym + '-01T12:00:00').toLocaleDateString(dateLocale(), { month: 'long', year: 'numeric' }))
const signed = n => (n > 0 ? '+' : n < 0 ? '−' : '±') + fmtNum(Math.abs(n))

/* The member's month: sessions, weeks trained, records and weight, one month at a time, with the 2J Story card to share it. */
export function MonthSummary({ initial, close }) {
  const S = useStore(s => s.S)
  const [ym, setYm] = useState(initial)
  const m = useMemo(() => monthSummary(S, ym), [S.workouts, S.bodyweight, S.unit, ym])
  const vs = m.prevWorkouts == null ? null : m.workouts - m.prevWorkouts
  return <div className="msum">
    <header className="msum-top">
      <button className="iconbtn" aria-label={t('Previous month')} disabled={ym <= (firstMonth(S) || ym)} onClick={() => setYm(shiftMonth(ym, -1))}><Icon name="chevronLeft" /></button>
      <div><small>{t('Monthly summary')}</small><h3>{monthName(ym)}</h3></div>
      <button className="iconbtn" aria-label={t('Next month')} disabled={ym >= monthOf(todayISO())} onClick={() => setYm(shiftMonth(ym, 1))}><Icon name="chevronRight" /></button>
    </header>
    {m.empty ? <div className="empty"><div className="ico"><Icon name="calendar" /></div>{t('No workouts this month.')}</div> : <>
      <div className="msum-big"><span className="v2-num">{m.workouts}</span><span>{t(m.workouts === 1 ? 'workout' : 'workouts')}</span>
        {vs != null && vs !== 0 && <small>{signed(vs)} {t('vs last month')}</small>}</div>
      <div className="msum-stats">
        <Stat value={`${m.weeksTrained}/${m.weeks}`} label={t('weeks trained')} />
        {m.minutes > 0 && <Stat value={fmtNum(m.minutes)} label={t('min trained')} />}
        {m.volume > 0 && <Stat value={fmtVol(Math.round(m.volume), S.unit)} label={t('Volume')} />}
        {uxOn(S, 'bodyweight') && m.weight && <Stat value={signed(m.weight.delta) + ' ' + S.unit} label={t('Weight')} />}
      </div>
      {m.records.length > 0 && <section><h4 className="sec">{t(m.records.length === 1 ? '{0} record' : '{0} records', m.records.length)}</h4>
        <ul className="msum-recs">{m.records.slice(0, 5).map(r => <li key={r.id}><Icon name="trophy" /><span><b>{nameFor(exOr(r.id))}</b><small>{fmtDate(r.d)} · {t('Before: {0}', fmtNum(r.prev) + ' ' + S.unit)}</small></span>
          <strong className="num">{fmtNum(r.w)} {S.unit} × {r.r}</strong></li>)}</ul></section>}
      {m.muscles.length > 0 && <section><h4 className="sec">{t('Most trained')}</h4><div className="msum-mus">{m.muscles.map(x => <Pill key={x.slug} tone="acc" icon="target">{cap(t(x.name))}</Pill>)}</div></section>}
      <Button variant="primary" icon="upload" onClick={() => { close(); openStory('month', ym) }}>{t('Share my month')}</Button>
    </>}
  </div>
}

// Opens on the month that has just closed during its first week (that is the one people ask about), on the running one otherwise.
export const openMonthSummary = ym => {
  const today = todayISO(), S = useStore.getState().S, now = monthOf(today)
  const prev = shiftMonth(now, -1), hasPrev = (S.workouts || []).some(w => monthOf(w.d || '') === prev)
  const initial = ym || (Number(today.slice(8)) <= 7 && hasPrev ? prev : now)
  useUI.getState().openSheet(close => <MonthSummary initial={initial} close={close} />)
}

/* Home, first week of the month: "your November is ready". Opening it or putting it away is remembered with the profile. */
export function MonthNotice() {
  const S = useStore(s => s.S)
  const update = useStore(s => s.update)
  const ym = monthToShow(S, todayISO())
  if (!ym) return null
  const seen = () => update(s => { s.monthSeen = ym })
  const count = S.workouts.filter(w => monthOf(w.d || '') === ym).length
  return <div className="msum-note">
    <button type="button" className="msum-open" onClick={() => { openMonthSummary(ym); seen() }}>
      <span className="v2-fu-ic"><Icon name="trophy" /></span>
      <span><b>{t('Your summary of {0}', monthName(ym).toLowerCase())}</b><small>{t(count === 1 ? '{0} workout. See it and share it.' : '{0} workouts. See it and share it.', count)}</small></span>
      <Icon name="chevronRight" className="chev" />
    </button>
    <button type="button" className="iconbtn" aria-label={t('Dismiss')} onClick={seen}><Icon name="xmark" /></button>
  </div>
}
