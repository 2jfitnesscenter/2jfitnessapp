// Copyright (C) 2026 Juan Jose Perez Sanchez — 2J Fitness Center
// SPDX-License-Identifier: AGPL-3.0-or-later
import { useCallback, useEffect, useState } from 'react'
import { api } from './api.js'
import { useStore } from '../store/useStore.js'

// "Ask my trainer for a review": the server decides when it is open (api/lib/review-request.js). { state: 'none' | 'waiting' | 'ready' | 'sent', from?, at? }
export function useReviewRequest() {
  const id = useStore(s => s.user?.id)
  const [r, setR] = useState(null)
  useEffect(() => {
    let live = true
    setR(null)
    if (id) api('/api/review-request').then(x => { if (live) setR(x) }).catch(() => {})      // offline: the button is simply not there
    return () => { live = false }
  }, [id])
  const send = useCallback(() => api('/api/review-request', { method: 'POST', body: '{}' }).then(setR), [])
  return [r, send]
}
