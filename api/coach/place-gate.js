// Copyright (C) 2026 Juan Jose Perez Sanchez — 2J Fitness Center
// SPDX-License-Identifier: AGPL-3.0-or-later
/* Does the model's answer use exercises that the member's place does not have?
 * The same rules the app uses on every screen (lib/gym-inventory.js), applied to the answer before anyone sees it. It only ever asks
 * the model for another exercise: an answer that still has one after the repair rounds is kept, because the app checks the place again
 * before each workout and offers a swap there. What is merely not confirmed is never an error. */
import { hasPlaceChoice, planningGymProfile, inventoryOf, officialGymInventory } from '../lib/gym-profiles.js';
import { compatibilityOf, isUsable, ITEM_BY_ID } from '../lib/gym-inventory.js';
import { classify } from '../lib/protocol/classify.js';
import { equipmentIdOf } from '../lib/protocol/movements.js';
import * as libraryAdmin from '../lib/library-admin.js';

/** → (exerciseIds) => errors[], or null when nobody has said anything about the place (then there is nothing to check). */
export function placeGate(S) {
  if (!hasPlaceChoice(S) && !officialGymInventory()) return null;
  const profile = planningGymProfile(S || {}), inv = inventoryOf(S, profile);
  return ids => [...new Set(ids)].flatMap(id => {
    const ex = libraryAdmin.byId(id);
    if (!ex) return [];      // a member's own exercise: only they know what it needs
    const r = compatibilityOf(ex, { ...classify(id, libraryAdmin.byId), equipment: equipmentIdOf(ex) }, profile.availableEquipment, inv);
    if (isUsable(r.state)) return [];
    const what = r.items.map(i => ITEM_BY_ID[i]?.label).filter(Boolean).join(', ');
    return [`Place: "${id}" (${ex.n}) cannot be done where this person trains${what ? ` (${r.state === 'out' ? 'out of service' : 'not available'}: ${what})` : ''}. Use another exercise from the library that fits gymProfile.`];
  });
}
/** The exercises an answer brings in: all of a new plan, only what a review adds. */
export const idsOfPlan = bundle => (bundle?.routines || []).flatMap(r => (r.ex || []).map(e => e.id));
export const idsOfReview = proposal => (proposal?.changes || []).flatMap(c => (c.type === 'add-routine' ? (c.after?.ex || []).map(e => e.id) : ['add-exercise', 'swap-exercise'].includes(c.type) ? [c.after?.id] : [])).filter(Boolean);
