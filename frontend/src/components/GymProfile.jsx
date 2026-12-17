// Copyright (C) 2026 Juan Jose Perez Sanchez — 2J Fitness Center
// SPDX-License-Identifier: AGPL-3.0-or-later
import { useEffect, useState } from 'react'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { t } from '../lib/i18n.js'
import { EQUIPMENT } from '../lib/protocol/movements.js'
import { activeGymProfile, gymProfilesOf, selectGymProfile, saveGymProfile, gymFilterDefault, exerciseAtPlace, itemLabel, DEFAULT_2J_EQUIPMENT } from '../lib/gym-profiles.js'
import { canAddPlace, choosePlace, deletePlace, duplicatePlace, habitualGymProfile, inventoryOf, isPersonalPlace, moveSession, officialGymEquipment, officialGymInventory, placeNameTaken, planningGymProfile, renamePlace, savePlaceInventory, temporaryPlace } from '../lib/gym-profile-model.js'
import { COMPAT_LABELS, inventoryIn } from '../lib/gym-inventory.js'
import { named, PlaceContents, PlaceEditor } from './PlaceInventory.jsx'
import { adaptLiveSession, SCOPES } from './PlaceAdapt.jsx'
import { refitSession } from '../lib/routine-adapt.js'
import Icon from './Icon.jsx'

const PROFILE_CARDS = [
  { id: '2j', name: '2J Fitness Center', subtitle: 'Your regular gym', icon: 'dumbbell' },
  { id: 'home', name: 'Home gym', subtitle: 'Train at home', icon: 'house' },
  { id: 'hotel', name: 'Hotel', subtitle: 'The essentials', icon: 'machine' },
  { id: 'other', name: 'Other gym', subtitle: 'Another training space', icon: 'figureStrength', create: true },
  { id: 'custom', name: 'Custom gym', subtitle: 'Make it your own', icon: 'sparkles', create: true },
]

const EQUIPMENT_ICONS = { bodyweight: 'figureStrength', dumbbell: 'dumbbell', barbell: 'barbell', machine: 'machine', selectorized: 'machine' }
const placeName = p => (isPersonalPlace(p) ? p.name : t(p.name))

/** The centre's equipment: a draft that only the save button publishes, and that is not thrown away without asking. */
export function OfficialEquipmentEditor({ close, guard }) {
  const unit = useStore(s => s.S).unit || 'kg'
  const saveOfficialGymEquipment = useStore(s => s.saveOfficialGymEquipment)
  const [draft, setDraft] = useState(() => ({ availableEquipment: officialGymEquipment(), inventory: inventoryIn(officialGymInventory(), unit) }))
  const [dirty, setDirty] = useState(false), [leaving, setLeaving] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const change = next => { setDraft(next); setDirty(true); setLeaving(false) }
  const leave = () => (dirty && !leaving ? setLeaving(true) : close())
  // Back and Escape never throw the draft away: they only bring up the same warning; leaving for good is the Discard button.
  useEffect(() => { if (guard) guard.current = () => { if (!dirty && !saving) return true; if (dirty) setLeaving(true); return false } })
  const save = async () => {
    setSaving(true); setError('')
    try { const inv = named(draft).inventory; await saveOfficialGymEquipment(draft.availableEquipment, inv ? { ...inv, unit } : null); close() }
    catch (e) { setError(e.message || t('Could not save official equipment')) }
    finally { setSaving(false) }
  }
  return <div className="gym-official-editor">
    <div className="gym-sheet-head">
      <div className="gym-sheet-heading"><span className="gym-sheet-mark"><Icon name="dumbbell" /></span><div><h2>{t('2J official equipment')}</h2><p>{t('What you save here is what every member sees at 2J Fitness Center.')}</p></div></div>
      <button className="iconbtn" aria-label={t('Close')} onClick={leave}><Icon name="xmark" /></button>
    </div>
    <PlaceEditor value={draft} unit={unit} onChange={change} />
    <button type="button" className="gym-add-place-link" onClick={() => change({ ...draft, availableEquipment: [...DEFAULT_2J_EQUIPMENT] })}><Icon name="reset" />{t('Restore recommended equipment')}</button>
    {error && <p className="gym-editor-error" role="alert">{error}</p>}
    <div className="gym-sheet-bottom">
      {leaving && <p className="gym-leave" role="alert">{t('There are changes you have not saved.')}</p>}
      <button className="btn" type="button" onClick={leave} disabled={saving}>{t(leaving ? 'Discard' : 'Cancel')}</button>
      <button className="btn primary gym-done-button" type="button" onClick={save} disabled={saving}>{saving ? t('Saving') : t('Save equipment')}</button></div>
  </div>
}

function GymProfileHelp({ close }) {
  return <div className="gym-help-sheet">
    <div className="gym-sheet-head">
      <div className="gym-sheet-heading"><span className="gym-sheet-mark"><Icon name="info" /></span><div><h2>{t('What is the training place?')}</h2><p>{t('A little context for your training.')}</p></div></div>
      <button className="iconbtn" aria-label={t('Close')} onClick={close}><Icon name="xmark" /></button>
    </div>
    <div className="gym-help-copy">
      <p>{t('It helps 2J show equipment-compatible exercises and swaps, and guide the Constructor, Train2J and recommendations or AI.')}</p>
      <p>{t('It never changes your routines automatically or removes exercises. Availability follows what is listed for each place: what nobody has confirmed is shown as not confirmed.')}</p>
      <p>{t('Bunker always keeps the 2J Fitness Center equipment context.')}</p>
    </div>
    <button className="btn gym-help-done" onClick={close}>{t('Got it')}</button>
  </div>
}

/* Every tap in a place of the member's own is already saved on the phone; what can still be missing is the copy on the server, and this line says so. */
function SaveStatus({ touched }) {
  const status = useStore(s => s.syncStatus), user = useStore(s => s.user)
  if (!touched) return null
  const offline = status === 'offline' || (typeof navigator !== 'undefined' && navigator.onLine === false)
  const [cls, icon, text] = !user ? ['ok', 'check', 'Saved on this phone'] : offline ? ['wait', 'clock', 'Saved on this phone: it will sync when you are online']
    : status === 'conflict' || status === 'error' ? ['bad', 'info', 'Saved on this phone, but it could not be synced'] : status === 'synced' || status === 'idle' ? ['ok', 'check', 'Saved'] : ['wait', 'clock', 'Saving…']
  return <p className={'place-save ' + cls} role="status"><Icon name={icon} />{t(text)}</p>
}
function PersonalEquipmentEditor({ profile, S, update }) {
  // The screen keeps exactly what is being typed ("Press ", a maximum that is still "3"); what is stored is the cleaned version of each step.
  const stored = { availableEquipment: profile.availableEquipment, inventory: inventoryOf(S, profile) }, mark = JSON.stringify(stored)
  const [draft, setDraft] = useState({ value: stored, mark }), touched = draft.touched
  if (draft.mark !== mark) setDraft({ value: stored, mark, touched })       // changed from another device while it was open
  return <div className="gym-personal-equipment">
    <PlaceEditor value={draft.value} unit={S.unit || 'kg'} status={<SaveStatus touched={touched} />}
      onChange={next => {
        update(s => { savePlaceInventory(s, profile.id, named(next)) })
        const now = useStore.getState().S, p = gymProfilesOf(now).find(x => x.id === profile.id)
        setDraft({ value: next, touched: true, mark: JSON.stringify({ availableEquipment: p.availableEquipment, inventory: inventoryOf(now, p) }) })
      }} />
  </div>
}

export function GymProfileSheet({ close = () => {}, editable = false }) {
  const S = useStore(s => s.S), update = useStore(s => s.update)
  useStore(s => s.gymProfileRevision)
  const user = useStore(s => s.user)
  const canEditOfficial = editable && user?.admin === true
  const openSheet = useUI(s => s.openSheet)
  const openOfficial = () => { const guard = { current: null }; openSheet(done => <OfficialEquipmentEditor close={done} guard={guard} />, { kind: 'full', guard }) }
  const active = activeGymProfile(S)
  const profiles = gymProfilesOf(S), personal = profiles.filter(isPersonalPlace)
  const live = !!S.active?.gym && !S.active.past       // a workout is under way: choosing here moves that workout, nothing else
  const temp = live ? null : temporaryPlace(S), usual = habitualGymProfile(S)
  const [base] = useState(S.gymProfiles?.activeId || '2j')            // what to go back to after a temporary choice made here
  const [scope, setScope] = useState(temp?.scope || (usual?.id === active.id ? 'habitual' : 'always'))
  const [moving, setMoving] = useState(null), [deleting, setDeleting] = useState(false), [pick, setPick] = useState('')
  const [draftType, setDraftType] = useState(''), [form, setForm] = useState('')
  const [name, setName] = useState('')
  const apply = (id, how) => update(s => {
    if (how === 'workout' || how === 'today') {
      if (id === base) { selectGymProfile(s, id); return }
      s.gymProfiles = { ...s.gymProfiles, activeId: base }
    }
    choosePlace(s, id, how)
  })
  // "My usual place" is said of one place, not of whatever is tapped next.
  const scopeForNext = () => { if (scope === 'habitual') setScope('always'); return scope === 'habitual' ? 'always' : scope }
  const change = id => {
    setDeleting(false); setForm(''); setPick('')
    if (id === active.id) return
    if (live) setMoving(id)
    else apply(id, scopeForNext())
  }
  const changeScope = how => { setScope(how); apply(active.id, how) }
  const chooseCard = card => {
    setName('')
    if (!card.create) { change(card.id); setDraftType(''); return }
    const same = personal.filter(p => p.type === card.id)
    // With several of the same kind only the member knows which one: they are asked, the first is never assumed.
    if (same.length > 1) { setDraftType(''); setPick(card.id); return }
    if (same[0]) { change(same[0].id); setDraftType(''); return }
    setDraftType(card.id)
  }
  const clean = name.trim(), taken = !!clean && placeNameTaken(S, clean, form === 'rename' ? active.id : null), full = !canAddPlace(S)
  const addPlace = () => {
    if (!clean || !draftType || draftType === 'choose' || full || taken) return
    const id = 'gym-' + crypto.randomUUID()
    update(s => { saveGymProfile(s, { id, name: clean, type: draftType, availableEquipment: ['bodyweight'] }) })
    setName(''); setDraftType('')
    if (live) setMoving(id)
    else apply(id, scopeForNext())
  }
  const submitForm = () => {
    if (!clean || taken) return
    if (form === 'rename') update(s => { renamePlace(s, active.id, clean) })
    else { const id = 'gym-' + crypto.randomUUID(); update(s => { if (duplicatePlace(s, active.id, id, clean) && !live) selectGymProfile(s, id) }); setScope('always') }
    setForm(''); setName('')
  }
  const movingTo = moving && profiles.find(p => p.id === moving)

  return <div className="gym-profile-sheet">
    <div className="gym-sheet-head">
      <div><p className="gym-eyebrow">{t('YOUR TRAINING, YOUR PLACE')}</p><h1>{t('Where are you training today?')}</h1><p className="gym-sheet-intro">{t(live ? 'You have a workout in progress: choosing another place moves this workout there.' : 'Choose the place that best matches the equipment you have.')}</p></div>
      <div className="gym-sheet-actions">
        <button className="iconbtn gym-info-button" aria-label={t('What is the training place?')} title={t('What is the training place?')} onClick={() => openSheet(done => <GymProfileHelp close={done} />)}><Icon name="info" /></button>
        <button className="iconbtn" aria-label={t('Close')} onClick={close}><Icon name="xmark" /></button>
      </div>
    </div>

    {temp && <div className="place-temp" role="status"><Icon name="clock" /><span>{t(temp.scope === 'today' ? 'Only for today: tomorrow you are back at {0}.' : 'Only for the next workout: then you are back at {0}.', placeName(planningGymProfile(S)))}</span><button type="button" onClick={() => { update(s => { choosePlace(s, planningGymProfile(s).id) }); setScope('always') }}>{t('Go back now')}</button></div>}

    <div className="gym-profile-grid" role="group" aria-label={t('Training place profiles')}>
      {PROFILE_CARDS.map(card => {
        const selected = card.create ? active.type === card.id : active.id === card.id
        // Tapping "Other gym" / "Custom gym" with none saved opens the name form: the card must show it is the one being set up (nothing becomes active until the place is added)
        const pending = !selected && card.create && draftType === card.id
        const profile = card.create ? (selected ? active : null) : profiles.find(p => p.id === card.id), several = card.create ? personal.filter(p => p.type === card.id).length : 0
        return <button key={card.id} type="button" className={'gym-profile-card' + (selected ? ' selected' : '') + (pending ? ' pending' : '')} aria-pressed={selected || pending} onClick={() => chooseCard(card)}>
          <span className="gym-profile-card-icon"><Icon name={card.icon} /></span>
          <span className="gym-profile-card-copy"><span className="gym-profile-card-title">{card.create && selected ? active.name : t(card.name)}</span><span className="gym-profile-card-subtitle">{card.create && selected ? t(card.name) : several > 1 ? t('{0} saved', several) : usual && card.id === '2j' ? null : t(card.subtitle)}</span>
            {profile && <span className="place-meta">{profile.availableEquipment.length === 1 ? t('1 type of equipment') : t('{0} types of equipment', profile.availableEquipment.length)}</span>}
            {profile && usual?.id === profile.id && <span className="place-usual"><Icon name="starFill" />{t('Usual place')}</span>}</span>
          {selected ? <span className="gym-active-badge"><Icon name="check" />{t('Active')}</span> : pending ? <span className="gym-active-badge gym-pending-badge"><Icon name="plus" />{t('Adding')}</span> : <span className="gym-profile-radio" aria-hidden="true" />}
        </button>
      })}
    </div>

    {movingTo && <div className="place-confirm" role="alertdialog" aria-label={t('Change place')}><b>{t('Move this workout to {0}?', placeName(movingTo))}</b><p>{t('Everything you have logged stays as it is. From here on, the weights and the suggestions are the ones of the new place.')}</p>
      <div className="row"><button type="button" className="btn" onClick={() => setMoving(null)}>{t('Cancel')}</button><button type="button" className="btn primary" onClick={() => { update(s => { if (moveSession(s, movingTo.id)) refitSession(s) }); setMoving(null); adaptLiveSession() }}>{t('Move the workout')}</button></div></div>}

    {!live && <div className="place-scope"><p className="gym-section-label">{t('For how long')}</p><div className="chips" role="group" aria-label={t('For how long')}>{SCOPES.map(([k, label]) => <button type="button" key={k} className={'chip nocap' + (scope === k ? ' on' : '')} aria-pressed={scope === k} onClick={() => changeScope(k)}>{t(label)}</button>)}</div></div>}

    {personal.length > 0 && <div className={'gym-saved-places' + (pick ? ' asking' : '')}>
      <p className="gym-section-label">{t(pick ? 'Which one?' : 'Your saved places')}</p>
      <div className="gym-saved-place-list">{personal.filter(p => !pick || p.type === pick).map(p => <button key={p.id} className={'gym-saved-place' + (active.id === p.id ? ' selected' : '')} aria-pressed={active.id === p.id} onClick={() => change(p.id)}>{p.name}<span>{active.id === p.id ? t('Active') : <Icon name="chevronRight" />}</span></button>)}</div>
      {full ? <p className="gym-sheet-footnote">{t('You have reached the limit of 12 places.')}</p> : <button className="gym-add-place-link" onClick={() => { setName(''); setDraftType('choose') }}><Icon name="plus" />{t('Add another place')}</button>}
    </div>}

    {draftType === 'choose' && <div className="gym-create-place gym-create-kind"><span>{t('Choose a place type')}</span><button className="chip" onClick={() => setDraftType('other')}>{t('Other gym')}</button><button className="chip" onClick={() => setDraftType('custom')}>{t('Custom gym')}</button></div>}
    {draftType && <form className="gym-create-place" onSubmit={e => { e.preventDefault(); addPlace() }}>
      {draftType !== 'choose' && <><label htmlFor="gym-profile-name">{t(draftType === 'other' ? 'Name this gym' : 'Name this place')}</label>
      <div className="gym-create-row"><input id="gym-profile-name" className="input" autoFocus maxLength={60} value={name} onChange={e => setName(e.target.value)} placeholder={t(draftType === 'other' ? 'Gym name' : 'Place name')} /><button className="btn gym-create-button" type="submit" disabled={!clean || full || taken}>{t('Add place')}</button></div>
      {taken && <p className="gym-editor-error" role="alert">{t('You already have a place with that name.')}</p>}
      </>}
    </form>}

    {editable && !live && <label className="pi-known place-ask"><input type="checkbox" checked={!!S.gymProfiles?.ask} onChange={e => update(s => { const { ask: _a, ...rest } = s.gymProfiles || {}; s.gymProfiles = e.target.checked ? { ...rest, ask: true } : rest })} /><span><b>{t('Ask me where I am training before I start')}</b><small>{t('Useful if you change places often.')}</small></span></label>}

    <div className="gym-material-heading"><div><h2>{t('Material available')}</h2><p>{placeName(active)}</p></div>{active.id === '2j' && (canEditOfficial
      ? <button type="button" className="gym-edit-official" onClick={openOfficial}><Icon name="pencil" />{t('Edit official equipment')}</button>
      : editable ? <span className="gym-fixed-note">{t('Material managed by 2J Fitness Center')}</span> : null)}</div>
    {active.id === '2j' && <PlaceContents inventory={inventoryOf(S, active)} unit={S.unit || 'kg'} />}
    {editable && active.id === '2j' && <div className="gym-equipment-grid">
      {EQUIPMENT.map(item => {
        const available = active.availableEquipment.includes(item.id)
        return <button key={item.id} className={'gym-equipment-chip' + (available ? ' on' : '')} type="button" aria-pressed={available} disabled><Icon name={EQUIPMENT_ICONS[item.id] || 'checkCircle'} /><span>{t(item.label)}</span>{available && <Icon name="check" className="gym-equipment-check" />}</button>
      })}
    </div>}
    {/* Home, hotel and the member's own places: the equipment is theirs to set wherever they pick the place (Library, pickers, Train with 2J, Settings). */}
    {active.id !== '2j' && <p className="gym-sheet-intro">{t('Mark what this place has. Exercises, routines and Train with 2J will show what fits it.')} {t('Changes are saved as you make them.')}</p>}
    {active.id !== '2j' && <PersonalEquipmentEditor key={active.id} profile={active} S={S} update={update} />}
    {!editable && active.id === '2j' && <div className="gym-material-readonly">{active.availableEquipment.map(id => t(EQUIPMENT.find(e => e.id === id)?.label || id)).join(' · ') || t('No equipment selected')}</div>}
    <p className="gym-sheet-footnote">{t('What nobody has confirmed is shown as “not confirmed”, never as missing.')}</p>

    <div className="place-actions">
      {isPersonalPlace(active) && <button type="button" className="gym-add-place-link" onClick={() => { setForm('rename'); setName(active.name) }}><Icon name="pencil" />{t('Rename')}</button>}
      {!full && <button type="button" className="gym-add-place-link" onClick={() => { setForm('duplicate'); setName('') }}><Icon name="plus" />{t('Duplicate')}</button>}
      {isPersonalPlace(active) && !live && <button type="button" className="gym-delete-place" onClick={() => setDeleting(true)}><Icon name="trash" />{t('Delete place')}</button>}
    </div>
    {form && <form className="gym-create-place" onSubmit={e => { e.preventDefault(); submitForm() }}><label htmlFor="gym-profile-rename">{t(form === 'rename' ? 'New name' : 'Name of the copy')}</label>
      <div className="gym-create-row"><input id="gym-profile-rename" className="input" autoFocus maxLength={60} value={name} onChange={e => setName(e.target.value)} /><button className="btn gym-create-button" type="submit" disabled={!clean || taken}>{t('Save')}</button></div>
      {taken && <p className="gym-editor-error" role="alert">{t('You already have a place with that name.')}</p>}</form>}
    {deleting && isPersonalPlace(active) && <div className="place-confirm" role="alertdialog" aria-label={t('Delete place')}><b>{t('Delete {0}?', active.name)}</b><p>{t('Its equipment list is lost. The workouts you did there stay in your history with its name.')}</p>
      <div className="row"><button type="button" className="btn" onClick={() => setDeleting(false)}>{t('Cancel')}</button><button type="button" className="btn danger" onClick={() => { update(s => { deletePlace(s, active.id) }); setDeleting(false); setScope('always') }}>{t('Delete place')}</button></div></div>}
    <div className="gym-sheet-bottom"><button className="btn gym-done-button" onClick={close}>{t('Done')}</button></div>
  </div>
}

// "Only what this place has": on by default at the official centre (lib/gym-profiles.js gymFilterDefault), off elsewhere; the member's tap wins until the
// screen closes or they clear the filters. Following the default (not a stored boolean) means switching place in the selector re-applies the right start.
export function useGymFilter(S) {
  const [choice, setChoice] = useState(null)
  const on = choice ?? gymFilterDefault(S)
  return { on, toggle: () => setChoice(!on), reset: () => setChoice(null), show: () => setChoice(false) }
}
export function GymFilterChip({ gym, className = 'chip' }) {
  return <button className={className + (gym.on ? ' on' : '')} aria-pressed={gym.on} onClick={gym.toggle}>{t('Compatible with this place')}</button>
}
// Shown under a filtered list when the place's equipment left exercises out, so a search never looks like "it does not exist".
export function GymFilterHidden({ gym, count }) {
  if (!gym.on || !(count > 0)) return null
  return <button type="button" className="lib-more" onClick={gym.show}>{t('{0} more need equipment this place does not have — show them', count)}<Icon name="chevronDown" /></button>
}
/** One line under an exercise: how it stands in this place, and what is missing. */
export function GymCompatibility({ ex, context }) {
  const S = useStore(s => s.S)
  useStore(s => s.gymProfileRevision)
  const st = context || S, { state, items } = exerciseAtPlace(st, ex)
  return <span className={'small dim' + (state === 'ok' ? '' : ' place-compat s-' + state)}>{t(COMPAT_LABELS[state])}{items?.length > 0 && state !== 'unconfirmed' ? ': ' + items.map(i => t(itemLabel(st, i))).join(', ') : ''}</span>
}

export default function GymProfile({ editable = false, compact = false }) {
  const S = useStore(s => s.S)
  useStore(s => s.gymProfileRevision)
  const active = activeGymProfile(S), temp = S.active ? null : temporaryPlace(S)
  const openSheet = useUI(s => s.openSheet)
  const title = placeName(active) + (temp ? ' · ' + t(temp.scope === 'today' ? 'Only today' : 'Only the next workout') : '')
  const open = () => openSheet(close => <GymProfileSheet close={close} editable={editable} />, { kind: 'full' })
  return <div className={'gym-profile-row-wrap' + (compact ? ' gym-profile-row-wrap-compact' : '')}>
    <button className={'lrow tap gym-profile-row' + (compact ? ' gym-profile-row-compact' : '')} type="button" onClick={open} aria-label={`${t('Training place')}: ${title}`}>
      <span className="lrow-i soft gym-row-icon"><Icon name="mapPin" /></span>
      <span className="lrow-m"><span className="lrow-t">{t('Training place')}</span><span className="lrow-s">{title}</span></span>
      <Icon name="chevronRight" className="lrow-c" />
    </button>
    {editable && <button className="gym-row-info" type="button" aria-label={t('What is the training place?')} title={t('What is the training place?')} onClick={() => openSheet(close => <GymProfileHelp close={close} />)}><Icon name="info" /></button>}
  </div>
}
