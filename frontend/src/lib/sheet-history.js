// The phone's Back button closes the open sheet instead of moving the screen behind it.
//
// Sheets live in useUI, not in the URL, so while one is open a guard entry (same URL) sits on top of the history: Back pops the
// guard and the top sheet closes. A guard is never removed when a sheet is closed on screen — history.back() is asynchronous and
// would race the navigation that often follows (`close(); nav('/x')`). It is left behind and stepped over the next time it is met.
const isGuard = state => !!state?.sheetGuard

export function createSheetHistory(win, { getSheets, closeSheet }) {
  const history = win.history
  let onGuard = isGuard(history.state)
  let guardUrl = win.location.href
  let skipping = false
  let skipTimer = null
  const step = () => {
    // At the first entry back() does nothing and no popstate arrives, so the flag cannot be left hanging.
    skipping = true
    win.clearTimeout(skipTimer); skipTimer = win.setTimeout(() => { skipping = false }, 400)
    history.back()
  }
  /** Call after every change of the open sheets or of the route. */
  const sync = () => {
    if (getSheets().length && !isGuard(history.state)) history.pushState({ ...history.state, sheetGuard: true }, '', win.location.href)
    if (isGuard(history.state)) { onGuard = true; guardUrl = win.location.href; return }
    // The router can hear a Back first and re-render before onPop runs: let onPop see where that Back started from.
    win.setTimeout(() => { onGuard = isGuard(history.state) }, 0)
  }
  const onPop = e => {
    // A plain <a href="#/x"> also fires popstate. It lands on another address; Back from a guard lands on the guard's own.
    const fromGuard = onGuard && win.location.href === guardUrl
    onGuard = isGuard(e.state)
    const top = getSheets().at(-1)
    if (top) {
      skipping = false
      if (!top.locked) closeSheet(top.id)
      sync()                                        // still something open (stacked or locked): keep it guarded
    } else if (onGuard || (fromGuard && !skipping)) step()
    else skipping = false
  }
  win.addEventListener('popstate', onPop)
  return { sync, dispose: () => { win.clearTimeout(skipTimer); win.removeEventListener('popstate', onPop) } }
}
