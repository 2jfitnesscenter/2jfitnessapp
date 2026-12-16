# Next Routine Implementation Plan

> Executed natively in this session, task by task, test first (superpowers:executing-plans).

**Goal:** the trainer opens a ready-made draft of a member's next routine, corrects it and approves it in one step.
**Architecture:** the server computes facts and applies the result atomically; a pure frontend library turns facts into a draft; one screen edits it; Claude may propose changes on that draft.
**Tech Stack:** Node `node:test` (API), React + Vitest (frontend). No new dependencies.
**Spec:** `docs/superpowers/specs/2026-12-16-next-routine-design.md`

## Global Constraints
- `frontend/src/lib/sync-client.js` and `api/lib/sync.js` unchanged. No new member-state keys.
- UI text in Spanish through `locales/es.js` (English source strings); code, comments and commits in English.
- Claude never receives name, ids, health or body weight. Nothing is written to the member before approval.

## Review Focus
- The plan changed on the member's phone while the draft was open → 409, nothing saved, the screen reloads.
- "Change" in the one-minute review marks the cycle reviewed first → the draft must still see the stage's sessions.
- The same exercise on two days → one starting weight, never offered as a replacement.
- A lift that stalls while completed at RPE ≤ 8 → it goes up, it is not swapped.
- An exercise the member never did → no invented weight.

### Task 1: facts and atomic apply — `api/lib/next-routine.js`, routes in `api/lib/next-routine-routes.js`, `api/server.js`; tests `api/test/next-routine.test.js`, `next-routine-http.test.js`
Produces `nextRoutineFacts({ S, u, today, routineId }) → { reason } | { kind, planId, name, from, to, sessions, unit, gear, equipment, routines, customEx, facts, loads }`,
`checkNext(S, data, body) → { error } | { value }`, `applyNext(S, data, value, { today, by, now })`, `restoreVersion(S, { routineId, versionedAt, now }) → boolean`, `VERSION_CAP = 20`.
- [ ] Failing tests for status (few / up / steady / stalled / again), the review-first case, apply, restore, range and foreign ids; then HTTP permissions, replay and 409
- [ ] Implement; run; commit

### Task 2: exact starting weight — `frontend/src/lib/progression.js` (`coachRaise[id].exact`)
- [ ] Failing test: applies downwards with the plan's reps, and is spent after the next session; implement; commit

### Task 3: the draft — `frontend/src/lib/next-routine.js` + test
Produces `isBasic(id, cfg)`, `swapOptions(id, ctx)`, `buildDraft(data) → rows`, `editRow(rows, key, patch, data)`, `applyAi(rows, changes, data)`, `toPayload(rows, data) → { routines, starts, resets }`.
- [ ] Failing tests for each rule in the spec's table and the Review Focus lines; implement; commit

### Task 4: the screen — `frontend/src/views/trainer/NextRoutine.jsx` + css + test; entry points in `TrainerClientPlan.jsx` and `QuickReview.jsx`; restore in `VersionHistory`
- [ ] Failing render tests; implement; locales 100 %; commit

### Task 5: Claude — `api/coach/next-routine-ai.js`, `prompts/next-routine.md`, routes `POST/GET /api/trainer/next-routine/ai`; the box on the screen
- [ ] Failing tests: payload has no name/id/health/body weight; invalid changes dropped; off/busy/cap; implement; commit

### Task 6: full suites, browser QA as trainer and member, AI_HANDOFF
