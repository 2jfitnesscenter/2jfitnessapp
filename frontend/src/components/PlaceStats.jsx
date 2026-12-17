// Copyright (C) 2026 Juan Jose Perez Sanchez — 2J Fitness Center
// SPDX-License-Identifier: AGPL-3.0-or-later
// "Where you train" in Progress: one line per place over the last 12 months. Only with two or more places; the global figures of the page do not change.
import { t } from '../lib/i18n.js'
import { durPart, fmtNum, fmtVol } from '../lib/format.js'
import { placesInHistory, placeTotals, workoutsAt } from '../lib/place-history.js'

const YEAR = 365 * 864e5
export default function PlaceStats({ S, onOpen, now = Date.now() }) {
  const recent = (S.workouts || []).filter(w => now - new Date(w.d + 'T12:00:00').getTime() <= YEAR)
  const places = placesInHistory({ ...S, workouts: recent })
  if (places.length < 2) return null
  const top = Math.max(...places.map(p => p.count))
  return <div className="card place-stats"><h2>{t('Where you train')}</h2>
    {places.slice(0, 6).map(p => {
      const ws = workoutsAt(recent, p.key), sum = placeTotals(ws), first = Math.min(...ws.map(w => new Date(w.d + 'T12:00:00').getTime())), weeks = Math.max(1, (now - first) / (7 * 864e5))
      return <button type="button" key={p.key} className="place-stat" onClick={() => onOpen(p.key)}>
        <span className="place-stat-h"><b>{p.name}</b><span>{p.count === 1 ? t('1 workout') : t('{0} workouts', p.count)}</span></span>
        <span className="place-stat-bar" aria-hidden="true"><i style={{ width: Math.max(4, p.count / top * 100) + '%' }} /></span>
        <span className="small dim">{[...durPart(sum.ms), fmtVol(sum.vol, S.unit), t('{0} per week', fmtNum(p.count / weeks)), t('{0} different exercises', new Set(ws.flatMap(w => (w.entries || []).map(e => e.id))).size)].join(' · ')}</span>
      </button>
    })}
  </div>
}
