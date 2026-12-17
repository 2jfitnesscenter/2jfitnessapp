// Copyright (C) 2026 Juan Jose Perez Sanchez — 2J Fitness Center
// SPDX-License-Identifier: AGPL-3.0-or-later
// The step between "Start" and the workout: where is it, and does that place have what the workout needs? Nothing is shown when there is nothing to decide.
import { useMemo, useState } from 'react'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { t, nameFor } from '../lib/i18n.js'
import { exOr } from '../lib/exercises.js'
import { activeGymProfile, choosePlace, gymProfilesOf, habitualGymProfile, inventoryOf, isPersonalPlace } from '../lib/gym-profile-model.js'
import { COMPAT_LABELS } from '../lib/gym-inventory.js'
import { itemLabel } from '../lib/gym-profiles.js'
import { adaptLive, adaptRoutine, checkRoutine, keepOriginal, keepsOriginal, liveRoutine, placeAlternatives, suggestSwaps } from '../lib/routine-adapt.js'
import { Thumb } from './Media.jsx'
import Icon from './Icon.jsx'
import { Button, Check } from './ui.jsx'

const placeName = p => (isPersonalPlace(p) ? p.name : t(p.name))
const PLACE_ICONS = { official: 'dumbbell', home: 'house', hotel: 'machine', other: 'figureStrength', custom: 'sparkles' }
export const SCOPES = [['workout', 'Only this workout'], ['today', 'Today'], ['always', 'Until I change it'], ['habitual', 'My usual place']]

/** "Where are you training?" before starting (a setting, off by default), and the way to another place from the sheet below. */
export function WhereSheet({ onDone, close }) {
  const S = useStore(s => s.S), update = useStore(s => s.update)
  const here = activeGymProfile(S).id, usual = habitualGymProfile(S)?.id
  const [id, setId] = useState(here), [scope, setScope] = useState('workout')
  const go = () => {
    // Staying where one already is changes nothing; anywhere else lasts as long as was chosen.
    if (id !== here || scope !== 'workout') update(s => { choosePlace(s, id, scope) })
    close(); onDone()
  }
  return <div className="place-where">
    <h3>{t('Where are you training?')}</h3>
    <div className="list" role="radiogroup" aria-label={t('Training place')}>{gymProfilesOf(S).map(p => <button type="button" key={p.id} role="radio" aria-checked={id === p.id} className={'item place-opt' + (id === p.id ? ' on' : '')} onClick={() => setId(p.id)}>
      <span className="gym-profile-card-icon"><Icon name={PLACE_ICONS[p.type] || 'mapPin'} /></span><span className="grow"><span className="tt">{placeName(p)}</span>{usual === p.id && <span className="ss">{t('Usual place')}</span>}</span>{id === p.id && <Icon name="check" className="chev" />}</button>)}</div>
    <div className="chips place-scopes" role="group" aria-label={t('For how long')}>{SCOPES.map(([k, label]) => <button type="button" key={k} className={'chip nocap' + (scope === k ? ' on' : '')} aria-pressed={scope === k} onClick={() => setScope(k)}>{t(label)}</button>)}</div>
    <Button variant="primary" icon="play" onClick={go}>{t('Continue')}</Button>
  </div>
}

const reasonOf = (S, row) => (row.excluded ? t('You marked it as not possible here') : t(COMPAT_LABELS[row.state]) + (row.items?.length ? ': ' + row.items.map(i => t(itemLabel(S, i))).join(', ') : ''))

/** `live` = the workout is under way and has just moved here: `only` the lines not started are decided, and they are changed in place.
 *  The decision: adapt today's session, look at each swap, leave it as it is, or say the place is another one. */
export function AdaptSheet({ routine, fixed = false, keepId = null, live = false, only = null, onGo, onPlace, close }) {
  const S = useStore(s => s.S)
  const place = activeGymProfile(S)
  const check = useMemo(() => checkRoutine(S, routine.ex, only), [routine, place.id])
  const rows = useMemo(() => (fixed ? [] : suggestSwaps(S, routine.ex, only)), [routine, place.id])
  const [review, setReview] = useState(false), [picks, setPicks] = useState(() => Object.fromEntries(rows.map(r => [r.index, r.to])))
  const [openRow, setOpenRow] = useState(null), [quiet, setQuiet] = useState(false)
  const can = rows.filter(r => r.to).length, none = rows.length - can, chosen = Object.values(picks).filter(Boolean).length
  const adapt = swaps => { if (live) { close(); onGo(swaps); return } const out = adaptRoutine(routine, swaps); close(); onGo({ sessionRoutine: out.routine, subs: out.subs, all: true }) }
  const original = () => { if (quiet && keepId) keepOriginal(S, keepId); close(); if (!live) onGo({ all: true }) }
  // Two stand-ins must not be the same exercise: what another line has taken is not offered here.
  const optionsFor = r => placeAlternatives(S, r.id, { limit: 6, inSession: [...routine.ex.map(x => x.id), ...Object.entries(picks).filter(([i, id]) => id && Number(i) !== r.index).map(([, id]) => id)] })

  if (review) return <div className="place-adapt">
    <div className="pa-head"><button type="button" className="iconbtn" aria-label={t('Back')} onClick={() => setReview(false)}><Icon name="chevronLeft" /></button><h3>{t('Review the swaps')}</h3></div>
    <p className="muted small">{t('Tick the ones you want. Your routine does not change: this is only for today.')}</p>
    <div className="pa-rows">{rows.map(r => {
      const to = picks[r.index], shown = to || r.to, isOpen = openRow === r.index
      const why = r.options.find(o => o.ex.id === shown)?.reasons || ['Similar movement']
      return <div className="pa-row" key={r.index}>
        <div className="pa-from"><Thumb ex={exOr(r.id)} /><div className="grow"><div className="tt">{nameFor(exOr(r.id))}</div><div className="ss">{reasonOf(S, r)}</div></div></div>
        {!r.to ? <p className="pa-none">{t('Nothing here does the same job. It stays in the workout: you can skip it or change it yourself.')}</p> : <>
          <div className={'pa-to' + (to ? '' : ' off')}><Check checked={!!to} label={t('Swap {0} for {1}', nameFor(exOr(r.id)), nameFor(exOr(shown)))} onChange={v => setPicks(p => ({ ...p, [r.index]: v ? r.to : null }))} />
            <button type="button" className="pa-pick" aria-expanded={isOpen} onClick={() => setOpenRow(isOpen ? null : r.index)}><Thumb ex={exOr(shown)} /><span className="grow"><span className="tt">{nameFor(exOr(shown))}</span><span className="ss">{why.map(x => t(x)).join(' · ')}</span></span><Icon name={isOpen ? 'chevronUp' : 'chevronDown'} className="chev" /></button></div>
          {isOpen && <div className="pa-options">{optionsFor(r).map(o => <button type="button" key={o.ex.id} className={'item' + (o.ex.id === to ? ' on' : '')} onClick={() => { setPicks(p => ({ ...p, [r.index]: o.ex.id })); setOpenRow(null) }}><span className="grow"><span className="tt">{nameFor(o.ex)}</span><span className="ss">{[...o.reasons, ...(o.state === 'unconfirmed' ? ['Availability not confirmed'] : [])].map(x => t(x)).join(' · ')}</span></span></button>)}</div>}
        </>}
      </div>
    })}</div>
    <Button variant="primary" icon={live ? 'check' : 'play'} onClick={() => adapt(picks)}>{live ? t('Apply') : chosen === 1 ? t('Start with 1 swap') : chosen ? t('Start with {0} swaps', chosen) : t('Start without swaps')}</Button>
  </div>

  const more = check.problems.length > 6      // "and 1 more" takes the same room as the one it hides
  return <div className="place-adapt">
    <h3>{t(fixed ? 'This place does not have everything' : 'Shall we adapt your workout?')}</h3>
    <p className="muted small">{t('You are training at {0}. {1} of {2} exercises need something that is not there.', placeName(place), check.problems.length, check.total)}</p>
    <div className="pa-bar" aria-hidden="true">{[['ok', check.ok + check.unconfirmed], ['part', check.partial + check.out], ['miss', check.missing]].map(([k, n]) => n > 0 && <i key={k} className={k} style={{ flexGrow: n }} />)}</div>
    <div className="pa-counts">
      <span className="ok"><b>{check.ok + check.unconfirmed}</b>{t('as they are')}</span>
      {check.partial > 0 && <span className="part"><b>{check.partial}</b>{t('partly compatible')}</span>}
      {check.out > 0 && <span className="out"><b>{check.out}</b>{t('out of service')}</span>}
      {check.missing > 0 && <span className="miss"><b>{check.missing}</b>{t('without equipment')}</span>}
    </div>
    <div className="list pa-list">{check.problems.slice(0, more ? 5 : undefined).map(r => {
      const to = rows.find(x => x.index === r.index)?.to
      return <div className="item" key={r.index}><Thumb ex={exOr(r.id)} /><div className="grow"><div className="tt">{nameFor(exOr(r.id))}</div><div className="ss">{reasonOf(S, r)}</div>{to && <div className="pa-arrow"><Icon name="shuffle" />{nameFor(exOr(to))}</div>}</div></div>
    })}
      {more && <div className="item"><div className="grow ss">{t('and {0} more', check.problems.length - 5)}</div></div>}</div>
    {fixed && <p className="pa-none">{t('This program is not adapted on its own, because its exercises are part of the method. You can start and change one yourself, or go to a place that has them.')}</p>}
    {!fixed && none > 0 && <p className="pa-none">{can ? t('Without a good stand-in here: {0}. They stay in the workout.', none) : t('There is no good stand-in here: they stay in the workout.')}</p>}
    <div className="pa-actions">
      {can > 0 && <Button variant="primary" icon="shuffle" onClick={() => adapt(Object.fromEntries(rows.map(r => [r.index, r.to])))}>{t('Adapt today’s workout')}</Button>}
      {can > 0 && <Button variant="tinted" onClick={e => { const scroller = e.currentTarget.closest('.sheet'); setReview(true); requestAnimationFrame(() => scroller?.scrollTo?.(0, 0)) }}>{t('Review the swaps')}</Button>}
      <Button variant={can > 0 ? undefined : 'primary'} onClick={original}>{t('Keep the original workout')}</Button>
      {onPlace && <Button variant="ghost" icon="mapPin" onClick={() => { close(); onPlace() }}>{t('Change place')}</Button>}
    </div>
    {keepId && <label className="pi-known"><input type="checkbox" checked={quiet} onChange={e => setQuiet(e.target.checked)} /><span><b>{t('Do not ask again for this workout here')}</b><small>{t('Only if you keep the original.')}</small></span></label>}
  </div>
}

/**
 * Runs `go(place)` when the workout can start: at once if there is nothing to ask. `place` carries what was decided: { sessionRoutine, subs, all }.
 * `fixed` = the exercises are the method (Premium): it warns, it never proposes to change them.
 */
export function placeGate(routine, go, { keepId = null, fixed = false, asked = false } = {}) {
  const open = render => useUI.getState().openSheet(render), S = useStore.getState().S
  const done = (extra = {}) => go({ ...extra, placed: true })
  const where = () => open(close => <WhereSheet close={close} onDone={() => placeGate(routine, go, { keepId, fixed, asked: true })} />)
  if (S.gymProfiles?.ask && !asked) { where(); return }
  // Nobody has filled in the centre's equipment yet: its list of categories is a guess, not a reason to stop a workout. What is withdrawn is skipped, as always.
  const place = activeGymProfile(S), unfilled = place.id === '2j' && !inventoryOf(S, place)
  if (unfilled || !routine?.ex?.length || !checkRoutine(S, routine.ex).problems.length) { done(); return }
  if (keepsOriginal(S, keepId)) { done({ all: true }); return }
  open(close => <AdaptSheet routine={routine} fixed={fixed} keepId={keepId} close={close} onGo={done} onPlace={where} />)
}

/** After moving a workout under way to another place: offers stand-ins for what is not started and cannot be done there. Nothing to decide → nothing is shown. */
export function adaptLiveSession() {
  const { S, update } = useStore.getState(), A = S.active
  if (!A || A.past) return
  const place = activeGymProfile(S), { routine, only } = liveRoutine(A)
  if ((place.id === '2j' && !inventoryOf(S, place)) || !checkRoutine(S, routine.ex, only).problems.length) return
  useUI.getState().openSheet(close => <AdaptSheet live routine={routine} only={only} fixed={!!A.premium} close={close} onGo={picks => update(s => { adaptLive(s, picks) })} />)
}
