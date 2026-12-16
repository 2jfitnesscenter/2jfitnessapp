// Copyright (C) 2026 Juan Jose Perez Sanchez — 2J Fitness Center
// SPDX-License-Identifier: AGPL-3.0-or-later
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useUI } from '../../store/useUI.js'
import { useStore } from '../../store/useStore.js'
import { scanAvailable, trainerAiAvailable } from '../../lib/ai-available.js'
import { t } from '../../lib/i18n.js'
import { glyphOf } from '../../lib/glyphs.js'
import { RoutineSummaryLine, ProgramSummaryLine } from '../../components/PlanSummaryLine.jsx'
import { fetchMemberPlan, fetchTrainerMembers, fetchRoutineCycles, deleteMemberRoutine, deleteMemberRoutines, duplicateMemberRoutine, deleteMemberProgram, mergeMemberProgram } from '../../lib/trainer-api.js'
import { RoutineCycles } from '../AdminFollowUp.jsx'
import { mediaUrl } from '../../lib/media.js'
import { Button } from '../../components/ui.jsx'
import Icon from '../../components/Icon.jsx'
import { confirmSheet, programVersionsSheet, routineVersionsSheet } from '../../sheets.jsx'
import { joinable } from '../../lib/plan-organizer.js'
import { DeleteProgramSheet, JoinProgramsSheet, OrganizeSheet } from './PlanOrganizer.jsx'

// One member's current plan, as the trainer sees it — read-only list here; building/editing a
// routine or program happens in TrainerRoutineBuilder/TrainerProgramBuilder. Deliberately only
// GET /api/trainer/member-plan (routines/programs) — never this member's workout history or
// body weight, same reduced scope the rest of the trainer role keeps to.
export default function TrainerClientPlan() {
  const nav = useNavigate()
  const { memberId } = useParams()
  const toast = useUI(s => s.toast)
  const [member, setMember] = useState(null)
  const [plan, setPlan] = useState(null)
  const [cy, setCy] = useState(null)   // the routine-review cycles (start / review date), editable by the trainer

  const loadCycles = () => fetchRoutineCycles(memberId).then(setCy).catch(() => setCy(null))
  const load = () => {
    fetchMemberPlan(memberId).then(setPlan).catch(e => toast(e.message))
    loadCycles()
    fetchTrainerMembers().then(list => setMember(list.find(m => m.id === memberId) || null)).catch(() => {})
  }
  useEffect(load, [memberId])

  const openSheet = useUI(s => s.openSheet)
  const open = r => nav('/trainer/' + memberId + '/build/r/' + r.id)
  const duplicate = r => duplicateMemberRoutine(memberId, r.id, plan.sync).then(() => { toast(t('Routine duplicated')); load() }).catch(e => toast(e.message))
  const remove = r => confirmSheet({
    title: t('Delete this routine?'),
    message: t('It leaves {0}’s plan. Their past workouts, marks, progression and stats are kept. If it was their active routine, they will have no active routine.', member?.name || t('Member')),
    confirmText: t('Delete routine'), danger: true,
    onConfirm: () => deleteMemberRoutine(memberId, r.id, plan.sync).then(() => { toast(t('Routine deleted')); load() }).catch(e => toast(e.message)) })
  const menu = r => openSheet(close => <div className="col" style={{ gap: 4, padding: 8 }}>
    <div className="tt" style={{ padding: '4px 12px' }}>{r.name}</div>
    <button className="btn plain" onClick={() => { close(); open(r) }}><Icon name="chevronRight" />{t('Open routine')}</button>
    <button className="btn plain" onClick={() => { close(); open(r) }}><Icon name="pencil" />{t('Edit')}</button>
    <button className="btn plain" onClick={() => { close(); duplicate(r) }}><Icon name="clipboard" />{t('Duplicate')}</button>
    <button className="btn plain" onClick={() => { close(); nav('/trainer/' + memberId + '/next?r=' + encodeURIComponent(r.id)) }}><Icon name="rocket" />{t('Prepare the next one')}</button>
    <button className="btn plain" onClick={() => { close(); routineVersionsSheet(memberId, r.id, { sync: plan.sync, onRestored: load }) }}><Icon name="history" />{t('Previous routines')}</button>
    <button className="btn plain danger" onClick={() => { close(); remove(r) }}><Icon name="trash" />{t('Delete routine')}</button>
  </div>)

  // A refused action usually means the plan moved meanwhile: read it again, so the next try starts from what is there.
  const act = (call, done) => call.then(done).catch(e => { toast(e.message); load() })
  const join = choice => act(mergeMemberProgram(memberId, choice, plan.sync), r => { toast(t('Program ready: check its days')); nav('/trainer/' + memberId + '/build/p/' + r.programId) })
  const removeMany = ids => confirmSheet({
    title: t('Delete {0} routines?', ids.length),
    message: t('They leave {0}’s plan. Their past workouts, marks, progression and stats are kept.', member?.name || t('Member')),
    confirmText: t('Delete'), danger: true,
    onConfirm: () => act(deleteMemberRoutines(memberId, ids, plan.sync), () => { toast(t('Routines deleted')); load() }) })
  const organize = () => openSheet(close => <OrganizeSheet plan={plan} close={close} onJoin={join} onDelete={removeMany} />)
  const programMenu = p => openSheet(close => <div className="col" style={{ gap: 4, padding: 8 }}>
    <div className="tt" style={{ padding: '4px 12px' }}>{p.name}</div>
    <button className="btn plain" onClick={() => { close(); nav('/trainer/' + memberId + '/build/p/' + p.id) }}><Icon name="pencil" />{t('Edit')}</button>
    {p.source !== 'guided-v2' && joinable(plan.programs).length > 1 && <button className="btn plain" onClick={() => { close(); openSheet(c => <JoinProgramsSheet plan={plan} program={p} close={c} onJoin={join} />) }}><Icon name="folder" />{t('Join with another program')}</button>}
    <button className="btn plain" onClick={() => { close(); programVersionsSheet(memberId, p.id) }}><Icon name="history" />{t('Version history')}</button>
    <button className="btn plain danger" onClick={() => { close(); openSheet(c => <DeleteProgramSheet plan={plan} program={p} memberName={member?.name || t('Member')} close={c}
      onDelete={withRoutines => act(deleteMemberProgram(memberId, p.id, withRoutines, plan.sync), () => { toast(t('Program deleted')); load() })} />) }}><Icon name="trash" />{t('Delete program')}</button>
  </div>)

  const config = useStore(s => s.config)

  if (!plan) return <div id="trainer-app" />

  const grouped = new Set((plan.programs || []).flatMap(p => p.routineIds || []))
  const loose = (plan.routines || []).filter(r => !grouped.has(r.id))

  return <div id="trainer-app">
    <div className="trainer-topbar">
      <div style={{ flex: 1 }}>
        <h1 className="capitalize">{member?.name || t('Member')}</h1>
        <div className="sub">{t('Their current routines and programs.')}</div>
      </div>
      <a className="trainer-back" href="#/trainer"><Icon name="chevronLeft" />{t('All members')}</a>
    </div>

    {cy?.routineCycles?.length > 0 && <RoutineCycles id={memberId} cycles={cy.routineCycles} sync={cy.sync} setData={setCy} reload={loadCycles} plan={plan} />}

    <div className="tr-acts">
      {(plan.routines || []).length > 0 && <Button icon="rocket" variant="primary" onClick={() => nav('/trainer/' + memberId + '/next')}>{t('Prepare the next routine')}</Button>}
      <Button icon="plus" onClick={() => nav('/trainer/' + memberId + '/build/r/new')}>{t('New routine')}</Button>
      <Button icon="plus" variant="tinted" onClick={() => nav('/trainer/' + memberId + '/build/p/new')}>{t('New program')}</Button>
      {(plan.routines || []).length > 0 && <Button icon="folder" variant="tinted" onClick={organize}>{t('Organize routines')}</Button>}
      {trainerAiAvailable(config) && <Button icon="sparkles" variant="tinted" onClick={() => nav('/trainer/' + memberId + '/ai')}>{t('Generate with AI')}</Button>}
      {scanAvailable(config) && <Button icon="scan" variant="tinted" onClick={() => nav('/trainer/' + memberId + '/scan')}>{t('Scan a routine')}</Button>}
      <Button icon="checkCircle" variant="tinted" onClick={() => nav('/trainer/' + memberId + '/review')}>{t('One-minute review')}</Button>
      <Button icon="list" variant="plain" onClick={() => nav('/trainer/blocks')}>{t('Block library')}</Button>
    </div>

    <h4 className="sec">{t('Programs')}</h4>
    {(plan.programs || []).length ? <div className="list" style={{ marginBottom: 22 }}>
      {plan.programs.map(p => <div key={p.id}><div className="item" onClick={() => nav('/trainer/' + memberId + '/build/p/' + p.id)}>
        {p.image ? <img src={mediaUrl(p.image)} alt="" style={{ width: 44, height: 44, borderRadius: 12, objectFit: 'cover', flex: 'none' }} />
          : <span className="lrow-i"><Icon name={glyphOf(p.emoji)} /></span>}
        <div className="grow"><div className="tt">{p.name}</div><div className="ss"><ProgramSummaryLine p={p} routines={plan.routines || []} /></div></div>
        <button className="iconbtn" aria-label={t('Program actions')} aria-haspopup="menu" onClick={e => { e.stopPropagation(); programMenu(p) }}><Icon name="moreH" /></button>
      </div>
      {(p.routineIds || []).map(rid => (plan.routines || []).find(r => r.id === rid)).filter(Boolean).map(r => <div key={r.id} className="item" style={{ paddingLeft: 28 }} onClick={() => open(r)}>
        <span className="lrow-i"><Icon name={glyphOf(r.emoji)} /></span>
        <div className="grow"><div className="tt">{r.name}</div><div className="ss"><RoutineSummaryLine r={r} /></div></div>
        <button className="iconbtn" aria-label={t('Routine actions')} aria-haspopup="menu" onClick={e => { e.stopPropagation(); menu(r) }}><Icon name="moreH" /></button>
      </div>)}
      </div>)}
    </div> : <div className="dim small" style={{ margin: '4px 2px 22px' }}>{t('No programs yet.')}</div>}

    <h4 className="sec">{t('Routines')}</h4>
    {loose.length ? <div className="list">
      {loose.map(r => <div key={r.id} className="item" onClick={() => nav('/trainer/' + memberId + '/build/r/' + r.id)}>
        {r.image ? <img src={mediaUrl(r.image)} alt="" style={{ width: 44, height: 44, borderRadius: 12, objectFit: 'cover', flex: 'none' }} />
          : <span className="lrow-i"><Icon name={glyphOf(r.emoji)} /></span>}
        <div className="grow"><div className="tt">{r.name}</div><div className="ss"><RoutineSummaryLine r={r} /></div></div>
        <button className="iconbtn" aria-label={t('Routine actions')} aria-haspopup="menu" onClick={e => { e.stopPropagation(); menu(r) }}><Icon name="moreH" /></button>
      </div>)}
    </div> : <div className="dim small" style={{ margin: '4px 2px' }}>{t('No loose routines.')}</div>}
  </div>
}
