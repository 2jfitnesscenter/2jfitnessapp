// Copyright (C) 2026 Juan Jose Perez Sanchez — 2J Fitness Center
// SPDX-License-Identifier: AGPL-3.0-or-later
/* "Analizar seguimiento" — the professional assistant. A sibling of trainer-jobs.js (same Claude credential and daily cap as the trainer panel's AI, no new
 * provider, no new secret) but with a different input and output: it receives ONLY the compact facts built by lib/coach-followup.js (aiFacts) — never raw state,
 * names, ids or notes — and returns a short, tagged analysis (fact / inference / suggestion) that the trainer reads. It cannot apply anything: the answer is
 * validated to a fixed shape and is refused if it carries medical wording or anything that looks like an applicable change. When the AI is off, busy or
 * returns something unusable, the caller keeps the deterministic analysis, so the screen is never empty.
 */
import fs from 'node:fs';
import { staffAiJob } from './staff-ai-job.js';
import { validateAiAnswer, AI_PAYLOAD_MAX } from '../lib/coach-followup.js';

export { TIMEOUT_MS, CACHE_MS, factsHash, StaffAIError as FollowUpAIError } from './staff-ai-job.js';
export const { available, status, discard, enqueue, setAdapterForTests } = staffAiJob({
  flow: 'followup', prompt: fs.readFileSync(new URL('./prompts/followup.md', import.meta.url), 'utf8'), maxPayload: AI_PAYLOAD_MAX, validate: validateAiAnswer });
