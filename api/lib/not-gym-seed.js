// Copyright (C) 2026 Juan Jose Perez Sanchez — 2J Fitness Center
// SPDX-License-Identifier: AGPL-3.0-or-later
// One-time seed of the gym-wide hidden list (owner decision 2026-12-20): exercises that are not
// normally done in a gym — yoga, self-massage, neck, boxing, pilates machine, fingers/toes — are
// hidden from members' search and pickers. The list and its categories live in
// not-gym-exercises.json. Each seed version runs once per data directory; after that the admin's
// toggles rule, so an exercise the admin shows again stays visible. Hiding never deletes: a hidden
// id still resolves for anyone who already has it in a routine or in their history.
import { createRequire } from 'node:module';

const require_ = createRequire(import.meta.url);
const LIST = require_('./not-gym-exercises.json');

export const NOT_GYM_SEED_VERSION = LIST.version;
export const NOT_GYM_IDS = Object.freeze(Object.values(LIST.categories).flat());

/**
 * Pure: the hidden list after applying the seed, and the seed record to store.
 * `changed` is false when this version already ran (nothing to write).
 */
export function applyNotGymSeed(hidden, seed, ids = NOT_GYM_IDS, version = NOT_GYM_SEED_VERSION) {
  const done = Number(seed?.notGym) || 0;
  if (done >= version) return { changed: false, hidden, seed, added: 0 };
  const have = new Set(hidden);
  const add = ids.filter(id => !have.has(id));
  return { changed: true, hidden: [...hidden, ...add], seed: { ...(seed || {}), notGym: version }, added: add.length };
}
