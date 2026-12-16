// Copyright (C) 2026 Juan Jose Perez Sanchez — 2J Fitness Center
// SPDX-License-Identifier: AGPL-3.0-or-later
/* Tidying a member's plan (TrainerClientPlan): bring routines together in a program, join two
 * programs, delete a program with or without its routines, delete several routines at once. Each
 * sheet only collects the choice; the server does it in one go (POST /api/trainer/member-program-merge,
 * member-program-delete, member-routine-delete). */
import { useState } from 'react'
import { t } from '../../lib/i18n.js'
import { exCount } from '../../lib/format.js'
import { glyphOf } from '../../lib/glyphs.js'
import { joinable, joinChoice, ownRoutines, toggled } from '../../lib/plan-organizer.js'
import { Button } from '../../components/ui.jsx'
import Icon from '../../components/Icon.jsx'

const Foot = ({ children }) => <div className="row" style={{ justifyContent: 'flex-end', flexWrap: 'wrap', gap: 8, marginTop: 14 }}>{children}</div>

export function OrganizeSheet({ plan, close, onJoin, onDelete }) {
  const programs = joinable(plan.programs)
  const programOf = id => (plan.programs || []).filter(p => (p.routineIds || []).includes(id)).map(p => p.name).join(', ')
  const routines = [...(plan.routines || [])].sort((a, b) => !!programOf(a.id) - !!programOf(b.id))
  const [picked, setPicked] = useState([])
  const [target, setTarget] = useState('')
  const [name, setName] = useState('')
  const toggle = id => setPicked(cur => toggled(cur, id))
  const choice = joinChoice({ target, name, routineIds: picked })
  return <>
    <h3>{t('Organize routines')}</h3>
    <p className="muted small">{t('Choose one or more routines, then join them in a program or delete them.')}</p>
    <div className="list">
      {routines.map(r => <label key={r.id} className="item" style={{ cursor: 'pointer' }}>
        <input type="checkbox" checked={picked.includes(r.id)} onChange={() => toggle(r.id)} aria-label={t('Select routine {0}', r.name)} />
        <span className="lrow-i"><Icon name={glyphOf(r.emoji)} /></span>
        <span className="grow"><span className="tt" style={{ display: 'block' }}>{r.name}</span>
          <span className="ss" style={{ display: 'block' }}>{exCount((r.ex || []).length)} · {programOf(r.id) || t('Loose')}</span></span>
      </label>)}
    </div>
    {picked.length > 0 && <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 14 }}>
      {programs.length > 0 && <select className="input" value={target} onChange={e => setTarget(e.target.value)} aria-label={t('Join them in')}>
        <option value="">{t('New program')}</option>
        {programs.map(p => <option key={p.id} value={p.id}>{t('Add to “{0}”', p.name)}</option>)}
      </select>}
      {!target && <input className="input" value={name} maxLength={60} onChange={e => setName(e.target.value)} placeholder={t('Name of the new program')} aria-label={t('Name of the new program')} />}
    </div>}
    <Foot>
      <Button variant="primary" icon="folder" disabled={!choice} onClick={() => { close(); onJoin(choice) }}>{t('Join in a program')}</Button>
      <Button variant="danger" icon="trash" disabled={!picked.length} onClick={() => { close(); onDelete(picked) }}>{t('Delete ({0})', picked.length)}</Button>
      <Button variant="plain" onClick={close}>{t('Cancel')}</Button>
    </Foot>
  </>
}

export function JoinProgramsSheet({ plan, program, close, onJoin }) {
  const others = joinable(plan.programs).filter(p => p.id !== program.id)
  const [picked, setPicked] = useState([])
  const toggle = id => setPicked(cur => toggled(cur, id))
  return <>
    <h3>{t('Join programs')}</h3>
    <p className="muted small">{t('The routines of the programs you choose move into “{0}”, and those programs disappear. No routine is lost or repeated.', program.name)}</p>
    <div className="list">
      {others.map(p => <label key={p.id} className="item" style={{ cursor: 'pointer' }}>
        <input type="checkbox" checked={picked.includes(p.id)} onChange={() => toggle(p.id)} aria-label={p.name} />
        <span className="lrow-i"><Icon name={glyphOf(p.emoji)} /></span>
        <span className="grow"><span className="tt" style={{ display: 'block' }}>{p.name}</span>
          <span className="ss" style={{ display: 'block' }}>{(p.routineIds || []).map(id => (plan.routines || []).find(r => r.id === id)?.name).filter(Boolean).join(' · ')}</span></span>
      </label>)}
    </div>
    <Foot>
      <Button variant="primary" icon="folder" disabled={!picked.length} onClick={() => { close(); onJoin({ programId: program.id, programIds: picked }) }}>{t('Join')}</Button>
      <Button variant="plain" onClick={close}>{t('Cancel')}</Button>
    </Foot>
  </>
}

export function DeleteProgramSheet({ plan, program, memberName, close, onDelete }) {
  const own = ownRoutines(plan, program).length
  return <>
    <h3>{t('Delete “{0}”?', program.name)}</h3>
    <p className="muted small">{t('It leaves {0}’s plan. Their past workouts, marks, progression and stats are kept. If it was their active program, they will have no active program.', memberName)}</p>
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 12 }}>
      <Button variant="danger" icon="folder" onClick={() => { close(); onDelete(false) }}>{own ? t('Only the program: its routines stay loose') : t('Delete program')}</Button>
      {own > 0 && <Button variant="danger" icon="trash" onClick={() => { close(); onDelete(true) }}>{t('The program and its routines ({0})', own)}</Button>}
      {own > 0 && own < (program.routineIds || []).length && <div className="muted small">{t('Routines that another program also uses are kept.')}</div>}
      <Button variant="plain" onClick={close}>{t('Cancel')}</Button>
    </div>
  </>
}
