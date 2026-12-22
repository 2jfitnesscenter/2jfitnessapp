import './screen-styles.js'
import { api } from './lib/api.js'
import { Suspense, useEffect } from 'react'
import { HashRouter, Routes, Route, Navigate, useNavigate, useLocation, useParams } from 'react-router-dom'
import { useStore } from './store/useStore.js'
import { useUI } from './store/useUI.js'
import { bindUI } from './components/ui.jsx'
import { ACCENTS, LIQUID_GLASS, todayISO } from './lib/format.js'
import { checkGymReminder } from './lib/gym-reminder.js'
import { setLang, getLang, useLang, loadSteps, t } from './lib/i18n.js'
import { setNav } from './lib/nav.js'
import { useWakeLock } from './lib/wakelock.js'
import Icon from './components/Icon.jsx'
import TabBar from './components/TabBar.jsx'
import ErrorBoundary from './components/ErrorBoundary.jsx'
import UpdateBanner from './components/UpdateBanner.jsx'
import Modals from './components/Modals.jsx'
import Toast from './components/Toast.jsx'
import SyncIndicator from './components/SyncIndicator.jsx'
import PlatformBridgeBar from './components/PlatformBridgeBar.jsx'
import RestTimer from './components/RestTimer.jsx'
import HealthOnboardingGate from './components/HealthOnboarding.jsx'
import ChatWatcher from './components/ChatWatcher.jsx'
import FriendsWatcher from './components/FriendsWatcher.jsx'
import SharedStaffSessionGuard from './components/SharedStaffSessionGuard.jsx'
import StaffStepUpHost from './components/StaffStepUpHost.jsx'
import SyncConflictDialog from './components/SyncConflictDialog.jsx'
import Login from './views/Login.jsx'
import Home from './views/Home.jsx'
import Workout from './views/Workout.jsx'
import { showPendingCelebration, autoFinishInactiveWorkout } from './sheets.jsx'
import NotificationWatcher from './components/NotificationWatcher.jsx'
import PwaInstallPromptHost from './components/PwaInstallPromptHost.jsx'
import { uxOn } from './lib/features.js'
import { screen, warmScreens } from './lib/screen.jsx'

// Login, Home and Workout come with the app; every other screen is its own file. The ones a member uses are fetched quietly after the start (see warmScreens),
// so they open at once and without a connection.
const Plan = screen(() => import('./views/Plan.jsx'))
const ProgramEdit = screen(() => import('./views/ProgramEdit.jsx'))
const RoutineEdit = screen(() => import('./views/RoutineEdit.jsx'))
const Stretch = screen(() => import('./views/Stretch.jsx'))
const TestSession = screen(() => import('./views/TestSession.jsx'))
const ClockPicker = screen(() => import('./views/Clock.jsx'))
const ClockRun = screen(() => import('./views/ClockRun.jsx'))
const Stats = screen(() => import('./views/Stats.jsx'))
const History = screen(() => import('./views/History.jsx'))
const Settings = screen(() => import('./views/Settings.jsx'))
const SharedStaffSettings = screen(() => import('./views/SharedStaffSettings.jsx'))
const SecuritySettings = screen(() => import('./views/SecuritySettings.jsx'))
const WebhookSettings = screen(() => import('./views/WebhookSettings.jsx'))
const CalendarSettings = screen(() => import('./views/CalendarSettings.jsx'))
const AssistantSettings = screen(() => import('./views/AssistantSettings.jsx'))
const AssistantConnect = screen(() => import('./views/AssistantConnect.jsx'))
const LinkApprove = screen(() => import('./views/LinkApprove.jsx'))
const TrainingSettings = screen(() => import('./views/TrainingSettings.jsx'))
const StatsSettings = screen(() => import('./views/StatsSettings.jsx'))
const PersonalizationSettings = screen(() => import('./views/PersonalizationSettings.jsx'))
const RpVolumeCalibration = screen(() => import('./views/RpVolumeCalibration.jsx'))
const RpVolumeStats = screen(() => import('./views/RpVolumeStats.jsx'))
const Bunker = screen(() => import('./views/Bunker.jsx'))
const BunkerLaunch = screen(() => import('./views/BunkerLaunch.jsx'))
const BunkerAdminPage = screen(() => import('./views/BunkerAdminPage.jsx'))
const Badges = screen(() => import('./views/Badges.jsx'))
const Mi2J = screen(() => import('./views/Mi2J.jsx'))
const Seguimiento = screen(() => import('./views/Seguimiento.jsx'))
const HealthIntegrations = screen(() => import('./views/HealthIntegrations.jsx'))
const Records = screen(() => import('./views/Records.jsx'))
const Profile = screen(() => import('./views/Profile.jsx'))
const Social = screen(() => import('./views/Social.jsx'))
const ProgramEditor = screen(() => import('./views/trainer/studio/ProgramEditor.jsx'))
const LibraryQuality = screen(() => import('./views/trainer/studio/LibraryQuality.jsx'))
const StudioAdmin = screen(() => import('./views/trainer/studio/StudioAdmin.jsx'))
const PremiumCatalog = screen(() => import('./views/Premium.jsx'), 'PremiumCatalog')
const PremiumDetail = screen(() => import('./views/Premium.jsx'), 'PremiumDetail')
const PremiumActive = screen(() => import('./views/Premium.jsx'), 'PremiumActive')
const PremiumManage = screen(() => import('./views/PremiumManage.jsx'), 'PremiumManage')
const PremiumEditor = screen(() => import('./views/PremiumManage.jsx'), 'PremiumEditor')
const OppositionHub = screen(() => import('./views/Opposition.jsx'), 'OppositionHub')
const OppositionManage = screen(() => import('./views/OppositionManage.jsx'), 'OppositionManage')
const OppositionEditor = screen(() => import('./views/OppositionManage.jsx'), 'OppositionEditor')
const GuidedProgramCatalog = screen(() => import('./views/GuidedPrograms.jsx'), 'GuidedProgramCatalog')
const GuidedProgramDetail = screen(() => import('./views/GuidedPrograms.jsx'), 'GuidedProgramDetail')
const Friends = screen(() => import('./views/Friends.jsx'))
const Chat = screen(() => import('./views/Chat.jsx'))
const ChatThread = screen(() => import('./views/ChatThread.jsx'))
const Notifications = screen(() => import('./views/Notifications.jsx'))
const SocialPreferences = screen(() => import('./views/SocialPreferences.jsx'))
const SocialProfile = screen(() => import('./views/SocialProfile.jsx'))
const SocialShareDetail = screen(() => import('./views/SocialShareDetail.jsx'))
const SocialReports = screen(() => import('./views/SocialReports.jsx'))
const AdminNews = screen(() => import('./views/AdminNews.jsx'))
const AdminFeatures = screen(() => import('./views/AdminFeatures.jsx'))
const AdminAI = screen(() => import('./views/AdminAI.jsx'))
const AdminFollowUpTemplates = screen(() => import('./components/AdminFollowUpTemplates.jsx'))
const ConnectedApps = screen(() => import('./views/ConnectedApps.jsx'))
const Measurements = screen(() => import('./views/Measurements.jsx'))
const SkinfoldsScreen = screen(() => import('./views/Measurements.jsx'), 'SkinfoldsScreen')
const BodyMeasurementsScreen = screen(() => import('./views/Measurements.jsx'), 'BodyMeasurementsScreen')
const Health = screen(() => import('./views/Health.jsx'))
const Recovery = screen(() => import('./views/Recovery.jsx'))
const Rank = screen(() => import('./views/Rank.jsx'))
const Admin = screen(() => import('./views/Admin.jsx'))
const PhysicalProfileWizard = screen(() => import('./views/PhysicalProfileWizard.jsx'))
const ExperienceSetup = screen(() => import('./views/ExperienceSetup.jsx'))
const TrainingPriorities = screen(() => import('./views/TrainingPriorities.jsx'))
const Coach = screen(() => import('./views/Coach.jsx'))
const CoachIntake = screen(() => import('./views/CoachIntake.jsx'))
const CoachProposal = screen(() => import('./views/CoachProposal.jsx'))
const TrainerClients = screen(() => import('./views/trainer/TrainerClients.jsx'))
const NewRoutine = screen(() => import('./views/NewRoutine.jsx'))
const Center = screen(() => import('./views/Center.jsx'))
const CoachMember = screen(() => import('./components/coach/CoachMember.jsx'))
const QuickReview = screen(() => import('./components/coach/QuickReview.jsx'))
const TrainerClientPlan = screen(() => import('./views/trainer/TrainerClientPlan.jsx'))
const TrainerRoutineBuilder = screen(() => import('./views/trainer/TrainerRoutineBuilder.jsx'))
const TrainerProgramBuilder = screen(() => import('./views/trainer/TrainerProgramBuilder.jsx'))
const TrainerAIGenerate = screen(() => import('./views/trainer/TrainerAIGenerate.jsx'))
const NextRoutine = screen(() => import('./views/trainer/NextRoutine.jsx'))
const TrainerScanRoutine = screen(() => import('./views/trainer/TrainerScanRoutine.jsx'))
const Constructor = screen(() => import('./views/trainer/Constructor.jsx'))
const BlockLibrary = screen(() => import('./views/trainer/BlockLibrary.jsx'))
const BlockEditor = screen(() => import('./views/trainer/BlockLibrary.jsx'), 'BlockEditor')
const GuidedAdmin = screen(() => import('./views/trainer/GuidedAdmin.jsx'))
const GuidedEditor = screen(() => import('./views/trainer/GuidedAdmin.jsx'), 'GuidedEditor')
const Train2J = screen(() => import('./views/Train2J.jsx'))
const Train2JCollection = screen(() => import('./views/Train2J.jsx'), 'Train2JCollection')
const Train2JDetail = screen(() => import('./views/Train2J.jsx'), 'Train2JDetail')

const MEMBER_SCREENS = [Plan, ProgramEdit, RoutineEdit, Stretch, ClockPicker, ClockRun, Stats, History, Settings, SecuritySettings, TrainingSettings, StatsSettings, PersonalizationSettings, TestSession, Badges, Mi2J, Seguimiento, Records, Profile, Measurements, Health, Recovery, Rank, Coach, NewRoutine, Train2J, Social]

// Old addresses of a member's follow-up (saved links, notifications already sent): there is one screen now.
function ToMember() { return <Navigate to={'/center/member/' + encodeURIComponent(useParams().id)} replace /> }

bindUI(useUI)   // lets the shared controls open sheets without importing the store at module scope

// 'system' (the default for new profiles) follows the device's own setting; 'dark'/'light'
// are an explicit, sticky override once the user picks one in Settings.
const systemPrefersLight = () => window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches
const resolveTheme = theme => (theme === 'light' || theme === 'dark') ? theme : (systemPrefersLight() ? 'light' : 'dark')

// glassOpacity/glassBlur are friendly 0-100 dials (Settings' sliders).
// --glass-solid (0..1) is how much of each element's own normal, fully-opaque colour shows
// through — every glass rule in index.css is built as "a faint tinted sheen, blended toward
// that element's real flat colour by --glass-solid", so at 100 a panel is pixel-identical to
// the non-glass look (fully legible, never stuck translucent no matter how high the slider
// goes) and at 0 it's as see-through as the effect gets. --glass-sheen/--glass-edge are the
// highlight/border alphas, which fade out over the same range so a "opaque" glass panel
// doesn't keep a diagonal shine baked into what is now just a normal solid surface.
const glassBlurPx = v => Math.round(6 + (Math.max(0, Math.min(100, v)) / 100) * 28)

function applyPrefs(theme, accent, glass, glassOpacity, glassBlur, textScale) {
  const de = document.documentElement
  de.dataset.theme = resolveTheme(theme)
  de.dataset.accent = ACCENTS[accent] ? accent : 'lime'
  de.classList.toggle('glass-on', !!glass)
  const solid = Math.max(0, Math.min(100, glassOpacity)) / 100
  de.style.setProperty('--glass-solid', solid.toFixed(3))
  de.style.setProperty('--glass-sheen', (0.16 * (1 - solid)).toFixed(3))
  de.style.setProperty('--glass-edge', (0.05 + (1 - solid) * 0.15).toFixed(3))
  de.style.setProperty('--glass-blur', glassBlurPx(glassBlur) + 'px')
  // Every font-size in index.css is written as calc(Npx * var(--text-scale,1)) — this is the
  // one place that multiplier is set, from Settings → Appearance → Text size.
  de.style.setProperty('--text-scale', (Number(textScale) || 1).toFixed(3))
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) meta.content = de.dataset.theme === 'light' ? '#f0f3f4' : '#0b0f11'
}

function Shell() {
  // Opt-in gym arrival reminder (lib/gym-reminder.js). Off by default; checks only while visible.
  useEffect(() => {
    const look = () => {
      if (document.visibilityState !== 'visible') return
      const storage = (() => { try { return window.localStorage } catch { return null } })()
      checkGymReminder({
        storage, today: todayISO(), inWorkout: !!useStore.getState().S?.active,
        notify: () => useUI.getState().toast(t('You are at your gym. Ready to start?')),
      }).catch(() => {})
    }
    look()
    document.addEventListener('visibilitychange', look)
    return () => document.removeEventListener('visibilitychange', look)
  }, [])
  useEffect(() => {
    const check = () => {
      const state = useStore.getState()
      if (!state.ready && state.user?.authLevel === 'pin') return
      autoFinishInactiveWorkout().catch(() => {})
    }
    const reconnect = () => {
      const state = useStore.getState()
      if (!state.ready && state.user?.authLevel === 'pin') return
      const active = state.S.active
      if (active?.lastActivityAt) api('/api/active/activity', { method: 'POST', body: JSON.stringify({ id: active.id, at: active.lastActivityAt }) }).catch(() => {})
      check()
    }
    check()
    const timer = setInterval(check, 30000)
    window.addEventListener('online', reconnect)
    document.addEventListener('visibilitychange', check)
    return () => { clearInterval(timer); window.removeEventListener('online', reconnect); document.removeEventListener('visibilitychange', check) }
  }, [])
  const syncStatus = useStore(s => s.syncStatus)
  const navigate = useNavigate()
  const loc = useLocation()
  const { S, user, ready } = useStore()
  const isGuest = useStore(s => s.isGuest())
  const langV = useLang()   // re-renders the whole shell when the language (pack) changes
  useEffect(() => { setNav(navigate) }, [navigate])
  useEffect(() => {
    applyPrefs(S.theme, S.accent, LIQUID_GLASS.on, LIQUID_GLASS.opacity, LIQUID_GLASS.blur, S.textScale)
    if (S.theme !== 'system' || !window.matchMedia) return
    // live-follow the OS toggle (e.g. sunset auto dark mode) while on 'system', no reload needed
    const mq = window.matchMedia('(prefers-color-scheme: light)')
    const onChange = () => applyPrefs(S.theme, S.accent, LIQUID_GLASS.on, LIQUID_GLASS.opacity, LIQUID_GLASS.blur, S.textScale)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [S.theme, S.accent, S.textScale])
  useEffect(() => { setLang(S.lang || 'es') }, [S.lang])
  // The exercise steps, once the first screen is up: kept for using the app without a connection.
  useEffect(() => { const id = setTimeout(() => loadSteps(getLang()), 6000); return () => clearTimeout(id) }, [langV])
  // Health energy reconciliation for workouts finished earlier (no-op without a native shell or consent).
  useEffect(() => {
    if (!ready || !user?.id) return
    const id = setTimeout(() => { import('./lib/energy-reconcile.js').then(m => m.runEnergyReconcile({ getState: useStore.getState, update: useStore.getState().update })).catch(() => {}) }, 5000)
    return () => clearTimeout(id)
  }, [user?.id, ready])
  useEffect(() => { document.documentElement.lang = getLang() }, [langV, S.lang])
  // every tab/route change starts at the top of the page
  useEffect(() => { window.scrollTo(0, 0) }, [loc.pathname])
  // bound to the workout, not to the route — checking Stats mid-session keeps the screen on
  useWakeLock(!!S.active && S.keepAwake !== false)

  const authed = user || isGuest
  // Never paint a locally cached PIN identity or its data before the server has revalidated
  // the derived session (refresh, revoked device, role removal or idle expiry).
  if (!ready && user?.authLevel === 'pin') return (
    <div id="app" role="status" style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', color: 'var(--label-3)' }}>
      {t('Loading…')}
    </div>
  )
  // Every hook runs before the trainer panel's early return below: an in-app navigation from
  // /home to /trainer must render the same hooks, or React throws and the shell goes blank.
  // Profile wizard once, right after registering, instead of Login.jsx's old single-sheet form.
  // A profile that already has data (existing accounts from before this existed, or one restored
  // from a backup) is never gated on it, even if `onboarded` itself was never set.
  const hasPhysicalData = S.height || S.birthDate || S.workouts.length > 0
  const needsOnboarding = !!user && !S.onboarded && !hasPhysicalData
  // Right after the physical-profile wizard a brand-new profile sees the short visual setup of what it wants from 2J.
  const needsUxSetup = !!user && !needsOnboarding && S.uxSetup === true
  // Mi 2J: what the last workout earned but this device never got to show (the app was closed
  // on the summary) — shown once, from local data, whether or not there's a connection.
  useEffect(() => {
    if (!ready || !authed || needsOnboarding || S.active || loc.pathname.startsWith('/trainer')) return
    const tm = setTimeout(showPendingCelebration, 700)
    return () => clearTimeout(tm)
  }, [ready, authed, needsOnboarding, loc.pathname])
  // The trainer panel is a separate desktop-oriented surface — its own routes, none of the
  // mobile chrome (TabBar/RestTimer/ChatWatcher/FriendsWatcher mean nothing on a screen a
  // trainer is using to build a client's routine), reusing the same session/API and the shared
  // Modals/Toast so sheets like the exercise picker still work.
  if (loc.pathname.startsWith('/trainer')) {
    return (
      <>
        <SharedStaffSessionGuard /><StaffStepUpHost />
        <div id="trainer-app" key={loc.pathname}>
          <ErrorBoundary>
            {!authed ? <Login /> : !user?.trainer ? <Navigate to="/home" replace /> : (
              <Suspense fallback={<div className="narrow" role="status" style={{ paddingTop: 24 }}>{t('Loading…')}</div>}><Routes>
                <Route path="/trainer" element={<TrainerClients />} />
                <Route path="/trainer/seguimiento" element={<Navigate to="/center?tab=follow" replace />} />
                <Route path="/trainer/seguimiento/:id" element={<ToMember />} />
                <Route path="/trainer/blocks" element={<BlockLibrary />} />
                <Route path="/trainer/blocks/edit/:blockId" element={<BlockEditor />} />
                <Route path="/trainer/guided" element={user?.admin ? <StudioAdmin /> : <GuidedAdmin />} />
                <Route path="/trainer/guided/edit/:id" element={<GuidedEditor />} />
                <Route path="/trainer/guided/program/:id" element={user?.admin ? <ProgramEditor /> : <Navigate to="/trainer/guided" replace />} />
                <Route path="/trainer/library-quality" element={user?.admin ? <LibraryQuality /> : <Navigate to="/trainer" replace />} />
                <Route path="/trainer/:memberId/build/:kind/:id" element={<Constructor />} />
                <Route path="/trainer/:memberId" element={<TrainerClientPlan />} />
                <Route path="/trainer/:memberId/review" element={<QuickReview />} />
                <Route path="/trainer/:memberId/next" element={<NextRoutine />} />
                <Route path="/trainer/:memberId/ai" element={<TrainerAIGenerate />} />
                <Route path="/trainer/:memberId/scan" element={<TrainerScanRoutine />} />
                <Route path="/trainer/:memberId/r/:routineId" element={<TrainerRoutineBuilder />} />
                <Route path="/trainer/:memberId/p/:programId" element={<TrainerProgramBuilder />} />
                <Route path="*" element={<Navigate to="/trainer" replace />} />
              </Routes></Suspense>
            )}
          </ErrorBoundary>
        </div>
        <Modals />
        <Toast />
      </>
    )
  }

  // The Bunker kiosk runs on a shared, gym-owned screen — nobody "logs into" that device
  // itself, members check in with their own PIN once the page is already up, so this is the
  // one route in the whole app that skips the authed gate entirely (no Login, no TabBar, no
  // guest bypass to think about). It owns its own full-bleed layout. The shared swap selector
  // uses Modals/Toast; training panels themselves remain independent.
  if (loc.pathname === '/bunker') return <><SharedStaffSessionGuard /><StaffStepUpHost /><ErrorBoundary><Suspense fallback={null}><Bunker /></Suspense></ErrorBoundary><Modals /><Toast /></>
  if (loc.pathname === '/bunker/launch') return <ErrorBoundary><Suspense fallback={null}><BunkerLaunch /></Suspense></ErrorBoundary>

  // A genuinely brand-new profile only — one with no real data at all yet — sees the Physical
  if (!ready && !authed) return (
    <div id="app">
      <div style={{ paddingTop: '44vh', display: 'flex', justifyContent: 'center', fontSize: 34, color: 'var(--label-3)' }}>
        <Icon name="dumbbell" />
      </div>
    </div>
  )

  return (
    <>
      <SharedStaffSessionGuard /><StaffStepUpHost />
      {/* keyed on the route: a view that throws is contained, and switching tabs
          re-mounts the boundary, so the tab bar is always a way out */}
      {/* outside the route-keyed #app so its offline → synced state survives navigation */}
      {authed && <SyncIndicator />}
      {user && <PlatformBridgeBar />}
      <div id="app" className="vfade" key={loc.pathname}>
        <ErrorBoundary>
          {!authed ? <Login /> : needsOnboarding ? <Suspense fallback={null}><PhysicalProfileWizard /></Suspense> : needsUxSetup ? <Suspense fallback={null}><ExperienceSetup mode="onboarding" /></Suspense> : (
            <Suspense fallback={<div className="narrow" role="status" style={{ paddingTop: 24 }}>{t('Loading…')}</div>}><Routes>
              <Route path="/home" element={<Home />} />
              <Route path="/plan" element={<Plan />} />
              <Route path="/new-routine" element={<NewRoutine />} />
              <Route path="/plan/p/:id" element={<ProgramEdit />} />
              <Route path="/plan/r/:id" element={<RoutineEdit />} />
              <Route path="/workout" element={<Workout />} />
              <Route path="/train2j" element={<Feat k="train2j"><Train2J /></Feat>} />
              <Route path="/train2j/programs" element={<Feat k="train2j"><GuidedProgramCatalog /></Feat>} />
              <Route path="/train2j/program/:id" element={<Feat k="train2j"><GuidedProgramDetail /></Feat>} />
              <Route path="/train2j/c/:id" element={<Feat k="train2j"><Train2JCollection /></Feat>} />
              <Route path="/train2j/r/:id" element={<Feat k="train2j"><Train2JDetail /></Feat>} />
              {/* Premium programs: the catalogue and a sheet follow the admin's switch (and say so themselves); the running program's page never depends on it. */}
              <Route path="/premium" element={<PremiumCatalog />} />
              <Route path="/premium/p/:slug" element={<PremiumDetail />} />
              <Route path="/premium/active" element={<PremiumActive />} />
              <Route path="/premium/manage" element={user?.admin || user?.trainer ? <PremiumManage /> : <Navigate to="/premium" replace />} />
              <Route path="/premium/manage/edit/:id" element={user?.admin || user?.trainer ? <PremiumEditor /> : <Navigate to="/premium" replace />} />
              {/* Entrena tus Oposiciones: a special Premium family (its catalogue entry is hidden until an administrator publishes it); administration is admin-only. */}
              <Route path="/oposiciones" element={<OppositionHub />} />
              <Route path="/oposiciones/manage" element={user?.admin ? <OppositionManage /> : <Navigate to="/oposiciones" replace />} />
              <Route path="/oposiciones/manage/edit/:id" element={user?.admin ? <OppositionEditor /> : <Navigate to="/oposiciones" replace />} />
              <Route path="/stretch" element={<Stretch />} />
              <Route path="/tests" element={<TestSession />} />
              <Route path="/clock" element={<ClockPicker />} />
              <Route path="/clock/:mode" element={<ClockRun />} />
              <Route path="/stats" element={<Stats />} />
              <Route path="/history" element={<History />} />
              <Route path="/social" element={<Feat k="social"><Social /></Feat>} />
              <Route path="/notifications" element={<Notifications />} />
              <Route path="/social/preferences" element={<Feat k="social"><SocialPreferences /></Feat>} />
              <Route path="/social/profile/:id" element={<Feat k="social"><SocialProfile /></Feat>} />
              <Route path="/social/share/:id" element={<Feat k="social"><SocialShareDetail /></Feat>} />
              <Route path="/settings" element={<Settings />} />
              <Route path="/settings/shared-staff" element={<SharedStaffSettings />} />
              <Route path="/settings/security" element={<SecuritySettings />} />
              <Route path="/settings/webhooks" element={<WebhookSettings />} />
              <Route path="/settings/calendar" element={<CalendarSettings />} />
              <Route path="/settings/assistants" element={<AssistantSettings />} />
              <Route path="/connect/:id" element={<AssistantConnect />} />
              <Route path="/link/:id" element={<LinkApprove />} />
              <Route path="/settings/training" element={<TrainingSettings />} />
              <Route path="/settings/stats" element={<StatsSettings />} />
              <Route path="/settings/personalisation" element={<PersonalizationSettings />} />
              <Route path="/settings/experience" element={<ExperienceSetup />} />
              <Route path="/settings/rp-volume" element={<Feat k="volume"><RpVolumeCalibration /></Feat>} />
              <Route path="/stats/rp-volume" element={<Feat k="volume"><RpVolumeStats /></Feat>} />
              <Route path="/profile" element={<Profile />} />
              <Route path="/profile/priorities" element={<TrainingPriorities />} />
              <Route path="/friends" element={<Feat k="friends"><Friends /></Feat>} />
              <Route path="/chat" element={<Feat k="chat"><Chat /></Feat>} />
              <Route path="/chat/:id" element={<Feat k="chat"><ChatThread /></Feat>} />
              <Route path="/connected-apps" element={<ConnectedApps />} />
              <Route path="/measurements" element={<Feat k="bioimpedance"><Measurements /></Feat>} />
              <Route path="/measurements/folds" element={<Feat k="bioimpedance"><SkinfoldsScreen /></Feat>} />
              <Route path="/measurements/body" element={<Feat k="bioimpedance"><BodyMeasurementsScreen /></Feat>} />
              <Route path="/health" element={<Feat k="health"><Health /></Feat>} />
              <Route path="/health/integrations" element={<HealthIntegrations />} />
              <Route path="/recovery" element={<Feat k="recovery"><Recovery /></Feat>} />
              <Route path="/rank" element={<Rank />} />
              <Route path="/badges" element={<Badges />} />
              <Route path="/mi2j" element={<Mi2J />} />
              <Route path="/seguimiento" element={<Seguimiento />} />
              <Route path="/records" element={<Records />} />
              {/* The Coach screens gate themselves on the instance config; the routes exist
                  unconditionally so a deep link from a notification lands somewhere sane
                  rather than on the catch-all. */}
              <Route path="/coach" element={<Coach />} />
              <Route path="/coach/intake" element={<CoachIntake />} />
              <Route path="/coach/proposal" element={<CoachProposal />} />
              <Route path="/center" element={user?.admin || user?.trainer ? <Center /> : <Navigate to="/home" replace />} />
              <Route path="/center/member/:id" element={user?.admin || user?.trainer ? <CoachMember back="/center?tab=follow" /> : <Navigate to="/home" replace />} />
              <Route path="/admin" element={user?.admin ? <Admin /> : <Navigate to={user?.trainer ? '/trainer' : '/home'} replace />} />
              <Route path="/admin/members" element={<Navigate to="/center?tab=members" replace />} />
              <Route path="/admin/attention" element={<Navigate to="/center?tab=follow" replace />} />
              <Route path="/admin/attention/:id" element={<ToMember />} />
              <Route path="/admin/ai" element={user?.admin ? <AdminAI /> : <Navigate to="/home" replace />} />
              <Route path="/admin/followup/templates" element={user?.admin ? <AdminFollowUpTemplates /> : <Navigate to="/home" replace />} />
              <Route path="/admin/features" element={user?.admin ? <AdminFeatures /> : <Navigate to="/home" replace />} />
              <Route path="/admin/news" element={user?.admin ? <AdminNews /> : <Navigate to="/home" replace />} />
              <Route path="/admin/social-reports" element={user?.admin ? <SocialReports /> : <Navigate to="/home" replace />} />
              <Route path="/admin/bunker" element={(user?.admin || user?.trainer) ? <BunkerAdminPage /> : <Navigate to="/home" replace />} />
              <Route path="*" element={<Navigate to="/home" replace />} />
            </Routes></Suspense>
          )}
        </ErrorBoundary>
      </div>
      {/* Hidden during the Physical Profile wizard — a tab bar would just be a way to skip past
          it without using its own "Skip for now" (which, unlike navigating away, marks
          onboarded so the wizard doesn't reappear). */}
      <HealthOnboardingGate ready={ready} authed={!!user} blocked={needsOnboarding || needsUxSetup || !!S.active} />
      {!needsOnboarding && !needsUxSetup && <TabBar />}
      {authed && syncStatus === 'conflict' && <SyncConflictDialog />}
      <RestTimer />
      <ChatWatcher />
      <FriendsWatcher />
      <NotificationWatcher />
      <Modals />
      <Toast />
    </>
  )
}

// A route that exists only while its feature is on for this member (admin allows it AND the member did not turn it off).
function Feat({ k, children }) {
  const S = useStore(s => s.S)
  useStore(s => s.features)
  return uxOn(S, k) ? children : <Navigate to="/home" replace />
}

export default function App() {
  const boot = useStore(s => s.boot)
  useEffect(() => { boot() }, [boot])
  useEffect(() => warmScreens(MEMBER_SCREENS), [])
  return <HashRouter><UpdateBanner /><PwaInstallPromptHost /><Shell /></HashRouter>
}
