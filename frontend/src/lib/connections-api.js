// Copyright (C) 2026 Juan Jose Perez Sanchez — 2J Fitness Center
// SPDX-License-Identifier: AGPL-3.0-or-later
// The member's private calendar address (api/calendar/routes.js) and the assistants they connected (api/assistant/routes.js).
import { api } from './api.js'

const post = (path, body = {}) => api(path, { method: 'POST', body: JSON.stringify(body) })
const answers = path => api(path).then(() => true, () => false)

export const loadCalendar = () => api('/api/calendar')
export const createCalendar = done => post('/api/calendar', { done })
export const revokeCalendar = () => post('/api/calendar/revoke')

export const loadAssistants = () => api('/api/assistants')
export const disconnectAssistant = id => post('/api/assistants/disconnect', { id })
export const loadConsent = id => api('/api/oauth/request?id=' + encodeURIComponent(id))
export const answerConsent = (id, yes) => post(yes ? '/api/oauth/approve' : '/api/oauth/deny', { id })

/** Settings lists each one only when the server has it on. */
export const connectionsEnabled = async () => { const [calendar, assistants] = await Promise.all([answers('/api/calendar'), answers('/api/assistants')]); return { calendar, assistants } }
/** What a screen shows when its first request fails. */
export const phaseOf = err => (/_disabled$/.test(err?.data?.code || '') ? 'disabled' : err?.data?.code === 'expired' ? 'expired' : err?.data?.code === 'passkey_required' ? 'passkey' : 'error')
