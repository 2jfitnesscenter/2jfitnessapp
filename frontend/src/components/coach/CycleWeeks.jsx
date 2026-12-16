// Copyright (C) 2026 Juan Jose Perez Sanchez — 2J Fitness Center
// SPDX-License-Identifier: AGPL-3.0-or-later
import { t } from '../../lib/i18n.js'
import { Segmented } from '../ui.jsx'

export const CYCLE_WEEKS = [4, 5, 6, 8, 10, 12], DEFAULT_WEEKS = 5
/** How long the cycle that starts now lasts: when it ends, the member can ask for a review and the trainer sees it as due. */
export default function CycleWeeks({ value, onChange }) {
  return <div className="cyw"><div className="cyw-l">{t('Weeks until the next review')}</div>
    <Segmented value={value} onChange={onChange} options={CYCLE_WEEKS.map(n => ({ value: n, label: String(n) }))} /></div>
}
