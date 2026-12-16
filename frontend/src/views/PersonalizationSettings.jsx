// Copyright (C) 2026 Juan Jose Perez Sanchez — 2J Fitness Center
// SPDX-License-Identifier: AGPL-3.0-or-later
// Settings → Personalisation: its own screen (Settings only carries a compact row). The controls are the existing ones.
import { useNavigate } from 'react-router-dom'
import { t } from '../lib/i18n.js'
import { useStore } from '../store/useStore.js'
import { Section, Row, Segmented } from '../components/ui.jsx'
import PersonalizationSection from '../components/PersonalizationSection.jsx'
import Icon from '../components/Icon.jsx'

export default function PersonalizationSettings() {
  const nav = useNavigate()
  const tab = useStore(s => s.S.defaultLibraryTab) || 'programs'
  const update = useStore(s => s.update)
  return <div className="narrow">
    <div className="hdr">
      <button className="iconbtn" onClick={() => nav('/settings')} aria-label={t('Back')}><Icon name="chevronLeft" /></button>
      <div style={{ flex: 1, marginLeft: 8 }}><h1>{t('Personalise my experience')}</h1></div>
    </div>
    <Section footer={t('Your gym may switch some features off for everyone; the rest is yours to show or hide. Nothing is deleted.')}>
      <Row icon="sparkles" iconTint="var(--acc)" title={t('Choose the functions you want to see')} accessory="chevron" onClick={() => nav('/settings/experience')} />
      {/* Which of Library's three tabs (Plan.jsx) opens first — stacked, since the three labels are too wide to share the row with a title. */}
      <div className="lrow" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 10, paddingTop: 13, paddingBottom: 14 }}>
        <span className="lrow-t">{t('Library opens on')}</span>
        <Segmented value={tab} onChange={v => update(s => { s.defaultLibraryTab = v })}
          options={[{ value: 'programs', label: t('Programs') }, { value: 'routines', label: t('Routines') }, { value: 'library', label: t('Exercises') }]} />
      </div>
    </Section>
    <PersonalizationSection />
  </div>
}
