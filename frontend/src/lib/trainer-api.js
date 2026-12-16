// Copyright (C) 2026 Juan Jose Perez Sanchez — 2J Fitness Center
// SPDX-License-Identifier: AGPL-3.0-or-later
// Talking to /api/trainer/* from the desktop trainer panel — thin wrappers over api(), same
// shape as lib/social-api.js. fetchTrainerMembers already lives in social-api.js (used by
// Social.jsx's "assign to a member" flow); import it from there instead of duplicating it.
import { api } from './api.js'
import { stateAction } from './state-action.js'

export { fetchTrainerMembers } from './social-api.js'
// Routine-review cycles of one member (trainer or admin): { routineCycles, sync } — only what the cycle editor needs.
export const fetchRoutineCycles = memberId => api('/api/trainer/routine-cycles?id=' + encodeURIComponent(memberId))
export const fetchMemberPlan = memberId => api('/api/trainer/member-plan?id=' + encodeURIComponent(memberId))
export const saveMemberRoutine = payload => savePlan('member-routine', payload)
export const deleteMemberRoutine = (memberId, routineId, sync) => savePlan('member-routine-delete', { memberId, routineId, sync })
export const duplicateMemberRoutine = (memberId, routineId, sync) => savePlan('member-routine-duplicate', { memberId, routineId, sync })
export const saveMemberProgram = payload => savePlan('member-program', payload)
// Tidying the plan: several routines off at once, a program off it (with or without its routines), and routines or whole programs joined in one.
export const deleteMemberRoutines = (memberId, routineIds, sync) => savePlan('member-routine-delete', { memberId, routineIds, sync })
export const deleteMemberProgram = (memberId, programId, withRoutines, sync) => savePlan('member-program-delete', { memberId, programId, withRoutines, sync })
export const mergeMemberProgram = (memberId, choice, sync) => savePlan('member-program-merge', { memberId, ...choice, sync })
// V3 — traceability only: past versions of a trainer-assigned routine/program, newest first.
export const fetchRoutineVersions = (memberId, routineId) =>
  api('/api/trainer/routine-versions?memberId=' + encodeURIComponent(memberId) + '&routineId=' + encodeURIComponent(routineId))
export const fetchProgramVersions = (memberId, programId) =>
  api('/api/trainer/program-versions?memberId=' + encodeURIComponent(memberId) + '&programId=' + encodeURIComponent(programId))

// "Prepare the next routine": what happened in the stage, the trainer's approval, the way back to the routine that ended, and the AI's corrections of the draft.
const nextQuery = (memberId, routineId) => '?id=' + encodeURIComponent(memberId) + (routineId ? '&routineId=' + encodeURIComponent(routineId) : '')
export const fetchNextRoutine = (memberId, routineId) => api('/api/trainer/next-routine' + nextQuery(memberId, routineId))
export const saveNextRoutine = (memberId, payload, sync) => stateAction('/api/trainer/next-routine', { id: memberId, ...payload }, sync)
export const restoreRoutine = (memberId, routineId, versionedAt, sync) => stateAction('/api/trainer/routine-restore', { id: memberId, routineId, versionedAt }, sync)
export const askNextRoutineAi = payload => api('/api/trainer/next-routine/ai', { method: 'POST', body: JSON.stringify(payload) })
export const nextRoutineAiStatus = (memberId, routineId) => api('/api/trainer/next-routine/ai' + nextQuery(memberId, routineId))

async function savePlan(kind, payload) {
  return stateAction('/api/trainer/' + kind, payload, payload.sync)
}
