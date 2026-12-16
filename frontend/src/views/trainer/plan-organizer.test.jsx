import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { readFileSync } from 'node:fs'
import { joinable, joinChoice, ownRoutines, toggled } from '../../lib/plan-organizer.js'
import { DeleteProgramSheet, JoinProgramsSheet, OrganizeSheet } from './PlanOrganizer.jsx'

const R = id => ({ id, name: 'Rutina ' + id, emoji: 'dumbbell', ex: [{ id: '0025' }] })
const plan = {
  routines: [R('a'), R('b'), R('c'), R('d')],
  programs: [
    { id: 'p1', name: 'Uno', routineIds: ['a', 'b'] }, { id: 'p2', name: 'Dos', routineIds: ['b', 'c'] },
    { id: 'g', name: 'Oficial 2J', source: 'guided-v2', routineIds: [] },
  ],
}
const noop = () => {}

describe('organizing a member plan: the decisions', () => {
  it('a new program needs routines and a name; an existing one only routines', () => {
    expect(joinChoice({ target: '', name: 'Fuerza', routineIds: [] })).toBeNull()
    expect(joinChoice({ target: '', name: '  ', routineIds: ['a'] })).toBeNull()
    expect(joinChoice({ target: '', name: ' Fuerza ', routineIds: ['d', 'a'] })).toEqual({ name: 'Fuerza', routineIds: ['d', 'a'] })
    expect(joinChoice({ target: 'p2', name: '', routineIds: ['d'] })).toEqual({ programId: 'p2', routineIds: ['d'] })
  })
  it('official programs are never offered to join', () => expect(joinable(plan.programs).map(p => p.id)).toEqual(['p1', 'p2']))
  it('counts only the routines no other program uses', () => {
    expect(ownRoutines(plan, plan.programs[0])).toEqual(['a'])
    expect(ownRoutines({ ...plan, programs: [plan.programs[0], { id: 'x', week: { 1: 'a' } }] }, plan.programs[0])).toEqual(['b'])
  })
  it('picks and unpicks', () => { expect(toggled(['a'], 'b')).toEqual(['a', 'b']); expect(toggled(['a', 'b'], 'a')).toEqual(['b']) })
})

describe('organizing a member plan: the sheets', () => {
  it('lists every routine, loose ones first, with nothing to confirm until one is chosen', () => {
    const html = renderToStaticMarkup(<OrganizeSheet plan={plan} close={noop} onJoin={noop} onDelete={noop} />)
    expect(html.indexOf('Rutina d')).toBeLessThan(html.indexOf('Rutina a'))
    expect(html.match(/type="checkbox"/g)).toHaveLength(4)
    expect(html.match(/disabled=""/g)).toHaveLength(2)
  })
  it('joining offers the other programs only', () => {
    const html = renderToStaticMarkup(<JoinProgramsSheet plan={plan} program={plan.programs[0]} close={noop} onJoin={noop} />)
    expect(html.match(/type="checkbox"/g)).toHaveLength(1)
    expect(html).toContain('aria-label="Dos"')
  })
  it('deleting says what happens to the routines, and skips the choice when the program has none of its own', () => {
    const html = renderToStaticMarkup(<DeleteProgramSheet plan={plan} program={plan.programs[0]} memberName="Ana" close={noop} onDelete={noop} />)
    expect(html).toContain('The program and its routines (1)')
    expect(html).toContain('Routines that another program also uses are kept.')
    expect(renderToStaticMarkup(<DeleteProgramSheet plan={plan} program={plan.programs[2]} memberName="Ana" close={noop} onDelete={noop} />)).not.toContain('The program and its routines')
  })
  it('the member plan reaches every one of them', () => {
    const src = readFileSync(new URL('./TrainerClientPlan.jsx', import.meta.url), 'utf8')
    for (const s of ['<OrganizeSheet', '<JoinProgramsSheet', '<DeleteProgramSheet', 'programVersionsSheet(', "t('Program actions')"]) expect(src).toContain(s)
  })
})
