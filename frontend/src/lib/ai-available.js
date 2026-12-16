// Copyright (C) 2026 Juan Jose Perez Sanchez — 2J Fitness Center
// SPDX-License-Identifier: AGPL-3.0-or-later
// Which AI tools this gym has really connected, from GET /api/config's `ai` (absent until an admin sets one up). Every button that starts an AI read or a draft
// asks here first: a button that can only answer "not configured" is not offered. The member's Coach keeps its own gate (lib/coach.js coachAvailable).
export const scanAvailable = config => config?.ai?.scan === true          // photo reads: body-composition report, printed routine, machine
export const trainerAiAvailable = config => config?.ai?.trainer === true  // the trainer's routine drafts
