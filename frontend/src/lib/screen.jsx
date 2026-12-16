// Copyright (C) 2026 Juan Jose Perez Sanchez — 2J Fitness Center
// SPDX-License-Identifier: AGPL-3.0-or-later
import { lazy, useState } from 'react'

/** A screen in its own file. Once fetched it renders straight away, without the "Loading…" frame React.lazy always shows the first time. */
export function screen(load, name = 'default') {
  let Ready = null
  const fetchScreen = () => load().then(m => { Ready = m[name]; return { default: Ready } })
  const Lazy = lazy(fetchScreen)
  function Screen(props) {
    const [View] = useState(() => Ready || Lazy)      // fixed while mounted: the file arriving must not remount the screen
    return <View {...props} />
  }
  Screen.warm = fetchScreen
  return Screen
}

/** Fetches screens one at a time once the app has settled, so the service worker has them when there is no connection. Returns the cancel. */
export function warmScreens(screens, delay = 4000) {
  let on = true
  const id = setTimeout(async () => {
    for (const s of screens) {
      if (!on) return
      await s.warm().catch(() => {})                  // offline or replaced by a new release: opening the screen handles it
    }
  }, delay)
  return () => { on = false; clearTimeout(id) }
}
