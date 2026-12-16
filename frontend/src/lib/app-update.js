// Copyright (C) 2026 Juan Jose Perez Sanchez — 2J Fitness Center
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Keeps an installed app from running an old release for days. Phones resume a web app from memory instead of loading it again, so without this a deploy only
// reached whoever fully closed the app; and since a deploy removes the previous release's files, an old app also failed on any screen it had not opened yet.
//
// A release is identified by the hashed entry files named in its own index.html, so nothing has to be bumped or published by hand.
// The app reloads BY ITSELF only when the member comes back to a quiet browsing screen. Everything else gets the notice (components/UpdateBanner.jsx).

export const AWAY_MS = 30 * 1000          // shorter absences are file pickers, passkey prompts, a glance at another app
export const CHECK_MS = 15 * 60 * 1000
const RELOADED_KEY = 'gym_update_reloaded'

/** '' when the page is not a release build (dev server, captive portal, proxy error page). */
export function buildOf(html) {
  const entry = String(html || '').match(/\/assets\/index-[\w-]+\.(?:js|css)/g)
  return entry ? [...new Set(entry)].sort().join('|') : ''
}

// Screens that only show things. An allow-list on purpose: a new screen with a form or an upload is safe until someone decides otherwise.
const QUIET = new Set(['/home', '/plan', '/stats', '/history', '/train2j', '/records', '/rank', '/badges', '/mi2j', '/notifications'])

export const canReloadNow = s => QUIET.has(s.route) && !s.active && !s.timer && !s.work && !s.sheets && !s.resolving && !s.pin && !s.editing &&
  (s.signedIn ? s.syncStatus === 'synced' : !!s.guest)

/** A lazy screen whose file could not be loaded (Chrome, Safari, Firefox, Vite's CSS preload). */
export const isChunkError = e =>
  /dynamically imported module|Importing a module script failed|Unable to preload CSS/i.test(String(e?.message || ''))

export function createAppUpdate({ running, fetchHtml, getState, reload, onAvailable, storage, now = Date.now }) {
  let hiddenAt = null, touchedAt = 0

  const newer = async () => {
    if (!running) return ''
    try { const served = buildOf(await fetchHtml()); return served && served !== running ? served : '' } catch { return '' }
  }
  // Once per release: if the reload did not bring the new one, the member gets the notice instead of a loop.
  const reloadOnce = build => {
    try {
      if (storage.getItem(RELOADED_KEY) === build) return false
      storage.setItem(RELOADED_KEY, build)
    } catch { return false }
    reload()
    return true
  }

  return {
    hidden() { hiddenAt = now() },
    touched() { touchedAt = now() + 1 },
    async visible() {
      const back = now(), away = hiddenAt === null ? 0 : back - hiddenAt
      hiddenAt = null
      // Quiet now AND after the check: an inactive workout may be closing itself on this very return, and its request must not be cut.
      const quiet = canReloadNow(getState())
      const build = await newer()
      if (!build) return
      if (quiet && away >= AWAY_MS && touchedAt <= back && canReloadNow(getState()) && reloadOnce(build)) return
      onAvailable(build)
    },
    async tick() { const build = await newer(); if (build) onAvailable(build) },
    /** The screen is already lost, so there is nothing to interrupt except a running workout. */
    async recover() {
      const build = await newer()
      if (!build) return false
      const s = getState()
      if (!s.active && !s.timer && !s.work && reloadOnce(build)) return true
      onAvailable(build)
      return false
    },
  }
}
