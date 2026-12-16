// Copyright (C) 2026 Juan Jose Perez Sanchez — 2J Fitness Center
// SPDX-License-Identifier: AGPL-3.0-or-later
// Home shows ONE notice and folds the rest behind "N more notices". Every notice keeps its own gates and may draw nothing (it loads, it is not due…), so the
// stack counts what is really on screen instead of guessing: an empty slot is `:empty`, and the stylesheet shows the first one that is not.
import { useLayoutEffect, useRef, useState } from 'react'
import { t } from '../lib/i18n.js'
import Icon from './Icon.jsx'
import './notice-stack.css'

export default function NoticeStack({ items }) {
  const ref = useRef(null)
  const [open, setOpen] = useState(false)
  const [count, setCount] = useState(0)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const read = () => setCount([...el.children].filter(x => x.childElementCount > 0).length)
    read()
    if (typeof MutationObserver === 'undefined') return
    const seen = new MutationObserver(read)
    for (const slot of el.children) seen.observe(slot, { childList: true })
    return () => seen.disconnect()
  }, [items.length])
  const more = count - 1
  return <section className="nstack" aria-label={t('Notices')}>
    <div ref={ref} className={'nstack-list' + (open ? ' open' : '')}>
      {items.map(({ id, node }) => <div key={id} className="nslot" data-notice={id}>{node}</div>)}
    </div>
    {more > 0 && <button type="button" className="nstack-more" aria-expanded={open} onClick={() => setOpen(o => !o)}>
      <span>{open ? t('Show less') : t(more === 1 ? '{0} more notice' : '{0} more notices', more)}</span><Icon name={open ? 'chevronUp' : 'chevronDown'} />
    </button>}
  </section>
}
