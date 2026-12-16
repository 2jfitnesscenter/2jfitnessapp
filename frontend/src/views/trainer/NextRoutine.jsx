// Copyright (C) 2026 Juan Jose Perez Sanchez — 2J Fitness Center
// SPDX-License-Identifier: AGPL-3.0-or-later
// "Prepare the next routine": the draft of lib/next-routine.js, one line per exercise, corrected and approved by the trainer. Nothing is saved until the button below.
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useUI } from '../../store/useUI.js'
import { useStore } from '../../store/useStore.js'
import { t, nameFor, getLang } from '../../lib/i18n.js'
import { fmtDate, fmtNum } from '../../lib/format.js'
import { EXIDX } from '../../lib/exercises.js'
import { modeOf } from '../../lib/history.js'
import { trainerAiAvailable } from '../../lib/ai-available.js'
import { fetchNextRoutine, saveNextRoutine, askNextRoutineAi, nextRoutineAiStatus } from '../../lib/trainer-api.js'
import { buildDraft, editRow, addRow, aiRows, applyAi, toPayload, weightChoices, swapOptions, isBasic } from '../../lib/next-routine.js'
import Icon from '../../components/Icon.jsx'
import { Surface, Skeleton } from '../../components/v2.jsx'
import { Button, Segmented, Stepper, TextField, TextArea } from '../../components/ui.jsx'
import { alternativesSheet, exercisePicker, confirmSheet } from '../../sheets.jsx'
import Topbar from './Topbar.jsx'
import CycleWeeks, { DEFAULT_WEEKS } from '../../components/coach/CycleWeeks.jsx'
import '../../components/coach/coach-followup.css'
import { readQueue, queueUrl } from '../../lib/renew-queue.js'
import './next-routine.css'

const ICON = { raise: 'arrowUp', reset: 'reset', swap: 'shuffle', change: 'sparkles', keep: 'check' }
const REASON = {
  ready: 'Completes its repetitions with room to spare: it goes up.', margin: 'It had stopped, but it completes every repetition: it goes up.',
  reps_first: 'Ready, but the next weight is a big jump: two repetitions more first.',
  reset: 'Stuck, and it is a basic: it stays, with less weight and other repetitions.', reset_reps: 'Stuck, and it is a basic: it stays, with other repetitions.',
  variant: 'Stuck two routines in a row: a close variant.', stalled: 'Stuck: another exercise for the same muscle.',
  steady: 'It is going well: it stays the same.', few: 'Too few sessions to decide: it stays the same.', none: 'Not trained in this stage: it stays the same.',
  mode: 'Work by time: it stays the same.', no_option: 'Stuck, with no clear replacement: have a look at it.', restored: 'As it was.', added: 'Added by you.', chosen: 'Chosen by you.',
}
const SUMMARY = [['raise', 'Going up: {0}'], ['reset', 'Adjusted: {0}'], ['swap', 'Replaced: {0}'], ['keep', 'The same: {0}']]
const IDEAS = ['Shorter sessions', 'More variety', 'More legs', 'Easier on the shoulders', 'More strength']

const nameOf = (id, data) => (EXIDX[id] ? nameFor(EXIDX[id]) : data.customEx.find(x => x.id === id)?.n || t('Exercise'))
const load = (w, unit) => (w > 0 ? ` · ${fmtNum(w)} ${unit}` : '')
const schemeOf = cfg => (modeOf(cfg) === 'reps' ? `${cfg.sets || 3} × ${cfg.reps}` : t('{0} sets', cfg.sets || 1))

export function Line({ row, data, onOpen }) {
  const { from, cfg, fact } = row, swap = cfg.id !== from.id, unit = data.unit
  const before = schemeOf(from) + load(fact.load, unit), after = schemeOf(cfg) + load(row.w || (swap ? data.loads[cfg.id]?.w : fact.load), unit)
  return <button type="button" className={'nr-row ' + row.action + (row.removed ? ' removed' : '')} onClick={onOpen}>
    <Icon name={row.removed ? 'trash' : ICON[row.action]} />
    <span><span className="tt">{nameOf(cfg.id, data)}</span>{swap && <span className="old"> {t('instead of {0}', nameOf(from.id, data))}</span>}
      <span className="num">{before !== after && !swap ? <>{before} → <b>{after}</b></> : <b>{after}</b>}</span>
      <span className="why">{row.removed ? (row.ai ? row.ai + ' ' : '') + t('It leaves the routine.') : row.ai || t(REASON[row.reason])}{swap && !row.ai && !row.w && !data.loads[cfg.id] ? ' ' + t('New for this member: they choose the first weight.') : ''}</span></span>
    <Icon name="chevronRight" className="chev" />
  </button>
}

// The sheet keeps its own copy, so every touch is seen at once; the screen behind gets the same rows.
function EditSheet({ data, initial, rowKey, restrictions, onChange, close }) {
  const [rows, setRows] = useState(initial)
  const row = rows.find(r => r.key === rowKey), { cfg, from } = row
  const edit = patch => { const n = editRow(rows, rowKey, patch, data); setRows(n); onChange(n) }
  const used = new Set(rows.filter(r => r.key !== rowKey && !r.removed).map(r => r.cfg.id))
  const options = [...new Set([...(cfg.id !== from.id ? [cfg.id] : []), ...swapOptions(from.id, data, { used, restrictions, basic: isBasic(from.id, from), limit: 5 })])]
  const weights = weightChoices(data, row), current = row.w || data.loads[cfg.id]?.w
  const more = () => { close(); alternativesSheet(EXIDX[from.id], ex => edit({ swap: ex.id }), false, { ...data.gear, customEx: data.customEx, routines: data.routines, workouts: [], unit: data.unit }) }
  const counted = modeOf(cfg) === 'reps'
  return <div className="nr-edit">
    <h3 style={{ margin: 0 }}>{nameOf(cfg.id, data)}</h3>
    {row.fact.last && <p className="small dim" style={{ margin: 0 }}>{t('{0} sessions: from {1} to {2}.', row.fact.n, `${fmtNum(row.fact.first.w)} × ${row.fact.first.r}`, `${fmtNum(row.fact.last.w)} × ${row.fact.last.r}`)}</p>}
    {counted && <div className="two">
      <Stepper label={t('Sets')} value={cfg.sets || 3} decimal={false} onChange={v => edit({ sets: v })} />
      <Stepper label={t('Reps')} value={cfg.reps} decimal={false} onChange={v => edit({ reps: v })} />
    </div>}
    {counted && (weights.length > 0 ? <div><div className="nr-lab">{t('Starting weight')} ({data.unit})</div>
      <div className="nr-w">{weights.map(w => <button key={w} type="button" className={w === current ? 'on' : ''} aria-pressed={w === current} ref={w === current ? el => el?.scrollIntoView?.({ block: 'nearest', inline: 'center' }) : undefined} onClick={() => edit({ w })}>{fmtNum(w)}</button>)}</div></div>
      : EXIDX[cfg.id]?.eq !== 'body weight' && <Stepper label={t('Starting weight (optional)')} unit={data.unit} step={2.5} value={row.w || 0} onChange={w => edit({ w })} />)}
    {EXIDX[from.id] && <div><div className="nr-lab">{t('When it gets stuck')}</div>
      <Segmented value={isBasic(from.id, row.from)} options={[{ value: true, label: t('Basic: it stays') }, { value: false, label: t('Accessory: it changes') }]} onChange={basic => edit({ basic })} /></div>}
    {options.length > 0 && <div><div className="nr-lab">{t('Replace with')}</div>
      <div className="nr-opts">{options.map(id => <button key={id} type="button" className={'nr-opt' + (id === cfg.id ? ' on' : '')} aria-pressed={id === cfg.id} onClick={() => edit({ swap: id })}>{nameOf(id, data)}<span>{data.loads[id]?.w > 0 ? `${fmtNum(data.loads[id].w)} ${data.unit}` : ''}</span></button>)}</div></div>}
    {EXIDX[from.id] && <Button icon="magnifier" onClick={more}>{t('Another exercise')}</Button>}
    <div className="two">
      <Button icon="reset" onClick={() => edit({ restore: true, remove: false })}>{t('Leave it as it was')}</Button>
      <Button icon="trash" className="danger" onClick={() => { edit({ remove: !row.removed }); close() }}>{t(row.removed ? 'Put it back' : 'Remove')}</Button>
    </div>
    <Button variant="primary" onClick={close}>{t('Done')}</Button>
  </div>
}

const AI_ERROR = { cap: 'The daily AI limit has been reached.', off: 'The AI is not available right now.' }
const AI_POLL = 2500, AI_LIMIT = 120000
function AiBox({ memberId, routineId, rows, data, onApply }) {
  const toast = useUI(s => s.toast)
  const [text, setText] = useState(''), [busy, setBusy] = useState(false), [summary, setSummary] = useState('')
  const alive = useRef(true), latest = useRef(onApply)
  latest.current = onApply
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  const ask = async () => {
    setBusy(true); setSummary('')
    try {
      const { id } = await askNextRoutineAi({ id: memberId, routineId, request: text, lang: getLang(), rows: aiRows(rows, data) })
      for (const until = Date.now() + AI_LIMIT; alive.current && Date.now() < until;) {
        await new Promise(r => setTimeout(r, AI_POLL))
        const s = await nextRoutineAiStatus(memberId, routineId)
        if (!alive.current) return
        if (s.result && s.result.id === id) { latest.current(s.result.changes); setSummary(s.result.summary || t('It would not change anything.')); return }
        if (!s.job) break
      }
      if (alive.current) toast(t('The AI did not answer anything useful. Your draft is still here.'))
    } catch (e) { if (alive.current) toast(t(AI_ERROR[e.data?.code]) || e.message) } finally { if (alive.current) setBusy(false) }
  }
  return <Surface className="nr-ai">
    <h3><Icon name="sparkles" />{t('Improve it with Claude')}</h3>
    <p>{t('It receives the exercises and their results, never the name. You see every change and can undo it.')}</p>
    <TextArea rows={2} maxLength={300} aria-label={t('What do you want to change?')} placeholder={t('What do you want to change? For example: less time, more leg work…')} value={text} onChange={e => setText(e.target.value)} />
    <div className="nr-chips">{IDEAS.map(i => <button key={i} type="button" onClick={() => setText(x => (x ? x.trim().replace(/[.,]$/, '') + ', ' : '') + (x ? t(i).toLowerCase() : t(i)))}>{t(i)}</button>)}</div>
    <Button variant="tinted" icon="sparkles" disabled={busy} onClick={ask}>{t(busy ? 'Thinking… it can take a minute' : 'Ask for improvements')}</Button>
    {summary && <p role="status" style={{ margin: '10px 0 0', color: 'var(--label)' }}>{summary}</p>}
  </Surface>
}

/** The screen from data already loaded, so it renders the same in tests. */
export function NextBody({ member, data, rows, names, ai, onName, onOpen, onAdd }) {
  const live = rows.filter(r => !r.removed), count = a => live.filter(r => (r.action === 'change' ? 'reset' : r.action) === a).length
  return <>
    <p className="small dim" style={{ margin: '-10px 0 12px' }}>{member.name} · {data.from ? t('{0} sessions, from {1} to today', data.sessions, fmtDate(data.from)) : t('No sessions in this stage')}</p>
    <div className="nr-sum">{SUMMARY.map(([a, label]) => count(a) > 0 && <span key={a}><Icon name={ICON[a]} /><b>{t(label, count(a))}</b></span>)}</div>
    {ai}
    {data.routines.map(r => <section key={r.id} className="nr-r">
      <TextField aria-label={t('Routine name')} maxLength={60} value={names[r.id] ?? r.name} onChange={e => onName(r.id, e.target.value)} />
      <Surface className="nr-list">{rows.filter(x => x.routineId === r.id).map(x => <Line key={x.key} row={x} data={data} onOpen={() => onOpen(x)} />)}</Surface>
      <Button variant="plain" icon="plus" onClick={() => onAdd(r.id)}>{t('Add exercise')}</Button>
    </section>)}
  </>
}

export default function NextRoutine() {
  const { memberId } = useParams(), [params] = useSearchParams(), routineId = params.get('r') || undefined
  const nav = useNavigate(), toast = useUI(s => s.toast), openSheet = useUI(s => s.openSheet), config = useStore(s => s.config)
  const [d, setD] = useState(null), [rows, setRows] = useState([]), [names, setNames] = useState({})
  const [failed, setFailed] = useState(false), [busy, setBusy] = useState(false), [policy, setPolicy] = useState(null), [reason, setReason] = useState(''), [weeks, setWeeks] = useState(DEFAULT_WEEKS)
  const queue = readQueue(params)      // renewing several in a row: after this one comes the next
  const touched = rows.some(r => r.edited) || Object.keys(names).length > 0
  const leave = () => nav(queue ? '/center?tab=follow' : '/trainer/' + memberId, { replace: true })
  const next = () => nav(queueUrl(queue.rest, queue.total), { replace: true })
  const unsaved = go => (touched ? confirmSheet({ title: t('Leave without saving?'), message: t('The changes of this draft are lost. The current routine stays as it is.'), confirmText: t('Leave'), danger: true, onConfirm: go }) : go())
  const back = () => unsaved(leave)
  useEffect(() => {
    let on = true
    setD(null); setFailed(false); setRows([]); setNames({}); setPolicy(null); setReason('')
    fetchNextRoutine(memberId, routineId).then(x => { if (on) { setD(x); setRows(x.next.reason ? [] : buildDraft(x.next)) } }).catch(e => { if (on) { setFailed(true); toast(e.message) } })
    return () => { on = false }
  }, [memberId, routineId])
  const data = d?.next
  const save = async () => {
    const payload = toPayload(rows, data, names), empty = payload.routines.find(r => !r.ex.length || !r.name)
    if (empty) return toast(t('Every routine needs a name and at least one exercise.'))
    setBusy(true)
    try {
      await saveNextRoutine(memberId, { ...(routineId ? { routineId } : {}), ...payload, weeks, ...(policy && reason.trim() ? { reason: reason.trim() } : {}) }, d.sync)
      toast(t('New routine saved. The previous one is kept in its history.')); if (queue) next(); else leave()
    } catch (e) {
      if (e.data?.validation) setPolicy(e.message)
      // The plan moved on meanwhile (the member trained, another trainer saved): keep the draft on screen and take the new revision, so a second press is a conscious one.
      else if (e.status === 409) fetchNextRoutine(memberId, routineId).then(x => {
        const same = !x.next.reason && JSON.stringify(x.next.routines) === JSON.stringify(data.routines)
        if (same) { setD(x); toast(t('There was something new from this member. Check it and save again.')) }
        else { setD(x); setRows(x.next.reason ? [] : buildDraft(x.next)); toast(t('The routine had changed, so the draft has been made again.')) }
      }).catch(() => toast(e.message))
      else toast(e.message)
    } finally { setBusy(false) }
  }
  const open = row => openSheet(close => <EditSheet data={data} initial={rows} rowKey={row.key} restrictions={data.routines.find(r => r.id === row.routineId)?.meta?.restrictions || []} onChange={setRows} close={close} />)
  return <div id="trainer-app"><div className="nr">
    <Topbar title={t('Next routine')} onBack={back} />
    {queue && <div className="nr-queue"><span>{t('{0} of {1}', queue.position, queue.total)}</span>
      <Button size="sm" onClick={() => unsaved(next)} disabled={busy}>{t(queue.rest.length ? 'Skip this member' : 'Finish without saving')}</Button></div>}
    {failed ? <p className="small dim">{t('This member is not available to you.')}</p>
      : !d ? <Skeleton height={260} />
        : data.reason ? <Surface className="nr-warn"><p>{t(data.reason === 'prescribed' ? 'This program already sets its weights week by week, so it is not changed from here.' : 'This member has no routine yet. Create the first one and, when the stage ends, the next one is prepared here.')}</p></Surface>
          : <>
            <NextBody member={d.member} data={data} rows={rows} names={names} onName={(id, v) => setNames(n => ({ ...n, [id]: v }))} onOpen={open}
              onAdd={id => exercisePicker(ex => (ex.custom && !data.customEx.some(x => x.id === ex.id) ? toast(t('That exercise only exists in your account. Choose one from the library.')) : setRows(n => addRow(n, id, ex.id, data))))}
              ai={trainerAiAvailable(config) && <AiBox memberId={memberId} routineId={routineId} rows={rows} data={data} onApply={changes => setRows(r => applyAi(r, changes, data))} />} />
            <div className="nr-save">
              {policy && <Surface className="nr-warn"><p>{policy}</p><TextField maxLength={300} aria-label={t('Reason')} placeholder={t('Reason for saving it anyway')} value={reason} onChange={e => setReason(e.target.value)} /></Surface>}
              <CycleWeeks value={weeks} onChange={setWeeks} />
              <p>{t('It replaces the current routine. The old one is kept with its dates and results, and you can recover it.')}</p>
              <Button variant="primary" className="block" disabled={busy} onClick={save}>{t(queue?.rest.length ? 'Save and go to the next' : 'Save the new routine')}</Button>
            </div>
          </>}
  </div></div>
}
