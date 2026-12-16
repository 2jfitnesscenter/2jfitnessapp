// Copyright (C) 2026 Juan Jose Perez Sanchez — 2J Fitness Center
// SPDX-License-Identifier: AGPL-3.0-or-later
// Browser wiring for lib/app-update.js.
import { create } from 'zustand'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { DEMO } from './demo.js'
import { MOBILE } from './mobile.js'
import { CHECK_MS, buildOf, createAppUpdate } from './app-update.js'

export const useAppUpdate = create(() => ({ available: '' }))

const editing = () => {
  const el = document.activeElement
  return !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))
}
const snapshot = () => {
  const s = useStore.getState(), ui = useUI.getState()
  return {
    route: window.location.hash.replace(/^#/, '').split('?')[0] || '/home',
    active: !!s.S.active, timer: !!ui.timer, work: !!ui.work, sheets: ui.sheets.length,
    signedIn: !!s.user, guest: s.isGuest(), syncStatus: s.syncStatus, resolving: s.syncResolving,
    pin: s.user?.authLevel === 'pin', editing: editing(),
  }
}
// A fixed address with the HTTP cache bypassed; the service worker only answers navigations, so this always reaches the server.
const fetchHtml = async () => {
  const r = await fetch('/index.html', { cache: 'no-store', credentials: 'omit' })
  return r.ok ? r.text() : ''
}

let updater = null
export function startAppUpdate() {
  if (updater || MOBILE || DEMO) return
  // Read at startup, before any lazy screen adds its own files to the page.
  const running = buildOf([...document.querySelectorAll('script[src],link[rel="stylesheet"]')].map(e => e.getAttribute('src') || e.getAttribute('href')).join(' '))
  if (!running) return
  let storage = null
  try { storage = window.sessionStorage } catch { /* blocked: never reload automatically */ }
  updater = createAppUpdate({
    running, fetchHtml, storage, getState: snapshot,
    reload: () => window.location.reload(),
    onAvailable: available => useAppUpdate.setState({ available }),
  })
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') updater.hidden(); else updater.visible() })
  for (const type of ['pointerdown', 'keydown']) window.addEventListener(type, () => updater.touched(), { capture: true, passive: true })
  // A background download (a language, an export) that fails says the same thing as the timer: look for a new release.
  window.addEventListener('vite:preloadError', () => { updater.tick() })
  setInterval(() => { if (document.visibilityState === 'visible') updater.tick() }, CHECK_MS)
}
export const recoverFromMissingScreen = () => updater ? updater.recover() : Promise.resolve(false)
