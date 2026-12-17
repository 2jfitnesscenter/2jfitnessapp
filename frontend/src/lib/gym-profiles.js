// Copyright (C) 2026 Juan Jose Perez Sanchez — 2J Fitness Center
// SPDX-License-Identifier: AGPL-3.0-or-later
export * from './gym-profile-model.js'
import { activeGymProfile, inventoryOf, officialGymEquipment, officialGymInventory, setOfficialGymEquipment as setModelOfficialEquipment, setOfficialGymInventory as setModelOfficialInventory } from './gym-profile-model.js'
import { compatibilityOf, isUsable, ITEM_BY_ID } from './gym-inventory.js'
import { facets } from './library/index.js'
import { isEquipmentUnavailable, isHidden, EXIDX } from './exercises.js'

const OFFICIAL_EQUIPMENT_KEY = 'gym_official_equipment_v1'
const OFFICIAL_INVENTORY_KEY = 'gym_official_inventory_v1'
const remember = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* cache is best-effort; server remains authoritative */ } }
export function setCachedOfficialGymEquipment(value) {
  const equipment = setModelOfficialEquipment(value)
  remember(OFFICIAL_EQUIPMENT_KEY, equipment)
  return equipment
}
/** The centre's official configuration as the server sends it (/api/config): the category list and, when the admin has filled it in, the detailed inventory. */
export function setCachedOfficialGym({ availableEquipment, inventory } = {}) {
  if (!Array.isArray(availableEquipment)) return
  setCachedOfficialGymEquipment(availableEquipment)
  remember(OFFICIAL_INVENTORY_KEY, setModelOfficialInventory(inventory))
}
// A separately keyed, gym-wide cache survives offline starts without entering user state/Sync V2.
const recall = (key, use) => { try { const v = JSON.parse(localStorage.getItem(key) || 'null'); if (v) use(v) } catch { /* use the bundled fallback */ } }
recall(OFFICIAL_EQUIPMENT_KEY, v => { if (Array.isArray(v)) setModelOfficialEquipment(v) })
recall(OFFICIAL_INVENTORY_KEY, setModelOfficialInventory)

// Lists ask about thousands of exercises in a row: the place and its inventory are worked out once per state, not once per exercise.
let last = null
/** { profile, inv } of the place that counts now (session → temporary → selected). */
export function placeNow(S) {
  const g = S?.gymProfiles, key = [g, S?.active?.past ? null : S?.active?.gym?.id, S?.unit, officialGymInventory(), officialGymEquipment().join(), g?.temp ? Math.floor(Date.now() / 1000) : 0]
  if (last && last.key.every((v, i) => v === key[i])) return last.value
  const profile = activeGymProfile(S)
  last = { key, value: { profile, inv: inventoryOf(S, profile) } }
  return last.value
}
const NOT_HERE = { state: 'missing', items: [] }
/** The one answer about an exercise at the current place (lib/gym-inventory.js compatibilityOf): { state, items, excluded? }. */
export function exerciseAtPlace(S, ex) {
  if (!ex || isHidden(ex.id)) return NOT_HERE
  const { profile, inv } = placeNow(S)
  // Equipment the admin marks as temporarily unavailable is the centre's: it says nothing about a home, a hotel or another gym.
  return compatibilityOf(ex, facets(ex), profile.availableEquipment, inv, profile.id === '2j' ? isEquipmentUnavailable : null)
}
export const itemLabel = (S, id) => ITEM_BY_ID[id]?.label || placeNow(S).inv?.items?.[id]?.name || id
/** An exercise a new session leaves out on its own: hidden by the centre, or its equipment withdrawn there. Elsewhere the centre's equipment does not count. */
export const skippedHere = (S, id) => { const ex = EXIDX[id]; return !!ex && unavailableAtGym(S, ex) }
export const unavailableAtGym = (S, ex) => isHidden(ex.id) || (placeNow(S).profile.id === '2j' && isEquipmentUnavailable(ex.eq))
export const compatibleWithGym = (S, ex) => !!ex && isUsable(exerciseAtPlace(S, ex).state)
// Lists START on what the active place's equipment allows — the centre's official inventory at 2J, the member's own choice at home, a hotel or another gym
// (the member asked for "what this place has", not the whole catalogue); one tap shows the rest. Nothing is deleted and history/routines never depend on this.
export const gymFilterDefault = S => !!activeGymProfile(S)
/** Train with 2J: a ready-made workout is left out of a filtered list only when MOST of it needs equipment the place lacks ("partial" ones stay: the missing exercises can be swapped). */
export const gymRoutineFits = (S, routine) => gymRoutineCompatibility(S, routine).level !== 'requires'
export function gymExerciseList(S, list, onlyAvailable = false) {
  return list.filter(ex => !onlyAvailable || compatibleWithGym(S, ex)).map((ex, i) => ({ ex, i, ok: compatibleWithGym(S, ex) }))
    .sort((a, b) => Number(b.ok) - Number(a.ok) || a.i - b.i).map(x => x.ex)
}
export const gymRoutineCompatibility = (S, routine) => {
  const entries = routine?.ex || []
  const missing = entries.filter(e => !compatibleWithGym(S, EXIDX[e.id]))
  const compatible = entries.length > 0 && missing.length === 0
  // Never hide a whole routine for one incompatible exercise: "partial" when most of it still works
  // (the missing ones can be swapped for alternatives), "requires" when most of it needs other material.
  const level = compatible ? 'compatible' : missing.length * 2 <= entries.length ? 'partial' : 'requires'
  return { compatible, missing: missing.length, total: entries.length, level, missingIds: [...new Set(missing.map(e => e.id))] }
}
