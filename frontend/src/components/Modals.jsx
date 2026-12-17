import { useEffect, useRef } from 'react'
import { useLocation } from 'react-router-dom'
import { useUI } from '../store/useUI.js'
import { createSheetHistory } from '../lib/sheet-history.js'

// One bottom sheet (or centered dialog) with swipe-to-dismiss.
function Sheet({ sheet }) {
  const { closeSheet, dismissSheet } = useUI()
  const ref = useRef(null)
  const drag = useRef({ startY: null, delta: 0 })

  const onTouchStart = e => {
    const el = ref.current
    // a gesture that begins on a slider (or opted-out control) belongs to that control,
    // not to the sheet's swipe-to-dismiss — so it keeps working while you drag
    if (e.target.closest && e.target.closest('input[type=range], [data-nodrag]')) {
      drag.current = { startY: null, delta: 0 }
      return
    }
    drag.current = { startY: el.scrollTop <= 0 ? e.touches[0].clientY : null, delta: 0 }
  }
  const onTouchMove = e => {
    const el = ref.current, d = drag.current
    if (d.startY === null) return
    d.delta = e.touches[0].clientY - d.startY
    if (d.delta > 0 && el.scrollTop <= 0) {
      e.preventDefault()
      el.style.transition = 'none'
      el.style.transform = `translateY(${d.delta}px)`
    } else d.delta = 0
  }
  const onTouchEnd = () => {
    const el = ref.current, d = drag.current
    if (d.startY === null) return
    el.style.transition = 'transform .2s'
    if (d.delta > 90 && !sheet.locked && sheet.guard?.current?.() !== false) { el.style.transform = 'translateY(110%)'; setTimeout(() => closeSheet(sheet.id), 180) }
    else el.style.transform = ''
    d.startY = null
  }

  // non-passive touchmove so preventDefault works (bottom sheets only; centered dialogs have no ref)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.addEventListener('touchmove', onTouchMove, { passive: false })
    return () => el.removeEventListener('touchmove', onTouchMove)
  }, [])

  const close = () => closeSheet(sheet.id)
  if (sheet.kind === 'center') {
    return (
      <div>
        <div className="mback" onClick={() => dismissSheet(sheet.id)} />
        <div className="center" role="dialog" aria-modal="true">{sheet.render(close)}</div>
      </div>
    )
  }
  // Covers the whole viewport — no backdrop to tap (there's nothing behind it to see), so the
  // content itself owns its own back/close control, same as any routed view's own <div className="hdr">.
  if (sheet.kind === 'full') {
    return <div className="sheet-full">{sheet.render(close)}</div>
  }
  return (
    <div>
      <div className="mback" onClick={() => dismissSheet(sheet.id)} />
      <div className={'sheet' + (sheet.wide ? ' wide' : '')} ref={ref} role="dialog" aria-modal="true" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
        <div className="grab" />
        {sheet.render(close)}
      </div>
    </div>
  )
}

export default function Modals() {
  const sheets = useUI(s => s.sheets)
  const location = useLocation()
  const back = useRef(null)

  // Back (phone gesture/button, browser) and Escape close the top sheet instead of moving the screen behind it.
  useEffect(() => {
    const ui = () => useUI.getState()
    back.current = createSheetHistory(window, { getSheets: () => ui().sheets, closeSheet: id => ui().dismissSheet(id) })
    const onKey = e => {
      const top = ui().sheets.at(-1)
      if (e.key === 'Escape' && !e.defaultPrevented && top) ui().dismissSheet(top.id)
    }
    window.addEventListener('keydown', onKey)
    return () => { back.current.dispose(); back.current = null; window.removeEventListener('keydown', onKey) }
  }, [])
  useEffect(() => { back.current?.sync() }, [sheets, location])

  // lock the page behind any open sheet (iOS-safe)
  useEffect(() => {
    if (!sheets.length) return
    const y = window.scrollY || 0
    const b = document.body.style
    b.position = 'fixed'; b.top = -y + 'px'; b.left = '0'; b.right = '0'; b.width = '100%'
    return () => {
      b.position = b.top = b.left = b.right = b.width = ''
      window.scrollTo(0, y)
    }
  }, [sheets.length > 0])

  if (!sheets.length) return null
  return (
    <div id="modal-root" className="open">
      {sheets.map(s => <Sheet key={s.id} sheet={s} />)}
    </div>
  )
}
