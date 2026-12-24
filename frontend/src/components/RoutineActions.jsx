import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { t } from '../lib/i18n.js'
import { exCount } from '../lib/format.js'
import { glyphOf } from '../lib/glyphs.js'
import { routineSource } from '../lib/plan-cards.js'
import { archiveBlock, archiveRoutine, archivedRoutines, deleteRoutine, inCurrentPlan, isArchived, restoreRoutine } from '../lib/routine-archive.js'
import { confirmSheet } from '../sheets.jsx'
import Icon from './Icon.jsx'
import { Button } from './ui.jsx'

/* A member's own routines: archive (out of the lists, recoverable), recover and delete. */
const BUSY = 'This routine is the workout in progress. Finish or discard it first.'
const IN_PLAN = 'It is part of your current plan (your week, your active program or a planned day). Take it off the plan first to archive it.'
const HINT = 'Archiving hides it from the lists. Nothing is lost and you can recover it from “Archived routines”.'
const GONE = 'The routine and its exercises are deleted and cannot be recovered. Your finished workouts, records and stats are kept.'
const PLAN_TOO = 'It also leaves your week, your planned days and your programs.'
const STAFF = 'Your trainer prepared it: if you need it again, they will have to give it to you. If you only want to stop seeing it, archive it.'
export const TEXTS = [BUSY, IN_PLAN, HINT, GONE, PLAN_TOO, STAFF, 'Archive', 'Recover', 'Delete', 'Routine actions', 'Delete “{0}”?', 'Routine deleted', 'Archived routines',
  '“{0}” archived. Find it in “Archived routines”.', '“{0}” is back in your routines']

const S = () => useStore.getState().S
const toast = m => useUI.getState().toast(m)
const find = id => (S().routines || []).find(r => r.id === id)
// Runs the edit only if it is still allowed: a workout may have started on another screen or device since the menu was opened.
const change = fn => { let ok = false; useStore.getState().update(s => { ok = fn(s) !== false }); return ok }
const refuse = id => toast(t(S().active?.routineId === id ? BUSY : IN_PLAN))

function archive(r) {
  if (archiveBlock(S(), r.id)) return refuse(r.id)
  if (change(s => archiveRoutine(s, r.id))) toast(t('“{0}” archived. Find it in “Archived routines”.', r.name))
}
function recover(r) {
  change(s => restoreRoutine(s, r.id))
  toast(t('“{0}” is back in your routines', r.name))
}

export function deleteRoutineSheet(id, onDeleted) {
  const r = find(id), state = S()
  if (!r) return
  if (state.active?.routineId === id) return refuse(id)
  const used = inCurrentPlan(state, id) || (state.programs || []).some(p => (p.routineIds || []).includes(id))
  confirmSheet({
    title: t('Delete “{0}”?', r.name), confirmText: t('Delete'), danger: true,
    message: [GONE, used && PLAN_TOO, routineSource(r, state) === 'trainer' && STAFF].filter(Boolean).map(x => t(x)).join(' '),
    onConfirm: () => {
      if (S().active?.routineId === id) return refuse(id)
      if (!find(id) || change(s => deleteRoutine(s, id))) { toast(t('Routine deleted')); onDeleted?.() }
    },
  })
}

export function RoutineActionsView({ S, id, close }) {
  const r = (S.routines || []).find(x => x.id === id)
  if (!r) return null
  const away = isArchived(S, id), block = archiveBlock(S, id), busy = block === 'active'
  return <div className="col" style={{ gap: 4, padding: 8 }}>
    <div className="tt" style={{ padding: '4px 12px' }}>{r.name}</div>
    {away
      ? <button className="btn plain" onClick={() => { close(); recover(r) }}><Icon name="reset" />{t('Recover')}</button>
      : <button className="btn plain" disabled={!!block} onClick={() => { close(); archive(r) }}><Icon name="archive" />{t('Archive')}</button>}
    {!away && <div className="muted small" style={{ padding: '4px 12px 8px', lineHeight: 1.45 }}>{t(busy ? BUSY : block ? IN_PLAN : HINT)}</div>}
    <button className="btn danger" disabled={busy} onClick={() => { close(); deleteRoutineSheet(id) }}><Icon name="trash" />{t('Delete')}</button>
  </div>
}
function RoutineActionsSheet(props) {
  return <RoutineActionsView {...props} S={useStore(s => s.S)} />
}
export const routineActionsSheet = id => useUI.getState().openSheet(close => <RoutineActionsSheet id={id} close={close} />)

export const RoutineMenuButton = ({ r }) => <button className="iconbtn" aria-label={t('Routine actions') + ': ' + r.name} aria-haspopup="dialog" onClick={() => routineActionsSheet(r.id)}><Icon name="moreH" /></button>

/** The archived routines with their way back; nothing when there are none. */
export function ArchivedRoutines({ title = true }) {
  const list = archivedRoutines(useStore(s => s.S))
  if (!list.length) return null
  return <>
    {title && <h4 className="sec">{t('Archived routines')}</h4>}
    <div className="list">{list.map(r => <div key={r.id} className="item">
      <span className="lrow-i"><Icon name={glyphOf(r.emoji)} /></span>
      <div className="grow"><span className="tt">{r.name}</span><span className="ss">{exCount(r.ex.length)}</span></div>
      <Button size="sm" aria-label={t('Recover') + ': ' + r.name} onClick={() => recover(r)}>{t('Recover')}</Button>
      <RoutineMenuButton r={r} />
    </div>)}</div>
  </>
}
function ArchivedSheet({ close }) {
  const n = archivedRoutines(useStore(s => s.S)).length
  return <>
    <h3>{t('Archived routines')}</h3>
    {n ? <ArchivedRoutines title={false} /> : <Button onClick={close}>{t('Close')}</Button>}
  </>
}
/** The row that opens them from the start screen. */
export function ArchivedRoutinesLink() {
  const n = archivedRoutines(useStore(s => s.S)).length
  if (!n) return null
  return <Button variant="ghost" className="dim" icon="archive" onClick={() => useUI.getState().openSheet(close => <ArchivedSheet close={close} />)}>{t('Archived routines') + ' (' + n + ')'}</Button>
}
