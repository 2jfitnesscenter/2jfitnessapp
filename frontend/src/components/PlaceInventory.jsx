// Copyright (C) 2026 Juan Jose Perez Sanchez — 2J Fitness Center
// SPDX-License-Identifier: AGPL-3.0-or-later
// What a training place has: the same editor for a member's own place (saved on every tap) and for the centre (the admin's draft, saved with a button), and the
// read-only list members see of the centre. Holds no data: `value` is { availableEquipment, inventory }, every change goes out whole through `onChange`.
import { useState } from 'react'
import { t, nameFor } from '../lib/i18n.js'
import { exOr } from '../lib/exercises.js'
import { exercisePicker } from '../sheets.jsx'
import { ITEMS, ITEM_BY_ID, SECTIONS, STATUSES, STATUS_LABELS, RESISTANCES, RESISTANCE_LABELS, isOwnItem } from '../lib/gym-inventory.js'
import { EQUIPMENT } from '../lib/protocol/movements.js'
import { BARBELL_TYPES, KG_PLATES } from './BarbellPlates.jsx'
import Icon from './Icon.jsx'
import { NumberField } from './ui.jsx'

const ICONS = { bodyweight: 'figureStrength', dumbbell: 'dumbbell', barbell: 'barbell', machine: 'machine', selectorized: 'machine', kettlebell: 'kettlebell', plates: 'plate', pullup_bar: 'pullup', bike: 'bike', rower: 'figureRun', treadmill: 'figureRun' }
const iconOf = (id, section) => ICONS[id] || (section === 'machine' ? 'machine' : section === 'cardio' ? 'figureRun' : 'checkCircle')
const LB_PLATES = [45, 35, 25, 10, 5, 2.5]
const WITH_LIST = new Set(['dumbbell', 'kettlebell', 'ez_bar'])      // a closed set of weights rather than a range
const num = n => String(Math.round(n * 100) / 100).replace('.', ',')
const empty = o => !o || !Object.keys(o).length
const patch = (o, k, v) => { const c = { ...o }; if (v == null || v === '' || (Array.isArray(v) && !v.length) || (typeof v === 'object' && !Array.isArray(v) && empty(v))) delete c[k]; else c[k] = v; return c }

/** "5 – 80 kg, every 5" / "5, 10, 15 kg": the loads of an item in one line, or ''. */
export function loadsText(i, unit) {
  if (i?.loads?.length) return (i.loads.length > 6 ? i.loads.slice(0, 3).map(num).join(', ') + ' … ' + num(i.loads.at(-1)) : i.loads.map(num).join(', ')) + ' ' + unit
  if (i?.max != null || i?.min != null) return `${num(i.min ?? 0)} – ${i.max != null ? num(i.max) : '…'} ${unit}` + (i.step ? ' · ' + t('every {0}', num(i.step)) : '')
  return i?.step ? t('every {0}', num(i.step)) + ' ' + unit : ''
}
const nameOf = (id, i) => (isOwnItem(id) ? i?.name : t(ITEM_BY_ID[id]?.label || id))

/** What is stored never has a machine without a name: while it is being typed, the empty field stays only on screen. */
export const named = value => {
  const items = value.inventory?.items
  if (!items || !Object.entries(items).some(([id, i]) => isOwnItem(id) && !i.name?.trim())) return value
  return { ...value, inventory: { ...value.inventory, items: Object.fromEntries(Object.entries(items).map(([id, i]) => [id, isOwnItem(id) && !i.name?.trim() ? { ...i, name: t('My machine') } : i])) } }
}

function WeightList({ value = [], unit, onChange }) {
  const [text, setText] = useState(''), [range, setRange] = useState({ from: null, to: null, step: null })
  const add = list => onChange([...new Set([...value, ...list])].filter(n => n > 0 && n <= 1000).sort((a, b) => a - b).slice(0, 80))
  const addText = () => { add(text.split(/[;\s]+|,(?=\s)/).map(x => Number(x.replace(',', '.'))).filter(Number.isFinite)); setText('') }
  const fill = () => { const { from, to, step } = range, out = []; if (!(step > 0) || !(to >= from)) return; for (let w = from; w <= to + 1e-9 && out.length < 80; w = Math.round((w + step) * 100) / 100) out.push(w); add(out); setRange({ from: null, to: null, step: null }) }
  return <div className="pi-field">
    <span className="pi-label">{t('Weights there are')} ({unit})</span>
    {value.length > 0 && <div className="pi-loads">{value.map(w => <button type="button" key={w} className="pi-load" aria-label={t('Remove {0}', num(w) + ' ' + unit)} onClick={() => onChange(value.filter(x => x !== w))}>{num(w)}<Icon name="xmark" /></button>)}</div>}
    <div className="pi-inline">
      <input className="input" inputMode="decimal" aria-label={t('Add weights')} placeholder={t('For example: 5 10 12,5')} value={text} onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addText() } }} />
      <button type="button" className="btn pi-btn" disabled={!/\d/.test(text)} onClick={addText}>{t('Add')}</button>
    </div>
    <div className="pi-inline pi-range">
      {[['from', 'From'], ['to', 'To'], ['step', 'Every']].map(([k, label]) => <label key={k}><span>{t(label)}</span><NumberField className="input" nullable value={range[k]} onChange={v => setRange(r => ({ ...r, [k]: v }))} /></label>)}
      <button type="button" className="btn pi-btn" disabled={!(range.step > 0) || range.from == null || !(range.to >= range.from)} onClick={fill}>{t('Fill')}</button>
    </div>
  </div>
}

function ItemDetail({ id, item, unit, set, remove }) {
  const base = ITEM_BY_ID[id] || ITEM_BY_ID[item.as], machine = base?.section === 'machine' || isOwnItem(id), list = WITH_LIST.has(id), badRange = item.min != null && item.max != null && item.min > item.max
  return <div className="pi-detail">
    {isOwnItem(id) && <label className="pi-field"><span className="pi-label">{t('Name')}</span><input className="input" maxLength={60} value={item.name} onChange={e => set({ ...item, name: e.target.value })} /></label>}
    <div className="pi-field"><span className="pi-label">{t('Status')}</span><div className="pi-chips" role="group" aria-label={t('Status')}>{STATUSES.map(s => <button type="button" key={s} className={'chip nocap' + ((item.status || 'ok') === s ? ' on' : '')} aria-pressed={(item.status || 'ok') === s} onClick={() => set(patch(item, 'status', s === 'ok' ? null : s))}>{t(STATUS_LABELS[s])}</button>)}</div></div>
    {base?.section !== 'accessory' && <div className="pi-inline pi-range">
      <label><span>{t('How many')}</span><NumberField className="input" decimal={false} nullable value={item.q ?? null} onChange={v => set(patch(item, 'q', v || null))} /></label>
      {machine && <>
        <label><span>{t('Minimum')} ({unit})</span><NumberField className="input" nullable value={item.min ?? null} onChange={v => set(patch(item, 'min', v))} /></label>
        <label><span>{t('Maximum')} ({unit})</span><NumberField className="input" nullable value={item.max ?? null} onChange={v => set(patch(item, 'max', v || null))} /></label>
        <label><span>{t('Step')} ({unit})</span><NumberField className="input" nullable value={item.step ?? null} onChange={v => set(patch(item, 'step', v || null))} /></label>
      </>}
    </div>}
    {badRange && <p className="gym-editor-error" role="alert">{t('The minimum is above the maximum: it will be ignored.')}</p>}
    {list && <WeightList value={item.loads} unit={unit} onChange={v => set(patch(item, 'loads', v))} />}
    {machine && <div className="pi-field"><span className="pi-label">{t('Type of resistance')}</span><div className="pi-chips">{RESISTANCES.map(r => <button type="button" key={r} className={'chip nocap' + (item.res === r ? ' on' : '')} aria-pressed={item.res === r} onClick={() => set(patch(item, 'res', item.res === r ? null : r))}>{t(RESISTANCE_LABELS[r])}</button>)}</div></div>}
    {machine && <ExerciseList title={t('Exercises done on it')} hint={t('Optional: the app already recognises the usual ones.')} ids={item.ex} onChange={v => set(patch(item, 'ex', v))} />}
    <button type="button" className="gym-delete-place" onClick={remove}><Icon name="trash" />{t('This place does not have it')}</button>
  </div>
}

function ExerciseList({ title, hint, ids = [], onChange }) {
  return <div className="pi-field"><span className="pi-label">{title}</span>{hint && <span className="pi-hint">{hint}</span>}
    <div className="pi-loads">{ids.map(id => <button type="button" key={id} className="pi-load" aria-label={t('Remove {0}', nameFor(exOr(id)))} onClick={() => onChange(ids.filter(x => x !== id))}>{nameFor(exOr(id))}<Icon name="xmark" /></button>)}
      <button type="button" className="pi-load pi-add" onClick={() => exercisePicker(ex => onChange([...new Set([...ids, ex.id])]))}><Icon name="plus" />{t('Add exercise')}</button></div>
  </div>
}

function BarsAndPlates({ inv, unit, onChange }) {
  const bars = inv?.bars || {}, plates = inv?.plates || null, weights = [...new Set([...(unit === 'lb' ? LB_PLATES : KG_PLATES.map(p => p.w)), ...Object.keys(plates || {}).map(Number)])].sort((a, b) => b - a)
  const setPlate = (w, q) => { const next = { ...plates, [w]: Math.max(0, Math.min(99, q)) }; onChange(patch(inv, 'plates', next)) }
  return <details className="pi-more"><summary><Icon name="barbell" /><span><b>{t('Bars and plates')}</b><small>{plates ? t('{0} plates counted', Object.values(plates).reduce((a, b) => a + b, 0)) : t('Not filled in: the general plates are used')}</small></span><Icon name="chevronDown" className="chev" /></summary>
    <div className="pi-field"><span className="pi-label">{t('Bars')}</span><span className="pi-hint">{t('Mark the ones there are and correct their weight if it is different.')}</span>
      {BARBELL_TYPES.filter(b => b.id !== 'none').map(b => {
        const on = bars[b.id] != null
        return <div className="pi-bar" key={b.id}><button type="button" className={'gym-equipment-chip' + (on ? ' on' : '')} aria-pressed={on} onClick={() => onChange(patch(inv, 'bars', patch(bars, b.id, on ? null : unit === 'lb' ? Math.round(b.kg * 2.20462) : b.kg)))}><Icon name="barbell" /><span>{t(b.label).replace(/\s*\([^)]*\)\s*$/, '')}</span>{on && <Icon name="check" className="gym-equipment-check" />}</button>
          {on && <label><NumberField className="input" aria-label={t('Weight of the bar')} value={bars[b.id]} onChange={v => onChange(patch(inv, 'bars', { ...bars, [b.id]: v }))} /><span>{unit}</span></label>}</div>
      })}</div>
    <div className="pi-field"><span className="pi-label">{t('Plates')}</span><span className="pi-hint">{t('How many there are of each, counting both sides. Only pairs can be loaded.')}</span>
      <div className="pi-plates">{weights.map(w => <div className="pi-plate" key={w}><b>{num(w)} {unit}</b>
        <span className="pi-step"><button type="button" aria-label={t('One pair less of {0}', num(w))} disabled={!(plates?.[w] > 0)} onClick={() => setPlate(w, (plates?.[w] || 0) - 2)}><Icon name="minus" /></button><output>{plates?.[w] || 0}</output><button type="button" aria-label={t('One pair more of {0}', num(w))} onClick={() => setPlate(w, (plates?.[w] || 0) + 2)}><Icon name="plus" /></button></span></div>)}</div>
      {plates && <button type="button" className="gym-add-place-link" onClick={() => onChange(patch(inv, 'plates', null))}><Icon name="reset" />{t('Stop counting plates')}</button>}</div>
  </details>
}

export function PlaceEditor({ value, unit, onChange, status = null }) {
  const { availableEquipment: cats } = value, inv = value.inventory || {}, items = inv.items || {}
  const [query, setQuery] = useState(''), [section, setSection] = useState('all'), [open, setOpen] = useState(null)
  const all = [...ITEMS, ...Object.keys(items).filter(isOwnItem).map(id => ({ id, label: items[id].name, section: ITEM_BY_ID[items[id].as]?.section || 'machine', cats: ITEM_BY_ID[items[id].as]?.cats || [], own: true }))]
  const isOn = it => (it.category ? cats.includes(it.id) : !!items[it.id])
  const emit = (nextCats, nextInv) => onChange({ availableEquipment: EQUIPMENT.map(e => e.id).filter(id => nextCats.includes(id)), inventory: empty(nextInv) ? null : nextInv })
  const setInv = next => emit(cats, next)
  const setItem = (id, item) => setInv(patch(inv, 'items', { ...items, [id]: item }))
  // Turning a specific item on says its category is there too (leg press → machines), so a list by category and an older version of the app agree with it.
  const turn = it => {
    if (isOn(it)) { const { [it.id]: _gone, ...rest } = items; emit(it.category ? cats.filter(c => c !== it.id) : cats, patch(inv, 'items', rest)); if (open === it.id) setOpen(null) }
    else if (it.category) emit([...cats, it.id], inv)
    else emit(it.cats.some(c => cats.includes(c)) || !it.cats.length ? cats : [...cats, it.cats[0]], patch(inv, 'items', { ...items, [it.id]: {} }))
  }
  const q = query.trim().toLocaleLowerCase(), hits = all.filter(it => (section === 'all' || it.section === section) && (!q || (it.own ? it.label || '' : t(it.label)).toLocaleLowerCase().includes(q)))
  const count = all.filter(isOn).length, known = inv.known || []
  const addOwn = () => { const id = 'x-' + crypto.randomUUID().slice(0, 12); setItem(id, { name: t('My machine') }); setOpen(id); setSection('machine'); setQuery('') }
  return <div className="place-editor">
    <div className="gym-equipment-tools">
      <input className="input" type="search" aria-label={t('Search equipment')} placeholder={t('Search equipment')} value={query} onChange={e => setQuery(e.target.value)} />
      <span className="gym-equipment-count">{t('{0} selected', count)}</span>
    </div>
    <div className="chips pi-sections" role="group" aria-label={t('Type of equipment')}>{[{ id: 'all', label: 'All' }, ...SECTIONS].map(s => <button type="button" key={s.id} className={'chip nocap' + (section === s.id ? ' on' : '')} aria-pressed={section === s.id} onClick={() => setSection(s.id)}>{t(s.label)}</button>)}</div>
    {status}
    {SECTIONS.map(s => {
      const list = hits.filter(it => it.section === s.id)
      if (!list.length) return null
      return <section className="gym-official-group" key={s.id}><h3>{t(s.label)}</h3><div className="gym-equipment-grid">
        {list.map(it => {
          const on = isOn(it), item = items[it.id], st = item?.status, note = st ? t(STATUS_LABELS[st]) : loadsText(item, unit), expanded = open === it.id
          return <div key={it.id} className={'pi-item' + (expanded ? ' open' : '')}>
            <div className="pi-row"><button className={'gym-equipment-chip' + (on ? ' on' : '') + (st ? ' is-' + st : '')} type="button" aria-pressed={on} onClick={() => turn(it)}><Icon name={iconOf(it.id, it.section)} /><span>{it.own ? it.label : t(it.label)}{on && note && <small>{note}</small>}</span>{on && <Icon name="check" className="gym-equipment-check" />}</button>
              {on && <button type="button" className="pi-edit" aria-expanded={expanded} aria-label={t('Details of {0}', it.own ? it.label : t(it.label))} onClick={() => setOpen(expanded ? null : it.id)}><Icon name={expanded ? 'chevronUp' : 'gear'} /></button>}</div>
            {expanded && on && <ItemDetail id={it.id} item={item || {}} unit={unit} set={x => setItem(it.id, x)} remove={() => turn(it)} />}
          </div>
        })}
      </div>
      {s.id === 'machine' && !q && <button type="button" className="gym-add-place-link" onClick={addOwn}><Icon name="plus" />{t('Add another machine')}</button>}
      {!q && <label className="pi-known"><input type="checkbox" checked={known.includes(s.id)} onChange={e => setInv(patch(inv, 'known', e.target.checked ? [...known, s.id] : known.filter(x => x !== s.id)))} /><span><b>{t('This list is complete')}</b><small>{t('What is not marked here will count as not available. Otherwise it stays “not confirmed”.')}</small></span></label>}
      {s.id === 'free' && !q && <BarsAndPlates inv={inv} unit={unit} onChange={setInv} />}
      </section>
    })}
    {hits.length === 0 && <p className="gym-equipment-empty">{t('No matching equipment')}</p>}
    {section === 'all' && !q && <details className="pi-more"><summary><Icon name="gear" /><span><b>{t('Exercises and steps')}</b><small>{t('Exceptions for this place')}</small></span><Icon name="chevronDown" className="chev" /></summary>
      <ExerciseList title={t('Always possible here')} ids={inv.include} onChange={v => setInv(patch({ ...inv, exclude: (inv.exclude || []).filter(x => !v.includes(x)) }, 'include', v))} />
      <ExerciseList title={t('Never here')} ids={inv.exclude} onChange={v => setInv(patch({ ...inv, include: (inv.include || []).filter(x => !v.includes(x)) }, 'exclude', v))} />
      <div className="pi-field"><span className="pi-label">{t('Smallest step ({0})', unit)}</span><div className="pi-inline pi-range">{[['barbell', 'Barbell'], ['dumbbell', 'Dumbbells'], ['machineOther', 'Machines']].map(([k, label]) => <label key={k}><span>{t(label)}</span><NumberField className="input" nullable value={inv.inc?.[k] ?? null} onChange={v => setInv(patch(inv, 'inc', patch(inv.inc, k, v || null)))} /></label>)}</div></div>
    </details>}
  </div>
}

/** Read-only: what the centre has, what is out of service, and its loads. */
export function PlaceContents({ inventory, unit }) {
  const rows = Object.entries(inventory?.items || {})
  if (!rows.length) return null
  return <div className="sect-b place-contents">{rows.map(([id, i]) => <div className="lrow" key={id}><span className="lrow-i soft"><Icon name={iconOf(id, ITEM_BY_ID[id]?.section || 'machine')} /></span>
    <span className="lrow-m"><span className="lrow-t">{nameOf(id, i)}{i.q > 1 ? ' × ' + i.q : ''}</span>{loadsText(i, unit) && <span className="lrow-s">{loadsText(i, unit)}</span>}</span>
    <span className={'place-state s-' + (i.status || 'ok')}>{t(STATUS_LABELS[i.status || 'ok'])}</span></div>)}</div>
}
