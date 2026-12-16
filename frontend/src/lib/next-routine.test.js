// Copyright (C) 2026 Juan Jose Perez Sanchez — 2J Fitness Center
// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'
import { EXIDX } from './exercises.js'
import { classify } from './protocol/index.js'
import { isRecommended, isDeprecated, facets } from './library/index.js'
import { isBasic, swapOptions, buildDraft, editRow, addRow, aiRows, applyAi, toPayload, weightChoices } from './next-routine.js'

const BENCH = '0025', CURL = '0031', SQUAT = '0043', LEGPRESS = '0739'
const cfg = (id, over) => ({ id, sets: 4, reps: 8, mode: 'reps', ...over })
const fact = (status, w, r, over) => ({ status, n: 6, first: { w, r }, last: { w, r, d: '2026-12-10', rpe: 8 }, load: w, pct: 0, ready: false, again: false, ...over })
const data = (ex, facts, over) => ({ kind: 'routines', unit: 'kg', routines: [{ id: 'r1', name: 'A', ex }], customEx: [], facts,
  loads: Object.fromEntries(Object.entries(facts).filter(([, f]) => f.load).map(([id, f]) => [id, { w: f.load, r: f.last.r, d: f.last.d }])),
  gear: { use2JRoomEquipment: true }, equipment: ['bodyweight', 'barbell', 'ez_bar', 'dumbbell', 'cable', 'weighted', 'selectorized', 'machine', 'plate_loaded', 'smith', 'sled'], ...over })

describe('basic or accessory', () => {
  it('a big free-weight lift is basic; machines, cables and single-joint work are not', () => {
    expect([BENCH, SQUAT, '0032', '0027', '0652', '0289'].map(id => isBasic(id))).toEqual([true, true, true, true, true, true])
    expect([CURL, LEGPRESS, '0334', '0585', '0198'].map(id => isBasic(id))).toEqual([false, false, false, false, false])
  })
  it('the trainer decides otherwise for one exercise, and an unknown one is an accessory', () => {
    expect(isBasic(BENCH, { role: 'accessory' })).toBe(false); expect(isBasic(CURL, { role: 'basic' })).toBe(true); expect(isBasic('c-own')).toBe(false)
  })
})

describe('the draft', () => {
  it('what can go up goes up to the next weight the room really has', () => {
    const [r] = buildDraft(data([cfg(BENCH)], { [BENCH]: fact('up', 60, 8, { ready: true }) }))
    expect([r.action, r.reason, r.w, r.cfg.id, r.cfg.reps]).toEqual(['raise', 'ready', 65, BENCH, 8])
  })
  it('a stuck basic stays: less weight and another scheme', () => {
    const [r] = buildDraft(data([cfg(BENCH)], { [BENCH]: fact('stalled', 60, 7) }))
    expect([r.action, r.cfg.id, r.cfg.sets, r.cfg.reps]).toEqual(['reset', BENCH, 5, 5])
    expect(r.w).toBe(55)
    const [low] = buildDraft(data([cfg(SQUAT, { sets: 5, reps: 5, repsMin: 4, targetRepsMin: 4, targetRepsMax: 5 })], { [SQUAT]: fact('stalled', 100, 4) }))
    expect([low.cfg.sets, low.cfg.reps, low.cfg.repsMin, low.cfg.targetRepsMin]).toEqual([4, 8, undefined, undefined])
    expect(low.w).toBeLessThan(90); expect(low.w % 5).toBe(0)
  })
  it('a basic that was already eased last time becomes a close variant', () => {
    const [r] = buildDraft(data([cfg(BENCH)], { [BENCH]: fact('stalled', 60, 7, { again: true }) }))
    expect(r.action).toBe('swap'); expect(r.reason).toBe('variant'); expect(r.cfg.id).not.toBe(BENCH)
    expect(facets(EXIDX[r.cfg.id]).movement).toBe(facets(EXIDX[BENCH]).movement); expect(isBasic(r.cfg.id)).toBe(true)
  })
  it('a stuck accessory is changed for the same muscle, without an invented weight', () => {
    const d = data([cfg(CURL, { weight: 30, note: 'agarre ancho', sg: 'x' }), cfg('0294')], { [CURL]: fact('stalled', 30, 7), '0294': fact('up', 12, 8) })
    const [r] = buildDraft(d)
    expect([r.action, r.reason, r.w]).toEqual(['swap', 'stalled', null])
    expect(EXIDX[r.cfg.id].tg).toBe(EXIDX[CURL].tg); expect([CURL, '0294']).not.toContain(r.cfg.id)
    expect([r.cfg.sets, r.cfg.reps, r.cfg.sg, r.cfg.weight, r.cfg.note]).toEqual([4, 8, 'x', 0, undefined])
  })
  it('a stuck exercise that completes every repetition still has room: it goes up', () => {
    const [r] = buildDraft(data([cfg(CURL)], { [CURL]: fact('stalled', 30, 8, { ready: true }) }))
    expect([r.action, r.reason, r.w]).toEqual(['raise', 'margin', 35])
  })
  it('when the next weight is a big jump, repetitions go up first; with many already, the weight does', () => {
    const one = reps => buildDraft(data([cfg(CURL, { reps, repsMin: 8 })], { [CURL]: fact('up', 10, reps, { ready: true }) }))[0]
    expect([one(12).action, one(12).reason, one(12).w, one(12).cfg.reps, one(12).cfg.repsMin]).toEqual(['raise', 'reps_first', null, 14, undefined])
    expect([one(16).reason, one(16).w, one(16).cfg.reps]).toEqual(['ready', 15, 16])
  })
  it('too little to go on, timed work and the member’s own exercises are left as they are', () => {
    const rows = buildDraft(data([cfg(BENCH), cfg(SQUAT), { id: '0857', sets: 3, sec: 40, mode: 'time' }, cfg('c-own')],
      { [BENCH]: fact('few', 60, 8, { n: 2 }), [SQUAT]: { status: 'none', n: 0 }, '0857': { status: 'none', n: 0 }, 'c-own': fact('stalled', 10, 6) }, { customEx: [{ id: 'c-own', n: 'Propio' }] }))
    expect(rows.map(r => [r.action, r.reason])).toEqual([['keep', 'few'], ['keep', 'none'], ['keep', 'mode'], ['keep', 'no_option']])
  })
  it('bodyweight basics change the repetitions only', () => {
    const [r] = buildDraft(data([cfg('0652', { sets: 3, reps: 10 })], { '0652': fact('stalled', 0, 9) }))
    expect([r.action, r.cfg.sets, r.cfg.reps, r.w]).toEqual(['reset', 4, 7, null])
  })
})

describe('what may replace an exercise', () => {
  it('only recommended work this place has, not in the plan and allowed for the member', () => {
    const d = data([cfg(CURL)], {}, { equipment: ['dumbbell'] })
    const ids = swapOptions(CURL, d, { used: new Set([CURL, '0294']) })
    expect(ids.length).toBeGreaterThan(0)
    for (const id of ids) { expect(isRecommended(id)).toBe(true); expect(isDeprecated(id)).toBe(false); expect(facets(EXIDX[id]).equipment).toBe('dumbbell'); expect(id).not.toBe('0294') }
    const over = swapOptions('0334', d, { used: new Set(), restrictions: ['no-overhead'] })
    for (const id of over) expect(classify(id, x => EXIDX[x]).flags).not.toContain('overhead')
  })
  it('a machine is answered with strength work for that muscle, never with jumps, carries or conditioning', () => {
    const d = data([], {})
    for (const id of ['0585', LEGPRESS, '0586', '0334', '0605']) for (const x of swapOptions(id, d)) expect(classify(x, k => EXIDX[k]).pattern).not.toMatch(/^(jump|carry|cond-|mob|olympic|cardio)/)
    expect(swapOptions('0585', d)).toContain(LEGPRESS)
  })
  it('a machine is not answered with a hard bodyweight exercise, which cannot be made lighter', () => {
    expect(EXIDX[swapOptions('0599', data([], {}))[0]].eq).not.toBe('body weight'); expect(EXIDX[swapOptions('0586', data([], {}))[0]].eq).not.toBe('body weight')
  })
  it('the close variant of a basic keeps the same implement when there is one', () => {
    expect(EXIDX[swapOptions(BENCH, data([], {}), { basic: true })[0]].eq).toBe('barbell')
  })
  it('two stuck accessories for the same muscle never end up as the same exercise', () => {
    const rows = buildDraft(data([cfg(CURL), cfg('0294')], { [CURL]: fact('stalled', 30, 7), '0294': fact('stalled', 12, 7) }))
    expect(new Set(rows.map(r => r.cfg.id)).size).toBe(2)
  })
})

describe('the trainer corrects it', () => {
  const d = () => data([cfg(BENCH), cfg(CURL)], { [BENCH]: fact('up', 60, 8, { ready: true }), [CURL]: fact('stalled', 30, 7) })
  it('puts the old exercise back, or picks another one', () => {
    const x = d(), rows = buildDraft(x), key = rows[1].key
    const back = editRow(rows, key, { restore: true }, x)
    expect([back[1].cfg.id, back[1].action]).toEqual([CURL, 'keep']); expect(rows[1].cfg.id).not.toBe(CURL)
    expect(editRow(rows, key, { swap: '0447' }, x)[1].cfg.id).toBe('0447')
  })
  it('changes weight, sets and repetitions inside sane limits', () => {
    const x = d(), rows = buildDraft(x), r = editRow(rows, rows[0].key, { w: 62.5, sets: 5, reps: 6 }, x)[0]
    expect([r.w, r.cfg.sets, r.cfg.reps, r.edited]).toEqual([62.5, 5, 6, true])
    expect(editRow(rows, rows[0].key, { sets: 0, reps: 900 }, x)[0].cfg).toMatchObject({ sets: 1, reps: 100 })
    expect(weightChoices(x, rows[0]).every(w => w >= 30 && w <= 72)).toBe(true)
  })
  it('basic or accessory changes what is proposed, and is remembered in the exercise', () => {
    const x = d(), rows = buildDraft(x), r = editRow(rows, rows[1].key, { basic: true }, x)[1]
    expect([r.action, r.cfg.id, r.cfg.role]).toEqual(['reset', CURL, 'basic'])
  })
  it('the same exercise on two days has one starting weight', () => {
    const x = data([cfg(BENCH)], { [BENCH]: fact('up', 60, 8, { ready: true }) }); x.routines.push({ id: 'r2', name: 'B', ex: [cfg(BENCH, { reps: 5 })] })
    const rows = editRow(buildDraft(x), 'r2:0', { w: 70 }, x)
    expect(rows.map(r => r.w)).toEqual([70, 70]); expect(toPayload(rows, x).starts).toEqual([{ id: BENCH, w: 70 }])
  })
})

describe('what is sent', () => {
  it('complete routines, the weights that change and the lifts that were eased', () => {
    const x = data([cfg(BENCH), cfg(CURL), cfg(SQUAT)], { [BENCH]: fact('stalled', 60, 7), [CURL]: fact('stalled', 30, 7), [SQUAT]: fact('steady', 100, 8) })
    let rows = buildDraft(x); rows = editRow(rows, rows[1].key, { remove: true }, x)
    const p = toPayload(rows, x, { r1: 'Nueva' })
    expect(p.routines).toHaveLength(1); expect(p.routines[0].name).toBe('Nueva'); expect(p.routines[0].ex.map(e => e.id)).toEqual([BENCH, SQUAT])
    expect(p.starts).toEqual([{ id: BENCH, w: 55 }]); expect(p.resets).toEqual([BENCH])
  })
  it('a first weight for an exercise never done travels in the routine', () => {
    const x = data([cfg(CURL)], { [CURL]: fact('stalled', 30, 7) })
    let rows = buildDraft(x); rows = editRow(rows, rows[0].key, { w: 10 }, x)
    const p = toPayload(rows, x)
    expect(p.starts).toEqual([]); expect(p.routines[0].ex[0].weight).toBe(10)
  })
})

describe('changes proposed by the AI', () => {
  it('are applied as edits with their reason; a line that no longer exists is ignored', () => {
    const x = data([cfg(BENCH), cfg(CURL)], { [BENCH]: fact('steady', 60, 8), [CURL]: fact('up', 30, 8) }), rows = buildDraft(x)
    const out = applyAi(rows, [{ key: rows[0].key, sets: 5, reps: 5, w: 65, why: 'Más fuerza' }, { key: rows[1].key, id: '0447', why: 'Variedad' }, { key: 'zz:9', sets: 1, why: 'x' }], x)
    expect([out[0].cfg.sets, out[0].cfg.reps, out[0].w, out[0].ai]).toEqual([5, 5, 65, 'Más fuerza'])
    expect([out[1].cfg.id, out[1].ai, out[1].w]).toEqual(['0447', 'Variedad', null])
  })
})

describe('adding, and what the AI sees', () => {
  const x = () => data([cfg(BENCH), cfg(CURL)], { [BENCH]: fact('steady', 60, 8), [CURL]: fact('up', 30, 8) })
  it('an added exercise goes last in its routine, with sane sets, and can be taken out', () => {
    const d = x(), rows = addRow(buildDraft(d), 'r1', SQUAT, d), row = rows.at(-1)
    expect([row.cfg.id, row.cfg.sets, row.cfg.reps, row.action, row.reason]).toEqual([SQUAT, 3, 10, 'change', 'added'])
    expect(toPayload(rows, d).routines[0].ex.map(e => e.id)).toEqual([BENCH, CURL, SQUAT])
    expect(addRow(rows, 'r1', '0447', d).map(r => r.key)).toHaveLength(new Set(addRow(rows, 'r1', '0447', d).map(r => r.key)).size)
    expect(editRow(rows, row.key, { restore: true }, d).at(-1).action).toBe('change')
  })
  it('rows travel with the replacements the app would accept', () => {
    const d = x(), out = aiRows(editRow(buildDraft(d), 'r1:0', { remove: true }, d), d)
    expect(out).toHaveLength(1); expect(out[0]).toMatchObject({ key: 'r1:1', id: CURL, sets: 4, reps: 8, action: 'keep' }); expect(out[0].options.length).toBeGreaterThan(2)
  })
  it('its weights land on one that exists, and it can take an exercise out', () => {
    const d = x(), out = applyAi(buildDraft(d), [{ key: 'r1:0', w: 63, why: 'x' }, { key: 'r1:1', remove: true, why: 'Sobra' }], d)
    expect(out[0].w).toBe(65); expect([out[1].removed, out[1].ai]).toEqual([true, 'Sobra'])
  })
})
