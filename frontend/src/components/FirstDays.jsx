// Copyright (C) 2026 Juan Jose Perez Sanchez — 2J Fitness Center
// SPDX-License-Identifier: AGPL-3.0-or-later
import { useState } from 'react'
import { t } from '../lib/i18n.js'
import { FIRST_DAYS } from '../lib/first-days.js'
import Icon from './Icon.jsx'
import { Button } from './ui.jsx'
import './first-days.css'

/* Home, first month of a new member: where they are, the one thing to do next and why. The whole list is a tap away. `actions` maps a step to what its button does:
   { plan: [{ label, onClick }], … }. */
export default function FirstDays({ f, actions, onHide, onShare }) {
  const [all, setAll] = useState(false)
  if (f.finished) return <section className="card fd" aria-label={t('Your first 30 days')}>
    <div className="fd-top"><span className="fd-ic gold"><Icon name="trophy" /></span><div><h3>{t('First month done')}</h3>
      <p>{t('You have a plan, a habit and a starting point. From here on, the app follows your pace.')}</p></div></div>
    <div className="fd-acts"><Button variant="primary" icon="upload" onClick={onShare}>{t('See my month')}</Button><Button onClick={onHide}>{t('Done')}</Button></div>
  </section>
  const n = f.next, acts = actions[n.id] || []
  return <section className="card fd" aria-label={t('Your first 30 days')}>
    <div className="fd-head"><span>{t('Your first 30 days')}</span><span className="num">{t('Day {0} of {1}', f.day, FIRST_DAYS)}</span></div>
    <div className="fd-bar" role="progressbar" aria-valuemin={0} aria-valuemax={f.steps.length} aria-valuenow={f.doneCount} aria-label={t('{0} of {1} steps', f.doneCount, f.steps.length)}>
      {f.steps.map(s => <i key={s.id} className={s.done ? 'on' : ''} />)}
    </div>
    <div className="fd-top"><span className="fd-ic"><Icon name={n.icon} /></span><div><h3>{t(n.title)}</h3><p>{t(n.tip)}</p></div></div>
    {acts.length > 0 && <div className="fd-acts">{acts.map((a, i) => <Button key={a.label} variant={i ? 'plain' : 'primary'} onClick={a.onClick}>{a.label}</Button>)}</div>}
    {all && <ol className="fd-all">{[1, 2, 3, 4].map(week => <li key={week}><h4>{t('Week {0}', week)}</h4>
      <ul>{f.steps.filter(s => s.week === week).map(s => <li key={s.id} className={s.done ? 'done' : s.id === n.id ? 'now' : ''}>{s.done ? <Icon name="checkCircle" /> : <i className="fd-dot" />}<span>{t(s.title)}</span></li>)}</ul></li>)}</ol>}
    <div className="fd-foot">
      <button type="button" aria-expanded={all} onClick={() => setAll(a => !a)}>{t(all ? 'Hide the steps' : 'See all the steps')}</button>
      <button type="button" onClick={onHide}>{t('I don’t need this')}</button>
    </div>
  </section>
}
