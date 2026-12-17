import { stampWorkoutActivity } from '../lib/workout-activity.js'
import { CompactSyncClient, compactStorage } from '../lib/sync-storage.js'
import { enqueueSafely, freeStorage, isStorageFull, resolveConflictSafely } from '../lib/sync-recovery.js'
import { retryStateActions } from '../lib/state-action.js'
import { create } from 'zustand'
import { forgetAccount } from '../lib/device-data.js'
import { api, passkeyDeleteAccount, platformDeleteAccount } from '../lib/api.js'
import { localTZ } from '../lib/format.js'
import { t } from '../lib/i18n.js'
import { registerCustom, setHiddenExercises, setUnavailableEquipment } from '../lib/exercises.js'
import { DEMO, DEMO_SEEDED } from '../lib/demo.js'
import { MOBILE, nativeLoad, nativeSave, syncReminder, syncBioimpedanceReminder } from '../lib/mobile.js'
import { daysSinceBioimpedance } from '../lib/measurements.js'
import { setCachedOfficialGymEquipment, setCachedOfficialGymInventory } from '../lib/gym-profiles.js'
import { applyConfigOverlay, restoreCachedOverlay } from '../lib/library/overlay-sync.js'
import { useGuided } from '../lib/guided-api.js'
import { setAdminFeatures } from '../lib/features.js'
import { isolateSharedUser } from '../lib/shared-staff-state.js'

const KEY = 'gym_state_v1'
// What the centre has, as the server says it (/api/config, or the answer to the admin's save): the list of categories and, when filled in, the detail.
const cacheCentre = (equipment, inventory) => { if (Array.isArray(equipment)) { setCachedOfficialGymEquipment(equipment); setCachedOfficialGymInventory(inventory ?? null) } }
// A discard/finish that couldn't reach POST /api/active/clear (offline, a dropped request)
// retries once at the next boot — same "don't lose the intent, just the timing" idea as
// gym_dirty below, its own small key so the two never fight over one flag's meaning.
const PENDING_CLEAR_KEY = 'gym_pending_active_clear'
// Same idea as PENDING_CLEAR_KEY, for POST /api/workouts/delete (v1.3.1, A1 fix) — a JSON array
// of workout ids since more than one delete can plausibly queue up while offline, retried once
// at the next boot.
const PENDING_WORKOUT_DELETE_KEY = 'gym_pending_workout_delete'
export const DEF = {
  unit: 'kg', restSec: 90, sound: true, keepAwake: true, warmupEnabled: true, lang: 'es',
  // Settings → Training — see lib/equipment.js for the stepping rules these two drive.
  // showPreviousResults: whether a set starts pre-filled with last time's/tracked weight, or
  // clean (routine target only). use2JRoomEquipment: the weight +/- steps to the gym's real
  // dumbbell rack / machine pins / barbell plates instead of customIncrements below.
  showPreviousResults: true, use2JRoomEquipment: true,
  customIncrements: { barbell: 5, dumbbell: 2, machineOther: 5 },
  // Settings → During a workout — independent on/off switches for three optional tools, each
  // defaulting on so nothing already-shipped goes missing for an existing profile. See
  // Workout.jsx's showPlates/showOverload and lib/training-zones.js's consumers for what each
  // one gates.
  enablePlateCalculator: true, enableTrainingZones: true, enableProgressiveOverloadCoach: true,
  // Which kg plates the calculator (sheets.jsx's PlatesSheet) assumes are on the rack — `null`
  // means "the default set" (components/BarbellPlates.jsx's DEFAULT_AVAILABLE_KG) rather than
  // baking that list in here twice, so it stays in sync if that default ever changes.
  availablePlates: null,
  // Weekly Volume Zones (lib/rp-volume.js) — off by default, unlike the three toggles above:
  // it's a hypertrophy-training tool (MV/MEV/MAV/MRV weekly set-count bands), not something
  // every member wants turned on. `trainingLevel` picks which default landmark table applies;
  // `rpVolumeOverrides` is a future per-muscle calibration screen's home (v1 never writes it —
  // Settings' level picker is the only UI that exists so far), keyed the same as the defaults
  // table so a v2 needs no migration, just a screen that writes here.
  enableRpVolumeZones: false, trainingLevel: 'intermediate', rpVolumeOverrides: {},
  // Settings → Statistics — how much a secondary/stabilising muscle counts toward volume, sets
  // and the muscle map, everywhere lib/muscles.js's loadOf family is used (see muscleOptsOf).
  countSecondaryMuscles: true, secondaryMuscleFactor: 0.5,
  // Settings → General → "Default tab" — which of Library's three tabs (Plan.jsx) opens first
  // when you land there. 'programs' rather than 'routines' (the screen's own long-standing
  // hardcoded default) because that's the default this setting was specified with; anyone who
  // preferred the old behavior just picks Routines here once.
  defaultLibraryTab: 'programs',
  // 'system' follows the device's own light/dark setting until the user picks one explicitly
  // in Settings — see App.jsx's applyPrefs().
  theme: 'system', accent: 'lime', body: null, targetW: null,
  // Liquid-glass chrome (App.jsx's applyPrefs toggles the .glass-on class + these two CSS
  // vars) — off by default since it's a heavier visual style, not everyone's taste, and
  // backdrop-filter isn't free on an older phone. glassOpacity/glassBlur are 0-100 dials;
  // applyPrefs maps them into an actual alpha/px range, see its own comment for the mapping.
  glass: false, glassOpacity: 35, glassBlur: 45,
  // Settings → Appearance → Text size — a multiplier applied to every font-size in the app
  // (App.jsx's applyPrefs sets --text-scale from this). 1 is the size the app was designed at;
  // the four steps Settings offers are 0.9/1/1.15/1.3.
  textScale: 1,
  // Basic profile, collected (optionally) at registration and editable later in Settings.
  // birthDate is the ISO date, not a stored age — age is derived from it wherever it is needed.
  birthDate: null, height: null,
  // Has this profile been through the post-registration "Physical Profile" wizard (App.jsx's
  // Shell)? A profile that already has real data (from before the wizard existed, or restored
  // from a backup) is treated as onboarded too — see hasPhysicalData in App.jsx — so this only
  // ever gates a genuinely brand-new profile.
  onboarded: false,
  // Adaptive UX (lib/features.js): the member's own choices of what to show. null = never personalised, so everything
  // the admin allows stays on (today's behaviour). { v, at, uses: { effort, volume, suggestions, coach, recovery,
  // bodyweight, bioimpedance, health, train2j, social, helps } }. uxSetup: true for a brand-new profile that still has to see
  // the short visual setup; uxInviteDismissed: an existing profile closed the "Personalise your experience" nudge.
  ux: null, uxSetup: false, uxInviteDismissed: false,
  // Programs are a named folder of routine ids (e.g. a whole "Project Kakarrot" split), never a
  // copy of the routine data itself. A routine not listed in any program's `routineIds` is just
  // shown loose. A program can also carry its own weekday->routineId map (`week`, same shape as
  // the classic flat one below) — see lib/history.js's activeWeek().
  // activeProgramId: which program (if any) currently drives the week — null means "use the
  // classic flat week below," which is also what the quick-plan generator and AI Coach still
  // write directly, unchanged.
  activeProgramId: null,
  // Body measurements & composition — keyed by lib/measurements.js's MEASUREMENTS[].key, each
  // an array of {d, v, t} exactly like bodyweight's own shape, just generalised to more than
  // one series. Absent keys are just "never logged", not zero.
  measurements: {},
  // Which unit the body-fat and muscle-mass entry forms show/accept — 'canonical' (the unit
  // lib/measurements.js's MEASUREMENTS actually stores: % for fat, kg for muscle, unchanged
  // since before this toggle existed) or 'alt' (kg for fat, % for muscle). Whichever is picked,
  // the OTHER unit still shows as a live "≈" suggestion (lib/measurements.js's altValueOf) —
  // this only decides which one you're actually typing into and which is read back out of
  // S.measurements. See lib/measurements.js's UNIT_TOGGLE_METRIC for which keys each governs.
  measurementUnitMode: { fat: 'canonical', muscle: 'canonical' },
  // Home's "time to scan again" nudge (lib/measurements.js's daysSinceBioimpedance, derived
  // from S.measurements — no separate lastBioimpedanceDate field to keep in sync). On by
  // default, like the app's other passive nudges; the frequency itself is a member choice
  // between the two cadences a gym-run scan typically follows.
  enableBioimpedanceReminder: true, bioimpedanceReminderDays: 15,
  // Same {d, v, t} shape again — steps/sleep(minutes)/restingHR only ever arrive via an Apple
  // Health import (lib/import-csv.js's parseAppleHealth/mergeImport), never logged by hand.
  steps: [], sleep: [], restingHR: [],
  bodyweight: [], routines: [], programs: [], week: {}, dayPlan: {}, dayNotes: {},
  exWeights: {}, workouts: [], active: null, customEx: [], gifSize: 'full',
  // A personal target weight for a given exercise — private like targetW (the bodyweight
  // goal) unless explicitly published to Social's "Desafíos y Metas" tab. Keyed by exercise id.
  exGoals: {},
  // Exercise ids the member asked not to be offered again (RoutineEdit's "..." menu — Replace/
  // Remove "and don't recommend"). Per-profile, unlike the gym-wide admin blacklist in
  // lib/exercises.js — see allExercises() for where this is actually enforced.
  excludedEx: [],
  // Exercise Library V2: the member's favourite exercises (ids), saved exactly like excludedEx.
  favEx: [],
  // Favourite official 2J routines (ids) — synced state, saved like favEx; migrated once from the old per-device list (lib/routine-favorites.js).
  favRoutines: [],
  // Gym Profiles V1: small preference, persisted by update()/the existing Sync V2 path.
  gymProfiles: null,
  // Standalone tests logged outside a workout (Actions → "Start a test session"): 1RM attempts,
  // VAM 6' runs, ergometer time trials. One flat array covers all three types — see lib/onerm.js
  // for the shape and the helpers that read a 1RM back out per exercise (also what a routine's
  // 'pct1rm' progression policy reads from).
  tests: [],
  // effort: which per-set effort scale is logged — 'none' | 'rir' | 'rpe'. null, not 'none', so
  // that a profile which never chose (loaded state is overlaid on DEF, on every path: local,
  // server pull, backup import) still falls back to the `showRir` boolean this replaced and
  // keeps the column it had. See effortOf.
  reminder: { on: false, time: '08:00', tz: null }, effort: null,
  // AI Coach (issue: AI enablement). null until the profile opts in — a null namespace is the
  // same app it was before the feature existed, which is what Epic F asks for. Shape and
  // bounds live in lib/coach.js.
  coach: null,
  // Badges/achievements (lib/badges.js's evaluateBadges) — keyed by badge id, each
  // { badgeId, unlockedAt: ISO string | null, progress: 0..1 }. An id absent from this map
  // just means "never evaluated as close yet", same as 0 progress — see BADGES in
  // lib/badges-data.js for the catalogue this is checked against.
  badges: {},
  // One-way flags for badge conditions that can't be re-derived from the rest of S (see
  // lib/badges.js's MILESTONE_CHECKS) — e.g. friends live server-side, so the moment a friend
  // request is accepted (views/Friends.jsx) is the only chance to record it here.
  badgeFlags: {},
}
const clone = o => JSON.parse(JSON.stringify(o))

function loadState() {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return Object.assign(clone(DEF), JSON.parse(raw))
  } catch (e) { /* ignore */ }
  return clone(DEF)
}

const withoutSession = st => JSON.stringify({ ...st, active: null, _ts: 0 })
export const sessionOnlyChange = (before, after) => withoutSession(before) === withoutSession(after)

const hasData = st => !!((st.workouts || []).length || (st.routines || []).length || (st.bodyweight || []).length)

// Offline start: the last library corrections this device received.
try { restoreCachedOverlay() } catch { /* a bad copy is ignored */ }

export const useStore = create((set, get) => {
  let pushTm = null
  let saveTm = null
  let syncClient = null
  const syncForUser = () => {
    const user = get().user
    if (!user || MOBILE || DEMO) return null
    if (!syncClient || syncClient.uid !== user.id) {
      const owner = user.id
      syncClient = new CompactSyncClient({ uid: owner, api, storage: compactStorage(localStorage), initial: get().S,
        legacyDirty: localStorage.getItem('gym_dirty') === '1' || !!localStorage.getItem(PENDING_WORKOUT_DELETE_KEY),
        onChange: (state, syncStatus, syncConflict) => {
          if (get().user?.id !== owner) return
          set({ syncStatus, syncConflict })
          if (!state) return
          const next = Object.assign(clone(DEF), state)
          const active = get().S.active
          // The live session is this device's own (the server never takes it from a save), so a
          // journal draft or server copy of the SAME session is at best an older snapshot of it.
          if (active && (!next.active || next.active.id === active.id) && !(next.workouts || []).some(w => w.id === active.id)) next.active = active
          persist(next, false)
        } })
      syncClient.uid = owner
    }
    return syncClient
  }

  // Mobile build: mirror the state into a file in the app's data directory (survives WebView
  // storage eviction) and keep the native reminder schedule in step with the weekly plan.
  const nativePersist = () => {
    clearTimeout(saveTm)
    saveTm = setTimeout(() => {
      saveTm = null; nativeSave(get().S); syncReminder(get().S)
      syncBioimpedanceReminder(get().S, daysSinceBioimpedance(get().S))
    }, 800)
  }

  // `journaled`: the change is already stored in the sync journal, so not being able to refresh this second copy must not undo it on screen.
  const writeState = (S, journaled) => {
    const raw = JSON.stringify(S)
    try { localStorage.setItem(KEY, raw); return } catch (e) { if (!isStorageFull(e)) throw e }
    freeStorage(localStorage, get().user?.id)
    try { localStorage.setItem(KEY, raw) } catch (e) { if (!journaled || !isStorageFull(e)) throw e }
  }
  const warnStorageFull = () => import('./useUI.js').then(m => m.useUI.getState().toast(
    t('No space left on this device to save that change. Connect to the internet so your pending changes upload, then try again.'))).catch(() => {})

  const persist = (S, push = true, journaled = false) => {
    S._ts = Date.now()
    registerCustom(S.customEx)
    writeState(S, journaled)
    set({ S })
    if (MOBILE) nativePersist()
    if (push && get().user) {
      clearTimeout(pushTm)
      pushTm = setTimeout(() => get().pushState(), 1500)
    }
  }

  // A setting changed right before switching away/closing the tab must not get lost mid-debounce
  // (e.g. setting the reminder time then immediately backgrounding to test it). On mobile the
  // same applies to the file mirror — backgrounding is often the last thing before the OS
  // kills the app.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'hidden') { get().pullState(); return }
    if (MOBILE && saveTm) {
      clearTimeout(saveTm)
      saveTm = null
      nativeSave(get().S)
    }
    if (pushTm) {
      clearTimeout(pushTm)
      pushTm = null
      get().pushState()
    }
  })

  if (typeof window !== 'undefined') {
    window.addEventListener('online', async () => { await get().refreshGymProfileConfig(); await get().pullState(); retryPendingClear() })
    window.addEventListener('focus', async () => { await get().refreshGymProfileConfig(); await get().pullState() })
  }

  // A discard/finish whose POST /api/active/clear never reached the server (offline, a dropped
  // request) gets another try at boot and whenever the connection comes back. '__any__' means
  // the id wasn't recorded (an older client build); clearing unconditionally is still correct
  // since the whole point of the flag is "the user already asked for this," never a guess.
  const retryPendingClear = () => {
    const pendingClear = localStorage.getItem(PENDING_CLEAR_KEY)
    if (pendingClear && get().user) get().clearActiveOnServer(pendingClear === '__any__' ? null : pendingClear)
  }

  // Everything a sign-out leaves behind on this device, whichever way it was triggered.
  // `forget` also removes the account's own copy (lib/device-data.js): its journal normally stays, so pending changes survive and the next sign-in is instant.
  const clearLocalSession = ({ forget = false } = {}) => {
    const uid = get().user?.id
    get().setUser(null)
    localStorage.removeItem('gym_guest')
    localStorage.removeItem('gym_dirty')
    localStorage.removeItem(KEY)
    persist(clone(DEF), false)
    if (forget) { syncClient = null; forgetAccount(localStorage, uid) }
  }

  return {
    S: (() => { const s = loadState(); registerCustom(s.customEx); return s })(),
    user: (() => { try { return JSON.parse(localStorage.getItem('gym_user')) || null } catch { return null } })(),
    ready: false,
    syncStatus: 'idle',
    syncConflict: null,
    // Instance capabilities from GET /api/config. `config.coach` is present only when the
    // owner has both enabled the Coach and connected a provider — every Coach entry point in
    // the app hangs off it, so an unconfigured instance renders exactly what it always did.
    config: null,
    // Admin switches (GET /api/features, signed-in only). Absent / offline = everything on; the last copy is cached.
    features: (() => { try { const f = JSON.parse(localStorage.getItem('gym_features_v1')); setAdminFeatures(f); return f || null } catch { return null } })(),
    gymProfileRevision: 0,

    // Mutate a draft of S via producer fn, then persist + schedule sync.
    update(mut, push = true) {
      const S = clone(get().S)
      mut(S)
      const beforeActive = get().S.active
      S.active = stampWorkoutActivity(beforeActive, S.active)
      // api/lib/sync.js never takes `active` from a save, and gym_state_v1 already holds it
      // durably: journaling a change confined to the live session would only queue one
      // full-state snapshot per logged set, which offline can fill localStorage mid-workout.
      if (push && sessionOnlyChange(get().S, S)) push = false
      const journaled = push && !!get().user && !MOBILE && !DEMO
      if (journaled) {
        const deletes = {}
        for (const kind of ['workouts', 'routines', 'programs']) {
          const ids = new Set((S[kind] || []).map(x => x.id))
          deletes[kind] = (get().S[kind] || []).filter(x => !ids.has(x.id)).map(x => x.id)
        }
        try { enqueueSafely(syncForUser(), localStorage, 'save', S, { deletes }) }
        catch (e) { if (e?.code === 'STORAGE_FULL') warnStorageFull(); throw e }
      }
      persist(S, push, journaled)
      if (get().user && S.active?.lastActivityAt !== beforeActive?.lastActivityAt && S.active?.lastActivityAt) {
        // Metadata only, scoped to this user's already handed-off session. Replays carry
        // the ORIGINAL action time and cannot turn polling/reconnect into fresh activity.
        api('/api/active/activity', { method: 'POST', body: JSON.stringify({ id: S.active.id, at: S.active.lastActivityAt }) }).catch(() => {})
      }
    },
    replaceState(S, push = false) { persist(clone(S), push) },

    isGuest: () => localStorage.getItem('gym_guest') === '1',
    // Admin "App features": which modules exist for this gym. Safe by default — a failure keeps the last copy.
    async loadFeatures() {
      try {
        const { features } = await api('/api/features')
        setAdminFeatures(features)
        try { localStorage.setItem('gym_features_v1', JSON.stringify(features)) } catch { /* private mode */ }
        set({ features })
        return true
      } catch { return false }
    },
    async refreshGymProfileConfig() {
      try {
        const config = await api('/api/config')
        cacheCentre(config.gymProfile?.availableEquipment, config.gymInventory)
        setHiddenExercises(config.hiddenExercises); setUnavailableEquipment(config.unavailableEquipment)
        applyConfigOverlay(config); useGuided.getState().notifyRev(config.guidedRev)
        set({ config, gymProfileRevision: get().gymProfileRevision + 1 })
        return true
      } catch { return false }
    },
    async saveOfficialGymEquipment(availableEquipment, inventory = null) {
      const result = await api('/api/admin/gym-profile/official', { method: 'POST', body: JSON.stringify({ availableEquipment, inventory }) })
      cacheCentre(result.availableEquipment, result.inventory)
      set({ gymProfileRevision: get().gymProfileRevision + 1 })
      return result.availableEquipment
    },
    setGuest(v) { if (v) localStorage.setItem('gym_guest', '1'); else localStorage.removeItem('gym_guest'); set({}) },

    setUser(u, { preserveActive = false } = {}) {
      const currentUser = get().user
      const nextState = isolateSharedUser(localStorage, { currentUser, nextUser: u, state: get().S, defaultState: clone(DEF), preserveActive })
      if (nextState !== get().S) {
        clearTimeout(pushTm); pushTm = null
        persist(clone(nextState), false)
        syncClient = null
      }
      if (u) { localStorage.setItem('gym_user', JSON.stringify(u)); localStorage.removeItem('gym_guest') }
      else localStorage.removeItem('gym_user')
      set({ user: u })
    },

    async lockSharedSession() {
      const user = get().user
      if (user?.authLevel !== 'pin') return false
      clearTimeout(pushTm); pushTm = null
      const remoteLock = api('/api/shared-device/lock', { method: 'POST', body: '{}' }).catch(() => {})
      get().setUser(null, { preserveActive: true })
      localStorage.removeItem('gym_guest')
      await remoteLock
      return true
    },

    // Flush immutable operations after revalidating; the server owns revisions.
    async pushState() {
      clearTimeout(pushTm)
      await syncForUser()?.sync()
    },
    async pullState() { await syncForUser()?.sync() },
    async resolveSyncConflict(choice) {
      const client = syncForUser()
      if (!client) return
      set({ syncResolving: true })
      try { await resolveConflictSafely(client, localStorage, choice) }
      finally { set({ syncResolving: false }) }
    },
    syncResolving: false,

    // The one path allowed to actually END S.active — see server.js's POST /api/active/clear
    // for why this can't just be part of the normal push (that route unconditionally re-injects
    // whatever `active` the server already has, exactly so a Bunker/handoff session survives an
    // unrelated phone sync; there has to be a separate, deliberate call for "no, really, end
    // this one"). Called by Workout.jsx's Discard button and sheets.jsx's doFinishWorkout right
    // after their own local `s.active = null` mutation — never on its own.
    //
    // Flushes the pending local mutation first (the new workout on a finish, or just whatever
    // was already queued) so it lands before the clear, then asks the server to drop `active` —
    // scoped to `id` so a stale retry can never wipe a DIFFERENT session that replaced this one
    // in the meantime (e.g. handed off to the Bunker). A failure (offline) is remembered and
    // retried once at the next boot, same as gym_dirty does for a missed push, rather than
    // silently letting the old session come back the next time this device pulls state.
    async clearActiveOnServer(id) {
      await get().pushState()
      if (get().syncStatus !== 'synced') { localStorage.setItem(PENDING_CLEAR_KEY, id || '__any__'); return }
      try {
        await api('/api/active/clear', { method: 'POST', body: JSON.stringify({ id: id || null }) })
        localStorage.removeItem(PENDING_CLEAR_KEY)
        // Covers the retry path: pullState may have just re-hydrated the very session this call
        // is ending, before the retry had a chance to run.
        if (get().S.active && (!id || get().S.active.id === id)) get().update(s => { s.active = null }, false)
      } catch (e) {
        localStorage.setItem(PENDING_CLEAR_KEY, id || '__any__')
      }
    },

    // Persisted explicit delete; the UI update may already have queued its intent.
    async deleteWorkoutOnServer(id) {
      const client = syncForUser()
      if (!client) return
      if (!client.record.operations.some(op => op.deletes?.workouts?.includes(id))) {
        client.enqueue('delete', get().S, { kind: 'workouts', id })
      }
      await client.sync()
    },

    // Reset and backup replacement keep their operation type across offline retries.
    async replaceStateOnServer(S, type = 'replace') {
      const client = syncForUser()
      if (client) client.enqueue(type, S)
      get().replaceState(S, false)
      await client?.sync()
    },

    // `forget`: leave nothing of this account on the device. Changes that never reached the server exist only here, so then it answers 'pending' and stays signed
    // in, unless the member has said to lose them (`force`).
    async signOut({ forget = false, force = false } = {}) {
      if (get().user?.authLevel === 'pin') { await get().lockSharedSession(); return 'locked' }
      try { await get().pushState() } catch (e) { /* offline: the journal keeps it */ }
      const record = syncForUser()?.record
      if (forget && !force && (record?.operations?.length || record?.conflict)) return 'pending'
      try { await api('/api/logout', { method: 'POST', body: '{}' }) } catch (e) { /* */ }
      clearLocalSession({ forget })
      return 'done'
    },

    // "Sign out everywhere": the server bumps this profile's session version, which kills every
    // session it has on any device — this browser included, so the app has to end up exactly
    // where a normal signOut leaves it. Unlike signOut the request is NOT swallowed: if it fails
    // the sessions elsewhere are all still valid, and wiping this device's copy of the data
    // would sign the user out of the one place the bump didn't reach. Caller reports the error.
    async signOutAll() {
      await get().pushState()   // pending operations remain in the account journal when offline
      await api('/api/logout/all', { method: 'POST', body: '{}' })
      clearLocalSession()
    },

    // Erases the account on the server (fresh passkey + typed username, see api/lib/account-erasure.js), then this device's copy. Errors are NOT swallowed:
    // if the server did not erase, nothing local is touched.
    async deleteAccount(confirm, { platformStepUp = false } = {}) {
      await (platformStepUp ? platformDeleteAccount(confirm) : passkeyDeleteAccount(confirm))   // F9d-2: grant confirmed in 2J Home
      clearLocalSession({ forget: true })
    },

    // Demo build only: drop the seeded example profile back in (Settings → "Reset demo data").
    // Dynamic import so the generator never ships in a self-hosted bundle.
    async resetDemo() {
      const { buildDemoState } = await import('../lib/demoSeed.js')
      localStorage.removeItem('gym_dirty')
      persist(Object.assign(clone(DEF), buildDemoState()), false)
    },

    // Boot: ask the server who we are, then pull.
    async boot() {
      // Mobile build: no backend either — restore from the file mirror (the durable copy;
      // localStorage may have been evicted since the last run) and go straight in.
      if (MOBILE) {
        const saved = await nativeLoad()
        const S = get().S
        if (saved && (!hasData(S) || (saved._ts || 0) >= (S._ts || 0))) {
          persist(Object.assign(clone(DEF), saved), false)
        } else if (hasData(S)) {
          nativeSave(S)   // first run after an update from a file-less version: seed the mirror
        }
        get().setGuest(true)
        syncReminder(get().S)
        syncBioimpedanceReminder(get().S, daysSinceBioimpedance(get().S))
        set({ ready: true })
        return
      }
      // Demo build (GitHub Pages): no backend at all — seed once, stay in guest mode.
      if (DEMO) {
        if (!localStorage.getItem(DEMO_SEEDED)) {
          localStorage.setItem(DEMO_SEEDED, '1')
          await get().resetDemo()
        }
        get().setGuest(true)
        set({ ready: true })
        return
      }
      // Instance capabilities are public and needed whether or not anyone is signed in.
      try {
        const config = await api('/api/config')
        cacheCentre(config.gymProfile?.availableEquipment, config.gymInventory)
        applyConfigOverlay(config); useGuided.getState().notifyRev(config.guidedRev)
        set({ config, gymProfileRevision: get().gymProfileRevision + 1 })
        setHiddenExercises(config.hiddenExercises)
        setUnavailableEquipment(config.unavailableEquipment)
      } catch (e) { /* offline — assume nothing extra */ }
      try {
        const me = await api('/api/me')
        get().setUser(me.user)
        get().loadFeatures()
        await retryStateActions()
        await get().pullState()
        retryPendingClear()
        // Re-stamp the reminder's timezone on every load — keeps it correct if you're travelling,
        // without needing to revisit Settings.
        const tz = localTZ()
        if (get().S.reminder?.on && get().S.reminder.tz !== tz) {
          get().update(s => { s.reminder = { ...s.reminder, tz } })
        }
      } catch (e) {
        if (e.status === 401) get().setUser(null, { preserveActive: get().user?.authLevel === 'pin' })
      }
      set({ ready: true })
    }
  }
})

export { hasData }
