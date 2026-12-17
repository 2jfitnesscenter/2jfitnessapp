import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useStore } from '../store/useStore.js'
import { t } from '../lib/i18n.js'
import { durPart, fmtDate, fmtNum, fmtVol } from '../lib/format.js'
import { placesInHistory, placeTotals, workoutsAt } from '../lib/place-history.js'
import { WorkoutRow, workoutDetailSheet } from '../sheets.jsx'
import Icon from '../components/Icon.jsx'

export default function History() {
  const nav = useNavigate()
  const S = useStore(s => s.S)
  const [place, setPlace] = useState(useLocation().state?.place || '')
  // Only worth asking about when there is more than one answer.
  const places = placesInHistory(S), filter = places.length > 1 && places.some(p => p.key === place) ? place : ''
  const shown = workoutsAt(S.workouts, filter), sum = filter ? placeTotals(shown) : null
  return <>
    <div className="hdr"><button className="iconbtn" onClick={() => nav('/stats')} aria-label={t('Stats')}><Icon name="chevronLeft" /></button>
      <div style={{ flex: 1, marginLeft: 12 }}><h1>{t('History')}</h1><div className="sub">{t('{0} workouts', S.workouts.length)}</div></div></div>
    {places.length > 1 && <div className="chips place-filter" role="group" aria-label={t('Training place')}>
      {[{ key: '', name: t('All places') }, ...places].map(p => <button type="button" key={p.key || 'all'} className={'chip nocap' + (filter === p.key ? ' on' : '')} aria-pressed={filter === p.key} onClick={() => setPlace(p.key)}>{p.name}{p.count ? ' · ' + p.count : ''}</button>)}</div>}
    {sum && <div className="card place-totals"><div><b>{fmtNum(sum.count)}</b><span>{t('Workouts')}</span></div><div><b>{durPart(sum.ms)[0] || '—'}</b><span>{t('Time')}</span></div><div><b>{fmtVol(sum.vol, S.unit)}</b><span>{t('Volume')}</span></div><div><b>{fmtNum(sum.sets)}</b><span>{t('Sets')}</span></div>
      <p className="small dim">{t('Last time here: {0}', fmtDate(sum.last, true))}</p></div>}
    {shown.length ? <div className="list">{[...shown].reverse().map(w => <WorkoutRow key={w.id} w={w} onClick={() => workoutDetailSheet(w)} />)}</div>
      : <div className="empty"><div className="ico"><Icon name="history" /></div>{t('No workouts yet.')}</div>}
  </>
}
