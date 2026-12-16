// Copyright (C) 2026 Juan Jose Perez Sanchez — 2J Fitness Center
// SPDX-License-Identifier: AGPL-3.0-or-later
// Renewing several routines in a row (staff): the members whose stage has ended, one after the other. The queue travels in the address, so a reload or the back button
// never loses it, and nothing is written until each routine is approved on its own screen.
export const QUEUE_MAX = 30

/** Who can be renewed: the ones who asked first, then the most overdue. */
export const renewRows = board => ['attention', 'upcoming', 'stable'].flatMap(k => board?.[k] || []).filter(r => r.renew)
  .sort((a, b) => !!b.requested - !!a.requested || (a.reviewIn ?? 0) - (b.reviewIn ?? 0) || String(a.name).localeCompare(String(b.name)))

/** The screen of the first one, carrying the rest. Nobody left → the board. */
export function queueUrl(ids, total = ids.length) {
  if (!ids.length) return '/center?tab=follow'
  const rest = ids.slice(1, QUEUE_MAX)
  return `/trainer/${encodeURIComponent(ids[0])}/next?n=${Math.min(total, QUEUE_MAX)}${rest.length ? '&q=' + rest.map(encodeURIComponent).join(',') : ''}`
}

/** { rest, total, position } of the address, or null outside a queue. */
export function readQueue(params) {
  const total = Number(params.get('n'))
  if (!Number.isInteger(total) || total < 1) return null
  const rest = (params.get('q') || '').split(',').filter(Boolean).slice(0, QUEUE_MAX)
  return { rest, total, position: Math.max(1, total - rest.length) }
}
