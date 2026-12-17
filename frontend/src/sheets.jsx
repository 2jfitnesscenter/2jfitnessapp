import { workoutInactive, inactivityFinishMetadata, workoutActivityKey } from './lib/workout-activity.js'
import { replaceWorkoutEntries, setWorkoutExcluded, reconcileExerciseWeightCache } from './lib/workout-edit.js'
import { trackedWeightFor } from './lib/history.js'
import { exResolverOf, mergedAwayIds } from './lib/exercise-merge.js'
import { exerciseMergeSheet } from './components/ExerciseMerge.jsx'
import { repeatableRoutineId } from './lib/repeat-workout.js'
import { useEffect, useMemo, useRef, useState } from 'react'
import { uxOn, allowedByAdmin } from './lib/features.js'
import { useStore } from './store/useStore.js'
import { shouldShowWorkoutGuide } from './lib/workout-prefs.js'
import { openWorkoutGuide } from './components/WorkoutGuide.jsx'
import { useUI } from './store/useUI.js'
import { EXDB, EXIDX, isCardio, allExercises, equipmentOf, exOr } from './lib/exercises.js'
import { fmtDate, fmtNum, fmtVol, fmtDur, durPart, todayISO, uid, exCount, routineCount, DAYN, MONTHS_LONG, ACCENTS, ageFrom } from './lib/format.js'
import { lastEntryFor, recentEntriesFor, bestWeightFor, effectiveRoutineId, activeWeek, workoutVolume, setsDone, setsDoneActive, lastBW, hasRecentWeighIn, supersetUnits, unitOf, setLabel, defaultConfig, cleanupSg, modeOf, effortOf, insertWorkoutSorted, EFFORT, stepEffort, feelFor, effortColor, EFFORT_COLOR_VAR } from './lib/history.js'
import { beep, vibrate } from './lib/sound.js'
import { EFFORT_QUICK } from './lib/training-v3.js'
import { cap, t, setsLabel, instrFor, nameFor, dateLocale } from './lib/i18n.js'
import { nav } from './lib/nav.js'
import { starterRoutines, buildPlan, GOALS } from './lib/starter.js'
import Media, { Thumb } from './components/Media.jsx'
import BarbellPlates, { plateBreakdown, plateBreakdownMinChange, groupPlates, BARBELL_TYPES, DEFAULT_AVAILABLE_KG, KG_PLATES } from './components/BarbellPlates.jsx'
import Stepper from './components/Stepper.jsx'
import Icon from './components/Icon.jsx'
import { Button, Slider, Switch, Segmented, SelectRow, TextArea, TextField, Avatar, Row, ChipSelect, Check, NumberField } from './components/ui.jsx'
import { glyphOf, GLYPH_GROUPS, DEFAULT_GLYPH } from './lib/glyphs.js'
import PostWorkoutSummary from './components/PostWorkoutSummary.jsx'
import { loadOfWorkouts, MUSCLE_GROUPS, musclePhotoUrl, musclesOf, muscleOptsOf, isInMuscleGroup, GROUP_TO_BODYPART } from './lib/muscles.js'
import { evaluateBadges, evaluateBadgesIn } from './lib/badges.js'
import BadgeCelebrationModal from './components/BadgeCelebrationModal.jsx'
import { postWorkoutEvents, heroEvent } from './lib/mi2j.js'
import { intelligenceRecommendations } from './lib/intelligence.js'
import InternalShareActions from './components/InternalShareActions.jsx'
import { markPending, markSeen, pendingCelebration } from './lib/celebrations.js'
import { EventsSummary, RankHero, EventDetail } from './components/Mi2JEvents.jsx'
import FitnessSummary from './components/FitnessSummary.jsx'
import { fitnessOf, attachFitness, maxHrFor } from './lib/fitness.js'
import { finishHeartRate } from './lib/ble-hr.js'
import { parseImport, mergeImport, workoutFingerprint } from './lib/import-csv.js'
import { buildImportPlan, applyImportResolutions, localCandidates } from './lib/import-match.js'
import { api } from './lib/api.js'
import { parsePlan, mergePlan, printPlan } from './lib/plan-share.js'
import { estimate1RM, best1RM, is1RMRecord, REP_CAP, oneRMTests, bestTestedOneRM } from './lib/onerm.js'
import { ZONES, suggestedWeightForZone } from './lib/training-zones.js'
import { busyAlternatives, busyLabel, getReplacementGroups, QUICK_FILTERS, matchesQuickFilter } from './lib/alternatives.js'
import { gymExerciseList, placeNow, skippedHere } from './lib/gym-profiles.js'
import { barLoads, stepInList } from './lib/gym-inventory.js'
import { atOfficialGym, gymProfilesOf, pinSessionPlace } from './lib/gym-profile-model.js'
import { placeOfWorkout, subOfEntry } from './lib/place-history.js'
import { markSubs } from './lib/routine-adapt.js'
import { placeGate } from './components/PlaceAdapt.jsx'
import GymProfile, { GymCompatibility, GymFilterChip, GymFilterHidden, useGymFilter } from './components/GymProfile.jsx'
import { EX_DRAG_TYPE } from './components/constructor/drag.js'
import { searchExercises, prioritize, scopeList, facets, movementLabel, equipmentLabel, variantLabel, isRecommended, isDeprecated, familiesOf,
  preferredOf, variantsFor, favSetOf, toggleFav } from './lib/library/index.js'
import { runningView, premiumState } from './lib/premium.js'
import { premiumEntries } from './lib/premium-session.js'
import { premiumProgramName, premiumScheduleText } from './lib/premium-text.js'
import { originOf } from './lib/premium-model.js'
import { buildRoutineEntries, policyFor, defaultIncrement, POLICIES_FOR, POLICY_NAME, POLICY_DESC, TRIPLE_EXTRA_SETS } from './lib/progression.js'
import { guidedBlocksOf, buildSteps, summarize } from './lib/guided.js'
import { completeGuidedProgramSession } from './lib/guided-programs.js'
import { routineSnapshot } from './lib/train2j.js'
import GuidedSummary from './components/GuidedSummary.jsx'
import { MOBILE } from './lib/mobile.js'
import { buildShareCardData } from './lib/share-card.js'
import WorkoutShareCard from './components/WorkoutShareCard.jsx'
import { capturePng, downloadPng, sharePng } from './lib/share-image.js'
import { MEASUREMENTS, MEASUREMENT, lastMeasurement } from './lib/measurements.js'
import BioimpedanceFields from './components/BioimpedanceFields.jsx'
import { resizeImageFile, uploadImage, mediaUrl, scanRoutine, scanMachine, fetchMachineAlias, saveMachineAlias } from './lib/media.js'
import { matchScannedRoutine, applyPendingChoice } from './lib/routine-scan.js'
import { matchScannedMachine } from './lib/machine-scan.js'
import { scanAvailable } from './lib/ai-available.js'
import { fetchBunkerPin, resetBunkerPin } from './lib/bunker-api.js'
import ScanUpload from './components/ScanUpload.jsx'
import PendingExerciseChoices from './components/PendingExerciseChoices.jsx'
import { fetchFriendCode, resetFriendCode, sendFriendRequest } from './lib/friends-api.js'
import { startThread } from './lib/chat-api.js'
import { sendWorkoutToStrava } from './lib/strava-api.js'
import { exportWorkout as exportWorkoutToHealth } from './lib/health-bridge.js'
import { scheduleEnergy, runEnergyReconcile, GRACE_MS } from './lib/energy-reconcile.js'
import { fetchRoutineVersions, fetchProgramVersions, restoreRoutine } from './lib/trainer-api.js'
import { previewExpressSession, shortenExpressWarmups, weekReorderSuggestion, applyWeekReorder, movedFromForDate, clearRescheduleAtDate, sessionHistoryMetadata } from './lib/session-adaptation.js'
import { dayNoteOf, setDayNote, DAY_NOTE_MAX } from './lib/day-plan.js'

const S = () => useStore.getState().S
const update = (...a) => useStore.getState().update(...a)
const ui = () => useUI.getState()
const toast = m => ui().toast(m)
const snd = () => S().sound

/* ============================ custom confirm dialog ============================ */
function ConfirmDialog({ title, message, confirmText, cancelText, danger, onConfirm, close }) {
  return <div style={{ textAlign: 'center', padding: '4px 0' }}>
    {title && <h3 style={{ marginBottom: 8 }}>{title}</h3>}
    <div className="muted" style={{ marginBottom: 18, lineHeight: 1.5 }}>{message}</div>
    <button className={'btn ' + (danger ? 'danger' : 'primary')} onClick={() => { close(); onConfirm && onConfirm() }}>{confirmText || t('Confirm')}</button>
    <div style={{ height: 8 }} />
    <Button variant="ghost" className="dim" onClick={close}>{cancelText || t('Cancel')}</Button>
  </div>
}
// Themed replacement for window.confirm — callback-based (no blocking).
export function confirmSheet(opts) {
  ui().openSheet(close => <ConfirmDialog {...opts} close={close} />, { kind: 'center' })
}

/* ============================ starter plan ============================ */
// A quick, non-AI alternative to the Coach intake: same Push/Pull/Legs exercise selection as
// starterRoutines(), but the rep range/set count (from goal) and which weekdays it lands on
// (from day count) come from what was actually asked for instead of one fixed 3-day default.
const GOAL_LABEL = { hypertrophy: 'Build muscle', toning: 'Tone up', fatloss: 'Lose fat', power: 'Power', plyometrics: 'Plyometrics', longevity: 'Health & longevity' }
// Common, evenly-spread weekday patterns per day count — simpler and less fiddly than asking
// someone to hand-pick exact weekdays for a plan they can already reschedule day by day later.
const DAY_SPREAD = { 2: [1, 4], 3: [1, 3, 5], 4: [1, 2, 4, 5], 5: [1, 2, 3, 4, 5], 6: [1, 2, 3, 4, 5, 6] }

// Same options CoachIntake's own session-length step offers — a quick plan and an AI Coach plan
// should size a session the same way.
const SESSION_MIN = [30, 45, 60, 75, 90]

function StarterPlanIntake({ close }) {
  const [goal, setGoal] = useState('longevity')
  const [days, setDays] = useState(3)
  const [sessionMin, setSessionMin] = useState(60)
  const apply = () => {
    update(st => {
      const { routines, week } = buildPlan(goal, DAY_SPREAD[days], st.priorityMuscles, st.secondaryMuscles, sessionMin)
      st.routines.push(...routines)
      // The whole point of the quick generator is to set up the week for you — wrap the result
      // into a program (routines + their own schedule) and make it active, same as a hand-built
      // one. Non-destructive like before: this adds a new program each time rather than
      // replacing whatever's already there, and simply switches which one is active.
      st.programs = st.programs || []
      st.programs.push({
        id: uid(), name: t('Quick plan ({0})', t(GOAL_LABEL[goal])), emoji: 'sparkles',
        routineIds: routines.map(r => r.id), week, activatedAt: Date.now()
      })
      st.activeProgramId = st.programs[st.programs.length - 1].id
    })
    close()
    toast(t('Plan loaded — {0} days a week', days))
  }
  return <>
    <h3>{t('Set up your plan')}</h3>
    <div className="muted small" style={{ marginBottom: 10 }}>{t('What are you training for?')}</div>
    <div className="sect-b">
      {GOALS.map(g => <button key={g} className="lrow tap" onClick={() => setGoal(g)}>
        <span className="lrow-m"><span className="lrow-t">{t(GOAL_LABEL[g])}</span></span>
        {goal === g && <Icon name="check" className="lrow-k" />}
      </button>)}
    </div>
    <div className="muted small" style={{ margin: '14px 0 8px' }}>{t('How many days a week?')}</div>
    <Segmented options={[2, 3, 4, 5, 6].map(n => ({ value: n, label: String(n) }))} value={days} onChange={setDays} />
    <div className="muted small" style={{ margin: '14px 0 8px' }}>{t('How long is a session?')}</div>
    <Segmented options={SESSION_MIN.map(n => ({ value: n, label: n + ' ' + t('min') }))} value={sessionMin} onChange={setSessionMin} />
    <div style={{ height: 14 }} />
    <Button variant="primary" icon="sparkles" onClick={apply}>{t('Build my plan')}</Button>
  </>
}
export function loadStarterPlan() {
  ui().openSheet(close => <StarterPlanIntake close={close} />)
}

/* ============================ weight picker (shared: body weight + goal) ============================ */
// Fixed range, not a moving window — a window that resizes itself mid-drag (the previous
// attempt) makes the thumb's position unpredictable: every time it grows, everything already
// placed on it shifts toward one side. A static range never has that problem, at the cost of
// coarser precision per pixel — the +/- buttons cover exact values.
// The ceiling follows the profile's unit: 300 covers a body weight or a working weight in
// kg, but as pounds it cut off at 136 kg — below plenty of people's body weight, and well
// below an everyday squat.
const W_LO = 1
const wHi = unit => (unit === 'lb' ? 660 : 300)
function WeightInput({ value, setValue, unit }) {
  const W_HI = wHi(unit)
  const clamp = x => Math.max(W_LO, Math.min(W_HI, Math.round((x || 0) * 10) / 10))
  const sv = Math.max(W_LO, Math.min(W_HI, value))
  const onSlide = v => setValue(clamp(v))
  return <>
    <div className="bwstep">
      <button className="bw-pm" onClick={() => onSlide(value - 0.1)} aria-label={t('minus 0.1')}><Icon name="minus" /></button>
      <div className="bw-read">{fmtNum(value)}<span className="u"> {unit}</span></div>
      <button className="bw-pm" onClick={() => onSlide(value + 0.1)} aria-label={t('plus 0.1')}><Icon name="plus" /></button>
    </div>
    <div className="chips" style={{ justifyContent: 'center', margin: '8px 0' }}>
      <button className="chip" onClick={() => onSlide(value - 1)}>−1</button>
      <button className="chip" onClick={() => onSlide(value - 0.5)}>−0.5</button>
      <button className="chip" onClick={() => onSlide(value + 0.5)}>+0.5</button>
      <button className="chip" onClick={() => onSlide(value + 1)}>+1</button>
    </div>
    <Slider value={sv} min={W_LO} max={W_HI} step={0.5} onChange={onSlide} />
  </>
}

/* ============================ body weight ============================ */
function BwSheet({ required, onDone, close }) {
  const st = useStore(s => s.S)
  const unit = st.unit
  const bw = lastBW(st)
  const [v, setV] = useState(bw ? bw.w : 70)
  const save = () => {
    const n = Math.round((v || 0) * 10) / 10
    if (!n || n <= 0) { toast(t('Enter a valid weight')); return }
    update(s => {
      const iso = todayISO()
      const ex = s.bodyweight.find(b => b.d === iso)
      if (ex) { ex.w = n; ex.t = Date.now(); ex.src = 'manual' } else s.bodyweight.push({ d: iso, w: n, t: Date.now(), src: 'manual' })
      s.bodyweight.sort((a, b) => (a.d < b.d ? -1 : 1))
    })
    close()
    if (onDone) onDone(n); else toast(t('Weight saved'))
  }
  const recent = [...st.bodyweight].reverse().slice(0, 3)
  const delEntry = d => update(s => { s.bodyweight = s.bodyweight.filter(b => b.d !== d) })
  return <>
    <h3>{required ? t('Quick check-in') : t('Log body weight')}</h3>
    <div className="muted small">{required ? t('Slide or tap to set your weight — tracked before every workout so your curve stays honest.') : t('Today') + ', ' + fmtDate(todayISO(), true)}</div>
    <WeightInput value={v} setValue={setV} unit={unit} />
    <div style={{ height: 14 }} />
    <Button variant="primary" onClick={save}>{required ? t('Save & start workout') : t('Save')}</Button>
    {required && <>
      <div style={{ height: 8 }} /><Button variant="ghost" className="dim" onClick={() => { close(); onDone && onDone(null) }}>{t('Start without weighing in')}</Button>
      <div style={{ height: 2 }} /><Button variant="ghost" className="dim" icon="reset" onClick={() => { close(); nav('/workout') }}>{t('Choose a different workout')}</Button>
    </>}
    {!required && recent.length > 0 && <>
      <h4 className="sec">{t('Recent weigh-ins')}</h4>
      <div className="list" style={{ gap: 0 }}>
        {recent.map(b => <div key={b.d} className="row between" style={{ padding: '9px 2px', borderBottom: '1px solid var(--sep)' }}>
          <span className="small muted">{fmtDate(b.d, true)}</span>
          <span className="row" style={{ gap: 12 }}><b>{fmtNum(b.w)} {unit}</b>
            <button className="iconbtn" style={{ width: 32, height: 30, borderRadius: 8, fontSize: 15, color: 'var(--red)' }} onClick={() => delEntry(b.d)} aria-label={t('Delete')}><Icon name="trash" /></button></span>
        </div>)}
      </div>
    </>}
  </>
}
export function bwSheet(opts = {}) {
  const h = ui().openSheet(close => <BwSheet {...opts} close={close} />, { locked: !!opts.required })
  return h
}

/* ============================ body measurements ============================ */
// One generic entry sheet for every type in lib/measurements.js — same upsert-by-date shape as
// bodyweight (BwSheet above), just parameterised by which measurement it is instead of there
// being only one. A gym admin entering a full bioimpedance scan uses BioimpedanceSheet in
// Admin.jsx instead — that one's several fields from a single Tanita reading, not one of these.
function MeasurementInput({ m, value, setValue }) {
  const clamp = x => Math.max(m.min, Math.min(m.max, m.dec ? Math.round((x || 0) * 10) / 10 : Math.round(x || 0)))
  const step = m.dec ? 0.5 : 1
  const onSlide = v => setValue(clamp(v))
  return <>
    <div className="bwstep">
      <button className="bw-pm" onClick={() => onSlide(value - step)} aria-label={t('Decrease')}><Icon name="minus" /></button>
      <div className="bw-read">{fmtNum(value)}{m.unit && <span className="u"> {m.unit}</span>}</div>
      <button className="bw-pm" onClick={() => onSlide(value + step)} aria-label={t('Increase')}><Icon name="plus" /></button>
    </div>
    <Slider value={clamp(value)} min={m.min} max={m.max} step={m.step} onChange={onSlide} />
  </>
}
function MeasurementSheet({ mkey, close }) {
  const st = useStore(s => s.S)
  const m = MEASUREMENT[mkey]
  const last = lastMeasurement(st, mkey)
  const [v, setV] = useState(last ? last.v : (m.min + m.max) / 2)
  const save = () => {
    update(s => {
      s.measurements = s.measurements || {}
      const list = s.measurements[mkey] = s.measurements[mkey] || []
      const iso = todayISO()
      const ex = list.find(x => x.d === iso)
      if (ex) { ex.v = v; ex.t = Date.now(); ex.src = 'manual' } else list.push({ d: iso, v, t: Date.now(), src: 'manual' })
      list.sort((a, b) => (a.d < b.d ? -1 : 1))
    })
    close()
    toast(t('Saved'))
  }
  const recent = [...(st.measurements?.[mkey] || [])].reverse().slice(0, 5)
  const delEntry = d => update(s => { s.measurements[mkey] = (s.measurements[mkey] || []).filter(x => x.d !== d) })
  return <>
    <h3>{t(m.label)}</h3>
    <div className="muted small">{fmtDate(todayISO(), true)}</div>
    <MeasurementInput m={m} value={v} setValue={setV} />
    <div style={{ height: 14 }} />
    <Button variant="primary" onClick={save}>{t('Save')}</Button>
    {recent.length > 0 && <>
      <h4 className="sec">{t('Recent entries')}</h4>
      <div className="list" style={{ gap: 0 }}>
        {recent.map(x => <div key={x.d} className="row between" style={{ padding: '9px 2px', borderBottom: '1px solid var(--sep)' }}>
          <span className="small muted">{fmtDate(x.d, true)}</span>
          <span className="row" style={{ gap: 12 }}><b>{fmtNum(x.v)} {m.unit}</b>
            <button className="iconbtn" style={{ width: 32, height: 30, borderRadius: 8, fontSize: 15, color: 'var(--red)' }} onClick={() => delEntry(x.d)} aria-label={t('Delete')}><Icon name="trash" /></button></span>
        </div>)}
      </div>
    </>}
  </>
}
export const measurementSheet = mkey => ui().openSheet(close => <MeasurementSheet mkey={mkey} close={close} />)

// The member-facing counterpart to Admin's BioimpedanceSheet — same 5 composition fields (the
// skinfolds stay admin-only, they're a staff-caliper reading) plus weight, filled in one go
// either by hand or by scanning a report, saved as one update() instead of one measurementSheet
// per field.
function BioimpedanceScanSheet({ close }) {
  const st = useStore(s => s.S)
  const composition = MEASUREMENTS.filter(m => m.group === 'composition')
  const segments = MEASUREMENTS.filter(m => m.group === 'segments')
  const all = [...composition, ...segments]
  const [vals, setVals] = useState(() => Object.fromEntries(all.map(m => [m.key, lastMeasurement(st, m.key)?.v ?? ''])))
  const [weight, setWeight] = useState(() => lastBW(st)?.w ?? '')
  const [scanned, setScanned] = useState(0)   // also doubles as BioimpedanceFields' resetToken
  const set = (k, v) => setVals(s => ({ ...s, [k]: v }))
  const applyScan = values => {
    setVals(s => ({ ...s, ...Object.fromEntries(all.filter(m => values[m.key] != null).map(m => [m.key, values[m.key]])) }))
    if (values.weight != null) setWeight(values.weight)
    setScanned(n => n + 1)
    toast(t('Report read — check the values below'))
  }
  const save = () => {
    const iso = todayISO()
    let n = 0
    update(s => {
      s.measurements = s.measurements || {}
      for (const m of all) {
        if (vals[m.key] === '' || vals[m.key] == null) continue
        const v = Number(vals[m.key])
        const list = s.measurements[m.key] = s.measurements[m.key] || []
        const ex = list.find(x => x.d === iso)
        const src = scanned ? 'scan' : 'manual'   // read from a report vs typed by the member
        if (ex) { ex.v = v; ex.t = Date.now(); ex.src = src } else list.push({ d: iso, v, t: Date.now(), src })
        list.sort((a, b) => (a.d < b.d ? -1 : 1))
        n++
      }
      if (weight !== '' && weight != null) {
        const w = Number(weight)
        const ex = s.bodyweight.find(x => x.d === iso)
        if (ex) { ex.w = w; ex.t = Date.now(); ex.src = scanned ? 'scan' : 'manual' } else s.bodyweight.push({ d: iso, w, t: Date.now(), src: scanned ? 'scan' : 'manual' })
        s.bodyweight.sort((a, b) => (a.d < b.d ? -1 : 1))
        n++
      }
    })
    if (!n) { toast(t('Enter at least one value')); return }
    close()
    toast(t('Saved'))
  }
  return <>
    <h3>{t('Scan a report')}</h3>
    <div className="row between" style={{ marginBottom: 12 }}>
      <div className="muted small" style={{ lineHeight: 1.5, flex: 1 }}>{t('Leave a field blank to leave that reading as it was.')}</div>
      <ScanUpload onResult={applyScan} />
    </div>
    {scanned > 0 && <div className="small" style={{ color: 'var(--acc)', marginBottom: 10 }}>{t('Estimated by AI — review before saving.')}</div>}
    <div style={{ marginBottom: 10 }}>
      <div className="dim small" style={{ marginBottom: 4 }}>{t('Weight')}</div>
      <input type="number" inputMode="decimal" className="input" step={0.1} min={20} max={400}
        placeholder="— kg" value={weight} onChange={e => setWeight(e.target.value)} />
      <div className="dim small" style={{ marginTop: 3 }}>{t('Used to convert % ↔ kg below.')}</div>
    </div>
    <BioimpedanceFields vals={vals} setVal={set} weightKg={Number(weight) || null}
      unitMode={st.measurementUnitMode || { fat: 'canonical', muscle: 'canonical' }}
      setUnitMode={(k, v) => update(s => { s.measurementUnitMode = { ...(s.measurementUnitMode || { fat: 'canonical', muscle: 'canonical' }), [k]: v } })}
      resetToken={scanned} />
    <div style={{ height: 6 }} />
    <Button variant="primary" onClick={save}>{t('Save')}</Button>
  </>
}
export const bioimpedanceScanSheet = () => ui().openSheet(close => <BioimpedanceScanSheet close={close} />)

// A theme choice (dark, matching the app's own look, or light/printable) then one tap per
// format — both files are built entirely client-side (lib/export-report.js), so there's
// nothing to wait on and no reason to make format a second screen.
function ExportReportSheet({ close }) {
  const st = useStore(s => s.S)
  const user = useStore(s => s.user)
  const [theme, setTheme] = useState('dark')
  const [busy, setBusy] = useState(false)
  const go = async fmt => {
    setBusy(true)
    try {
      // jsPDF + exceljs are ~1.3MB together — a dynamic import keeps them out of the main
      // bundle entirely, loaded only by the member who actually taps export.
      const { exportBioimpedancePdf, exportBioimpedanceExcel } = await import('./lib/export-report.js')
      if (fmt === 'pdf') exportBioimpedancePdf(st, { memberName: user?.name || '', theme })
      else await exportBioimpedanceExcel(st, { memberName: user?.name || '', theme })
      close()
    } catch (e) { toast(t('Could not build the report')) }
    setBusy(false)
  }
  return <>
    <h3>{t('Export report')}</h3>
    <div className="muted small" style={{ lineHeight: 1.5, marginBottom: 14 }}>
      {t('A full body-composition report with the 2J Fitness Center template.')}
    </div>
    <div className="row between" style={{ marginBottom: 16 }}>
      <span className="dim small">{t('Theme')}</span>
      <Segmented className="seg-inline" value={theme} onChange={setTheme}
        options={[{ value: 'dark', label: t('Dark') }, { value: 'light', label: t('Light / printable') }]} />
    </div>
    <Button variant="primary" icon="download" disabled={busy} onClick={() => go('pdf')}>{t('Export as PDF')}</Button>
    <div style={{ height: 8 }} />
    <Button icon="download" disabled={busy} onClick={() => go('excel')}>{t('Export as Excel')}</Button>
  </>
}
export const exportReportSheet = () => ui().openSheet(close => <ExportReportSheet close={close} />)

/* ============================ import from another app ============================ */
// Shows what a parsed export would actually do before anything is written. An import is
// the one action where "just try it" is expensive — it's someone's entire training
// history — so the numbers, the unit conversion and the exercises we couldn't recognise
// are all on screen before the confirm button.
const overlapCount = (list, existing) => list.filter(x => (existing || []).some(y => y.d === x.d)).length

function ImportSummary({ parsed, close }) {
  const st = useStore(s => s.S)
  const isBW = parsed.kind === 'bodyweight'
  const isHealth = parsed.kind === 'health'
  const openSheet = useUI(s => s.openSheet)

  // V2: try to upgrade whatever parseWorkoutCSV couldn't resolve on its own (a gym-wide alias a
  // human already confirmed, or — failing that — an optional Gemini suggestion) before the user
  // ever sees the confirm button. Never blocks the screen: it renders the plain V1 numbers
  // immediately and quietly fills these in once buildImportPlan() resolves, whatever it finds.
  const [plan, setPlan] = useState(new Map())
  const [planLoading, setPlanLoading] = useState(!isBW && !isHealth && parsed.customEx?.length > 0)
  const [confirmed, setConfirmed] = useState(new Map())   // placeholderId -> exerciseId | 'own'
  useEffect(() => {
    if (isBW || isHealth || !parsed.customEx?.length) return
    let live = true
    buildImportPlan(parsed).then(p => { if (live) setPlan(p) }).finally(() => { if (live) setPlanLoading(false) })
    return () => { live = false }
  }, [parsed])

  let have, fresh, healthCounts
  if (isHealth) {
    healthCounts = {
      bodyweight: parsed.bodyweight.length, bodyFat: parsed.measurements.bodyFat.length,
      muscleMass: parsed.measurements.muscleMass.length, steps: parsed.steps.length,
      sleep: parsed.sleep.length, restingHR: parsed.restingHR.length, hr: parsed.hrZonesByWorkout.size,
    }
    const haveHR = [...parsed.hrZonesByWorkout.keys()].filter(id => st.workouts.some(w => w.id === id && w.hrZones)).length
    have = overlapCount(parsed.bodyweight, st.bodyweight)
      + overlapCount(parsed.measurements.bodyFat, st.measurements.bodyFat)
      + overlapCount(parsed.measurements.muscleMass, st.measurements.muscleMass)
      + overlapCount(parsed.steps, st.steps) + overlapCount(parsed.sleep, st.sleep)
      + overlapCount(parsed.restingHR, st.restingHR) + haveHR
    fresh = Object.values(healthCounts).reduce((a, b) => a + b, 0) - have
  } else if (isBW) {
    have = parsed.bodyweight.filter(b => st.bodyweight.some(x => x.d === b.d)).length
    fresh = parsed.bodyweight.length - have
  } else {
    // V2: fingerprint-based, not just "this date already has something" — see
    // import-csv.js's own workoutFingerprint comment for why that changed. Fingerprinted
    // AFTER alias/confirmed resolution (not the raw parse): a workout whose only unresolved
    // exercise was a previously-confirmed alias must compare against its own already-stored
    // fingerprint using the SAME real exercise id that import used, not a fresh random
    // placeholder id this second parse just made up — otherwise a genuine reimport would
    // misread as "new" purely because of that placeholder's own randomness.
    const finalizedPreview = applyImportResolutions(parsed, plan, confirmed)
    const haveFp = new Set(st.workouts.map(w => workoutFingerprint(w, st.customEx)))
    have = finalizedPreview.workouts.filter(w => haveFp.has(workoutFingerprint(w, finalizedPreview.customEx))).length
    fresh = finalizedPreview.workouts.length - have
  }

  // Derived review counts — recomputed as `confirmed` changes so the tiles reflect exactly what
  // "Importar" would do right now, before it's clicked (section 6's own preview requirement).
  const aliasResolved = [...plan.values()].filter(r => r.status === 'alias').length
  const suggested = [...plan.values()].filter(r => r.status === 'suggested').length
  const pending = [...plan.values()].filter(r => r.status === 'pending').length
  const confirmedToReal = [...confirmed.values()].filter(v => v && v !== 'own').length
  const needsReview = Math.max(0, suggested + pending - confirmed.size)
  const willBeOwn = Math.max(0, (parsed.customEx?.length || 0) - aliasResolved - confirmedToReal)

  const doImport = () => {
    let res, newBadges = []
    const finalParsed = isBW || isHealth ? parsed : applyImportResolutions(parsed, plan, confirmed)
    update(s => {
      res = mergeImport(s, finalParsed)
      // Retroactive on purpose — an imported history (or a bodyweight-only import, which can
      // newly unlock globalRank's strength-score badges by supplying the bodyweight it needs)
      // can cross a threshold with no live session to hang the evaluation off of. No
      // `justFinishedLiveEntries` here — a superset milestone genuinely can't be detected
      // from imported data (see lib/badges.js's MILESTONE_CHECKS comment).
      const badgeRes = evaluateBadges(s)
      s.badges = badgeRes.badges
      newBadges = badgeRes.newlyUnlocked
    })
    // Persisted only now that the import this alias came from actually happened (section 5's
    // "nothing writes before the final confirm") — best-effort, never blocks the import itself.
    finalParsed.aliasesToSave?.forEach(a => {
      api('/api/exercises/import-alias', { method: 'POST', body: JSON.stringify(a) }).catch(() => {})
    })
    close()
    toast(isHealth
      ? t('{0} health records imported', res.bodyweight + res.bodyFat + res.muscleMass + res.steps + res.sleep + res.restingHR + res.hrMatched)
        + (res.fitnessLinked ? ' · ' + t('{0} watch workouts linked', res.fitnessLinked) : '')
      : isBW ? t('{0} weigh-ins imported', res.added) : t('{0} workouts imported', res.added))
    celebrateBadges(newBadges)
  }

  return <>
    <h3>{parsed.source ? t('Import from {0}', parsed.source) : t('Import history')}</h3>
    <div className="muted small" style={{ marginBottom: 12 }}>
      {parsed.from === parsed.to ? fmtDate(parsed.from, true) : fmtDate(parsed.from, true) + ' – ' + fmtDate(parsed.to, true)}
    </div>

    <div className="tiles" style={{ textAlign: 'left' }}>
      {isHealth ? <>
        {healthCounts.bodyweight > 0 && <div className="tile"><div className="l">{t('Weigh-ins')}</div><div className="v" style={{ fontSize: '1.1rem' }}>{healthCounts.bodyweight}</div></div>}
        {healthCounts.bodyFat > 0 && <div className="tile"><div className="l">{t('Body fat readings')}</div><div className="v" style={{ fontSize: '1.1rem' }}>{healthCounts.bodyFat}</div></div>}
        {healthCounts.muscleMass > 0 && <div className="tile"><div className="l">{t('Muscle mass readings')}</div><div className="v" style={{ fontSize: '1.1rem' }}>{healthCounts.muscleMass}</div></div>}
        {healthCounts.steps > 0 && <div className="tile"><div className="l">{t('Days with steps')}</div><div className="v" style={{ fontSize: '1.1rem' }}>{healthCounts.steps}</div></div>}
        {healthCounts.sleep > 0 && <div className="tile"><div className="l">{t('Nights of sleep')}</div><div className="v" style={{ fontSize: '1.1rem' }}>{healthCounts.sleep}</div></div>}
        {healthCounts.restingHR > 0 && <div className="tile"><div className="l">{t('Resting heart rate readings')}</div><div className="v" style={{ fontSize: '1.1rem' }}>{healthCounts.restingHR}</div></div>}
        {healthCounts.hr > 0 && <div className="tile"><div className="l">{t('Workouts with heart rate')}</div><div className="v" style={{ fontSize: '1.1rem' }}>{healthCounts.hr}</div></div>}
      </> : isBW ? <>
        <div className="tile"><div className="l">{t('Weigh-ins')}</div><div className="v" style={{ fontSize: '1.1rem' }}>{parsed.bodyweight.length}</div></div>
        <div className="tile"><div className="l">{t('New')}</div><div className="v" style={{ fontSize: '1.1rem' }}>{fresh}</div></div>
      </> : <>
        <div className="tile"><div className="l">{t('Workouts')}</div><div className="v" style={{ fontSize: '1.1rem' }}>{parsed.workouts.length}</div></div>
        <div className="tile"><div className="l">{t('Sets')}</div><div className="v" style={{ fontSize: '1.1rem' }}>{parsed.sets}</div></div>
        <div className="tile"><div className="l">{t('New')}</div><div className="v" style={{ fontSize: '1.1rem' }}>{fresh}</div></div>
        <div className="tile"><div className="l">{t('Already imported')}</div><div className="v" style={{ fontSize: '1.1rem' }}>{have}</div></div>
        <div className="tile"><div className="l">{t('Exercises matched')}</div><div className="v" style={{ fontSize: '1.1rem' }}>{parsed.matched}</div></div>
        <div className="tile"><div className="l">{t('Identified')}</div><div className="v" style={{ fontSize: '1.1rem' }}>{aliasResolved + confirmedToReal}</div></div>
        {needsReview > 0 && <div className="tile"><div className="l">{t('Need review')}</div><div className="v" style={{ fontSize: '1.1rem', color: 'var(--yellow)' }}>{needsReview}</div></div>}
        <div className="tile"><div className="l">{t('Will be added as your own')}</div><div className="v" style={{ fontSize: '1.1rem' }}>{willBeOwn}</div></div>
      </>}
    </div>

    {parsed.mixedUnits ? <div className="small" style={{ color: 'var(--yellow)', marginBottom: 10 }}>
      {t('The file mixes kg and lb — each set is converted to {0}.', st.unit)}
    </div> : parsed.converted ? <div className="small" style={{ color: 'var(--yellow)', marginBottom: 10 }}>
      {t('The file is in {0} and your profile is in {1} — weights will be converted.', parsed.fileUnit, st.unit)}
    </div> : null}
    {!isBW && !isHealth && !parsed.fileUnit && !parsed.mixedUnits && <div className="small dim" style={{ marginBottom: 10 }}>
      {t('The file does not say which unit it uses — numbers are imported as they are.')}
    </div>}
    {isHealth && healthCounts.hr > 0 && !st.birthDate && <div className="small dim" style={{ marginBottom: 10 }}>
      {t('Add your birth date in Settings to also split these into heart-rate zones.')}
    </div>}
    {isHealth && healthCounts.muscleMass > 0 && <div className="small dim" style={{ marginBottom: 10 }}>
      {t('Health has no dedicated muscle-mass reading — this uses its closest one, lean body mass, which also includes bone and water.')}
    </div>}
    {have > 0 && <div className="small dim" style={{ marginBottom: 10 }}>
      {isHealth || isBW
        ? t('{0} days already have data here and will be left alone.', have)
        : t('{0} workouts already here and will be left alone.', have)}
    </div>}
    {/* The file rated its sets. Say so: the column is off by default, so the ratings would
        otherwise arrive invisibly and look like they had been dropped. */}
    {!isBW && !isHealth && (parsed.rirSets + parsed.rpeSets) > 0 && <div className="small dim" style={{ marginBottom: 10 }}>
      {t(effortOf(st) === 'none'
        ? '{0} sets bring an {1} with them — switch on Effort per set in Settings to see it.'
        : '{0} sets bring an {1} with them.',
      parsed.rirSets || parsed.rpeSets, parsed.rirSets ? 'RIR' : 'RPE')}
    </div>}
    {!isBW && !isHealth && parsed.unmatchedNames.length > 0 && <>
      <h4 className="sec">{t('Not in the library — added as your own exercises')}</h4>
      <div className="mchips" style={{ marginBottom: 12 }}>
        {parsed.unmatchedNames.slice(0, 12).map(n => <span key={n} className="mchip">{n}</span>)}
        {parsed.unmatchedNames.length > 12 && <span className="mchip">+{parsed.unmatchedNames.length - 12}</span>}
      </div>
      {planLoading && <div className="small dim" style={{ marginBottom: 12 }}>{t('Checking for known matches…')}</div>}
      {!planLoading && needsReview > 0 && <Button style={{ marginBottom: 12 }} onClick={() => openSheet(closeReview =>
        <ImportMatchReview parsed={parsed} plan={plan} confirmed={confirmed}
          onDone={next => { setConfirmed(next); closeReview() }} close={closeReview} />, { wide: true })}>
        {t('Review {0} equivalences', needsReview)}
      </Button>}
    </>}

    <Button variant="primary" onClick={doImport} disabled={!fresh}>
      {fresh ? t('Import') : t('Nothing new to import')}
    </Button>
    <div style={{ height: 8 }} />
    <Button variant="ghost" className="dim" onClick={close}>{t('Cancel')}</Button>
  </>
}

// "[Revisar equivalencias]" — every customEx placeholder still open for a human call: a Gemini
// suggestion (preselected, never applied without landing here — see import-match.js's own
// finalize-time comment for why) or a genuinely unresolved name with whatever local candidates
// exist. A deterministic match or a confirmed-alias hit never appears here at all (section 15's
// own "don't force a review of the safe ones").
function ImportMatchReview({ parsed, plan, confirmed, onDone, close }) {
  const items = [...plan.entries()].filter(([, r]) => r.status === 'suggested' || r.status === 'pending')
  // A Gemini suggestion starts pre-selected (rule: "puede aparecer preseleccionada... el
  // usuario debe poder cambiarla") — reaching "Done" on this screen without touching it is
  // itself the human review step; a 'pending' item with no AI opinion starts untouched, always
  // defaulting to "stays a custom exercise" unless the user actively picks something.
  const [choices, setChoices] = useState(() => {
    const init = new Map(confirmed)
    items.forEach(([id, r]) => { if (r.status === 'suggested' && !init.has(id)) init.set(id, r.exerciseId) })
    return init
  })

  const choose = (placeholderId, exerciseId) => setChoices(m => {
    const next = new Map(m); next.set(placeholderId, exerciseId); return next
  })
  const keepOwn = placeholderId => setChoices(m => {
    const next = new Map(m); next.set(placeholderId, 'own'); return next
  })

  return <>
    <h3>{t('Review equivalences')}</h3>
    <div className="dim small" style={{ marginBottom: 12 }}>
      {t('A confirmed match here is remembered — the same name from {0} resolves on its own next time, with no AI call needed.', parsed.source || t('this app'))}
    </div>
    {items.map(([placeholderId, r]) => {
      const chosen = choices.get(placeholderId)
      const candidates = r.candidates.length ? r.candidates : localCandidates(r.name)
      return <div key={placeholderId} style={{ marginBottom: 16 }}>
        <div className="small" style={{ marginBottom: 2 }}>{cap(r.name)}</div>
        <div className="dim small" style={{ marginBottom: 6 }}>{parsed.source || t('Unknown source')}</div>
        {r.status === 'suggested' && <div className="small" style={{ color: 'var(--acc)', marginBottom: 6 }}>
          ✨ {t('AI suggestion')} — {r.confidence >= 0.75 ? t('high confidence') : r.confidence >= 0.4 ? t('medium confidence') : t('low confidence')}
        </div>}
        <div className="row" style={{ flexWrap: 'wrap', gap: 7 }}>
          {candidates.map(c => <button key={c.id}
            className={'chip' + (chosen === c.id ? ' on' : '')}
            onClick={() => choose(placeholderId, c.id)}>{c.name || nameFor(EXIDX[c.id])}</button>)}
          <button className={'chip dim' + (chosen === 'own' ? ' on' : '')} onClick={() => keepOwn(placeholderId)}>{t('Create as your own')}</button>
        </div>
      </div>
    })}
    {!items.length && <div className="dim small" style={{ marginBottom: 12 }}>{t('Nothing left to review.')}</div>}
    <Button variant="primary" onClick={() => onDone(choices)}>{t('Done')}</Button>
    <div style={{ height: 8 }} />
    <Button variant="ghost" className="dim" onClick={close}>{t('Cancel')}</Button>
  </>
}

/** Read a CSV/XML export, then show what it would do. */
export function importFromApp(file, onDone) {
  const rd = new FileReader()
  rd.onload = () => {
    let parsed
    // maxHR (220 - age) drives the heart-rate-zone split for any workout a Health export's
    // continuous HR data overlaps — left null (zones simply not computed) if birthDate is unset.
    // Health V2: the member's own max HR (Settings → Training) wins over the 220 − age estimate.
    const ref = maxHrFor(S(), ageFrom)
    try { parsed = parseImport(String(rd.result), { unit: S().unit, workouts: S().workouts, maxHR: ref?.value || null, maxHRKind: ref?.kind || null }) }
    catch (e) { toast(t('Could not read that file')); return }
    if (parsed.error === 'empty') { toast(t('That file is empty')); return }
    if (parsed.error) { toast(t("That file's columns aren't recognised — see the docs for supported apps.")); return }
    const empty = parsed.kind === 'health'
      ? !parsed.bodyweight.length && !parsed.measurements.bodyFat.length && !parsed.measurements.muscleMass.length
        && !parsed.steps.length && !parsed.sleep.length && !parsed.restingHR.length && !parsed.hrZonesByWorkout.size
      : parsed.kind === 'bodyweight' ? !parsed.bodyweight.length : !parsed.workouts.length
    if (empty) { toast(t('Nothing to import from that file')); return }
    ui().openSheet(close => <ImportSummary parsed={parsed} close={close} />)
    onDone && onDone()
  }
  rd.onerror = () => toast(t('Could not read that file'))
  rd.readAsText(file)
}

/* ============================ target weight ============================ */
export function bwDeltaColor(delta, currentW) {
  if (!delta) return 'var(--label-2)'
  if (!S().targetW) return 'var(--label)'
  const up = S().targetW > currentW
  return (delta > 0) === up ? 'var(--acc)' : 'var(--red)'
}
function GoalSheet({ close }) {
  const st = S()
  const bw = lastBW(st)
  const [v, setV] = useState(st.targetW || (bw ? bw.w : 70))
  return <>
    <h3>{t('Target weight')}</h3>
    <div className="muted small">{t('Your goal is drawn as a line through the weight charts, and gains/losses are colored by whether they move toward it.')}</div>
    <WeightInput value={v} setValue={setV} unit={st.unit} />
    <div style={{ height: 14 }} />
    <Button variant="primary" onClick={() => {
      const n = Math.round((v || 0) * 10) / 10
      if (!n || n <= 0) { toast(t('Enter a valid weight')); return }
      update(s => { s.targetW = n }); close()
      const b = lastBW(S()); toast(t('Goal set: {0}', fmtNum(n) + ' ' + st.unit) + (b ? ' (' + t('{0} to go', fmtNum(Math.abs(n - b.w))) + ')' : ''))
    }}>{t('Save goal')}</Button>
    {st.targetW && <><div style={{ height: 8 }} /><Button variant="danger" onClick={() => { update(s => { s.targetW = null }); close(); toast(t('Goal removed')) }}>{t('Remove goal')}</Button></>}
  </>
}
export const goalSheet = () => ui().openSheet(close => <GoalSheet close={close} />)

/* ============================ exercise detail ============================ */
// Estimated 1RM for one exercise (issue #18): what the log already implies, plus a calculator
// for a set you have not done — so the number is reachable before there is any history.
// The 1RM from a deliberate test (Actions → "Start a test session"), not an estimate off
// whatever happened to come up in a logged set — see lib/onerm.js's oneRMTests/bestTestedOneRM,
// and lib/progression.js's 'pct1rm' policy, which reads this same number to prescribe weight.
function TestedOneRM({ ex }) {
  const st = useStore(s => s.S)
  const tests = oneRMTests(st, ex.id)
  if (!tests.length) return null
  const best = bestTestedOneRM(st, ex.id)
  return <>
    <h4 className="sec">{t('Your tested 1RM')}</h4>
    <div className="small" style={{ marginBottom: 8 }}>
      <b className="accent">{fmtNum(best.est1RM)} {st.unit}</b>
      <span className="dim"> · {t('{0} × {1} on {2}', fmtNum(best.w) + ' ' + st.unit, best.r, fmtDate(best.d, true))}</span>
    </div>
    {tests.length > 1 && <div className="small dim" style={{ marginBottom: 10 }}>
      {tests.slice(0, 5).map(x => `${fmtNum(x.est1RM)} ${st.unit} (${fmtDate(x.d, true)})`).join(' · ')}
    </div>}
  </>
}

function OneRM({ ex }) {
  const st = useStore(s => s.S)
  const best = best1RM(st, ex.id)
  const [w, setW] = useState(best ? best.w : (st.exWeights[ex.id] || {}).w || 20)
  const [r, setR] = useState(best ? best.r : 5)
  const est = estimate1RM(w, r)
  return <>
    <h4 className="sec">{t('Estimated 1RM')}</h4>
    {best && <div className="small" style={{ marginBottom: 8 }}>
      {t('From your log:')} <b className="accent">{fmtNum(best.est)} {st.unit}</b>
      <span className="dim"> · {t('{0} × {1} on {2}', fmtNum(best.w) + ' ' + st.unit, best.r, fmtDate(best.d, true))}</span>
    </div>}
    <div className="row cfgrow" style={{ marginBottom: 10 }}>
      <Stepper label={t('Weight ({0})', st.unit)} value={w} step={2.5} onChange={setW} />
      <Stepper label={t('Reps')} value={r} step={1} decimal={false} onChange={setR} />
    </div>
    <div className="row between" style={{ marginBottom: 4 }}>
      <span className="muted small">{t('Estimate')}</span>
      <b className="accent" style={{ fontSize: 20 }}>{est === null ? '—' : fmtNum(est) + ' ' + st.unit}</b>
    </div>
    <div className="small dim">{est === null
      ? t('Enter a weight and 1–{0} reps — beyond that an estimate is guesswork.', REP_CAP)
      : t('Epley formula — a calculation from one set, not a tested max.')}</div>
  </>
}

function ExerciseDetail({ ex, close }) {
  const st = useStore(s => s.S)
  // V3 — up to the last 3 real appearances, not just the most recent (recentEntriesFor supersedes
  // lastEntryFor's own single-result walk; see lib/history.js's own comment on why it's now a
  // thin wrapper around this instead of a second copy of the same loop). "Last session" keeps
  // showing unconditionally, exactly as before; anything past that (sessions 2-3) is a quiet
  // "Previous sessions" toggle below it — never all three sitting open by default.
  const recent = recentEntriesFor(st, ex.id, 3)
  const last = recent[0] || null
  const earlier = recent.slice(1)
  const [showEarlier, setShowEarlier] = useState(false)
  const best = bestWeightFor(st, ex.id)
  // Exercise Library V2: movement, normalised equipment, favourite, and the similar variants of
  // the same movement (with the reason each one is offered). Nothing inferred beyond that.
  const f = facets(ex)
  const isFav = favSetOf(st).has(ex.id)
  const variants = f?.movement && !ex.custom ? variantsFor(ex, allExercises(st).filter(e => e.id !== ex.id), 6) : []
  const preferred = f?.preferredId ? EXIDX[f.preferredId] : null
  return <>
    <div className="row between" style={{ alignItems: 'flex-start', gap: 8 }}>
      <h3 style={{ flex: 1 }}>{nameFor(ex)}</h3>
      <button className={'lib-fav' + (isFav ? ' on' : '')} aria-pressed={isFav} aria-label={t(isFav ? 'Remove from favourites' : 'Add to favourites')}
        onClick={() => update(s => toggleFav(s, ex.id))}><Icon name="heart" /></button>
    </div>
    {preferred && <button className="lib-dep" onClick={() => exerciseDetailSheet(preferred)}>
      <Icon name="info" /><span>{t('Duplicate of “{0}”. Use that one for new routines — your history here stays.', nameFor(preferred))}</span></button>}
    <Media ex={ex} />
    <div className="row" style={{ gap: 6, flexWrap: 'wrap', margin: '10px 0' }}>
      {f?.movement ? <span className="tag acc">{t(movementLabel(f.movement))}</span> : <span className="tag acc">{cap(t(ex.bp))}</span>}
      {isRecommended(ex.id) && <span className="tag acc">{t('2J recommended')}</span>}
      {ex.tg && <span className="tag"><Icon name="target" />{cap(t(ex.tg))}</span>}
      <span className="tag"><Icon name="dumbbell" />{f?.equipment && equipmentLabel(f.equipment) ? t(equipmentLabel(f.equipment)) : cap(t(ex.eq))}</span>
      {(ex.sm || []).slice(0, 3).map((s, i) => <span key={i} className="tag">{t(s)}</span>)}
    </div>
    {ex.desc && <div className="exnote">{ex.desc}</div>}
    <div className="card" style={{ margin: '10px 0' }}>
      <div className="row" style={{ gap: 6, marginBottom: last ? 4 : 0 }}>
        <Icon name="sparkles" className="accent" style={{ fontSize: 15 }} />
        <b className="small">{t('Last session')}</b>
      </div>
      {last
        ? <div className="small">{last.sets.map(s => setLabel(ex.id, s, last.target)).join(', ')} <span className="dim">· {fmtDate(last.d)}</span></div>
        : <div className="muted small">{t('No sessions logged yet.')}</div>}
      {earlier.length > 0 && <>
        <button style={{ marginTop: 8, color: 'var(--acc)', fontSize: 'calc(12.5px * var(--text-scale,1))', fontWeight: 500 }} onClick={() => setShowEarlier(v => !v)}>
          {showEarlier ? t('Hide previous sessions') : t('Show previous sessions')}
        </button>
        {showEarlier && <div style={{ marginTop: 6, display: 'flex', flexDirection: 'column', gap: 6 }}>
          {earlier.map((r, i) => <div key={i} className="small">
            {r.sets.map(s => setLabel(ex.id, s, r.target)).join(', ')} <span className="dim">· {fmtDate(r.d)}</span>
          </div>)}
        </div>}
      </>}
    </div>
    {best > 0 && <div className="small row" style={{ marginBottom: 6, gap: 5 }}><Icon name="trophy" style={{ fontSize: 14, color: 'var(--yellow)' }} />{t('Best:')} <b className="accent">{fmtNum(best)} {st.unit}</b></div>}
    <Button icon="history" style={{ marginBottom: 4 }} trailingIcon="chevronRight" onClick={() => { close(); nav('/stats?ex=' + ex.id) }}>{t('See full history')}</Button>
    <Button variant="primary" icon="plus" style={{ margin: '10px 0 4px' }} onClick={() => addToRoutineSheet(ex)}>{t('Add to my plan')}</Button>
    {ex.custom && <div className="row" style={{ gap: 8, marginTop: 8 }}>
      <Button icon="pencil" style={{ flex: 1 }} onClick={() => { close(); customExSheet(ex) }}>{t('Edit')}</Button>
      <Button variant="danger" icon="trash" style={{ flex: 1 }} onClick={() => deleteCustomEx(ex, close)}>{t('Delete')}</Button>
    </div>}
    {!mergedAwayIds(st).includes(ex.id) && <Button icon="link" style={{ marginTop: 8 }} onClick={() => { close(); exerciseMergeSheet() }}>{t('Fusionar con…')}</Button>}
    {variants.length > 0 && <>
      <h4 className="sec">{t('Variants')}</h4>
      <div className="list" style={{ marginBottom: 10 }}>
        {variants.map(v => <div key={v.ex.id} className="item" onClick={() => exerciseDetailSheet(v.ex)}>
          <Thumb ex={v.ex} />
          <div className="grow"><div className="tt">{nameFor(v.ex)}{isRecommended(v.ex.id) && <span className="lib-2j">2J</span>}</div>
            <div className="ss">{variantLabel(v.ex)}</div>
            <span className="tag nocap" style={{ marginTop: 5 }}>{v.reasonLabels.slice(1).join(' · ') || v.reasonLabels[0]}</span></div>
          <Icon name="chevronRight" className="chev" />
        </div>)}
      </div>
    </>}
    {!isCardio(ex) && <TestedOneRM ex={ex} />}
    {!isCardio(ex) && <OneRM ex={ex} />}
    {instrFor(ex).length > 0 &&<><h4 className="sec">{t('How to')}</h4><ol className="steps-list">{instrFor(ex).map((s, i) => <li key={i}>{s}</li>)}</ol></>}
  </>
}
export const exerciseDetailSheet = ex => ui().openSheet(close => <ExerciseDetail ex={ex} close={close} />)

/* ============================ add to routine ============================ */
function AddToRoutine({ ex, close }) {
  const st = useStore(s => s.S)
  const pick = rid => {
    close()
    const isNew = rid === '_new'
    exConfigSheet(ex, null, cfg => {
      update(s => {
        let r = isNew ? { id: uid(), name: t('New routine'), emoji: DEFAULT_GLYPH, ex: [] } : s.routines.find(x => x.id === rid)
        if (isNew) s.routines.push(r)
        if (r) r.ex.push({ id: ex.id, ...cfg })
      })
      const r = isNew ? S().routines[S().routines.length - 1] : st.routines.find(x => x.id === rid)
      toast(t('“{0}” added to {1}', nameFor(ex), r ? r.name : t('routine')))
      if (isNew && r) nav('/plan/r/' + r.id)
    }, null, isNew ? null : st.routines.find(x => x.id === rid))
  }
  return <>
    <h3>{t('Add “{0}”', nameFor(ex))}</h3>
    <div className="muted small" style={{ marginBottom: 12 }}>{t('Pick a routine — sets, reps & weight come next.')}</div>
    <div className="list">
      {st.routines.map(r => <div key={r.id} className="item" onClick={() => pick(r.id)}>
        <span className="lrow-i"><Icon name={glyphOf(r.emoji)} /></span>
        <div className="grow"><div className="tt">{r.name}</div><div className="ss">{exCount(r.ex.length)}</div></div>
        {r.ex.some(e => e.id === ex.id) && <span className="tag">{t('already in')}</span>}<Icon name="plus" className="chev" />
      </div>)}
      <div className="item" onClick={() => pick('_new')}><span className="lrow-i" style={{ background: 'var(--surface-3)' }}><Icon name="sparkles" /></span>
        <div className="grow"><div className="tt">{t('New routine')}</div><div className="ss">{t('Create one and start with this exercise')}</div></div><Icon name="plus" className="chev" /></div>
    </div>
  </>
}
export const addToRoutineSheet = ex => ui().openSheet(close => <AddToRoutine ex={ex} close={close} />)

/* ============================ custom exercises (issue #11) ============================ */
// Name + body part is all it takes — the exercise then behaves like any built-in one
// (planning, logging, PRs, stats), just without an animation.
function CustomExForm({ existing, prefill, onDone, close }) {
  const [n, setN] = useState(existing ? existing.n : (prefill || ''))
  // Older customs (made before mgKey existed) only ever have a body part — best-guess back
  // into whichever group maps to it, so re-opening one for editing doesn't show nothing
  // selected. `existing.mgKey` always wins when it's there.
  const [mg, setMg] = useState(existing
    ? (existing.mgKey || (existing.bp === 'cardio' ? CARDIO : Object.keys(GROUP_TO_BODYPART).find(k => GROUP_TO_BODYPART[k] === existing.bp) || ''))
    : '')
  const [desc, setDesc] = useState(existing ? (existing.desc || '') : '')
  const save = () => {
    const name = n.trim()
    if (!name) { toast(t('Give it a name')); return }
    if (!mg) { toast(t('Pick a muscle group')); return }
    const dup = allExercises(S()).find(e => e.n.toLowerCase() === name.toLowerCase() && e.id !== (existing || {}).id)
    if (dup) { toast(t('“{0}” already exists', dup.n)); return }
    const d = desc.trim().slice(0, 1000)
    const cardio = mg === CARDIO
    const bp = cardio ? CARDIO : GROUP_TO_BODYPART[mg]
    let id = existing && existing.id
    if (existing) update(s => { const c = (s.customEx || []).find(x => x.id === id); if (c) { c.n = name; c.bp = bp; if (cardio) delete c.mgKey; else c.mgKey = mg; c.desc = d } })
    else {
      id = 'c' + uid()
      update(s => { (s.customEx = s.customEx || []).push({ id, n: name, bp, ...(cardio ? {} : { mgKey: mg }), desc: d, tg: '', eq: 'custom', custom: true }) })
    }
    close()
    toast(existing ? t('Saved') : t('“{0}” created', name))
    onDone && onDone(EXIDX[id])
  }
  return <>
    <h3>{existing ? t('Edit custom exercise') : t('Create your own exercise')}</h3>
    <div className="muted small" style={{ marginBottom: 12 }}>{t('Name it and pick a muscle group — it behaves like any other exercise, just without an animation.')}</div>
    <input className="input" placeholder={t('Exercise name')} value={n} onChange={e => setN(e.target.value)} />
    <div className="chips" style={{ margin: '12px 0' }}>
      {MUSCLE_GROUPS.map(g => <button key={g.key} className={'chip' + (mg === g.key ? ' on' : '')} onClick={() => setMg(g.key)}>{t(g.name)}</button>)}
      <button className={'chip' + (mg === CARDIO ? ' on' : '')} onClick={() => setMg(CARDIO)}>{t('Cardio')}</button>
    </div>
    {mg === CARDIO && <div className="small dim row" style={{ marginBottom: 10, gap: 5 }}><Icon name="figureRun" style={{ fontSize: 13 }} />{t('Cardio exercises log time + speed instead of weight × reps.')}</div>}
    <textarea className="input" rows={4} maxLength={1000} placeholder={t('Description (optional) — setup, cues, anything you want to remember')}
      value={desc} onChange={e => setDesc(e.target.value)} />
    <div style={{ height: 14 }} />
    <Button variant="primary" onClick={save}>{existing ? t('Save') : t('Create exercise')}</Button>
    {existing && <><div style={{ height: 8 }} /><Button variant="danger" icon="trash" onClick={() => { close(); deleteCustomEx(existing) }}>{t('Delete exercise')}</Button></>}
  </>
}
export const customExSheet = (existing, onDone, prefill) => ui().openSheet(close => <CustomExForm existing={existing} prefill={prefill} onDone={onDone} close={close} />)

export function deleteCustomEx(ex, afterDelete) {
  if (S().active?.entries.some(e => e.id === ex.id)) { toast(t('Finish your current workout first')); return }
  confirmSheet({
    title: t('Delete “{0}”?', ex.n),
    message: t('It will be removed from your routines. Already-logged workouts keep their sets.'),
    confirmText: t('Delete'), danger: true,
    onConfirm: () => {
      update(s => {
        s.customEx = (s.customEx || []).filter(x => x.id !== ex.id)
        s.routines.forEach(r => { r.ex = r.ex.filter(e => e.id !== ex.id); cleanupSg(r.ex) })
        // stamp the name into history entries so past workouts stay readable
        s.workouts.forEach(w => w.entries.forEach(e => { if (e.id === ex.id) e.n = ex.n }))
        delete s.exWeights[ex.id]
      })
      toast(t('Exercise deleted'))
      afterDelete && afterDelete()
    }
  })
}

// Photo of a gym machine -> a library exercise, without silently filing a duplicate custom
// exercise the way scanning used to. A saved alias for this exact machine (db.machineAliases,
// gym-wide) resolves straight through with no picker; otherwise the matched candidates (always
// at least the one strong match, if any — see machine-scan.js's own comment on why this flow
// never auto-applies the way routine-scan does) are shown for a tap-to-confirm, and picking one
// saves the alias so the next member who scans this same machine skips this step entirely.
function ScanMachineSheet({ onPick, close }) {
  const [match, setMatch] = useState(null)     // { name, key, candidates } once scanned
  const [checking, setChecking] = useState(false)

  const onResult = async raw => {
    const m = matchScannedMachine(raw)
    if (m.candidates.length === 0) { setMatch(m); return }
    setChecking(true)
    const aliasId = await fetchMachineAlias(m.key).catch(() => null)
    setChecking(false)
    if (aliasId && EXIDX[aliasId]) { close(); onPick(EXIDX[aliasId]); return }
    setMatch(m)
  }
  const pick = ex => { saveMachineAlias(match.key, ex.id, match.name).catch(() => {}); close(); onPick(ex) }
  const createNew = () => { close(); customExSheet(null, ex => onPick(ex), match?.name || '') }

  return <>
    <h3>{t('Scan a machine')}</h3>
    {!match && !checking && <>
      <div className="muted small" style={{ lineHeight: 1.5, marginBottom: 14 }}>
        {t('Take or choose a photo of the machine — we’ll match it to an exercise already in the library.')}
      </div>
      <ScanUpload scanFn={scanMachine} onResult={onResult} label={t('Scan a machine')} />
    </>}
    {checking && <div className="muted small">{t('Checking…')}</div>}
    {match && <>
      {match.candidates.length > 0 ? <>
        <div className="muted small" style={{ marginBottom: 10 }}>{t('Exercises found in the library')}</div>
        <div className="list" style={{ marginBottom: 14 }}>
          {match.candidates.map(c => <div key={c.id} className="item" onClick={() => pick(EXIDX[c.id])}>
            <Thumb ex={EXIDX[c.id]} />
            <div className="grow"><div className="tt">{c.n}</div></div>
            <Icon name="chevronRight" className="chev" />
          </div>)}
        </div>
      </> : <div className="muted small" style={{ marginBottom: 14 }}>{t('No close match found in the library.')}</div>}
      <Button onClick={createNew}>{t('None of these — create a new exercise')}</Button>
    </>}
  </>
}
export const scanMachineSheet = onPick => ui().openSheet(close => <ScanMachineSheet onPick={onPick} close={close} />)

/* ============================ exercise picker ============================ */
// Exercises already used in your routines or past workouts (for the "Chosen" filter + a marker).
// Counted under the resolved exercise, so a merged-away id's uses count for its target (lib/exercise-merge.js).
function usageMap(st) {
  const u = {}, R = exResolverOf(st)
  st.routines.forEach(r => r.ex.forEach(e => { const id = R(e.id); u[id] = (u[id] || 0) + 1 }))
  st.workouts.forEach(w => w.entries.forEach(e => { const id = R(e.id); u[id] = (u[id] || 0) + 1 }))
  return u
}
// Exported (not just the sheet-opener below) so the desktop trainer panel can render it inline
// as a persistent side panel instead of a modal sheet — same search/filter logic either way.
// `inline` (Constructor panel): no title or place selector (the page has them), each row has an
// explicit Add button and can be dragged onto the day (dataTransfer EX_DRAG_TYPE = exercise id).
// `context`: the member's place, when a trainer is building for them (gym-profile-model.js stateAtPlace); the trainer's own otherwise.
export function ExercisePicker({ onPick, close, inline = false, searchId, context }) {
  const config = useStore(s => s.config)
  const own = useStore(s => s.S), st = context || own
  const gym = useGymFilter(st)
  const usage = usageMap(st)
  const [q, setQ] = useState('')
  // Exercise Library V2: Recommended 2J (+ your own customs) by default, the master library one
  // tap away. Deprecated duplicates never appear in 2J and sit last, tagged, in the master.
  const [scope, setScope] = useState('2j')    // '2j' | 'all'
  const [grp, setGrp] = useState('')          // '' = all, '★' = chosen, '♥' = favourites, 'cardio', else a MUSCLE_GROUPS key
  const [eq, setEq] = useState('')          // '' = any equipment
  const [shown, setShown] = useState(50)
  const all = allExercises(st)
  const fav = favSetOf(st)
  const inScope = scopeList(all, scope)
  let base = inScope.filter(e => grp === '★' ? usage[e.id] : grp === '♥' ? fav.has(e.id) : grp === 'cardio' ? e.bp === 'cardio' : !grp || isInMuscleGroup(e, grp))
  base = q.trim() ? searchExercises(base, q) : grp === '★'
    ? [...base].sort((a, b) => (usage[b.id] - usage[a.id]) || (nameFor(a) < nameFor(b) ? -1 : 1))
    : prioritize(base, st)
  const eqOpts = equipmentOf(base)
  // Drop the equipment filter if the search narrowed it away, so you never hit a dead end.
  const eqOn = eqOpts.includes(eq) ? eq : ''
  // "Chosen" and favourites are the member's own picks: ordered by the place, never filtered away.
  const pool = eqOn ? base.filter(e => e.eq === eqOn) : base
  const f = gymExerciseList(st, pool, gym.on && grp !== '★' && grp !== '♥')
  const chosenCount = Object.keys(usage).length
  // A search with nothing in Recommended 2J offers the master library instead of a dead end.
  const masterHits = scope === '2j' && q.trim() && f.length === 0 ? searchExercises(all, q).length : 0
  return <>
    {!inline && <h3>{t('Add exercise')}</h3>}
    {!inline && !context && <GymProfile />}
    <GymFilterChip gym={gym} />
    <div className="seg lib-scope" style={{ margin: '0 0 10px' }}>
      <button className={scope === '2j' ? 'on' : ''} onClick={() => { setScope('2j'); setShown(50) }}>{t('2J exercises')}</button>
      <button className={scope === 'all' ? 'on' : ''} onClick={() => { setScope('all'); setShown(50) }}>{t('Full library')}</button>
    </div>
    <div className="search"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7" /><path d="m21 21-4.3-4.3" /></svg>
      <input id={searchId} className="input" placeholder={t('Search {0} exercises…', gymExerciseList(st, inScope, gym.on).length)} value={q} onChange={e => { setQ(e.target.value); setShown(50) }} /></div>
    <div className="chips" style={{ margin: eqOpts.length > 1 ? '10px 0 6px' : '10px 0' }}>
      {chosenCount > 0 && <button className={'chip' + (grp === '★' ? ' on' : '')} onClick={() => { setGrp('★'); setEq(''); setShown(50) }}><Icon name="starFill" style={{ fontSize: 12, display: 'inline-block', marginRight: 4, verticalAlign: '-1px' }} />{t('Chosen')} ({chosenCount})</button>}
      {fav.size > 0 && <button className={'chip' + (grp === '♥' ? ' on' : '')} onClick={() => { setGrp('♥'); setEq(''); setShown(50) }}><Icon name="heart" style={{ fontSize: 12, display: 'inline-block', marginRight: 4, verticalAlign: '-1px' }} />{t('Favourites')}</button>}
      <button className={'chip nocap' + (!grp ? ' on' : '')} onClick={() => { setGrp(''); setEq(''); setShown(50) }}>{t('All')}</button>
      <ChipSelect value={grp} onChange={g => { setGrp(g); setEq(''); setShown(50) }} sheetTitle={t('Muscle group')} placeholder={t('Muscle group')}
        options={[...MUSCLE_GROUPS.map(g => ({ value: g.key, label: t(g.name) })), { value: 'cardio', label: t('Cardio') }]} />
    </div>
    {eqOpts.length > 1 && <div className="chips" style={{ marginBottom: 10 }}>
      <ChipSelect value={eqOn} onChange={v => { setEq(v); setShown(50) }} sheetTitle={t('Equipment')} placeholder={t('Any equipment')}
        options={[{ value: '', label: t('Any equipment') }, ...eqOpts.map(x => ({ value: x, label: cap(t(x)) }))]} />
    </div>}
    <div className="list">
      {grp !== '★' && scanAvailable(config) && <div className="item" onClick={() => { close(); scanMachineSheet(ex => onPick(ex)) }}>
        <div className="thumb thumb-x"><Icon name="scan" /></div>
        <div className="grow"><div className="tt">{t('Scan a machine')}</div><div className="ss">{t('Photograph it — we’ll match it to the library')}</div></div><Icon name="chevronRight" className="chev" />
      </div>}
      {grp !== '★' && <div className="item" onClick={() => { close(); customExSheet(null, ex => onPick(ex), q.trim()) }}>
        <div className="thumb thumb-x"><Icon name="sparkles" /></div>
        <div className="grow"><div className="tt">{t('Create your own exercise')}</div><div className="ss">{t('name + muscle group, no animation')}</div></div><Icon name="plus" className="chev" />
      </div>}
      {f.slice(0, shown).map(e => <div key={e.id} className={'item' + (inline ? ' cx-exitem' : '')} onClick={() => { close(); onPick(e) }}
        {...(inline ? { draggable: true, title: t('Drag onto the day, or tap Add'), onDragStart: ev => { ev.dataTransfer.effectAllowed = 'copy'; ev.dataTransfer.setData(EX_DRAG_TYPE, e.id) } } : {})}>
        <Thumb ex={e} /><div className="grow">
          <div className="tt">{nameFor(e)}{isRecommended(e.id) && <span className="lib-2j">2J</span>}</div>
          <div className="ss">{cap(t(e.tg || e.bp))} · {variantLabel(e) || t(e.eq)}</div><GymCompatibility ex={e} context={st} /></div>
        {isDeprecated(e.id) && <span className="tag nocap dim">{t('Duplicated')}</span>}
        {fav.has(e.id) && <span className="tag acc"><Icon name="heart" /></span>}
        {usage[e.id] && <span className="tag acc"><Icon name="starFill" /></span>}
        {inline ? <button className="cx-add" aria-label={t('Add {0}', nameFor(e))} onClick={ev => { ev.stopPropagation(); onPick(e) }}><Icon name="plus" />{t('Add')}</button> : <Icon name="plus" className="chev" />}
      </div>)}
      {f.length === 0 && grp === '★' && <div className="empty">{t('Nothing chosen yet — add exercises and they’ll show up here.')}</div>}
      {masterHits > 0 && <div className="item" onClick={() => { setScope('all'); setShown(50) }}>
        <div className="thumb thumb-x"><Icon name="magnifier" /></div>
        <div className="grow"><div className="tt">{t('Search the full library')}</div><div className="ss">{t('{0} results', masterHits)}</div></div><Icon name="chevronRight" className="chev" />
      </div>}
    </div>
    {f.length > shown && <><div style={{ height: 8 }} /><Button onClick={() => setShown(s => s + 50)}>{t('Show more')}</Button></>}
    <GymFilterHidden gym={gym} count={pool.length - f.length} />
  </>
}
export const exercisePicker = onPick => ui().openSheet(close => <ExercisePicker onPick={onPick} close={close} />)

/* ============================ swap exercise (ranked alternatives) ============================ */
// Unlike ExercisePicker above (a flat "browse everything" list), this ranks the catalogue
// against the exercise actually being replaced — see lib/alternatives.js for how, and why there's
// no movement-pattern field to rank by.
function AlternativesPicker({ current, onPick, close, room = false, context }) {
  const stored = useStore(s => s.S)
  const base = context || stored
  const st = room ? atOfficialGym(base) : base
  const [scope, setScope] = useState('recommended')
  const [filter, setFilter] = useState(null)
  const [q, setQ] = useState('')
  const [shown, setShown] = useState(50)
  const groups = getReplacementGroups(st, current.id)
  const alts = groups[scope]
  const activeFilter = QUICK_FILTERS.find(f => f.key === filter)
  const byEquipment = !activeFilter ? alts
    : alts.filter(a => matchesQuickFilter(filter, a.ex, current))
  // Exercise Library V2 search (name, alias, movement, muscle, equipment — Spanish or English).
  const byId = new Map(byEquipment.map(a => [a.ex.id, a]))
  const filtered = q.trim() ? searchExercises(byEquipment.map(a => a.ex), q).map(ex => byId.get(ex.id)) : byEquipment
  const labelFor = a => a.matchKey === 'variant' ? ((a.reasons || []).slice(1).join(' · ') || t('Same movement'))
    : a.matchKey === 'exact' ? t('Exact replacement')
      : a.matchKey === 'sameMuscle' ? t('Alternative with {0}', t(a.ex.eq))
        : a.matchKey === 'related' ? t('Related muscle') : t('Different movement')
  const firstOther = scope === 'recommended' ? filtered.findIndex(a => a.matchKey !== 'variant') : -1
  const changeScope = next => { setScope(next); setFilter(null); setQ(''); setShown(50) }
  return <>
    <h3>{t('Replace {0}', nameFor(current))}</h3>
    {!room && !context && <GymProfile />}
    <div className="seg" style={{ margin: '10px 0' }}>
      {[['recommended', 'Recommended'], ['related', 'Same muscle / related'], ['all', 'All exercises']].map(([key, label]) =>
        <button key={key} className={scope === key ? 'on' : ''} onClick={() => changeScope(key)}>{t(label)}</button>)}
    </div>
    {scope === 'all' && <div className="search" style={{ marginBottom: 10 }}>
      <svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7" /><path d="m21 21-4.3-4.3" /></svg>
      <input className="input" value={q} placeholder={t('Search {0} exercises…', groups.all.length)}
        onChange={e => { setQ(e.target.value); setShown(50) }} />
    </div>}
    <div className="chips alt-chips" style={{ margin: '10px 0' }}>
      <button className={'chip nocap' + (!filter ? ' on' : '')} onClick={() => { setFilter(null); setShown(50) }}>{t('All')}</button>
      {QUICK_FILTERS.map(f => <button key={f.key} className={'chip' + (filter === f.key ? ' on' : '')} onClick={() => { setFilter(f.key); setShown(50) }}>{t(f.label)}</button>)}
    </div>
    <div className="list alt-list">
      {filtered.length === 0 && <div className="empty">{t('No alternatives found for this filter.')}</div>}
      {filtered.slice(0, shown).map((a, i) => <div key={a.ex.id} style={{ display: 'contents' }}>
        {scope === 'recommended' && i === 0 && a.matchKey === 'variant' && <div className="lib-sec">{t('Similar variants')}</div>}
        {i === firstOther && i > 0 && <div className="lib-sec">{t('Other alternatives')}</div>}
        <div className="item" onClick={() => { close(); onPick(a.ex) }}>
          <Thumb ex={a.ex} />
          <div className="grow">
            <div className="tt">{nameFor(a.ex)}{isRecommended(a.ex.id) && <span className="lib-2j">2J</span>}</div>
            <div className="ss">{cap(t(a.ex.tg || a.ex.bp))} · {variantLabel(a.ex) || t(a.ex.eq)}</div>
            <GymCompatibility ex={a.ex} context={st} />
          </div>
          <span className={'tag nocap' + (a.matchKey === 'exact' || a.matchKey === 'variant' ? ' acc' : '') + (a.matchKey === 'unrelated' ? ' dim' : '')}>{labelFor(a)}</span>
          <Icon name="chevronRight" className="chev" />
        </div>
      </div>)}
    </div>
    {filtered.length > shown && <><div style={{ height: 8 }} /><Button onClick={() => setShown(n => n + 50)}>{t('Show more')}</Button></>}
  </>
}
export const alternativesSheet = (current, onPick, room = false, context) => ui().openSheet(close => <AlternativesPicker current={current} onPick={onPick} close={close} room={room} context={context} />)

// "Machine busy" (Workout): one tap and the session goes on. The full picker stays one step away.
function BusyMachine({ current, inSession, onPick, onMore, later, close }) {
  const st = useStore(s => s.S)
  const options = useMemo(() => busyAlternatives(st, current.id, { inSession }), [current.id])
  return <>
    <h3>{t(busyLabel(current))}</h3>
    <p className="muted small" style={{ margin: '0 0 12px', lineHeight: 1.5 }}>{options.length ? t('Instead of {0}, with what there is in the gym:', nameFor(current)) : t('There is no close alternative with what there is in the gym right now.')}</p>
    {options.length > 0 && <div className="list alt-list">
      {options.map(({ ex }) => <button type="button" className="item" key={ex.id} onClick={() => { close(); onPick(ex) }}>
        <Thumb ex={ex} />
        <div className="grow"><div className="tt">{nameFor(ex)}</div><div className="ss">{cap(t(ex.tg || ex.bp))} · {variantLabel(ex) || t(ex.eq)}</div></div>
        <Icon name="chevronRight" className="chev" />
      </button>)}
    </div>}
    <div style={{ display: 'grid', gap: 8, marginTop: 14 }}>
      {later && <Button variant="tinted" onClick={() => { close(); later.go() }}>{t('Do {0} now and come back later', later.name)}</Button>}
      <Button variant="ghost" onClick={() => { close(); onMore() }}>{t('See more alternatives')}</Button>
    </div>
  </>
}
export const busyMachineSheet = (current, opts) => ui().openSheet(close => <BusyMachine current={current} close={close} {...opts} />)

/* ============================ exercise browser (by muscle, photo grid) ============================ */
// Plan > Exercises opens this as its own sheet per muscle (or unfiltered) instead of filtering
// a list in place — closer to a real "different window" you can dismiss, and it puts the same
// photo strip at the top so switching muscle mid-browse never means going back first.
const CARDIO = 'cardio'
const GROUP_BY_KEY = Object.fromEntries(MUSCLE_GROUPS.map(g => [g.key, g]))
function MuscleStrip({ value, onChange, body }) {
  return <div className="mstrip">
    <button className={'mstrip-i' + (value === null ? ' on' : '')} onClick={() => onChange(null)}>
      <span className="mstrip-photo mstrip-photo-plain"><Icon name="exercises" /></span>
      <span className="mstrip-name">{t('All')}</span>
    </button>
    {MUSCLE_GROUPS.map(g => <button key={g.key} className={'mstrip-i' + (value === g.key ? ' on' : '')} onClick={() => onChange(g.key)}>
      <span className="mstrip-photo" style={{ backgroundImage: `url(${musclePhotoUrl(g.photo, body)})` }} />
      <span className="mstrip-name">{t(g.name)}</span>
    </button>)}
    <button className={'mstrip-i' + (value === CARDIO ? ' on' : '')} onClick={() => onChange(CARDIO)}>
      <span className="mstrip-photo" style={{ backgroundImage: `url(${musclePhotoUrl(CARDIO, body)})` }} />
      <span className="mstrip-name">{t('Cardio')}</span>
    </button>
  </div>
}
function ExerciseBrowser({ initial }) {
  const st = useStore(s => s.S)
  const gym = useGymFilter(st)
  const [muscle, setMuscle] = useState(initial)
  const [q, setQ] = useState('')
  const [eq, setEq] = useState('')
  const [shown, setShown] = useState(40)
  const ql = q.toLowerCase().trim()
  // Primary target only (weight 1), not "any secondary mention" (weight .4) — a basic
  // crunch lists hip flexors and lower back as stabilizers, which would otherwise put it
  // under both Glutes and Back. BodyMap wants that nuance (it shades by how hard a
  // muscle worked); browsing by muscle wants "is this actually a glute exercise".
  const byMuscle = e => {
    if (!muscle) return true
    if (muscle === CARDIO) return e.bp === CARDIO
    const m = musclesOf(e)
    return GROUP_BY_KEY[muscle].slugs.some(s => (m[s] || 0) >= 1)
  }
  // Master library: everything, searched with Exercise Library V2 (alias, movement, muscle,
  // equipment); Recommended 2J first and deprecated duplicates last when not searching.
  const inMuscle = allExercises(st).filter(byMuscle)
  const found = ql ? searchExercises(inMuscle, q) : prioritize(inMuscle, st)
  const base = gymExerciseList(st, found, gym.on)
  const eqOpts = equipmentOf(base)
  // Drop the equipment filter if switching muscle (or searching) narrowed it away.
  const eqOn = eqOpts.includes(eq) ? eq : ''
  const f = eqOn ? base.filter(e => e.eq === eqOn) : base
  const title = muscle === null ? t('All exercises') : muscle === CARDIO ? t('Cardio') : t(GROUP_BY_KEY[muscle].name)

  return <>
    <h3>{title}</h3>
    <MuscleStrip value={muscle} body={st.body} onChange={m => { setMuscle(m); setEq(''); setShown(40) }} />
    <div className="search" style={{ margin: '2px 0 10px' }}><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7" /><path d="m21 21-4.3-4.3" /></svg>
      <input className="input" placeholder={t('Search {0} exercises…', gymExerciseList(st, allExercises(st), gym.on).length)} value={q} onChange={e => { setQ(e.target.value); setShown(40) }} /></div>
    <div className="chips" style={{ marginBottom: 10 }}><GymFilterChip gym={gym} /></div>
    {eqOpts.length > 1 && <div className="chips" style={{ marginBottom: 12 }}>
      <ChipSelect value={eqOn} onChange={v => { setEq(v); setShown(40) }} sheetTitle={t('Equipment')} placeholder={t('Any equipment')}
        options={[{ value: '', label: t('Any equipment') }, ...eqOpts.map(x => ({ value: x, label: cap(t(x)) }))]} />
    </div>}
    <div className="exgrid">
      <div className="excard" onClick={() => customExSheet(null, ex => exerciseDetailSheet(ex), q.trim())}>
        <div className="excard-media excard-media-x"><Icon name="sparkles" /></div>
        <div className="excard-b"><div className="excard-t">{t('Create your own exercise')}</div></div>
      </div>
      {f.slice(0, shown).map(e => {
        const best = bestWeightFor(st, e.id)
        return <div key={e.id} className="excard" onClick={() => exerciseDetailSheet(e)}>
          <div className="excard-media">
            <Thumb ex={e} />
            <button className="excard-plan" aria-label={t('Plan')} onClick={ev => { ev.stopPropagation(); addToRoutineSheet(e) }}><Icon name="plus" /></button>
            {best > 0 && <span className="excard-best">{fmtNum(best)}</span>}
            {isRecommended(e.id) && <span className="excard-2j">2J</span>}
          </div>
          <div className="excard-b"><div className="excard-t">{nameFor(e)}</div>
            <div className="excard-s">{isDeprecated(e.id) ? t('Duplicated') : cap(variantLabel(e) || t(e.tg || e.bp))}</div><GymCompatibility ex={e} /></div>
        </div>
      })}
    </div>
    {f.length === 0 && <div className="empty"><div className="ico"><Icon name="magnifier" /></div>{t('No match')}</div>}
    {f.length > shown && <><div style={{ height: 10 }} /><Button onClick={() => setShown(s => s + 40)}>{t('Show more')}</Button></>}
    <GymFilterHidden gym={gym} count={found.length - base.length} />
  </>
}
export const exerciseBrowserSheet = muscle => ui().openSheet(close => <ExerciseBrowser initial={muscle} />)

/* ============================ exercise family (Exercise Library V2) ============================ */
// One canonical movement: its Recommended 2J variants first, the rest of the master library's
// variants behind a toggle. Each row says how it differs (equipment · angle · one side).
function ExerciseFamily({ movement }) {
  const st = useStore(s => s.S)
  const fam = familiesOf(allExercises(st)).find(f => f.movement === movement)
  const [more, setMore] = useState(false)
  const gym = useGymFilter(st)
  const fav = favSetOf(st)
  if (!fam) return <div className="empty">{t('No match')}</div>
  const rec = gymExerciseList(st, fam.recommended, gym.on), rest = gymExerciseList(st, fam.more, gym.on)
  const row = e => <div key={e.id} className="item" onClick={() => exerciseDetailSheet(e)}>
    <Thumb ex={e} />
    <div className="grow"><div className="tt">{nameFor(e)}{isRecommended(e.id) && <span className="lib-2j">2J</span>}</div>
      <div className="ss">{cap([variantLabel(e), t(e.tg || e.bp)].filter(Boolean).join(' · '))}</div><GymCompatibility ex={e} /></div>
    {fav.has(e.id) && <span className="tag acc"><Icon name="heart" /></span>}
    <Icon name="chevronRight" className="chev" />
  </div>
  return <>
    <h3>{t(fam.label)}</h3>
    {rec.length > 0 && <><div className="lib-sec">{t('2J recommended')}</div><div className="list">{rec.map(row)}</div></>}
    {rest.length > 0 && <>
      <button className="lib-more" onClick={() => setMore(v => !v)}>
        {more ? t('Hide other variants') : t('More variants ({0})', rest.length)}<Icon name={more ? 'chevronUp' : 'chevronDown'} />
      </button>
      {more && <div className="list">{rest.map(row)}</div>}
    </>}
    <GymFilterHidden gym={gym} count={fam.recommended.length + fam.more.length - rec.length - rest.length} />
  </>
}
export const exerciseFamilySheet = movement => ui().openSheet(() => <ExerciseFamily movement={movement} />)

/* ============================ exercise config ============================ */
// Progression settings for one exercise (issue #17). Shown inside the config sheet because
// "how does this lift go up" belongs next to sets and reps, not in a separate screen. Left
// on "follow the routine" it inherits, so most people never touch it.
function ProgressionFields({ ex, mode, c, setC, routine, unit }) {
  const options = POLICIES_FOR[mode] || ['off']
  if (options.length < 2) return null
  const inherited = policyFor({ id: ex.id }, routine, mode)
  const active = policyFor({ ...c, id: ex.id }, routine, mode)
  const inc = c.inc > 0 ? c.inc : (mode === 'time' ? 5 : defaultIncrement(ex.id, unit))
  return <>
    <h4 className="sec">{t('Progression')}</h4>
    <div className="sect-b" style={{ marginBottom: 8 }}>
      <SelectRow title={t('Rule')} sheetTitle={t('Progression')} value={c.prog || ''} onChange={v => setC(x => ({ ...x, prog: v || undefined }))}
        options={[{ value: '', label: t('Follow the routine ({0})', t(POLICY_NAME[inherited])) },
          ...options.map(p => ({ value: p, label: t(POLICY_NAME[p]) }))]} />
    </div>
    <div className="small dim" style={{ marginBottom: active === 'off' ? 18 : 10 }}>{t(POLICY_DESC[active])}</div>
    {active !== 'off' && active !== 'cardio' && <div className="row cfgrow" style={{ marginBottom: 18 }}>
      <Stepper label={mode === 'time' ? t('Step (seconds)') : t('Step ({0})', unit)} value={inc}
        step={mode === 'time' ? 5 : 1.25} decimal={mode !== 'time'} onChange={v => setC(x => ({ ...x, inc: v }))} />
      {active === 'double' && <Stepper label={t('Reps from')} value={c.repsMin || Math.max(1, (c.reps || 10) - 2)}
        step={1} decimal={false} onChange={v => setC(x => ({ ...x, repsMin: v }))} />}
      {active === 'pct1rm' && <Stepper label={t('Target RIR')} value={c.targetRIR != null ? c.targetRIR : 2}
        step={0.5} onChange={v => setC(x => ({ ...x, targetRIR: v }))} />}
    </div>}
    {active === 'double' && <div className="row between" style={{ padding: '10px 2px', marginBottom: 18, gap: 12 }}>
      <div><div className="tt" style={{ fontSize: 15 }}>{t('Triple progression')}</div>
        <div className="small dim">{t('Add up to {0} extra sets at the top of the range before adding load.', TRIPLE_EXTRA_SETS)}</div></div>
      <Switch label={t('Triple progression')} checked={!!c.triple} onChange={v => setC(x => ({ ...x, triple: v || undefined }))} />
    </div>}
  </>
}

function ExConfig({ ex, existing, onSave, onDelete, close, routine }) {
  const st = useStore(s => s.S)
  const cardio = isCardio(ex.id)
  const [c, setC] = useState(existing || defaultConfig(ex.id))
  // Cardio keeps its own duration+speed form; the reps/time choice (issue #16) is offered for
  // everything else, which is where the gap was — planks, hangs, wall sits, loaded carries.
  const mode = cardio ? 'cardio' : modeOf({ ...c, id: ex.id })
  // Fixed vs. a rep range (e.g. "8-12") — own bit of state rather than inferred purely from
  // c.targetRepsMin, so switching back to Fixed and forth again doesn't lose the range you'd
  // already dialled in.
  const [repsRange, setRepsRange] = useState(existing?.targetRepsMin != null)
  // Keep whatever the other mode already had (sets, weight) and fill only what is missing.
  const setMode = m => setC(x => ({ ...defaultConfig(ex.id, m), ...x, mode: m }))
  const save = () => {
    close()
    const sets = Math.max(1, Math.round(c.sets) || (cardio ? 1 : 3))
    // Only carry progression settings that differ from the inherited default, so a plan file
    // stays readable and "follow the routine" keeps meaning exactly that.
    const prog = {}
    if (c.prog) prog.prog = c.prog
    if (c.inc > 0) prog.inc = c.inc
    if (cardio) onSave({ sets, min: Math.max(1, Math.round(c.min) || 20), speed: Math.max(0, c.speed || 8) })
    else if (mode === 'time') onSave({ sets, mode: 'time', sec: Math.max(1, Math.round(c.sec) || 45), weight: Math.max(0, c.weight || 0), ...prog })
    else {
      // A range's ceiling is the real prescription everywhere else in the app (buildSets,
      // progression) — the range itself is an additional display/placeholder hint on top.
      // Same fallback the min/max steppers below show as their value when untouched, so
      // leaving them alone saves exactly the range on screen, not some other default.
      const repsMin = Math.max(1, Math.round(c.targetRepsMin ?? Math.max(1, (c.reps || 10) - 2)))
      const repsMax = Math.max(repsMin, Math.round(c.targetRepsMax ?? (c.reps || 10) + 2))
      const reps = repsRange ? repsMax : Math.max(1, Math.round(c.reps) || 10)
      const out = { sets, mode: 'reps', reps, weight: Math.max(0, c.weight || 0), ...prog }
      if (repsRange) { out.targetRepsMin = repsMin; out.targetRepsMax = repsMax }
      if (policyFor({ ...c, id: ex.id }, routine, 'reps') === 'double') out.repsMin = Math.min(reps, Math.max(1, Math.round(c.repsMin) || Math.max(1, reps - 2)))
      // Off by default: only written when switched on, so existing plans are byte-for-byte the same.
      if (c.triple && policyFor({ ...c, id: ex.id }, routine, 'reps') === 'double') out.triple = true
      if (c.targetZone) out.targetZone = Number(c.targetZone)
      onSave(out)
    }
  }
  return <>
    <h3>{nameFor(ex)}</h3>
    <Media ex={ex} />
    <div className="row" style={{ gap: 6, flexWrap: 'wrap', margin: '10px 0 14px' }}>
      {cardio && <span className="tag acc"><Icon name="figureRun" />{t('Cardio')}</span>}
      <span className="tag">{cap(t(ex.tg || ex.bp))}</span><span className="tag">{cap(t(ex.eq))}</span>
    </div>
    {ex.desc && <div className="exnote">{ex.desc}</div>}
    {!cardio && <div style={{ marginBottom: 14 }}>
      <Segmented className="seg-range" value={mode} onChange={setMode}
        options={[{ value: 'reps', label: t('Reps') }, { value: 'time', label: t('Time') }]} />
    </div>}
    {mode === 'reps' && <div style={{ marginBottom: 12 }}>
      <Segmented className="seg-range" value={repsRange ? 'range' : 'fixed'} onChange={v => setRepsRange(v === 'range')}
        options={[{ value: 'fixed', label: t('Fixed') }, { value: 'range', label: t('Range') }]} />
    </div>}
    <div className="row cfgrow" style={{ marginBottom: mode === 'reps' && repsRange ? 8 : mode === 'time' ? 8 : 18 }}>
      {cardio ? <>
        <Stepper label={t('Intervals')} value={c.sets} step={1} decimal={false} onChange={v => setC(x => ({ ...x, sets: v }))} />
        <Stepper label={t('Minutes')} value={c.min} step={1} decimal={false} onChange={v => setC(x => ({ ...x, min: v }))} />
        <Stepper label={t('Speed (km/h)')} value={c.speed} step={0.5} onChange={v => setC(x => ({ ...x, speed: v }))} />
      </> : mode === 'time' ? <>
        <Stepper label={t('Sets')} value={c.sets} step={1} decimal={false} onChange={v => setC(x => ({ ...x, sets: v }))} />
        <Stepper label={t('Seconds')} value={c.sec} step={5} decimal={false} onChange={v => setC(x => ({ ...x, sec: v }))} />
        <Stepper label={t('Weight ({0})', st.unit)} value={c.weight} step={2.5} onChange={v => setC(x => ({ ...x, weight: v }))} />
      </> : repsRange ? <>
        <Stepper label={t('Sets')} value={c.sets} step={1} decimal={false} onChange={v => setC(x => ({ ...x, sets: v }))} />
        <Stepper label={t('Reps min')} value={c.targetRepsMin ?? Math.max(1, (c.reps || 10) - 2)} step={1} decimal={false}
          onChange={v => setC(x => ({ ...x, targetRepsMin: v }))} />
        <Stepper label={t('Reps max')} value={c.targetRepsMax ?? (c.reps || 10) + 2} step={1} decimal={false}
          onChange={v => setC(x => ({ ...x, targetRepsMax: v }))} />
      </> : <>
        <Stepper label={t('Sets')} value={c.sets} step={1} decimal={false} onChange={v => setC(x => ({ ...x, sets: v }))} />
        <Stepper label={t('Reps')} value={c.reps} step={1} decimal={false} onChange={v => setC(x => ({ ...x, reps: v }))} />
        <Stepper label={t('Weight ({0})', st.unit)} value={c.weight} step={2.5} onChange={v => setC(x => ({ ...x, weight: v }))} />
      </>}
    </div>
    {mode === 'reps' && repsRange && <div className="row cfgrow" style={{ marginBottom: 18 }}>
      <Stepper label={t('Weight ({0})', st.unit)} value={c.weight} step={2.5} onChange={v => setC(x => ({ ...x, weight: v }))} />
    </div>}
    {mode === 'time' && <div className="small dim" style={{ marginBottom: 18 }}>
      {t('A timer runs while you hold the set. Leave the weight at 0 for bodyweight holds.')}
    </div>}
    {mode === 'reps' && st.enableTrainingZones !== false && (() => {
      const suggested = c.targetZone ? suggestedWeightForZone(st, ex.id, c.targetZone, st.unit) : null
      return <div className="sect-b" style={{ marginBottom: 18 }}>
        <SelectRow title={t('Target zone')} sheetTitle={t('Target zone')} value={c.targetZone || ''}
          onChange={v => setC(x => ({ ...x, targetZone: v || undefined }))}
          options={[{ value: '', label: t('None') },
            ...ZONES.map(z => ({ value: String(z.id), label: z.short + ' · ' + t(z.label), subtitle: t('{0} reps', z.reps) }))]} />
        {suggested != null && <div className="small dim" style={{ margin: '6px 2px 0' }}>
          {t('≈ {0} {1} suggested, from this exercise’s current 1RM estimate', fmtNum(suggested), st.unit)}
        </div>}
      </div>
    })()}
    <ProgressionFields ex={ex} mode={mode} c={c} setC={setC} routine={routine} unit={st.unit} />
    <Button variant="primary" onClick={save}>{existing ? t('Save') : t('Add to routine')}</Button>
    {ex.custom && <><div style={{ height: 8 }} /><Button icon="pencil" onClick={() => { close(); customExSheet(ex) }}>{t('Edit or delete this exercise')}</Button></>}
    {onDelete && <><div style={{ height: 8 }} /><Button variant="danger" onClick={() => { close(); onDelete() }}>{t('Remove from routine')}</Button></>}
  </>
}
export const exConfigSheet = (ex, existing, onSave, onDelete, routine) => ui().openSheet(close => <ExConfig ex={ex} existing={existing} onSave={onSave} onDelete={onDelete} routine={routine} close={close} />)

/* ============================ glyph picker ============================ */
// Grouped by what the glyph means for a training day, so picking one is a scan
// of four short rows rather than a hunt through twenty loose icons.
// A routine/program can carry a real cover photo instead of a glyph (opts: { image, onImage } —
// current stored filename or null, and a callback for a new filename or null on removal). Only
// offered when the caller passes onImage — this sheet is reused elsewhere for glyph-only picks.
function GlyphPickerSheet({ cur, onPick, image, onImage }) {
  const toast = useUI(s => s.toast)
  const inputRef = useRef(null)
  const [busy, setBusy] = useState(false)
  const onFile = e => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setBusy(true)
    resizeImageFile(file).then(uploadImage).then(id => { setBusy(false); onImage(id) })
      .catch(err => { setBusy(false); toast(err.message) })
  }
  return <>
    <h3>{t('Pick an icon')}</h3>
    {onImage && <>
      <input ref={inputRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={onFile} />
      {image && <img src={mediaUrl(image)} alt="" style={{ width: '100%', height: 130, objectFit: 'cover', borderRadius: 12, marginBottom: 10 }} />}
      <div className="row" style={{ gap: 8, marginBottom: 16 }}>
        <Button icon="upload" disabled={busy} onClick={() => inputRef.current?.click()} style={{ flex: 1 }}>
          {image ? t('Change photo') : t('Use a photo instead')}</Button>
        {image && <Button variant="danger" disabled={busy} onClick={() => onImage(null)}>{t('Remove')}</Button>}
      </div>
    </>}
    {GLYPH_GROUPS.map(g => (
      <div key={g.key} style={{ marginBottom: 14 }}>
        <div className="sect-t" style={{ padding: '0 2px 7px' }}>{t(g.key)}</div>
        <div className="glyph-grid">
          {g.items.map(n => (
            <button key={n} className={'glyph-cell' + (n === cur ? ' on' : '')}
              onClick={() => onPick(n)} aria-label={n}>
              <Icon name={n} />
            </button>
          ))}
        </div>
      </div>
    ))}
    <div style={{ height: 4 }} />
  </>
}
export const glyphPicker = (current, onPick, opts = {}) => {
  const cur = glyphOf(current)
  const { image, onImage } = opts
  return ui().openSheet(close => <GlyphPickerSheet cur={cur} onPick={g => { close(); onPick(g) }}
    image={image} onImage={onImage ? (id => { close(); onImage(id) }) : null} />)
}

/* ============================ routine picker (for a program) ============================ */
// A short list, not a search — this only ever offers routines not already in some program, so
// it's picking a specific existing thing, not browsing.
export const routinePickerSheet = (routines, onPick) => ui().openSheet(close => <>
  <h3>{t('Add a routine')}</h3>
  <div className="list">
    {routines.map(r => <div key={r.id} className="item" onClick={() => { close(); onPick(r.id) }}>
      <span className="lrow-i"><Icon name={glyphOf(r.emoji)} /></span>
      <div className="grow"><div className="tt">{r.name}</div><div className="ss">{exCount(r.ex.length)}</div></div>
    </div>)}
  </div>
</>)

/* ============================ share / print / import a plan ============================ */

export const planToolsSheet = () => ui().openSheet(close => <PlanTools close={close} />)

function PlanTools({ close }) {
  const st = useStore(s => s.S)
  const user = useStore(s => s.user)
  const fileRef = useRef(null)
  const hasRoutines = (st.routines || []).some(r => r.ex && r.ex.length)

  const pickFile = ev => {
    const f = ev.target.files[0]; ev.target.value = ''; if (!f) return
    const rd = new FileReader()
    rd.onload = () => {
      try { const bundle = parsePlan(rd.result); close(); planImportSheet(bundle) }
      catch (e) { toast(t('Import failed: {0}', e.message)) }
    }
    rd.readAsText(f)
  }

  return <>
    <h3>{t('Share your plan')}</h3>
    <div className="muted small" style={{ marginBottom: 16 }}>{t('Put your week on paper, or bring in a plan from a friend.')}</div>
    {/* Printing a single routine/program lives on the item itself now (its own "Imprimir"
        button) — with dozens of routines, one "export everything" button here wasn't useful. */}
    {!MOBILE && <>
      <Button variant="primary" icon="download" onClick={() => {
        close(); printPlan(st, user?.name || '')
        celebrateBadges(evaluateBadgesIn(update, s => { s.badgeFlags = { ...(s.badgeFlags || {}), sharedRoutine: true } }))
      }} disabled={!hasRoutines}>{t('Print / Save as PDF')}</Button>
      <div className="dim small" style={{ margin: '7px 2px 0', lineHeight: 1.4 }}>{t('A clean one-page-per-plan printout — no exercise ever splits across a page.')}</div>
      {!hasRoutines && <div className="dim small" style={{ margin: '12px 2px 0' }}>{t('Add an exercise to a routine first — an empty plan has nothing to print.')}</div>}
      <div style={{ height: 12 }} />
    </>}
    <h4 className="sec">{t('Got a plan from a friend?')}</h4>
    <Button variant="ghost" icon="folder" onClick={() => fileRef.current?.click()}>{t('Import a plan file')}</Button>
    <input ref={fileRef} type="file" accept="application/json,.json" onChange={pickFile} hidden />
  </>
}

export const planImportSheet = bundle => ui().openSheet(close => <PlanImport bundle={bundle} close={close} />)

function PlanImport({ bundle, close }) {
  const [schedule, setSchedule] = useState(false)
  const apply = () => {
    update(s => mergePlan(s, bundle, { schedule }))
    close()
    toast(t('Added {0} routines to your plan', bundle.routineCount))
    nav('/plan')
  }
  return <>
    <h3>{bundle.name ? t('Import “{0}”', bundle.name) : t('Import this plan')}</h3>
    <div className="muted small" style={{ marginBottom: 14 }}>
      {t(bundle.routineCount === 1 ? '{0} routine' : '{0} routines', bundle.routineCount)}
      {' · ' + exCount(bundle.exerciseCount)}
      {bundle.scheduledDays > 0
        ? ' · ' + t(bundle.scheduledDays === 1 ? 'scheduled on {0} day' : 'scheduled on {0} days', bundle.scheduledDays)
        : ''}
    </div>
    <div className="dim small" style={{ marginBottom: 14, lineHeight: 1.4 }}>{t('These are added as new routines — nothing you already have is changed.')}</div>
    {bundle.dropped > 0 && <div className="small" style={{ color: 'var(--yellow)', marginBottom: 14, lineHeight: 1.4 }}>
      {t(bundle.dropped === 1
        ? '{0} exercise in the file isn’t in your library and was left out.'
        : '{0} exercises in the file aren’t in your library and were left out.', bundle.dropped)}
    </div>}
    {bundle.scheduledDays > 0 && <div className="row between" style={{ padding: '10px 2px', borderTop: '1px solid var(--sep)', borderBottom: '1px solid var(--sep)', marginBottom: 16, gap: 12 }}>
      <div><div className="tt" style={{ fontSize: 15 }}>{t('Use this weekly schedule')}</div><div className="small dim">{t('Replaces your current Mon–Sun assignments.')}</div></div>
      <Switch label={t('Use this weekly schedule')} checked={schedule} onChange={setSchedule} />
    </div>}
    <Button variant="primary" onClick={apply}>{t('Add to my plan')}</Button>
    <div style={{ height: 8 }} />
    <Button variant="ghost" className="dim" onClick={close}>{t('Cancel')}</Button>
  </>
}

/** Kicks off the file/camera picker, reads the routine, and — once matched against the
 * library — opens the review sheet. A thin wrapper so Plan.jsx can drop in a single button
 * without wiring the scan → match → review chain itself. */
export function scanRoutineSheet() {
  ui().openSheet(close => <ScanUpload
    scanFn={scanRoutine}
    label={t('Scan a routine')}
    busyLabel={t('Reading the routine…')}
    onResult={raw => { close(); scannedRoutineSheet(matchScannedRoutine(raw)) }}
  />)
}

// Same "review before it lands in your plan" shape as PlanImport above (a shared file from a
// friend) and CSV import's ImportSummary — this one's own wrinkle is that a scanned exercise
// name never just gets dropped when it doesn't match the library: it becomes a custom exercise
// instead, same as the CSV importer already does for a row it doesn't recognise.
function ScannedRoutineSummary({ bundle: initialBundle, close }) {
  const [bundle, setBundle] = useState(initialBundle)
  const [schedule, setSchedule] = useState(Object.keys(initialBundle.week || {}).length > 0)
  const exerciseCount = bundle.routines.reduce((n, r) => n + r.ex.length, 0)
  const choose = (exId, chosenId) => setBundle(b => applyPendingChoice(b, exId, chosenId))
  const apply = () => {
    update(s => mergePlan(s, bundle, { asProgram: schedule && bundle.routines.length > 1, programName: bundle.name }))
    close()
    toast(t('Added {0} routines to your plan', bundle.routines.length))
    nav('/plan')
  }
  return <>
    <h3>{t('Import “{0}”', bundle.name)}</h3>
    <div className="muted small" style={{ marginBottom: 14 }}>
      {t(bundle.routines.length === 1 ? '{0} routine' : '{0} routines', bundle.routines.length)}
      {' · ' + exCount(exerciseCount)}
    </div>
    <div className="dim small" style={{ marginBottom: 14, lineHeight: 1.4 }}>{t('These are added as new routines — nothing you already have is changed. Check the sets, reps and weight it read before you train from it.')}</div>
    <PendingExerciseChoices pendingChoices={bundle.pendingChoices} onChoose={choose} />
    {bundle.unmatchedNames.length > 0 && <>
      <h4 className="sec">{t('Not in the library — added as your own exercises')}</h4>
      <div className="mchips" style={{ marginBottom: 14 }}>
        {bundle.unmatchedNames.slice(0, 12).map(n => <span key={n} className="mchip">{n}</span>)}
        {bundle.unmatchedNames.length > 12 && <span className="mchip">+{bundle.unmatchedNames.length - 12}</span>}
      </div>
    </>}
    {Object.keys(bundle.week || {}).length > 0 && bundle.routines.length > 1 && <div className="row between" style={{ padding: '10px 2px', borderTop: '1px solid var(--sep)', borderBottom: '1px solid var(--sep)', marginBottom: 16, gap: 12 }}>
      <div><div className="tt" style={{ fontSize: 15 }}>{t('Group into a scheduled program')}</div><div className="small dim">{t('Uses the weekly schedule read off the page.')}</div></div>
      <Switch label={t('Group into a scheduled program')} checked={schedule} onChange={setSchedule} />
    </div>}
    <Button variant="primary" onClick={apply}>{t('Add to my plan')}</Button>
    <div style={{ height: 8 }} />
    <Button variant="ghost" className="dim" onClick={close}>{t('Cancel')}</Button>
  </>
}
const scannedRoutineSheet = bundle => ui().openSheet(close => <ScannedRoutineSummary bundle={bundle} close={close} />)

/* ============================ day override / assign ============================ */
function DayOverride({ iso, close }) {
  const st = useStore(s => s.S)
  const wd = new Date(iso + 'T12:00:00').getDay()
  const weeklyR = st.routines.find(r => r.id === activeWeek(st)[wd])
  const hasOvr = st.dayPlan[iso] !== undefined
  const effId = effectiveRoutineId(st, iso)
  const [noteText, setNoteText] = useState(() => dayNoteOf(st, iso) || '')
  const saveNote = value => {
    update(s => { s.dayNotes = setDayNote(s.dayNotes, iso, value) })
    setNoteText(value.trim().slice(0, DAY_NOTE_MAX).trim())
    toast(value.trim() ? t('Reason saved') : t('Reason removed'))
  }
  const set = v => {
    update(s => {
      s.dayPlan = clearRescheduleAtDate(s.dayPlan, iso)
      if (!v) delete s.dayPlan[iso]; else s.dayPlan[iso] = v
    })
    close()
    toast(v === '' ? t('Back to weekly plan') : v === 'rest' ? t('{0} set to rest', fmtDate(iso)) : t('{0} planned for {1}', (st.routines.find(r => r.id === v) || {}).name, fmtDate(iso)))
  }
  return <>
    <h3>{fmtDate(iso, true)}</h3>
    <DayHealthSummary d={iso} S={st} />
    <div className="muted small" style={{ marginBottom: 12 }}>{t('Weekly plan:')} {weeklyR ? weeklyR.name : t('Rest')}{hasOvr && <span style={{ color: 'var(--orange)' }}> · {t('changed for this day')}</span>}<br />{t('Sick, missed a day or want a different session? Pick what to train instead.')}</div>
    {iso < todayISO() && <div className="card" style={{ marginBottom: 12 }}>
      <div className="tt">{t('Reason for a missed day')}</div>
      <div className="muted small" style={{ marginTop: 4 }}>{t('Optional. A day with a reason is not counted as a missed workout.')}</div>
      <div className="row" style={{ gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
        {['Sick', 'Travelling', 'Injured'].map(reason => <Button key={reason} size="sm" variant={noteText === reason ? 'primary' : 'plain'} onClick={() => saveNote(reason)}>{t(reason)}</Button>)}
      </div>
      <div className="row" style={{ gap: 6, marginTop: 8 }}>
        <TextField className="grow" maxLength={DAY_NOTE_MAX} value={noteText} placeholder={t('Other reason')} onChange={e => setNoteText(e.target.value)} />
        <Button size="sm" onClick={() => saveNote(noteText)}>{t('Save')}</Button>
      </div>
    </div>}
    {iso <= todayISO() && <div className="list" style={{ marginBottom: 12 }}>
      <div className="item" onClick={() => { close(); pastWorkoutSheet(iso) }}>
        <span className="lrow-i" style={{ background: 'var(--surface-3)' }}><Icon name="history" /></span>
        <div className="grow"><div className="tt">{t('Log a workout for this day')}</div></div>
      </div>
    </div>}
    <div className="list">
      {st.routines.map(r => <div key={r.id} className="item" onClick={() => set(r.id)}>
        <span className="lrow-i"><Icon name={glyphOf(r.emoji)} /></span>
        <div className="grow"><div className="tt">{r.name}</div><div className="ss">{exCount(r.ex.length)}</div></div>
        {effId === r.id && <Icon name="check" className="accent" />}</div>)}
      <div className="item" onClick={() => set('rest')}><span className="lrow-i" style={{ background: 'var(--surface-3)' }}><Icon name="moon" /></span><div className="grow"><div className="tt">{t('Rest / skip this day')}</div></div>{effId === null && <Icon name="check" className="accent" />}</div>
      {hasOvr && <div className="item" onClick={() => set('')}><span className="lrow-i" style={{ background: 'var(--surface-3)' }}><Icon name="reset" /></span><div className="grow"><div className="tt">{t('Back to weekly plan')}</div></div></div>}
    </div>
  </>
}
export const dayOverrideSheet = iso => ui().openSheet(close => <DayOverride iso={iso} close={close} />)

function ExpressSessionSheet({ routineId, scheduleMeta, close }) {
  const st = useStore(s => s.S)
  const routine = st.routines.find(r => r.id === routineId)
  const [minutes, setMinutes] = useState(25)
  const preview = previewExpressSession(routine, minutes, st)
  if (!routine || !preview) return <div className="muted">{t('This session is no longer available.')}</div>
  const apply = () => {
    close()
    startFlow(routineId, { sessionRoutine: preview.routine, sessionPlan: preview.info, ...scheduleMeta })
  }
  return <>
    <h3>{t('How much time do you have?')}</h3>
    <div className="muted small" style={{ marginBottom: 12 }}>{routine.name} · {t('The original routine stays unchanged.')}</div>
    <Segmented value={minutes} onChange={setMinutes} options={[15, 25, 40].map(value => ({ value, label: `${value} min` }))} />
    <div className="card" style={{ marginTop: 14 }}>
      <div className="tt">{t('Preview')}</div>
      <div className="muted small" style={{ marginTop: 6 }}>{t('{0} exercises · about {1} min', preview.routine.ex.length, Math.ceil(preview.info.estimatedMin))}</div>
      {preview.info.removed.length > 0 && <div className="muted small" style={{ marginTop: 8 }}>{t('Removed accessories: {0}', preview.info.removed.map(x => nameFor(EXIDX[x.id]) || x.id).join(', '))}</div>}
      {preview.info.reducedSets.length > 0 && <div className="muted small" style={{ marginTop: 6 }}>{t('Reduced sets: {0}', preview.info.reducedSets.map(x => `${nameFor(EXIDX[x.id]) || x.id} ${x.from}→${x.to}`).join(', '))}</div>}
      {preview.info.removedDropSets.length > 0 && <div className="muted small" style={{ marginTop: 6 }}>{t('Optional drop sets removed first.')}</div>}
      <div className="muted small" style={{ marginTop: 6 }}>{t('Accessories are adjusted first to protect basic, priority and restricted exercises.')}</div>
      <div className="muted small" style={{ marginTop: 6 }}>{t('Accessory warm-ups may be shortened; main-exercise warm-ups stay.')}</div>
      {preview.info.supersets.length > 0 && <div className="muted small" style={{ marginTop: 6 }}>{t('Compatible accessories paired to save rest time.')}</div>}
      {preview.info.overBudget && <div className="progline warn" style={{ marginTop: 8 }}><Icon name="info" />{t('Priority exercises and restrictions are preserved, so this session may take longer.')}</div>}
      {preview.info.removed.length === 0 && preview.info.reducedSets.length === 0 && preview.info.removedDropSets.length === 0 && <div className="muted small" style={{ marginTop: 8 }}>{t('No exercises need to be cut for this duration.')}</div>}
    </div>
    <Button variant="primary" onClick={apply}>{t('Apply Express session')}</Button>
    <div style={{ height: 8 }} />
    <Button variant="plain" onClick={() => { close(); startFlow(routineId, scheduleMeta) }}>{t('Keep original')}</Button>
  </>
}
export function expressSessionSheet(routineId, scheduleMeta = {}) {
  return ui().openSheet(close => <ExpressSessionSheet routineId={routineId} scheduleMeta={scheduleMeta} close={close} />)
}

function WeekReorderSheet({ proposal, close }) {
  const st = useStore(s => s.S)
  const routine = st.routines.find(r => r.id === proposal.routineId)
  if (!routine) return <div className="muted">{t('This session is no longer available.')}</div>
  const apply = () => {
    const current = useStore.getState().S
    const fresh = weekReorderSuggestion(current, todayISO())
    if (!fresh || fresh.date !== proposal.date || fresh.target !== proposal.target || fresh.routineId !== proposal.routineId || fresh.expressAvailable) {
      close(); toast(t('The week changed. Review the schedule again.')); return
    }
    const next = applyWeekReorder(current.dayPlan, fresh)
    if (!next) { close(); toast(t('That day is no longer available.')); return }
    update(s => { s.dayPlan = next })
    close()
    toast(t('Week updated'))
  }
  const express = () => {
    close()
    expressSessionSheet(routine.id, { rescheduledFrom: proposal.date })
  }
  return <>
    <h3>{t('Rearrange week')}</h3>
    <div className="card">
      <div className="tt">{routine.name}</div>
      <div className="muted small" style={{ marginTop: 5 }}>{t('{0} → {1}', fmtDate(proposal.date), fmtDate(proposal.target))}</div>
      <div className="muted small" style={{ marginTop: 8 }}>{t('This day is free and leaves recovery time from nearby sessions.')}</div>
    </div>
    {proposal.expressAvailable
      ? <div className="muted small" style={{ marginBottom: 10 }}>{t('The full week has no suitable open day. You can use an Express version instead.')}</div>
      : null}
    {!proposal.expressAvailable && <><Button variant="primary" onClick={apply}>{t('Move session')}</Button><div style={{ height: 8 }} /></>}
    <Button variant={proposal.expressAvailable ? 'primary' : 'plain'} onClick={express}>{t('Choose an Express version')}</Button>
  </>
}
export function weekReorderSheet(proposal) {
  if (!proposal) return
  return ui().openSheet(close => <WeekReorderSheet proposal={proposal} close={close} />)
}

// Assigns one weekday within one program's own schedule (program.week) — the only routines
// offered are that program's own, since this is building that program's split, not the flat
// week (see lib/history.js's activeWeek for how a program's week ends up driving Home).
function DayAssign({ day, programId, close }) {
  const st = useStore(s => s.S)
  const program = (st.programs || []).find(p => p.id === programId)
  const routines = (program?.routineIds || []).map(rid => st.routines.find(r => r.id === rid)).filter(Boolean)
  const current = (program?.week || {})[day]
  const set = v => {
    update(s => {
      const p = (s.programs || []).find(x => x.id === programId)
      if (!p) return
      p.week = p.week || {}
      if (v) p.week[day] = v; else delete p.week[day]
    })
    close()
  }
  return <>
    <h3>{t(DAYN[day])}</h3>
    <div className="list">
      <div className="item" onClick={() => set('')}><span className="lrow-i" style={{ background: 'var(--surface-3)' }}><Icon name="moon" /></span><div className="grow"><div className="tt">{t('Rest day')}</div></div>{!current && <Icon name="check" className="accent" />}</div>
      {routines.map(r => <div key={r.id} className="item" onClick={() => set(r.id)}>
        <span className="lrow-i"><Icon name={glyphOf(r.emoji)} /></span>
        <div className="grow"><div className="tt">{r.name}</div><div className="ss">{exCount(r.ex.length)}</div></div>
        {current === r.id && <Icon name="check" className="accent" />}</div>)}
    </div>
  </>
}
export const dayAssignSheet = (day, programId) => ui().openSheet(close => <DayAssign day={day} programId={programId} close={close} />)

// The "…" on a program day's card (ProgramEdit.jsx) — everything beyond the card's own tap
// (view the assigned routine, or open the assign picker for an empty day).
function DayMenu({ day, programId, routine, close }) {
  const act = fn => () => { close(); fn() }
  const clearDay = () => update(s => {
    const p = (s.programs || []).find(x => x.id === programId)
    if (p?.week) delete p.week[day]
  })
  return <>
    <h3>{t(DAYN[day])}</h3>
    <div className="sect-b" style={{ marginTop: 10 }}>
      {routine && <Row icon="clipboard" iconTint="var(--indigo)" title={t('View full routine')} onClick={act(() => nav('/plan/r/' + routine.id))} />}
      <Row icon="shuffle" iconTint="var(--teal)" title={t('Change routine')} onClick={act(() => dayAssignSheet(day, programId))} />
      {routine && <Row icon="moon" iconTint="var(--red)" title={t('Mark as rest day')} danger onClick={act(clearDay)} />}
    </div>
  </>
}
export const dayMenuSheet = (day, programId, routine) => ui().openSheet(close => <DayMenu day={day} programId={programId} routine={routine} close={close} />)

/* ============================ workout detail ============================ */
// Zone 1 (easiest) through zone 5 (hardest) — same blue-through-red ramp used for effort
// elsewhere in the app, just five stops instead of three.
const HR_ZONE_COLOR = ['var(--blue)', 'var(--teal)', 'var(--green)', 'var(--orange)', 'var(--red)']

// Only rendered when an Apple Health import actually matched this session's start/end window
// against continuous heart-rate samples — see lib/import-csv.js's parseAppleHealth. Wrist HR
// during a lift is noisier than during steady cardio (motion artifacts), so this reads as a
// reasonable estimate of where the effort went, not a lab measurement.
function HRZoneBar({ hrZones }) {
  const { z, avg, max } = hrZones
  const total = z ? z.reduce((a, b) => a + b, 0) : 0
  return <div style={{ marginBottom: 14 }}>
    <div className="row between" style={{ marginBottom: 6 }}>
      <span className="dim small">{t('Heart rate')}</span>
      <span className="dim small">{t('avg')} {avg} · {t('max')} {max} bpm</span>
    </div>
    {z && total > 0 ? <>
      <div style={{ display: 'flex', height: 8, borderRadius: 4, overflow: 'hidden', background: 'var(--surface-2)' }}>
        {z.map((min, i) => min > 0 && <div key={i} style={{ width: (min / total * 100) + '%', background: HR_ZONE_COLOR[i] }} />)}
      </div>
      <div className="row" style={{ gap: 10, marginTop: 6, flexWrap: 'wrap' }}>
        {z.map((min, i) => min > 0 && <span key={i} className="dim small">
          <i style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 2, background: HR_ZONE_COLOR[i], marginRight: 4 }} />
          {t('Z{0}', i + 1)} {t('{0} min', min)}
        </span>)}
      </div>
    </> : <div className="dim small">{t('Add your birth date in Settings to split this into heart-rate zones.')}</div>}
  </div>
}

// That same calendar day's imported data, if any — steps that day and resting HR that day, plus
// whichever sleep record's wake-up date is this one (so a morning workout shows last night's
// sleep, an evening one shows this morning's — see parseAppleHealth's own wake-date attribution
// in lib/import-csv.js). A plain summary line, not another chart: this is one day's numbers next
// to one day's workout, not a trend.
function DayHealthSummary({ d, S }) {
  const steps = S.steps.find(x => x.d === d)
  const sleep = S.sleep.find(x => x.d === d)
  const hr = S.restingHR.find(x => x.d === d)
  if (!steps && !sleep && !hr) return null
  const parts = [
    steps && t('{0} steps', fmtNum(steps.v)),
    sleep && t('{0} h sleep', Math.round(sleep.v / 6) / 10),
    hr && t('{0} bpm resting', hr.v),
  ].filter(Boolean)
  return <div className="small dim" style={{ marginBottom: 14 }}>{t('That day:')} {parts.join(' · ')}</div>
}

function WorkoutDetail({ w: w0, close }) {
  const st = useStore(s => s.S)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(null)
  // Read live: unlinking cardio data below changes the stored workout while this is open.
  const w = st.workouts.find(x => x.id === w0.id) || w0
  const saveEdit = () => {
    try {
      update(s => {
        s.workouts = replaceWorkoutEntries(s.workouts, w.id, draft)
        s.exWeights = reconcileExerciseWeightCache(s.exWeights, s.workouts, w)
      })
      setEditing(false); setDraft(null); toast(t('Workout updated'))
    } catch { toast(t('Could not update workout')) }
  }
  return <>
    <h3>{w.name}</h3>
    {w.finishReason === 'inactivity_timeout' && <div className="muted small">{t('Automatically finished after inactivity')}</div>}
    <div className="muted small" style={{ marginBottom: 12 }}>{[fmtDate(w.d, true), ...durPart(w.end - w.start), fmtVol(w.vol, st.unit), ...(w.bw ? [fmtNum(w.bw) + ' ' + st.unit] : [])].join(' · ')}</div>
    <div className="muted small place-of-workout"><Icon name="mapPin" />{placeOfWorkout(w)}</div>
    {/* Cardio data from a real source (Health V2 / Fitness V1), apart from the strength log. A
        workout with only the legacy Apple-Health HR summary shows it through the same view. */}
    {fitnessOf(w) ? <FitnessSummary w={w} /> : w.hrZones && <HRZoneBar hrZones={w.hrZones} />}
    <DayHealthSummary d={w.d} S={st} />
    {w.src2j && <div className="t2-done-line left"><Icon name="play" />{t('Train with 2J')} · {t(w.src2j.name)}</div>}
    <GuidedSummary guided={w.guided} />
    {w.excludeFromProgression === true && <div className="card muted small" style={{ marginBottom: 12 }}>{t('Excluded from progression, PRs and performance trends. It still counts in your history.')}</div>}
    {editing && <div className="card" style={{ marginBottom: 14 }}>
      <div className="small dim" style={{ marginBottom: 10 }}>{t('Edit completed sets. Exercise identity stays unchanged.')}</div>
      {(draft || []).map((entry, ei) => <div key={entry.id} style={{ marginBottom: 12 }}>
        <strong>{EXIDX[entry.id] ? nameFor(EXIDX[entry.id]) : entry.id}</strong>
        {(() => {
          const fields = modeOf(entry.target || { id: entry.id }) === 'cardio' ? ['min', 'speed'] : modeOf(entry.target || { id: entry.id }) === 'time' ? ['sec', 'w'] : ['w', 'r']
          return entry.sets.map((set, si) => <div className="row" key={si} style={{ gap: 6, marginTop: 6 }}>
            {fields.map(field => <TextField key={field} aria-label={t(field === 'w' ? 'Weight' : field === 'r' ? 'Reps' : field === 'sec' ? 'Seconds' : field === 'min' ? 'Minutes' : 'Speed')} type="number" min="0" value={set[field] ?? ''} onChange={ev => setDraft(rows => rows.map((row, ri) => ri !== ei ? row : { ...row, sets: row.sets.map((x, xi) => xi === si ? { ...x, [field]: ev.target.value } : x) }))} />)}
            <button className="btn ghost" aria-label={t('Remove set')} disabled={entry.sets.length <= 1} onClick={() => setDraft(rows => rows.map((row, ri) => ri !== ei ? row : { ...row, sets: row.sets.filter((_, xi) => xi !== si) }))}>{t('Remove')}</button>
          </div>)
        })()}
        <Button size="sm" variant="ghost" onClick={() => setDraft(rows => rows.map((row, ri) => {
          if (ri !== ei) return row
          const prev = row.sets.at(-1) || {}
          const fields = modeOf(row.target || { id: row.id }) === 'cardio' ? ['min', 'speed'] : modeOf(row.target || { id: row.id }) === 'time' ? ['sec', 'w'] : ['w', 'r']
          return { ...row, sets: [...row.sets, { ...Object.fromEntries(fields.filter(k => prev[k] != null).map(k => [k, prev[k]])), done: true }] }
        }))}>{t('Add set')}</Button>
      </div>)}
      <div className="row"><Button variant="primary" onClick={saveEdit}>{t('Save changes')}</Button><Button variant="ghost" onClick={() => { setEditing(false); setDraft(null) }}>{t('Cancel')}</Button></div>
    </div>}
    {w.entries.map((e, i) => {
      const ex = EXIDX[e.id], sub = subOfEntry(e)
      return <div key={i} className="row" style={{ marginBottom: 12, alignItems: 'flex-start' }}>
        {ex && <Thumb ex={ex} />}
        <div className="grow"><div className="tt" style={{ fontWeight: 600 }}>{ex ? nameFor(ex) : (e.n || e.id)} {w.prs && w.prs.includes(e.id) && <span className="pr"><Icon name="trophy" />PR</span>}</div>
          <div className="ss">{e.sets.filter(s => s.done).map(s => setLabel(e.id, s, e.target)).join('  ·  ') || t('no sets')}</div>
          {sub && <div className="ss sub-line"><Icon name="shuffle" />{t('Instead of {0}: {1}', EXIDX[sub.from] ? nameFor(EXIDX[sub.from]) : sub.from, sub.why)}</div>}</div>
      </div>
    })}
    {!editing && <div className="row" style={{ flexWrap: 'wrap', marginBottom: 10 }}>
      <Button variant="ghost" onClick={() => { setDraft(w.entries.map(e => ({ ...e, sets: (e.sets || []).map(s => ({ ...s })) }))); setEditing(true) }}>{t('Edit workout')}</Button>
      {repeatableRoutineId(st, w) && <Button variant="ghost" icon="play" onClick={() => {
        // Same routine, started today. An unfinished workout already in progress comes first.
        const routineId = repeatableRoutineId(S(), w)
        if (!routineId) { toast(t('This routine no longer exists')); return }
        close()
        if (S().active) { confirmSheet({ title: t('You have a workout in progress'), message: t('Finish or discard it before starting another one.'), confirmText: t('Go to the workout'), onConfirm: () => nav('/workout') }); return }
        startFlow(routineId)
      }}>{t('Repeat today')}</Button>}
      {!MOBILE && <Button variant="ghost" icon="download" onClick={() => exportWorkoutFit(w, st.unit)}>{t('Export FIT')}</Button>}
      <Button variant="ghost" onClick={() => confirmSheet({ title: t(w.excludeFromProgression === true ? 'Include in progression?' : 'Exclude from progression?'), message: t('This changes performance metrics only. The workout stays in history and attendance.'), confirmText: t(w.excludeFromProgression === true ? 'Include' : 'Exclude'), onConfirm: () => { update(s => { s.workouts = setWorkoutExcluded(s.workouts, w.id, w.excludeFromProgression !== true); s.exWeights = reconcileExerciseWeightCache(s.exWeights, s.workouts, w) }); toast(t('Workout updated')) } })}>{t(w.excludeFromProgression === true ? 'Include in progression' : 'Exclude from progression')}</Button>
    </div>}
    <Button variant="danger" onClick={() => confirmSheet({ title: t('Delete workout?'), message: t('This removes it from your history for good.'), confirmText: t('Delete'), danger: true, onConfirm: () => {
      update(s => { s.workouts = s.workouts.filter(x => x.id !== w.id); s.exWeights = reconcileExerciseWeightCache(s.exWeights, s.workouts, w) })
      // v1.3.1 (A1 fix) — a normal sync no longer lets a workout actually disappear just
      // because a PUT doesn't mention it (server.js's own PUT /api/data comment); this explicit
      // call is the one real signal "delete this one for good."
      useStore.getState().deleteWorkoutOnServer(w.id)
      close(); toast(t('Workout deleted'))
    } })}>{t('Delete workout')}</Button>
  </>
}
export const workoutDetailSheet = w => ui().openSheet(close => <WorkoutDetail w={w} close={close} />)

// Plain browser download of one finished workout as a Garmin-compatible FIT file. The encoder
// is loaded on demand (lib/fit-export.js) so it stays out of the main bundle.
async function exportWorkoutFit(w, unit) {
  try {
    const { buildWorkoutFit, fitFileName } = await import('./lib/fit-export.js')
    const offsetMin = -new Date(w.start || Date.now()).getTimezoneOffset()
    const bytes = buildWorkoutFit(w, { unit, tzOffsetMinutes: offsetMin })
    const blob = new Blob([bytes], { type: 'application/octet-stream' })
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = fitFileName(w); a.click(); URL.revokeObjectURL(a.href)
  } catch (e) {
    toast(e?.code === 'FIT_NO_SETS' ? t('This workout has no strength sets to export') : t('Could not export the workout'))
  }
}

/* ============================ calendar ============================ */
function Calendar({ start, close }) {
  const st = useStore(s => s.S)
  const [cur, setCur] = useState(() => { const d = start ? new Date(start) : new Date(); d.setDate(1); return d })
  const y = cur.getFullYear(), mo = cur.getMonth()
  const byDay = {}
  st.workouts.forEach(w => (byDay[w.d] = byDay[w.d] || []).push(w))
  const startOffset = (new Date(y, mo, 1).getDay() + 6) % 7
  const daysIn = new Date(y, mo + 1, 0).getDate()
  const monthWs = st.workouts.filter(w => w.d.startsWith(y + '-' + String(mo + 1).padStart(2, '0')))
  const monthVol = monthWs.reduce((a, w) => a + (w.vol || 0), 0)
  const monthMs = monthWs.reduce((a, w) => a + Math.max(0, (w.end || w.start) - w.start), 0)
  const cells = []
  for (let i = 0; i < startOffset; i++) cells.push(<div key={'e' + i} />)
  for (let d = 1; d <= daysIn; d++) {
    const iso = y + '-' + String(mo + 1).padStart(2, '0') + '-' + String(d).padStart(2, '0')
    const ws = byDay[iso], effId = effectiveRoutineId(st, iso), ovr = st.dayPlan[iso] !== undefined
    const dotCls = ws ? 'done' : ovr && effId ? 'ovr' : effId ? 'plan' : ''
    cells.push(<button key={d} className={'cal-d' + (ws ? ' has' : '') + (iso === todayISO() ? ' today' : '')} onClick={() => {
      if (!ws) { close(); dayOverrideSheet(iso); return }
      if (ws.length === 1) { close(); workoutDetailSheet(ws[0]); return }
      close(); ui().openSheet(c2 => <><h3>{fmtDate(iso, true)}</h3><div className="list">{ws.map(w => <WorkoutRow key={w.id} w={w} onClick={() => { c2(); workoutDetailSheet(w) }} />)}</div></>)
    }}><span>{d}</span><i className={dotCls} /></button>)
  }
  return <>
    <div className="row between" style={{ marginBottom: 2 }}>
      <button className="iconbtn" onClick={() => setCur(new Date(y, mo - 1, 1))} aria-label={t('Previous month')}><Icon name="chevronLeft" /></button>
      <h3 style={{ margin: 0 }}>{t(MONTHS_LONG[mo])} {y}</h3>
      <button className="iconbtn" onClick={() => setCur(new Date(y, mo + 1, 1))} aria-label={t('Next month')}><Icon name="chevronRight" /></button>
    </div>
    <div className="small muted" style={{ textAlign: 'center' }}>{monthWs.length ? `${t(monthWs.length === 1 ? '{0} workout' : '{0} workouts', monthWs.length)} · ${fmtDur(monthMs)} · ${fmtVol(monthVol, st.unit)}` : t('No workouts this month')}</div>
    <div className="cal-grid">{['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map(l => <div key={l} className="cal-h">{t(l)}</div>)}{cells}</div>
    <div className="cal-legend">
      <span><i style={{ background: 'var(--acc)' }} />{t('Trained')}</span>
      <span><i style={{ background: 'var(--label-3)' }} />{t('Planned')}</span>
      <span><i style={{ background: 'var(--orange)' }} />{t('Rescheduled')}</span>
    </div>
    <div className="small dim" style={{ textAlign: 'center', marginTop: 10 }}>{t('Tap a trained day for details · tap any other day to plan a session')}</div>
  </>
}
export const calendarSheet = start => ui().openSheet(close => <Calendar start={start} close={close} />)

/* shared small workout row (used in lists) */
export function WorkoutRow({ w, onClick }) {
  const st = useStore(s => s.S)
  const glyph = glyphOf((st.routines.find(r => r.id === w.routineId) || {}).emoji)
  return <div className="item" onClick={onClick}>
    <span className="lrow-i" style={{ width: 34, height: 34, borderRadius: 8, fontSize: 19 }}><Icon name={glyph} /></span>
    <div className="grow"><div className="tt">{w.name}</div>
      <div className="ss">{[fmtDate(w.d, true), ...durPart(w.end - w.start), setsLabel(setsDone(w)), fmtVol(w.vol, st.unit), ...(w.gym?.id && w.gym.id !== '2j' ? [placeOfWorkout(w)] : [])].join(' · ')}</div></div>
    {w.prs && w.prs.length > 0 && <span className="pr"><Icon name="trophy" />{w.prs.length} PR</span>}
    <Icon name="chevronRight" className="chev" />
  </div>
}

/* ============================ actions sheet (Train tab entry point) ============================ */
// What tapping "Train" opens when nothing is already in progress — a resume in progress skips
// this entirely (TabBar.jsx goes straight to /workout instead). Each destination handles its own
// flow from here (the scheduled-workout chooser, freestyle straight in, or a dedicated screen).
function ActionsSheet({ close }) {
  const st = useStore(x => x.S)
  const act = fn => () => { close(); fn() }
  const premium = premiumState(st).active
  const showPremium = !!premium || allowedByAdmin('premium')
  // Premium: a running program opens its page, otherwise the catalogue. Train with 2J opens its own screen.
  const Tile = ({ icon, label, sub, onClick, tone = '', wide = false }) => <button type="button" className={'ax-tile ' + tone + (wide ? ' wide' : '')} onClick={onClick}>
    <span className="ax-ico"><Icon name={icon} /></span>
    <span className="ax-txt"><b>{label}</b>{sub && <small>{sub}</small>}</span>
  </button>
  return <div className="ax">
    <div className="ax-head"><h3>{t('Actions')}</h3><span>{t('Choose an action')}</span></div>
    <Tile wide tone="primary" icon="play" label={t('Start scheduled workout')} sub={t('Today’s plan')} onClick={act(() => nav('/workout'))} />
    <div className="ax-feat">
      {showPremium && <Tile tone="gold" icon="trophy" label={t('Premium training')} sub={premium ? t('Your program') : t('Catalogue')} onClick={act(() => nav(premium ? '/premium/active' : '/premium'))} />}
      {uxOn(st, 'train2j') && <Tile tone="green" icon="dumbbell" label={t('Train with 2J')} sub={t('Ready-made workouts')} onClick={act(() => nav('/train2j'))} />}
    </div>
    <div className="ax-grid">
      <Tile icon="shuffle" label={t('Start a freestyle workout')} onClick={act(() => startFlow(null))} />
      <Tile icon="history" label={t('Log a past workout')} onClick={act(() => pastWorkoutSheet())} />
      <Tile icon="clipboard" label={t('Start a test session')} onClick={act(() => nav('/tests'))} />
      <Tile icon="timer" label={t('Clock')} onClick={act(() => nav('/clock'))} />
      <Tile icon="figureRun" label={t('Stretching')} onClick={act(() => nav('/stretch'))} />
    </div>
  </div>
}
export const actionsSheet = () => ui().openSheet(close => <ActionsSheet close={close} />)

/* ============================ workout lifecycle ============================ */
export function startFlow(routineId, options = {}) {
  // A brand-new member sees the visual training guide once, right before the first real
  // workout (lib/workout-prefs.js) — then the normal flow continues exactly where it would have.
  if (shouldShowWorkoutGuide(S())) { openWorkoutGuide({ onDone: () => startFlow(routineId, options) }); return }
  if (!options.placed) {
    placeGate(options.sessionRoutine || S().routines.find(x => x.id === routineId) || null, place => startFlow(routineId, { ...options, ...place, placed: true }), { keepId: routineId })
    return
  }
  // The check-in is worth interrupting for when the weight curve is going stale, not every
  // single time — once there's a weigh-in within the last 15 days, walk straight into the
  // workout with whatever weight is already on file.
  if (hasRecentWeighIn(S())) { beginWorkout(routineId, null, options); return }
  bwSheet({ required: true, onDone: bw => beginWorkout(routineId, bw, options) })
}
export function beginWorkout(routineId, bw, options = {}) {
  const st = S()
  const r = routineId ? st.routines.find(x => x.id === routineId) : null
  // Exercises the gym has since hidden (out of equipment, retired from the floor) are left
  // out of the session entirely — this is what makes "hide" actually mean "not available",
  // not just "not offered for new picks" (buildRoutineEntries does this filtering + the
  // prescription-per-exercise work, shared with beginPastWorkout below and the Bunker kiosk).
  const sessionRoutine = options.sessionRoutine || r
  const built = markSubs(buildRoutineEntries(st, sessionRoutine, { all: options.all }), options.subs)
  const warmups = shortenExpressWarmups(built, options.sessionPlan)
  const entries = warmups.entries
  const skipped = (sessionRoutine ? sessionRoutine.ex.length : 0) - built.length
  // Guided blocks (circuit/intervals/HIIT/mobility — Constructor V2.1): their labels and timing ride
  // along so the session can run them paced; everything else about the session is unchanged.
  const guidedBlocks = guidedBlocksOf(sessionRoutine)
  const movedFrom = options.rescheduledFrom || movedFromForDate(st, todayISO(), routineId)
  const sessionPlan = options.sessionPlan ? { ...options.sessionPlan, shortenedWarmups: warmups.shortenedWarmups } : null
  update(s => {
    s.active = { id: uid(), d: todayISO(), start: Date.now(), gym: pinSessionPlace(s), routineId, name: r ? r.name : t('Freestyle'), bw: bw || null, cur: 0, entries,
      ...(guidedBlocks.length ? { guidedBlocks } : {}),
      ...(sessionPlan ? { sessionPlan } : {}),
      ...(movedFrom ? { rescheduledFrom: movedFrom } : {}) }
  })
  useUI.getState().stopRest()
  nav('/workout')
  if (skipped) toast(t('{0} exercise(s) skipped — not currently available', skipped))
}
/* ---- Entrena con 2J: an official guided routine, started as a free session from a snapshot ----
   Same path as beginWorkout (buildRoutineEntries, guided blocks, Workout V2 and the guided runner):
   nothing about the member's program, week, dayPlan or routines changes. `src2j` remembers which
   official routine this was, so the finished workout (real history) can say so. */
export function startOfficialRoutine(r, programContext = null, place = null) {
  const st = S()
  if (st.active) {
    confirmSheet({ title: t('You have a workout in progress'), message: t('Finish or discard it before starting another one.'),
      confirmText: t('Go to the workout'), onConfirm: () => nav('/workout') })
    return
  }
  if (shouldShowWorkoutGuide(st)) { openWorkoutGuide({ onDone: () => startOfficialRoutine(r, programContext) }); return }
  if (!place) { placeGate(routineSnapshot(r, t), next => startOfficialRoutine(r, programContext, next), { keepId: 'official:' + r.id }); return }
  if (hasRecentWeighIn(st)) { beginOfficialWorkout(r, null, programContext, place); return }
  bwSheet({ required: true, onDone: bw => beginOfficialWorkout(r, bw, programContext, place) })
}
export function beginOfficialWorkout(r, bw, programContext = null, place = null) {
  const st = S()
  const snap = place?.sessionRoutine || routineSnapshot(r, t)
  const entries = markSubs(buildRoutineEntries(st, snap, { all: place?.all }), place?.subs)
  const skipped = snap.ex.length - entries.length
  const guidedBlocks = guidedBlocksOf(snap)
  update(s => {
    s.active = { id: uid(), d: todayISO(), start: Date.now(), gym: pinSessionPlace(s), routineId: null, name: snap.name, bw: bw || null, cur: 0, entries,
      ...(guidedBlocks.length ? { guidedBlocks } : {}),
      src2j: { id: r.id, name: r.name, category: r.category, v: r.seedVersion || null, ...(programContext ? { program: { ...programContext } } : {}) } }
  })
  useUI.getState().stopRest()
  nav('/workout')
  if (skipped) toast(t('{0} exercise(s) skipped — not currently available', skipped))
}
/* ---- Premium Training Programs: the next session of the running program, started as a normal workout ----
   Same path as every other session (Workout V2, finish payload, history); `premium` carries where it came from so the
   program moves on by itself when it is saved, and nothing about the member's routines, plan or past workouts changes. */
export function startPremiumSession(place = null) {
  const st = S()
  if (st.active) {
    confirmSheet({ title: t('You have a workout in progress'), message: t('Finish or discard it before starting another one.'),
      confirmText: t('Go to the workout'), onConfirm: () => nav('/workout') })
    return
  }
  const view = runningView(st)
  if (!view || !view.plan) return
  if (view.inst.status === 'paused') { toast(t('Resume the program to train')); return }
  if (view.missing.length) { toast(t('Set your Training Max first')); nav('/premium/active'); return }
  if (shouldShowWorkoutGuide(st)) { openWorkoutGuide({ onDone: () => startPremiumSession() }); return }
  // A Premium method is its exercises: it is never adapted on its own. The member sees what is missing and decides (each exercise can still be changed inside).
  if (!place?.placed) { placeGate({ ex: view.plan.blocks.filter(b => b.kind !== 'blocked' && b.exercise).map(b => ({ id: b.exercise })) }, next => startPremiumSession(next), { fixed: true, keepId: 'premium:' + view.inst.id }); return }
  if (hasRecentWeighIn(st)) { beginPremiumWorkout(null, place); return }
  bwSheet({ required: true, onDone: bw => beginPremiumWorkout(bw, place) })
}
export function beginPremiumWorkout(bw, place = null) {
  const st = S()
  const view = runningView(st)
  if (!view?.plan) return
  const entries = premiumEntries(st, view.plan, { unit: view.inst.methodState.unit, warmups: st.warmupEnabled !== false, all: !!place?.all })
  update(s => {
    s.active = { id: uid(), d: todayISO(), start: Date.now(), gym: pinSessionPlace(s), routineId: null, name: premiumProgramName(view.inst) + ' · ' + premiumScheduleText(view.plan.title), bw: bw || null, cur: 0, entries,
      premium: originOf(view.inst, view.plan) }
  })
  useUI.getState().stopRest()
  nav('/workout')
}
// A workout logged after the fact — same session shape as a live one (Workout.jsx's
// ActiveWorkout drives both from S.active), just dated in the past and flagged `past` so the UI
// skips everything that only makes sense in real time: the rest timer, the live-presence ping,
// and the "confirm your working weight" prompt. No body-weight check-in either — that sheet
// always asks for TODAY's weight, the wrong question for a backdated session. `end` is
// precomputed from the chosen start time + duration, since doFinishWorkout can no longer just
// stamp Date.now() as the end of a session that didn't just happen.
export function beginPastWorkout(routineId, iso, time, durMin, placeId = '') {
  const st = S()
  const r = routineId ? st.routines.find(x => x.id === routineId) : null
  // A log of the past keeps every exercise and every weight as they were: where it was done is what the member says, or nothing.
  const entries = buildRoutineEntries({ ...st, gymProfiles: undefined }, r, { all: true, fit: false })
  const place = gymProfilesOf(st).find(p => p.id === placeId)
  const start = new Date(iso + 'T' + (time || '12:00') + ':00').getTime()
  const end = start + Math.max(5, Number(durMin) || 45) * 60000
  update(s => {
    s.active = { id: uid(), d: iso, start, end, past: true, ...(place ? { gym: { id: place.id, name: place.name, type: place.type } } : {}), routineId, name: r ? r.name : t('Freestyle'), bw: null, cur: 0, entries }
  })
  nav('/workout')
}
function PastWorkoutSheet({ presetDate, close }) {
  const st = useStore(s => s.S)
  const [iso, setIso] = useState(presetDate || todayISO())
  const [time, setTime] = useState('18:00')
  const [dur, setDur] = useState(45)
  const [routineId, setRoutineId] = useState('')
  const [placeId, setPlaceId] = useState('')
  const routineOpts = [{ value: '', label: t('From scratch (pick exercises)') }, ...st.routines.map(r => ({ value: r.id, label: r.name }))]
  const go = () => {
    if (!iso || iso > todayISO()) { toast(t('Pick a date that isn’t in the future')); return }
    close()
    beginPastWorkout(routineId || null, iso, time, dur, placeId)
  }
  return <>
    <h3>{t('Log a past workout')}</h3>
    <div className="muted small" style={{ marginBottom: 14, lineHeight: 1.5 }}>{t('Fill in what you actually did — no rest timer, nothing forced live.')}</div>
    <div style={{ marginBottom: 10 }}>
      <div className="dim small" style={{ marginBottom: 4 }}>{t('Date')}</div>
      <input type="date" className="input" value={iso} max={todayISO()} disabled={!!presetDate} onChange={e => setIso(e.target.value)} />
    </div>
    <div className="row" style={{ gap: 10, marginBottom: 10 }}>
      <div style={{ flex: 1 }}>
        <div className="dim small" style={{ marginBottom: 4 }}>{t('Start time (optional)')}</div>
        <input type="time" className="timef" value={time} onChange={e => setTime(e.target.value)} />
      </div>
      <div style={{ flex: 1 }}>
        <div className="dim small" style={{ marginBottom: 4 }}>{t('Duration (min)')}</div>
        <input type="number" inputMode="numeric" className="input" min={5} max={600} value={dur} onChange={e => setDur(e.target.value)} />
      </div>
    </div>
    <SelectRow title={t('Routine')} value={routineId} options={routineOpts} onChange={setRoutineId} sheetTitle={t('Routine')} />
    <SelectRow title={t('Training place')} value={placeId} options={[{ value: '', label: t('Not recorded') }, ...gymProfilesOf(st).map(p => ({ value: p.id, label: t(p.name) }))]} onChange={setPlaceId} sheetTitle={t('Training place')} />
    <div style={{ height: 14 }} />
    <Button variant="primary" onClick={go}>{t('Continue')}</Button>
  </>
}
export const pastWorkoutSheet = presetDate => ui().openSheet(close => <PastWorkoutSheet presetDate={presetDate} close={close} />)

/* ============================ effort picker (RPE/RIR bottom sheet) ============================ */
// Replaces the old inline +/- stepper for effort (Workout.jsx's `col3`) — a felt intensity is a
// judgment call read off a described scale, not a number worth nudging by 0.5 in a tiny box.
// Operates on whichever scale the profile logs (kind: 'rir' | 'rpe'); the emoji/description
// table (history.js's EFFORT_FEEL) is written in RPE and read for RIR through its RPE
// equivalent (feelFor), so the two scales never need two tables that could drift apart.
function EffortPicker({ kind, current, onPick, close }) {
  const e = EFFORT[kind]
  const [v, setV] = useState(current ?? (kind === 'rpe' ? 8 : 2))
  const feel = feelFor(kind, v)
  const color = effortColor(kind === 'rpe' ? 10 - v : v)
  const step = dir => setV(x => {
    const n = Math.round((x + dir * e.step) * 100) / 100
    return dir > 0 ? Math.min(e.max, n) : Math.max(e.min, n)
  })
  return <>
    <h3>{t('How hard was that set?')}</h3>
    <div style={{ textAlign: 'center', padding: '6px 0 10px' }}>
      <div style={{ fontSize: 58, lineHeight: 1 }}>{feel.emoji}</div>
      <div style={{ fontSize: 40, fontWeight: 700, letterSpacing: '-.02em', margin: '10px 0 2px' }}>
        {fmtNum(v)} <span className="dim" style={{ fontSize: 18, fontWeight: 500 }}>{e.hd}</span>
      </div>
      <div className="small" style={{ color: EFFORT_COLOR_VAR[color], fontWeight: 600, minHeight: 34, lineHeight: 1.3 }}>{t(feel.label)}</div>
    </div>
    <div className="v3-eff-quick" role="group" aria-label={t('Quick effort')}>
      {EFFORT_QUICK[kind].map(q => <button key={q} type="button" className={'v3-eff-chip c-' + effortColor(kind === 'rpe' ? 10 - q : q) + (v === q ? ' on' : '')} aria-pressed={v === q} onClick={() => setV(q)}>
        <span aria-hidden="true">{feelFor(kind, q).emoji}</span><b>{q}</b></button>)}
    </div>
    <div className="bwstep">
      <button className="bw-pm" aria-label={t('Decrease')} onClick={() => step(-1)}><Icon name="minus" /></button>
      <div className="bw-read" style={{ fontSize: 28 }}>{fmtNum(v)}</div>
      <button className="bw-pm" aria-label={t('Increase')} onClick={() => step(1)}><Icon name="plus" /></button>
    </div>
    <Slider value={v} min={e.min} max={e.max} step={e.step} onChange={setV} />
    <div style={{ height: 14 }} />
    <Button variant="primary" onClick={() => { onPick(v); close() }}>{t('Save')}</Button>
    {current != null && <><div style={{ height: 8 }} /><Button variant="ghost" className="dim" onClick={() => { onPick(null); close() }}>{t('Clear')}</Button></>}
  </>
}
export const effortSheet = (kind, current, onPick) => ui().openSheet(close => <EffortPicker kind={kind} current={current} onPick={onPick} close={close} />, { kind: 'center' })

// A set's type — see history.js's `workingSets` for what each one actually changes about how
// the set counts (progression, volume, recovery, carry-forward). 'normal' is stored as no
// `type` at all, matching every optional set field's "absent = default" convention.
export const SET_TYPES = ['normal', 'warmup', 'failure', 'drop']
export const SET_TYPE_LABEL = { normal: 'Normal set', warmup: 'Warmup set', failure: 'Failure set', drop: 'Drop set' }
export const SET_TYPE_DESC = {
  normal: 'A straight working set — counts everywhere.',
  warmup: 'Doesn’t count toward volume, recovery or your next prescription.',
  failure: 'A working set taken to failure — fills in RIR 0 / RPE 10 if you haven’t rated it yet.',
  drop: 'A continuation at a lower weight, right after the set before it — doesn’t carry weight forward either way.'
}
function SetTypeSheet({ current, close, onPick, onDelete }) {
  const cur = current || 'normal'
  return <>
    <h3>{t('Set type')}</h3>
    <div className="sect-b">
      {SET_TYPES.map(k => <button key={k} className="lrow tap" onClick={() => { onPick(k === 'normal' ? null : k); close() }}>
        <span className="lrow-m"><span className="lrow-t">{t(SET_TYPE_LABEL[k])}</span><span className="lrow-s">{t(SET_TYPE_DESC[k])}</span></span>
        {cur === k && <Icon name="check" className="lrow-k" />}
      </button>)}
    </div>
    <div style={{ height: 10 }} />
    <Button variant="danger" icon="trash" onClick={() => { onDelete(); close() }}>{t('Delete this set')}</Button>
  </>
}
export const setTypeSheet = (current, onPick, onDelete) => ui().openSheet(close => <SetTypeSheet current={current} onPick={onPick} onDelete={onDelete} close={close} />)

// What to actually load on the bar for one working set — shown on tap rather than as a row icon
// (see BarbellPlates.jsx), so the drawing gets room to be legible instead of squeezed into a
// stepper row. Interactive in both directions a member might reach for it: from a set (a real
// weight and an onApply that writes back through the same onField pipeline the +/- steppers and
// typing already use), or standalone (Settings' own entry — no onApply, weight starts wherever
// the caller likes and is freely editable either way).
// A small, local picker sheet for the bar-type row below — SelectRow's own default rendering
// always shows the matched option's full label as the row's value ("Olympic bar (20kg)"), but
// the "Starting weight" row wants the name and the weight as two separate columns instead, so
// it opens this directly rather than going through SelectRow.
function barTypeSheet(value, onChange, bars) {
  ui().openSheet(close => <>
    <h3>{t('Bar type')}</h3>
    <div className="sect-b">
      {BARBELL_TYPES.map(b => (
        <button key={b.id} className="lrow tap" onClick={() => { close(); onChange(b.id) }}>
          <span className="lrow-m"><span className="lrow-t">{t(b.label)}</span></span>
          {bars?.[b.id] != null && bars[b.id] !== b.kg && <span className="lrow-v">{t('Here: {0}', fmtNum(bars[b.id]) + ' ' + (useStore.getState().S.unit || 'kg'))}</span>}
          {b.id === value && <Icon name="check" className="lrow-k" />}
        </button>
      ))}
    </div>
  </>)
}
function PlatesSheet({ weight: initWeight, unit, barId: initBarId, onApply, onBarChange, close }) {
  const st = useStore(s => s.S)
  const [weight, setWeight] = useState(initWeight)
  const [barId, setBarIdLocal] = useState(initBarId || 'olympic')
  // Opened from a set (Workout.jsx), the bar picked here is remembered for that exercise.
  const setBarId = id => { setBarIdLocal(id); onBarChange?.(id) }
  // "Fewer changes" (below) only makes sense once the target has actually moved away from
  // where the sheet opened — with nothing to diff against yet it's silently ignored either way.
  const [minChange, setMinChange] = useState(false)
  const [editingPlates, setEditingPlates] = useState(false)
  // The bar-type picker and the available-plates editor only apply to kg — none of the named
  // bars has an established pound convention worth inventing, and BarbellPlates' lb set has no
  // "what's on your rack" editor either, so an lb profile keeps its plain 45lb/full-set default.
  // A place that says what it has (its bars, and how many plates of each) is what the calculator works with there; otherwise, the general list below.
  const { profile: place, inv } = placeNow(st)
  const stock = inv?.plates || null
  const barW = inv?.bars?.[barId] ?? (unit === 'lb' ? undefined : (BARBELL_TYPES.find(b => b.id === barId)?.kg ?? 20))
  const available = stock || (unit === 'lb' ? null : (st.availablePlates || DEFAULT_AVAILABLE_KG))
  const reachable = stock ? barLoads(barW ?? 45, stock) : null
  const step = dir => setWeight(w => reachable ? stepInList(reachable, w, dir) : Math.max(0, Math.round((w + dir * 2.5) * 100) / 100))
  const result = (minChange && weight !== initWeight)
    ? plateBreakdownMinChange(initWeight, weight, unit, barW, available)
    : plateBreakdown(weight, unit, barW, available)
  const { plates, perSide, leftover } = result
  const groups = groupPlates(plates)
  const exact = leftover <= 0.01
  const bar = BARBELL_TYPES.find(b => b.id === barId)
  const barShortLabel = bar ? t(bar.label).replace(/\s*\([^)]*\)\s*$/, '') : ''
  const togglePlate = w => update(s => {
    const cur = (s.availablePlates || DEFAULT_AVAILABLE_KG).slice()
    const i = cur.indexOf(w)
    i === -1 ? cur.push(w) : cur.splice(i, 1)
    s.availablePlates = cur
  })

  return <div className="platessheet">
    <div className="ps-head">
      <button className="iconbtn ps-step" aria-label={t('Decrease')}
        onClick={() => step(-1)}><Icon name="minus" /></button>
      <span className="ps-w"><NumberField value={weight} onChange={v => setWeight(v ?? 0)} />{unit}</span>
      <button className="iconbtn ps-step" aria-label={t('Increase')}
        onClick={() => step(1)}><Icon name="plus" /></button>
    </div>
    <div className="ps-sub">{perSide > 0 ? t('{0} {1} per side', fmtNum(perSide), unit) : t('Bar only')}</div>

    <div className="row" style={{ justifyContent: 'center', margin: '14px 0 8px' }}>
      <BarbellPlates weight={weight} unit={unit} barW={barW} available={available} height={140} />
    </div>
    {exact
      ? <div className="ps-exact"><Icon name="checkCircle" />{t('Exact weight')}</div>
      : <div className="ps-exact warn"><Icon name="info" />{t('Closest with these plates: {0} {1} ({2} {1} short)', fmtNum(weight - leftover), unit, fmtNum(leftover))}</div>}
    {!exact && reachable && (() => {
      const near = [reachable.filter(w => w < weight).at(-1), reachable.find(w => w > weight)].filter(w => w != null)
      return <div className="ps-near"><span>{t('Loads you can build here:')}</span>{near.map(w => <button key={w} className="chip" onClick={() => setWeight(w)}>{w.toLocaleString(dateLocale(), { maximumFractionDigits: 2 })} {unit}</button>)}</div>
    })()}

    <div className="ps-row-head">
      <h4 className="sec" style={{ margin: 0 }}>{t('Per side')}</h4>
      <button className={'ps-minchange' + (minChange ? ' on' : '')} onClick={() => setMinChange(v => !v)}>
        <Icon name="shuffle" />{t('Fewer changes')}
      </button>
    </div>
    {groups.length
      ? <div className="ps-chips">{groups.map(g => <div key={g.w} className="ps-chip">
          <span className="ps-dot" style={{ background: g.color, borderColor: g.outline ? 'var(--sep)' : 'transparent' }} />
          {t('{0} x {1} {2}', g.count, fmtNum(g.w), unit)}
        </div>)}</div>
      : <div className="dim small">{t('Bar only — no plates needed.')}</div>}

    {stock && <>
      <h4 className="sec">{t('Plates at {0}', t(place.name))}</h4>
      <div className="ps-palette">{Object.entries(stock).map(([w, q]) => [Number(w), q]).sort((a, b) => a[0] - b[0]).map(([w, q]) => {
        const p = KG_PLATES.find(x => x.w === w)
        return <span key={w} className={'ps-plate' + (q < 2 ? ' off' : '')}>
          <span className="ps-plate-c" style={{ background: p?.color || 'var(--label3)', borderColor: p?.outline ? 'var(--sep)' : 'transparent' }} />
          <span className="ps-plate-l">{w.toLocaleString(dateLocale(), { maximumFractionDigits: 2 })} × {q}</span>
        </span>
      })}</div>
    </>}
    {available && !stock && <>
      <div className="ps-row-head">
        <h4 className="sec" style={{ margin: 0 }}>{t('Available weights')}</h4>
        <button className="ps-editbtn" onClick={() => setEditingPlates(v => !v)}>{editingPlates ? t('Done') : t('Edit')}</button>
      </div>
      <div className="ps-palette">
        {(unit === 'lb' ? [] : [...KG_PLATES].reverse()).map(p => {
          const on = available.includes(p.w)
          return <button key={p.w} className={'ps-plate' + (on ? '' : ' off') + (editingPlates ? ' editing' : '')}
            disabled={!editingPlates} onClick={() => togglePlate(p.w)}>
            <span className="ps-plate-c" style={{ background: p.color, borderColor: p.outline ? 'var(--sep)' : 'transparent' }} />
            {/* fmtNum rounds to one decimal — fine for a logged weight, but it would flatten
                the 1.25kg micro-plate down to "1,3". This label needs its real two decimals. */}
            <span className="ps-plate-l">{p.w.toLocaleString(dateLocale(), { maximumFractionDigits: 2 })}</span>
          </button>
        })}
      </div>
    </>}

    {unit !== 'lb' && <>
      <h4 className="sec">{t('Starting weight')}</h4>
      <Row icon="barbell" title={barShortLabel} value={fmtNum(barW) + ' ' + unit} accessory="chevron"
        onClick={() => barTypeSheet(barId, setBarId, inv?.bars)} />
    </>}

    {onApply && <Button variant="primary" style={{ marginTop: 18, width: '100%' }}
      onClick={() => { onApply(weight - Math.max(0, leftover)); close() }}>{t('Apply to set')}</Button>}
  </div>
}
// onBarChange (optional) receives the bar the member picks in this sheet; Workout.jsx uses it to
// remember that bar for the exercise. It must be forwarded here or the choice is never saved.
export const platesSheet = (weight, unit, onApply, barId, onBarChange) =>
  ui().openSheet(close => <PlatesSheet weight={weight} unit={unit} onApply={onApply} barId={barId} onBarChange={onBarChange} close={close} />, { wide: true })

/* ============================ per-exercise "…" menu (routine editor) ============================ */
// Every action beyond what tapping the row itself already does (open exConfigSheet for
// sets/reps/weight/progression). Video/history need nothing but `ex`, so they're handled right
// here; everything that actually mutates the routine (`replace`, `superset`, `dropset`, `notes`,
// `remove`, the two "and don't recommend" variants) is a plain callback RoutineEdit.jsx injects —
// same shape as exConfigSheet's onSave/onDelete — so this sheet carries no routine-editing logic
// of its own, only the menu chrome.
function ExerciseMenu({ ex, entry, close, actions }) {
  const act = fn => () => { close(); fn() }
  return <>
    <h3>{nameFor(ex)}</h3>
    <div className="sect-b" style={{ marginTop: 10 }}>
      <Row icon="shuffle" iconTint="var(--indigo)" title={t('Replace')} onClick={act(actions.onReplace)} />
      <Row icon="chartLine" iconTint="var(--purple)" title={t('Change rep progression')} onClick={act(actions.onProgression)} />
      <Row icon="link" iconTint="var(--teal)" title={entry.sg ? t('Leave superset') : t('Add to superset')} onClick={act(actions.onSuperset)} />
      <Row icon="arrowDown" iconTint="var(--blue)" title={entry.dropset ? t('Remove dropset') : t('Add dropset')} onClick={act(actions.onDropsetToggle)} />
      <Row icon="arrowDown" iconTint="var(--blue)" title={entry.backoff ? t('Remove back-off sets') : t('Add back-off sets')} onClick={act(actions.onBackoffToggle)} />
      <Row icon="chartLine" iconTint="var(--blue)" title={entry.pyramid ? t('Remove pyramid sets') : t('Add pyramid sets')} onClick={act(actions.onPyramidToggle)} />
      <Row icon="play" iconTint="var(--pink)" title={t('Video and instructions')} onClick={act(() => exerciseDetailSheet(ex))} />
      <Row icon="history" iconTint="var(--green)" title={t('Exercise history')} onClick={act(() => nav('/stats?ex=' + ex.id))} />
      <Row icon="clipboard" iconTint="var(--yellow)" title={t('Routine notes')} onClick={act(actions.onNotes)} />
    </div>
    <div className="sect-b" style={{ marginTop: 14 }}>
      <Row icon="shuffle" iconTint="var(--red)" title={t('Replace and don’t recommend')} danger onClick={act(actions.onReplaceExclude)} />
      <Row icon="trash" iconTint="var(--red)" title={t('Remove from workout')} danger onClick={act(actions.onRemove)} />
      <Row icon="ban" iconTint="var(--red)" title={t('Remove and don’t recommend')} danger onClick={act(actions.onRemoveExclude)} />
    </div>
  </>
}
export const exerciseMenuSheet = (ex, entry, actions) => ui().openSheet(close => <ExerciseMenu ex={ex} entry={entry} actions={actions} close={close} />)

// Free-text note on one routine entry — "setup, cues, anything you want to remember" for THIS
// slot in THIS routine, same idea as a custom exercise's own description but per placement
// rather than per exercise, since the same exercise can want a different reminder in different
// routines (e.g. "go lighter, this is the fatigue day" vs "this is the PR attempt day").
function ExerciseNotes({ ex, entry, close, onSave }) {
  const [note, setNote] = useState(entry.note || '')
  return <>
    <h3>{t('Routine notes')} — {nameFor(ex)}</h3>
    <TextArea rows={4} maxLength={500} placeholder={t('Setup, cues, anything you want to remember for this exercise')}
      value={note} onChange={e => setNote(e.target.value)} />
    <div style={{ height: 14 }} />
    <Button variant="primary" onClick={() => { close(); onSave(note.trim()) }}>{t('Save')}</Button>
  </>
}
export const exerciseNotesSheet = (ex, entry, onSave) => ui().openSheet(close => <ExerciseNotes ex={ex} entry={entry} onSave={onSave} close={close} />)

// V3 — traceability for a trainer-assigned routine/program: past versions, newest first, each
// just a date and a same-shape summary line (exercise count for a routine, routine count for a
// program). A routine that ended a stage (lib/next-routine.js on the server) also shows its dates and
// how it went. `restore` ({ sync, onRestored }) offers to put a routine back; without it, read-only. `kind` picks which fetch/summary shape to use; the two are similar enough not to
// warrant two near-identical sheets.
function VersionHistory({ kind, memberId, id, restore, close }) {
  const [data, setData] = useState(null)
  const [err, setErr] = useState('')
  useEffect(() => {
    const fetchFn = kind === 'program' ? fetchProgramVersions : fetchRoutineVersions
    fetchFn(memberId, id).then(setData).catch(e => setErr(e.message))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const cycleOf = c => {
    const all = Object.values(c.results || {}), n = s => all.filter(x => x.status === s).length
    return [t('From {0} to {1}', fmtDate(c.from || c.to), fmtDate(c.to)), t('{0} sessions', c.sessions), n('up') && t('{0} went up', n('up')), n('stalled') && t('{0} got stuck', n('stalled'))].filter(Boolean).join(' · ')
  }
  const recover = v => confirmSheet({ title: t('Recover this routine?'), message: t('It takes the place of the current one, which is kept here too. Workouts are not touched.'), confirmText: t('Recover'),
    onConfirm: () => restoreRoutine(memberId, id, v.versionedAt, restore.sync).then(() => { ui().toast(t('Routine recovered')); restore.onRestored() }).catch(e => { ui().toast(e.message); restore.onRestored() }) })
  const summaryOf = v => kind === 'program' ? routineCount((v.routineIds || []).length) : exCount((v.ex || []).length)
  return <>
    <h3>{t('Version history')}</h3>
    {err ? <div className="dim small">{err}</div>
      : !data ? <div className="dim small">{t('Loading…')}</div>
      : !data.versions.length ? <div className="empty"><div className="ico"><Icon name="clock" /></div>{t('No previous versions yet — a version appears here the next time a meaningful change is saved.')}</div>
      : <div className="list">{data.versions.map((v, i) => <div key={i} className="item">
          <span className="lrow-i"><Icon name="clock" /></span>
          <div className="grow"><div className="tt">{v.name}</div>
            <div className="ss">{new Date(v.versionedAt).toLocaleString(dateLocale(), { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })} · {summaryOf(v)}</div>
            {v.cycle && <div className="ss">{cycleOf(v.cycle)}</div>}
          </div>
          {restore && <Button size="sm" onClick={() => { close(); recover(v) }}>{t('Recover')}</Button>}
        </div>)}</div>}
    <div style={{ height: 8 }} />
    <Button variant="ghost" onClick={close}>{t('Close')}</Button>
  </>
}
export const routineVersionsSheet = (memberId, routineId, restore) => ui().openSheet(close => <VersionHistory kind="routine" memberId={memberId} id={routineId} restore={restore} close={close} />)
export const programVersionsSheet = (memberId, programId) => ui().openSheet(close => <VersionHistory kind="program" memberId={memberId} id={programId} close={close} />)

// Pick any OTHER exercise already in this routine to superset with — the quick link-icon on
// each row only pairs with the one directly above; this is the flexible version reached from
// the "…" menu. Picking one hands its index back; RoutineEdit.jsx does the actual reordering.
function SupersetPicker({ routine, excludeIndex, close, onPick }) {
  const others = routine.ex.map((e, i) => ({ e, i })).filter(x => x.i !== excludeIndex)
  return <>
    <h3>{t('Add to superset')}</h3>
    <div className="muted small" style={{ marginBottom: 10 }}>{t('Pick the exercise to do it back-to-back with.')}</div>
    <div className="sect-b">
      {others.map(({ e, i }) => {
        const ex2 = exOr(e.id)
        return <button key={i} className="lrow tap" onClick={() => { close(); onPick(i) }}>
          <span className="lrow-m"><span className="lrow-t">{nameFor(ex2)}</span></span>
        </button>
      })}
    </div>
  </>
}
export const supersetPickerSheet = (routine, excludeIndex, onPick) => ui().openSheet(close => <SupersetPicker routine={routine} excludeIndex={excludeIndex} onPick={onPick} close={close} />)

function TopWeight({ entryIdx, close }) {
  const st = useStore(s => s.S)
  const A = st.active
  // The workout can end underneath this sheet: finishing from the last exercise clears
  // `active`, and this re-renders before the sheet is torn down. Everything below is
  // read defensively and the sheet dismisses itself — reading A.entries straight took
  // the whole app down with it. Hooks still run unconditionally, so the bail-out has
  // to sit after every one of them.
  const entry = A ? A.entries[entryIdx] : null
  const ex = entry && EXIDX[entry.id]
  const maxSet = entry ? Math.max(0, ...entry.sets.filter(s => s.done).map(s => s.w || 0)) : 0
  const prevBest = entry ? Math.max(trackedWeightFor(st, entry.id)?.w || 0, bestWeightFor(st, entry.id)) : 0
  const [v, setV] = useState(entry ? (Math.max(maxSet, prevBest) || entry.target.weight || 0) : 0)
  useEffect(() => { if (!entry) close() }, [!entry])

  const units = supersetUnits(A ? A.entries : [])
  const unit = entry ? unitOf(units, entryIdx) : []
  const unitDone = !!entry && unit.every(i => A.entries[i].sets.every(s => s.done))
  const unitIdx = units.findIndex(u => u === unit)
  const isLastUnit = unitIdx === units.length - 1
  if (!entry || !ex) return null

  const commit = advance => {
    const n = Math.round((v || 0) * 10) / 10
    if (!isFinite(n) || n < 0) { toast(t('Enter a valid weight')); return }
    update(s => {
      s.active.entries[entryIdx].topW = n
      const cur = s.exWeights[entry.id]
      s.exWeights[entry.id] = { w: Math.max(n, cur ? cur.w : 0), d: todayISO() }
    })
    close()
    if (advance && unitDone) {
      if (isLastUnit) workoutCompleteSheet()               // whole workout done → finish/continue prompt
      else update(s => { s.active.cur = units[unitIdx + 1][0] })
    } else toast(t('Tracked — next time starts at {0}', fmtNum(S().exWeights[entry.id].w) + ' ' + st.unit))
  }
  return <>
    <h3 className="row" style={{ gap: 8 }}><Icon name="checkCircle" style={{ color: 'var(--acc)' }} />{t('{0} done', nameFor(ex))}</h3>
    <div className="muted small">{t('Confirm the weight you worked with — your highest becomes the default next time.')}{!unitDone && unit.length > 1 ? ' ' + t('Then finish the superset partner.') : ''}</div>
    <WeightInput value={v} setValue={setV} unit={st.unit} />
    <div style={{ height: 10 }} />
    {prevBest > 0 ? <div className="small dim" style={{ textAlign: 'center', marginBottom: 12 }}>{t('Previous best:')} {fmtNum(prevBest)} {st.unit}{maxSet > prevBest && <span style={{ color: 'var(--yellow)' }}> — {t('new record!')}</span>}</div> : <div style={{ height: 4 }} />}
    {unitDone ? <>
      <Button variant="primary" trailingIcon={isLastUnit ? null : 'chevronRight'} onClick={() => commit(true)}>{isLastUnit ? t('Save') : t('Save & next exercise')}</Button>
      <div style={{ height: 8 }} /><Button variant="ghost" className="dim" onClick={() => commit(false)}>{t('Just close')}</Button>
    </> : <Button variant="primary" onClick={() => commit(false)}>{t('Save weight')}</Button>}
  </>
}
export const topWeightSheet = entryIdx => ui().openSheet(close => <TopWeight entryIdx={entryIdx} close={close} />)

// Shown when the last exercise's last set is checked — finish, or keep going.
function WorkoutComplete({ close }) {
  return <div style={{ textAlign: 'center', padding: '8px 0' }}>
    <div style={{ fontSize: 44, display: 'flex', justifyContent: 'center', color: 'var(--acc)' }}><Icon name="checkCircle" /></div>
    <h3 style={{ margin: '8px 0' }}>{t("That's the whole workout!")}</h3>
    <div className="muted small" style={{ marginBottom: 16 }}>{t('Every exercise done — great work. Finish up, or keep going and add another exercise.')}</div>
    <Button variant="primary" icon="flag" onClick={() => { close(); finishWorkout() }}>{t('Finish workout')}</Button>
    <div style={{ height: 8 }} />
    <Button onClick={() => { close(); useUI.getState().toast(t('Keep going — tap “+ Add exercise” below')) }}>{t('Continue workout')}</Button>
  </div>
}
export const workoutCompleteSheet = () => ui().openSheet(close => <WorkoutComplete close={close} />, { kind: 'center' })

// How the session felt, in one tap (F9). Optional forever — the Coach reads it when it is
// there and never asks twice. Stored on the finished workout itself, so a rating stays tied
// to the session it describes rather than living in a log nothing else can see.
function SessionRating({ w }) {
  const update = useStore(s => s.update)
  const [rating, setRating] = useState(w.rating || null)
  const [note, setNote] = useState('')
  const onWorkout = (s, fn) => { const rec = (s.workouts || []).find(x => x.id === w.id); if (rec) fn(rec) }
  const pick = v => {
    const next = v === rating ? null : v
    setRating(next)
    update(s => onWorkout(s, rec => { if (next) rec.rating = next; else delete rec.rating }))
  }
  const saveNote = () => update(s => onWorkout(s, rec => {
    const v = note.trim()
    if (v) rec.note = v.slice(0, 300); else delete rec.note
  }))
  return <div style={{ textAlign: 'left', marginTop: 16 }}>
    <h4 className="sec">{t('How did that feel?')}</h4>
    <Segmented
      options={[{ value: 'easy', label: t('Too easy') }, { value: 'right', label: t('About right') }, { value: 'hard', label: t('Brutal') }]}
      value={rating} onChange={pick} />
    {!!rating && <>
      <div style={{ height: 8 }} />
      <TextArea rows={2} maxLength={300} value={note} onChange={e => setNote(e.target.value)} onBlur={saveNote}
        placeholder={t('Anything worth remembering? (optional)')} />
    </>}
  </div>
}

/* ============================ badge unlock celebration ============================ */
// The one place a badge unlock is ever announced, whichever of the three trigger points
// (doFinishWorkout below — covers both a live finish and a retroactive past-workout log,
// since both go through the same function — or doImport's retroactive pass) produced it.
// A live finish chains into this after its own FinishSummary closes, an import chains into
// it after its own summary closes, so it always reads as its own short, distinct moment
// rather than competing with whichever screen triggered it. Whatever unlocked it was already
// written to S.badges before this is ever called — nothing here can block or delay a save.
//
// Multiple unlocks in one call queue up in useUI's pendingBadgeModals and are celebrated one
// at a time (each with its own fresh entrance/confetti) rather than dumped into one static
// list — openNextBadgeModal recurses through the queue via each sheet's own "next" button.
function openNextBadgeModal() {
  const st = useUI.getState()
  const badge = st.pendingBadgeModals[0]
  if (!badge) return
  beep(snd(), 1200, 0.12); beep(snd(), 1500, 0.12, 0.14); beep(snd(), 1900, 0.25, 0.3)
  const { close } = ui().openSheet(() => (
    <BadgeCelebrationModal badge={badge} remaining={st.pendingBadgeModals.length - 1} onAdvance={() => {
      close()
      useUI.getState().dequeueBadgeModal()
      openNextBadgeModal()
    }} />
  ), { kind: 'center', locked: true })
}
export function celebrateBadges(newBadges) {
  if (!newBadges || !newBadges.length) return
  const wasEmpty = useUI.getState().pendingBadgeModals.length === 0
  useUI.getState().enqueueBadgeModals(newBadges)
  if (wasEmpty) openNextBadgeModal()
}

/* ---- Mi 2J: what a finished workout earned (lib/mi2j.js derives, lib/celebrations.js remembers
   only whether it was seen). One flow for every surface: an optional hero moment for what changes
   the member's standing (a new rank family, the overall rank unlocking), then ONE compact list —
   never a chain of modals. ---- */
const celebrationUid = () => useStore.getState().user?.id
const seeFor = ev => ev.type === 'badge' ? '/badges' : ev.type === 'pr' || ev.type === 'e1rm' ? '/records' : ev.type === 'streak' ? '/mi2j' : '/rank'
export function openEventDetail(ev, date) {
  ui().openSheet(close => <EventDetail ev={ev} unit={S().unit} date={date} close={close}
    onSee={ev.type === 'streak' ? null : () => { close(); ui().closeAll(); nav(seeFor(ev)) }} />, { kind: 'center' })
}
function withHero(events, w, next) {
  const hero = heroEvent(events)
  if (!hero) { next(); return }
  beep(snd(), 1200, 0.12); beep(snd(), 1500, 0.12, 0.14); beep(snd(), 1900, 0.25, 0.3)
  const { close } = ui().openSheet(() => <RankHero ev={hero} unit={S().unit} date={w.d}
    onContinue={() => { close(); next() }}
    onSeeRanks={() => { close(); markSeen(localStorage, celebrationUid(), w.id); nav('/rank') }} />, { kind: 'center', locked: true })
}
// The app was closed before the member saw what their last workout earned (or the summary was
// never reached): show it once, the next time this device opens the app. Re-derived from S.
let recapChecked = false
export function showPendingCelebration() {
  if (recapChecked) return
  recapChecked = true
  const uidNow = celebrationUid()
  const p = pendingCelebration(localStorage, uidNow)
  if (!p) return
  const st = S()
  const w = (st.workouts || []).find(x => x.id === p.workoutId)
  const events = w ? postWorkoutEvents(st, w.id, p.badgeIds) : []
  if (!events.length) { markSeen(localStorage, uidNow, p.workoutId); return }
  withHero(events, w, () => ui().openSheet(close => <>
    <h3 style={{ textAlign: 'center' }}>{t('What your last workout earned')}</h3>
    <div className="muted small" style={{ textAlign: 'center', marginBottom: 10 }}>{w.name} · {fmtDate(w.d, true)}</div>
    <EventsSummary events={events} unit={st.unit} onOpen={ev => openEventDetail(ev, w.d)} />
    <div style={{ height: 12 }} />
    <Button variant="primary" onClick={() => { markSeen(localStorage, uidNow, w.id); close() }}>{t('Continue')}</Button>
  </>, { kind: 'center', locked: true }))
}

function FinishSummary({ w, prs, e1prs = [], events = [], newBadges = [], close }) {
  const st = useStore(s => s.S)
  const coachOn = !!useStore(s => s.config)?.coach?.enabled && !!st.coach?.consent?.agreedAt
  const nextProgram = useMemo(() => intelligenceRecommendations(st, { max: 6 }).find(r => r.type === 'PROGRAM_NEXT_SESSION'),
    [st.workouts, st.programs, st.activeProgramId])
  // Leaving the summary is what marks the workout's moments as seen on this device. Badges unlocked by this workout are rows in
  // the events list (an import, which has no summary, still goes through celebrateBadges).
  const leave = to => { markSeen(localStorage, celebrationUid(), w.id); close(); nav(to) }
  // The layout lives in components/PostWorkoutSummary.jsx (presentation only, rendered after the workout is saved).
  return <PostWorkoutSummary w={w} S={st} events={events}
    onOpenEvent={ev => openEventDetail(ev, w.d)}
    extra={<>
      <GuidedSummary guided={w.guided} />
      {nextProgram && uxOn(S(), 'suggestions') && <div className="intelligence-postworkout"><Icon name="sparkles" /><div><b>{t('Next in your program')}</b><p>{t(nextProgram.summary)} · {t('Continue when you are ready; nothing changes automatically.')}</p>
        <button className="btn tinted" type="button" onClick={() => { close(); nav(nextProgram.action.route) }}>{t('View program')}</button></div></div>}
    </>}
    rating={coachOn && <SessionRating w={w} />}
    onShare={() => shareCardSheet(w, prs, e1prs, newBadges)}
    onSeeProgress={() => leave('/stats')}
    onDone={() => leave('/home')} />
}
// A shareable PNG of the just-finished session (or, from the badge celebration's own trigger,
// still the current `w` closed over there) — 9:16 by default with a 1:1 toggle, rendered
// at the card's compact preview width and rasterized with html-to-image, loaded lazily since
// most sessions never open this sheet and the library has no reason to ride along in the main bundle.
function shareCardSheet(w, prs, e1prs, newBadges) {
  ui().openSheet(close => <WorkoutShareSheet w={w} prs={prs} e1prs={e1prs} newBadges={newBadges} close={close} />)
}
function WorkoutShareSheet({ w, prs, e1prs, newBadges, close }) {
  const st = useStore(s => s.S)
  const data = useMemo(() => buildShareCardData(st, w, prs, e1prs, newBadges), [st, w, prs, e1prs, newBadges])
  const [aspect, setAspect] = useState('story')
  const [busy, setBusy] = useState(false)
  const cardRef = useRef(null)

  // The shared capture helper measures the rendered node's full scroll height before using
  // pixelRatio 4, so a long exercise/record list grows the PNG instead of being clipped.
  const capture = () => capturePng(cardRef.current)
  const filename = `2J-Workout-${w.d}.png`
  const withCapture = async fn => {
    if (busy) return
    setBusy(true)
    try { await fn(await capture()) }
    catch (e) { ui().toast(t("Couldn't create the image")) }
    finally { setBusy(false) }
  }
  const doShare = dataUrl => sharePng(dataUrl, filename, t('My workout'))
  const doDownload = async dataUrl => downloadPng(dataUrl, filename)
  const doCopy = async dataUrl => {
    if (!navigator.clipboard?.write) { ui().toast(t("Copy isn't supported here")); return }
    const blob = await (await fetch(dataUrl)).blob()
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
    ui().toast(t('Copied'))
  }

  return <div>
    <h3 style={{ textAlign: 'center', margin: '0 0 12px' }}>{t('Share your workout')}</h3>
    <div style={{ display: 'flex', justifyContent: 'center' }}>
      <Segmented value={aspect} onChange={setAspect} className="seg-inline"
        options={[{ value: 'story', label: '9:16' }, { value: 'square', label: '1:1' }]} />
    </div>
    <div className="sharecard-preview">
      <WorkoutShareCard data={data} aspect={aspect} cardRef={cardRef} />
    </div>
    <div className="row" style={{ gap: 8, marginTop: 16 }}>
      <Button variant="tinted" icon="upload" disabled={busy} onClick={() => withCapture(doShare)}>{t('Share')}</Button>
      <Button variant="tinted" icon="download" disabled={busy} onClick={() => withCapture(doDownload)}>{t('Save')}</Button>
      <Button variant="tinted" icon="clipboard" disabled={busy} onClick={() => withCapture(doCopy)}>{t('Copy')}</Button>
    </div>
    <div className="small muted" style={{ margin: '14px 0 8px' }}>{t('Choose a destination only when you want to share this completed workout.')}</div>
    <InternalShareActions target={{ kind: 'workout', targetId: w.id }} />
    <Button variant="plain" className="dim" style={{ marginTop: 8, width: '100%' }} onClick={close}>{t('Close')}</Button>
  </div>
}
// Shown once, right after finishing a session that had at least one mid-workout exercise swap
// (Workout.jsx's `replaceExercise`) — a choice per swap between "just applied to today" (the
// routine keeps its original exercise, nothing further happens) and "make it stick" (patches
// the routine so every future session starts with the substitute instead).
function SwapKeepSheet({ swaps, routineId, onDone }) {
  const [keep, setKeep] = useState(() => new Set())
  const toggle = i => setKeep(s => { const n = new Set(s); n.has(i) ? n.delete(i) : n.add(i); return n })
  const save = () => {
    if (keep.size) update(s => {
      const r = s.routines.find(x => x.id === routineId)
      if (!r) return
      swaps.forEach((sw, i) => {
        if (!keep.has(i)) return
        const exIdx = r.ex.findIndex(e => e.id === sw.oldId)
        if (exIdx >= 0) r.ex[exIdx] = { ...r.ex[exIdx], id: sw.newId }
      })
    })
    onDone()
  }
  return <>
    <h3>{t('Keep these swaps?')}</h3>
    <div className="muted small" style={{ marginBottom: 14, lineHeight: 1.5 }}>
      {t('You swapped an exercise during this session. Check any that should replace it in the routine from now on — leave one unchecked and today was a one-off.')}
    </div>
    <div className="list" style={{ marginBottom: 14 }}>
      {swaps.map((sw, i) => <div key={i} className="item" onClick={() => toggle(i)}>
        <div className="grow">
          <div className="tt">{nameFor(exOr(sw.newId))}</div>
          <div className="ss">{cap(t('replaces {0}', nameFor(exOr(sw.oldId))))}</div>
        </div>
        <Check checked={keep.has(i)} onChange={() => toggle(i)} />
      </div>)}
    </div>
    <Button variant="primary" onClick={save}>{t('Continue')}</Button>
  </>
}

export function finishWorkout(options = {}) {
  const A = S().active
  if (!A) return
  const done = setsDoneActive(A)
  const total = A.entries.reduce((n, e) => n + e.sets.length, 0)
  const finish = () => doFinishWorkout({ excludeFromProgression: options.excludeFromProgression === true })
  if (!done) { confirmSheet({ title: t('Nothing logged yet'), message: t('You haven’t checked off any sets. Finish the workout anyway?'), confirmText: t('Finish anyway'), onConfirm: finish }); return }
  if (done < total) { confirmSheet({ title: t('Finish early?'), message: t(total - done === 1 ? '{0} set still unchecked. Finish the workout now?' : '{0} sets still unchecked. Finish the workout now?', total - done), confirmText: t('Finish workout'), onConfirm: finish }); return }
  finish()
}
let inactivityFinishInFlight = false
export async function autoFinishInactiveWorkout() {
  if (inactivityFinishInFlight || !workoutInactive(S().active) || !useStore.getState().user) return
  inactivityFinishInFlight = true
  try { await doFinishWorkout({ automatic: true }) } finally { inactivityFinishInFlight = false }
}
async function doFinishWorkout({ automatic = false, excludeFromProgression = false } = {}) {
  const st = S()
  const A = st.active
  if (!A) return
  const prs = []
  const e1prs = []
  if (!excludeFromProgression) A.entries.forEach(e => {
    const mx = Math.max(0, ...e.sets.filter(s => s.done).map(s => s.w))
    if (mx > 0 && mx > bestWeightFor(st, e.id)) prs.push(e.id)
    // A heavier estimate without a heavier top set is its own kind of progress —
    // same weight for more reps. Reported separately so it can't be read as a load PR.
    const rec = is1RMRecord(st, e.id, e)
    if (rec && !prs.includes(e.id)) e1prs.push({ id: e.id, ...rec })
  })
  const w = {
    // A live session ends now, by definition. A past one already carries its own end
    // (start + the duration entered in pastWorkoutSheet) — Date.now() would stamp today's
    // real time onto a session that happened days ago.
    id: A.id, d: A.d, start: A.start, end: A.past ? (A.end || A.start) : Date.now(), routineId: A.routineId, name: A.name, bw: A.bw,
    // `target` (what the session prescribed) is kept alongside the sets: without it a
    // finished workout cannot say whether it hit its reps, and a timed session reads back
    // as "0 reps". It is what the progression engine works from.
    entries: A.entries.map(e => ({ id: e.id, sets: e.sets, topW: e.topW || null, target: e.target || null, ...(e.sub ? { sub: e.sub } : {}), ...(e.cap ? { cap: e.cap } : {}) })).filter(e => e.sets.some(s => s.done)),
    prs,
    ...(excludeFromProgression ? { excludeFromProgression: true } : {})
  }
  Object.assign(w, sessionHistoryMetadata(A))
  if (automatic) Object.assign(w, inactivityFinishMetadata(A))
  // Guided blocks run in this session: one summary each (a run still open is closed here as it is).
  const openRun = A.guided && (A.guidedBlocks || []).find(b => b.iid === A.guided.iid)
  const guided = [...(A.guidedLog || []).filter(g => !openRun || g.iid !== openRun.iid),
    ...(openRun ? [summarize(A, openRun, A.guided, buildSteps(A, openRun), w.end)] : [])].filter(g => g.bouts > 0)
  if (guided.length) w.guided = guided
  // Entrena con 2J: which official routine this was (for Recent / Again? / completed counts).
  if (A.src2j) w.src2j = A.src2j
  if (A.premium) w.premium = A.premium
  w.vol = workoutVolume(w)
  // A Bluetooth heart-rate sensor read during this session (lib/ble-hr.js): its measured summary
  // (avg/max and 2J-derived zones — never a stream) becomes the workout's cardio record, and the
  // sensor is released. Nothing happens for a session without one.
  if (automatic) {
    try {
      const result = await api('/api/active/finish-inactive', { method: 'POST', body: JSON.stringify({ workout: w, active: A }) })
      if (S().active?.id !== A.id || workoutActivityKey(S().active) !== workoutActivityKey(A) || S().active.lastActivityAt !== A.lastActivityAt) return
      Object.assign(w, result.workout)
    } catch { return } // Offline/conflict: retain the draft; retry on reconnect, never blind clear.
  }
  const hr = finishHeartRate(A.id)
  if (hr) attachFitness(w, { source: 'ble', kind: 'measured', start: w.start, end: w.end, avgHr: hr.avgHr, maxHr: hr.maxHr, zones: hr.zones, importedAt: Date.now() })
  // Resolve mid-session swaps (Workout.jsx's `replaceExercise`) against the CURRENT entry ids —
  // A.swaps holds each slot's original id, keyed by position; if that slot still differs from
  // its original, it's a real swap worth asking about below.
  const swaps = A.swaps
    ? Object.entries(A.swaps).map(([idx, oldId]) => ({ oldId, newId: A.entries[+idx]?.id })).filter(sw => sw.newId && sw.newId !== sw.oldId)
    : []
  let newBadges = []
  update(s => {
    if (!excludeFromProgression) w.entries.forEach(e => {
      const mx = Math.max(0, ...e.sets.filter(x => x.done).map(x => x.w || 0), e.topW || 0)
      if (mx > 0) { const cur = s.exWeights[e.id]; if (!cur || mx > cur.w) s.exWeights[e.id] = { w: mx, d: w.d, sourceWorkoutId: w.id } }
    })
    // A push here would put a backdated log after workouts that actually happened more
    // recently — insertWorkoutSorted keeps S.workouts chronological either way.
    s.workouts = insertWorkoutSorted(s.workouts.filter(x => x.id !== w.id), w)
    completeGuidedProgramSession(s, w)
    s.active = null
    // Evaluated against `s` AFTER the push (so totals/streak/volume include this session),
    // with the live A.entries passed through for superset detection — the one thing that
    // doesn't survive into the saved `w` (see lib/badges.js's MILESTONE_CHECKS comment).
    const res = evaluateBadges(s, { justFinishedLiveEntries: A.entries })
    s.badges = res.badges
    newBadges = res.newlyUnlocked
  })
  // The `update()` above only ever clears S.active on THIS device — PUT /api/data's own
  // preservation of the server's existing `active` (deliberate, for Bunker) means a normal sync
  // alone hands a "finished" session right back on the next pull. This is the same authorized
  // clear the Discard button uses (see useStore.js's own comment); a finish needs it too, not
  // just a discard.
  if (!automatic) useStore.getState().clearActiveOnServer(A.id)
  // No-ops server-side if Strava isn't connected — never surface a failure into this flow.
  sendWorkoutToStrava(w).catch(() => {})
  // Optional, with its own consent, and never in the way: a failed export is queued and retried; the workout is already saved.
  // A retroactive log (A.past) was not trained live, so it is not offered to Health.
  if (!A.past) {
    const uid = useStore.getState().user?.id
    exportWorkoutToHealth({ uid, workout: w, S: S() }).catch(() => {})
    // Energy: never duplicated. Looked at again after a grace period (and on later opens/syncs); a 2J estimate is written only
    // if the health store still has none, and replaced if something better arrives. Best effort, never in the way of the finish.
    if (scheduleEnergy({ uid, workout: w })) setTimeout(() => runEnergyReconcile({ getState: useStore.getState, update: useStore.getState().update }).catch(() => {}), GRACE_MS + 30e3)
  }
  useUI.getState().stopRest()
  beep(snd(), 880, 0.15); beep(snd(), 1100, 0.15, 0.18); beep(snd(), 1320, 0.3, 0.36)
  // Mi 2J: derive what this workout earned from the state that now contains it — the same
  // derivation a later recap uses — and remember (device-locally) that it hasn't been seen yet,
  // so closing the app right now can't lose it. Nothing new is synced.
  const events = excludeFromProgression ? [] : postWorkoutEvents(S(), w.id, newBadges.map(b => b.id))
  if (events.length) markPending(localStorage, celebrationUid(), w.id, newBadges.map(b => b.id))
  recapChecked = true
  const openSummary = () => withHero(events, w, () => ui().openSheet(close => <FinishSummary w={w} prs={prs} e1prs={e1prs} events={events} newBadges={newBadges} close={close} />, { kind: 'center', locked: true }))
  if (swaps.length && A.routineId && !automatic) {
    ui().openSheet(close => <SwapKeepSheet swaps={swaps} routineId={A.routineId} onDone={() => { close(); openSummary() }} />, { kind: 'center', locked: true })
  } else {
    openSummary()
  }
}

/* ============================ add a friend ============================ */
// Two ways in, one destination: whichever tab someone uses, the result is the same pending
// friend request the other side has to accept — see api/friends/routes.js's POST /request.
function AddFriend({ close, onDone }) {
  const user = useStore(s => s.user)
  const [tab, setTab] = useState('qr')
  const [code, setCode] = useState(null)
  const [qr, setQr] = useState(null)
  const [username, setUsername] = useState('')
  const [busy, setBusy] = useState(false)

  const drawQr = async c => {
    setQr(null)
    const url = `${location.origin}/#/friends?code=${c}`
    // Loaded on demand, same as Admin.jsx's recovery-link QR — not worth adding to everyone's
    // initial download for a code most people will never regenerate.
    try { const { default: QRCode } = await import('qrcode'); setQr(await QRCode.toDataURL(url, { margin: 1, width: 220 })) } catch { /* link still works without it */ }
  }
  useEffect(() => { fetchFriendCode().then(c => { setCode(c); drawQr(c) }).catch(e => toast(e.message)) }, [])

  const regenerate = () => confirmSheet({
    title: t('Reset your code?'),
    message: t('Anyone with the old QR or link will no longer be able to add you with it.'),
    confirmText: t('Reset'),
    onConfirm: () => resetFriendCode().then(c => { setCode(c); drawQr(c) }).catch(e => toast(e.message))
  })
  const share = async () => {
    const url = `${location.origin}/#/friends?code=${code}`
    if (navigator.share) { try { await navigator.share({ url }) } catch { /* share sheet dismissed */ } }
    else { navigator.clipboard?.writeText(url).catch(() => {}); toast(t('Link copied')) }
  }
  const addByUsername = () => {
    const u = username.trim().toLowerCase()
    if (!u) return
    setBusy(true)
    sendFriendRequest({ username: u }).then(() => { toast(t('Friend request sent')); close(); onDone && onDone() })
      .catch(e => toast(e.message)).finally(() => setBusy(false))
  }

  return <>
    <h3>{t('Add a friend')}</h3>
    <div style={{ marginBottom: 16 }}>
      <Segmented value={tab} onChange={setTab} options={[{ value: 'qr', label: 'QR' }, { value: 'username', label: t('Username') }]} />
    </div>
    {tab === 'qr' ? <div style={{ textAlign: 'center' }}>
      <div className="row" style={{ justifyContent: 'center', gap: 10, marginBottom: 14 }}>
        <Avatar name={user?.name} size={40} image={user?.avatar ? mediaUrl(user.avatar) : null} />
        <div style={{ textAlign: 'left' }}>
          <div className="capitalize" style={{ fontWeight: 600 }}>{user?.name}</div>
          {user?.username && <div className="dim small">@{user.username}</div>}
        </div>
      </div>
      {qr ? <img src={qr} alt={t('Your QR code')} width={220} height={220} style={{ borderRadius: 12, background: '#fff', padding: 10 }} />
        : <div style={{ height: 240 }} />}
      <div className="row" style={{ justifyContent: 'center', gap: 10, marginTop: 16 }}>
        <button className="iconbtn" aria-label={t('Reset code')} onClick={regenerate}><Icon name="gear" /></button>
        <Button variant="primary" icon="send" onClick={share}>{t('Share your link')}</Button>
      </div>
    </div> : <>
      <TextField placeholder={t('Username')} value={username} autoCapitalize="none" autoCorrect="off"
        onChange={e => setUsername(e.target.value)} />
      <div style={{ height: 12 }} />
      <Button variant="primary" disabled={busy || !username.trim()} onClick={addByUsername}>{t('Add')}</Button>
    </>}
  </>
}
export const addFriendSheet = onDone => ui().openSheet(close => <AddFriend close={close} onDone={onDone} />)

/* ============================ bunker check-in PIN ============================ */
function BunkerPinSheet({ close }) {
  const [pin, setPin] = useState(null)
  useEffect(() => { fetchBunkerPin().then(setPin).catch(e => toast(e.message)) }, [])
  const reset = () => confirmSheet({
    title: t('Reset your Bunker PIN?'),
    message: t('Your old PIN stops working immediately.'),
    confirmText: t('Reset PIN'), danger: true,
    onConfirm: () => resetBunkerPin().then(setPin).catch(e => toast(e.message)),
  })
  return <>
    <h3>{t('Bunker check-in PIN')}</h3>
    <div className="muted small" style={{ lineHeight: 1.5, marginBottom: 18 }}>
      {t('Show it to a trainer, or type it on the Bunker screen to start training there — no phone needed once you’re checked in.')}
    </div>
    <div style={{ textAlign: 'center', fontSize: 40, fontWeight: 700, letterSpacing: '.2em', margin: '0 0 20px', fontVariantNumeric: 'tabular-nums' }}>
      {pin || '····'}
    </div>
    <Button onClick={reset}>{t('Reset PIN')}</Button>
  </>
}
export const bunkerPinSheet = () => ui().openSheet(close => <BunkerPinSheet close={close} />)

/* ============================ new conversation ============================ */
function NewConversation({ close, onDone }) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const send = () => {
    const msg = text.trim()
    if (!msg) return
    setBusy(true)
    startThread(msg).then(thread => { close(); onDone && onDone(thread) })
      .catch(e => { toast(e.message); setBusy(false) })
  }
  return <>
    <h3>{t('New conversation')}</h3>
    <div className="muted small" style={{ marginBottom: 14 }}>{t('Write your message — a trainer will get back to you here.')}</div>
    <TextArea rows={4} placeholder={t('Type your message…')} value={text} onChange={e => setText(e.target.value)} />
    <div style={{ height: 12 }} />
    <Button variant="primary" icon="send" disabled={busy || !text.trim()} onClick={send}>{t('Send')}</Button>
  </>
}
export const newConversationSheet = onDone => ui().openSheet(close => <NewConversation close={close} onDone={onDone} />)
