// Copyright (C) 2026 Juan Jose Perez Sanchez — 2J Fitness Center
// SPDX-License-Identifier: AGPL-3.0-or-later
// One gym-wide admin-owned equipment list; deliberately outside per-member Sync V2 state.
import fs from 'node:fs'
import path from 'node:path'
import { cleanEquipment, cleanInventory, DEFAULT_2J_EQUIPMENT } from './gym-profiles.js'
import { isJsonRecord, readJsonStore } from './json-store.js'

const file = () => path.join(process.env.DATA_DIR || '/data', 'gym-profile.json')

const read = () => readJsonStore(file(), {
  initial: null,
  validate: entry => entry?.v === 1 && Array.isArray(entry.availableEquipment)
})
export function load() {
  const value = read()
  return value ? cleanEquipment(value.availableEquipment) : [...DEFAULT_2J_EQUIPMENT]
}
/** The detailed inventory (machines, loads, plates, what is out of service), or null when no admin has filled it in. Same file and version: an older server only reads the list above. */
export const loadInventory = () => cleanInventory(read()?.inventory)

function write(availableEquipment, inventory) {
  const target = file(), tmp = target + '.tmp'
  fs.writeFileSync(tmp, JSON.stringify({ v: 1, availableEquipment, ...(inventory ? { inventory } : {}) }))
  fs.renameSync(tmp, target)
}
/** Only the list of categories, as an older client sends it: the machines and loads an admin filled in stay. */
export function save(availableEquipment) { write(availableEquipment, loadInventory()) }
export function saveWithInventory(availableEquipment, inventory) { write(availableEquipment, inventory) }

/**
 * Owner decision (2026-12-20): 2J has machines, dumbbells, plates and bars — no bands, BOSU,
 * kettlebells, macebells, ropes, sandbags or medicine/wall balls. Applied once to the saved 2J
 * inventory (marker file); afterwards the admin's edits rule again, so a category added back stays.
 */
export const REMOVED_2J = Object.freeze({ version: 1, equipment: Object.freeze(['band', 'bosu', 'kettlebell', 'macebell', 'rope', 'sandbag', 'medicine_ball']) })

/** Pure: the list and inventory without the removed categories (their inventory items marked "Not available"). */
export function withoutRemoved(availableEquipment, inventory, removed = REMOVED_2J.equipment) {
  const gone = new Set(removed)
  const eq = cleanEquipment(availableEquipment).filter(id => !gone.has(id))
  const inv = cleanInventory(inventory)
  if (!inv?.items) return { availableEquipment: eq, inventory: inv }
  const items = Object.fromEntries(Object.entries(inv.items).map(([id, item]) => [id, gone.has(id) ? { ...item, status: 'off' } : item]))
  return { availableEquipment: eq, inventory: { ...inv, items } }
}

export function applyRemoved2J() {
  const marker = path.join(process.env.DATA_DIR || '/data', 'gym-profile-seed.json')
  const done = readJsonStore(marker, { initial: {}, validate: isJsonRecord })
  if ((Number(done.removed2j) || 0) >= REMOVED_2J.version) return false
  const value = read()
  if (value) {
    const next = withoutRemoved(value.availableEquipment, value.inventory)
    write(next.availableEquipment, next.inventory)
  }
  fs.writeFileSync(marker, JSON.stringify({ ...done, removed2j: REMOVED_2J.version }))
  return true
}
