// Copyright (C) 2026 Juan Jose Perez Sanchez — 2J Fitness Center
// SPDX-License-Identifier: AGPL-3.0-or-later
// One gym-wide admin-owned equipment list; deliberately outside per-member Sync V2 state.
import fs from 'node:fs'
import path from 'node:path'
import { cleanEquipment, cleanInventory, DEFAULT_2J_EQUIPMENT } from './gym-profiles.js'
import { readJsonStore } from './json-store.js'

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
