/* 2jfitness-api — passkey (WebAuthn) auth + per-user state storage for 2J Fitness Center
   No framework, JSON-file storage, signed session cookies.               */
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { ensureSecret } from './lib/secret.js';
import {
  generateRegistrationOptions, verifyRegistrationResponse,
  generateAuthenticationOptions, verifyAuthenticationResponse
} from '@simplewebauthn/server';
import webpush from 'web-push';
import { createRestAlertRateLimiter, createRestAlertScheduler, normalizePushSubscription, pushRequestError, upsertPushSubscription } from './lib/rest-alerts.js';
import * as coachConfig from './coach/config.js';
import * as coachJobs from './coach/jobs.js';
import { coachRoutes } from './coach/routes.js';
import { trainerAIRoutes } from './coach/trainer-routes.js';
import { scanRoutes } from './lib/scan-routes.js';
import { dropScanJobsFor } from './lib/scan-jobs.js';
import * as aiMetrics from './lib/ai-metrics.js';
import * as trainerJobs from './coach/trainer-jobs.js';
import { auxAIRoutes } from './lib/aux-ai-routes.js';
import * as auxConfig from './lib/aux-ai-config.js';
import * as trainerAI from './coach/trainer-ai.js';
import { matchImportExercises } from './lib/import-exercise-match.js';
import { readState, writeState, setStateWriteHook } from './lib/state-store.js';
import { openSync, mutate, directReceipt, saveDirect, trainerReceipt, saveTrainer } from './lib/sync.js';
import { dropProgram, dropRoutines, idList, mergeIntoProgram } from './lib/plan-organize.js';
import { startCadence } from './coach/cadence.js';
import { friendsRoutes } from './friends/routes.js';
import * as friendsStore from './friends/store.js';
import { chatRoutes } from './chat/routes.js';
import { notificationRoutes } from './notifications/routes.js';
import * as notificationStore from './notifications/store.js';
import { webhookRoutes } from './webhooks/routes.js';
import { createWebhookStore } from './webhooks/store.js';
import { createWebhookService } from './webhooks/service.js';
import { calendarRoutes, calendarRouteKey } from './calendar/routes.js';
import { createCalendarStore } from './calendar/store.js';
import { assistantRoutes } from './assistant/routes.js';
import { createAssistantStore } from './assistant/store.js';
import { canViewSharedContent } from './notifications/privacy.js';
import { sharingRoutes } from './social/sharing-routes.js';
import * as sharingStore from './social/sharing-store.js';
import * as chatStore from './chat/store.js';
import * as bunkerStore from './bunker/store.js';
import { exportMember, eraseMember, ErasureError } from './lib/account-erasure.js';
import { stateFile, stateFingerprint } from './lib/state-store.js';
import * as userSummaries from './lib/user-summary.js';
import { centerRoutes } from './lib/center-routes.js';
import { AUDITED as ADMIN_AUDIT, describeAction } from './lib/admin-audit.js';
import { opsStatus, createErrorRing } from './lib/ops-status.js';
import { bunkerRoutes } from './bunker/routes.js';
import { AttemptLimiter, authLimiters, bunkerClientIp, parseTrustedProxies, setTrustedProxies } from './bunker/rate-limit.js';
import { publicTodayPrs } from './bunker/today-prs.js';
import * as stravaConfig from './strava/config.js';
import { stravaRoutes } from './strava/routes.js';
import * as whoopConfig from './whoop/config.js';
import { whoopRoutes } from './whoop/routes.js';
import { blocksRoutes } from './lib/blocks-routes.js';
import { guidedRoutes } from './lib/guided-routes.js';
import { premiumRoutes } from './lib/premium-routes.js';
import { oppositionRoutes } from './lib/opposition-routes.js';
import * as exerciseNotes from './lib/exercise-notes.js';
import * as guidedStore from './lib/guided-store.js';
import { libraryAdminRoutes } from './lib/library-admin-routes.js';
import { newsRoutes } from './lib/news-routes.js';
import { featuresRoutes } from './lib/features-routes.js';
import * as featuresStore from './lib/features-store.js';
import { snapshotCard } from './lib/share-snapshot.js';
import { createLimiter, LIMITS } from './lib/social-limits.js';
import { makeCanRead } from './chat/routes.js';
import * as libraryAdmin from './lib/library-admin.js';
import * as gymProfileConfig from './lib/gym-profile-config.js';
import { cleanEquipment, cleanInventory, setOfficialGymEquipment, setOfficialGymInventory, officialGymInventory, gymEquipmentContext, placeForStaff } from './lib/gym-profiles.js';
import { EQUIPMENT } from './lib/protocol/movements.js';
import { snapshotVersionIfChanged } from './lib/plan-versions.js';
import { nextRoutineRoutes } from './lib/next-routine-routes.js';
import { reviewRequestRoutes } from './lib/review-request.js';
import { sanitizeRoutineBlocks, sanitizePlanMeta, enforcePlanPolicy, blockTypesOf } from './lib/plan-meta.js';
import { expectedOrigins } from './lib/webauthn-origins.js';
import { sanitizeFollowUp, followUpSummary, addReview, nextReview, lastReview, templateKeys } from './lib/followup.js';
import { coachFollowUpRoutes, recordPrivateEvent, canAccessMember } from './lib/coach-followup-routes.js';
import { emptyPrivate, normalizePrivate, timeline as followupProfessionalTimeline } from './lib/coach-followup-private.js';
import { followUpV2Routes } from './lib/followup-v2-routes.js';
import * as followUpAI from './coach/followup-ai.js';
import * as nextRoutineAI from './coach/next-routine-ai.js';
import { encrypt as encryptAtRest, decrypt as decryptAtRest } from './lib/crypto.js';
import { markReviewed, setCycleDates, markProgramReviewed, setProgramCycleDates, routineReviews } from './lib/routine-review.js';
import { appendSecurityEvent, eventsFor, eventsForAdmin } from './lib/security-audit.js';
import { deviceLabel, cleanName } from './lib/device-labels.js';
import { createLinkStore } from './lib/device-link.js';
import { appendSharedAudit, createPinLimiter, hashStaffPin, publicStaffUsers, validateStaffPin, verifyStaffPin } from './lib/shared-staff.js';
import { sharedStaffRoutes } from './lib/shared-staff-routes.js';
import { createPlatformProofStore } from './platform-proof/store.js';
import { createPlatformProofRoutes } from './platform-proof/routes.js';
import { parseServiceAuthKeys } from './platform-proof/service-auth.js';
import { createPlatformIntegration, parsePlatformIntegrationEnv, gateFailureMayProceed } from './platform-sso/index.js';
import { createPlatformHub, parseHubEnv } from './platform-hub/index.js';
import { PLATFORM_ACTOR as STAFF_PLATFORM_ACTOR } from './platform-hub/staff.js';
import { createPlatformLinkRoutes } from './platform-sso/link.js';
import { createAssistedLink, parseIssuers, STEP_UP_PURPOSE as ASSIST_STEP_UP } from './platform-sso/assisted-link.js';
import { isJsonRecord, readJsonStore } from './lib/json-store.js';

const PORT = process.env.PORT ? Number(process.env.PORT) : 3000;
const DATA = process.env.DATA_DIR || '/data';
const followupPhotosDir = path.join(DATA, 'followup-photos');
const STARTED_AT = Date.now();
const opsErrors = createErrorRing();   // last server-side failures (route + status + time only), shown in GET /api/admin/ops
const RP_ID = process.env.RP_ID || 'localhost';
const ORIGIN = process.env.ORIGIN || 'http://localhost:8080';
const WEBAUTHN_ORIGINS = expectedOrigins(ORIGIN);   // web origin + the approved Android shell origin(s)
const RP_NAME = process.env.RP_NAME || '2J Fitness Center';
// Admin dashboard (issue): admins are matched by uid; INVITE_ONLY gates new signups behind a
// code the admin generates. Both default off so a fresh self-hosted instance stays open.
const ADMIN_UIDS = (process.env.ADMIN_UIDS || '').split(',').map(s => s.trim()).filter(Boolean);
const INVITE_ONLY = /^(1|true|yes|on)$/i.test(process.env.INVITE_ONLY || '');
// Platform proof issuance, exchange and reconciliation are independent explicit opt-ins. In particular,
// credentials, NODE_ENV, request headers, and hostnames never enable either capability.
const PLATFORM_PROOF_ISSUANCE_ENABLED = /^(1|true)$/i.test(process.env.PLATFORM_PROOF_ISSUANCE_ENABLED || '');
const PLATFORM_PROOF_EXCHANGE_ENABLED = /^(1|true)$/i.test(process.env.PLATFORM_PROOF_EXCHANGE_ENABLED || '');
const PLATFORM_PROOF_RECONCILIATION_ENABLED = /^(1|true)$/i.test(process.env.PLATFORM_PROOF_RECONCILIATION_ENABLED || '');
const PLATFORM_TRAINING_SUMMARY_ENABLED = /^(1|true)$/i.test(process.env.PLATFORM_TRAINING_SUMMARY_ENABLED || '');
const PLATFORM_TRAINING_EVOLUTION_ENABLED = /^(1|true)$/i.test(process.env.PLATFORM_TRAINING_EVOLUTION_ENABLED || '');
// Platform SSO + capability consumption: off unless explicitly enabled; enforcement is per user (legacy -> shadow -> enforced).
const PLATFORM_INTEGRATION_CONFIG = parsePlatformIntegrationEnv(process.env);
// F9b · 2J Hub bridge (docs/PLATFORM_HUB_F9B_RECONCILIATION.md). Every switch OFF by default.
const PLATFORM_HUB_CONFIG = parseHubEnv(process.env);
// Bilateral link lifecycle (activate / revoke) and idempotent provisioning from Platform: each is its own opt-in and needs Platform's service key.
const PLATFORM_LINK_LIFECYCLE_ENABLED = /^(1|true)$/i.test(process.env.PLATFORM_LINK_LIFECYCLE_ENABLED || '');
const PLATFORM_PROVISIONING_ENABLED = /^(1|true)$/i.test(process.env.PLATFORM_PROVISIONING_ENABLED || '');
const PLATFORM_SIGNALS_ENABLED = /^(1|true)$/i.test(process.env.PLATFORM_SIGNALS_ENABLED || '');
// H13 assisted link activation (docs/H13_ASSISTED_LINK_ACTIVATION.md). OFF by default. The permission `platform_link_issue` is NOT the admin flag: only the ids listed
// here hold it, and no route can change that list. The ledger key (>= 32 bytes of hex) is a service secret kept apart from every other key.
const PLATFORM_ASSISTED_LINK_ENABLED = /^(1|true)$/i.test(process.env.PLATFORM_ASSISTED_LINK_ENABLED || '');
const PLATFORM_LINK_ISSUERS = parseIssuers(process.env.PLATFORM_LINK_ISSUERS);
  // A29: administrator promotion always requires a fresh passkey step-up. The only bypass is
  // an explicit test-only staging fixture; NODE_ENV=production can never disable this guard.
  const ADMIN_PROMOTION_STEP_UP = !(
    process.env.NODE_ENV === 'test' &&
    /^(1|true)$/i.test(process.env.STAGING_TEST_MODE || '') &&
    /^(0|false)$/i.test(process.env.ADMIN_PROMOTION_STEP_UP || '')
  );
const PLATFORM_SERVICE_AUTH_KEYS = parseServiceAuthKeys(process.env.PLATFORM_SERVICE_AUTH_KEYS || '');
// 90 days keeps someone who trains a few times a week permanently signed in without a stolen
// cookie staying good for a year. Overridable because a family instance and one on the open
// internet don't want the same number. Only affects cookies minted from now on — the expiry is
// baked into each cookie when it's issued, so lowering this never cuts an existing session short.
const SESSION_DAYS = Math.max(1, +(process.env.SESSION_DAYS || 90) || 90);
// A phone photo of a printed report comfortably clears the old 5MB ceiling once base64-encoded
// (~33% larger than the raw file) — raised for every route rather than adding a per-route
// override, matching this app's existing "single household's gym" trust level (see jobs.js's own
// framing) rather than treating a self-hosted single-tenant instance like public-internet SaaS.
const MAX_BODY = 12 * 1024 * 1024;
// Secure cookies require HTTPS; over plain http://localhost the flag would drop the cookie
const SECURE = /^https:/i.test(ORIGIN) ? ' Secure;' : '';
const FOLLOWUP_PRIVATE_CRYPTO_INFO = '2j-followup-private-v1';
// Organizational assignments are cleared when a trainer role is removed; role-based access is revoked independently by requireTrainer.
function dropTrainerAssignments(trainerId) { for (const m of db.users) if (Array.isArray(m.assignedTrainers) && m.assignedTrainers.includes(trainerId)) { m.assignedTrainers = m.assignedTrainers.filter(id => id !== trainerId); if (!m.assignedTrainers.length) delete m.assignedTrainers; } }

fs.mkdirSync(DATA, { recursive: true });
// 0700 is what stops the unprivileged user that Coach jobs run as from reading any of this —
// state files, db.json, the session secret, the provider credential. The Agent SDK process gets
// its job payload in a temp directory and nothing else. Best-effort: a bind-mounted host directory
// may refuse the chmod, and that is not a reason to refuse to boot.
try { fs.chmodSync(DATA, 0o700); } catch { /* host filesystem says no — carry on */ }
setOfficialGymEquipment(gymProfileConfig.load());
setOfficialGymInventory(gymProfileConfig.loadInventory());
// Entrena con 2J Admin: the library admin refuses to mark as a duplicate an exercise that active
// official content still uses (the stores that know are wired here, so neither imports the other).
libraryAdmin.setUsageProbe(id => guidedStore.exerciseUsage().has(id));
// A corrupt persisted feature policy must not silently enable every feature. Load it during
// startup so an existing invalid file stops the process before it serves requests.
featuresStore.all();

/* ---------- secret + db ---------- */
const SECRET = ensureSecret();   // ./data/secret by default; SECRET_FILE moves it out of the data folder (lib/secret.js)

const dbFile = path.join(DATA, 'db.json');
const platformProofStore = createPlatformProofStore({ dataDir: DATA });
const dbArrays = ['creds', 'subs', 'invites', 'recoveries', 'recoveryRequests', 'restAlerts', 'sharedDevices', 'staffPins',
  'sharedStaffSessions', 'sharedStaffAudit', 'securityEvents', 'deviceSessions', 'machineAliases', 'importExerciseAliases'];
const db = readJsonStore(dbFile, {
  initial: { users: [], creds: [], subs: [], invites: [], recoveries: [] },
  validate: value => isJsonRecord(value) && Array.isArray(value.users) &&
    value.users.every(user => isJsonRecord(user) && typeof user.id === 'string' && user.id.length > 0 &&
      (user.personId === undefined || (typeof user.personId === 'string' && user.personId.trim().length > 0 && user.personId.length <= 256)) &&
      ['admin', 'trainer', 'disabled'].every(key => user[key] === undefined || typeof user[key] === 'boolean')) &&
    dbArrays.every(key => value[key] === undefined || Array.isArray(value[key]))
});
db.subs = db.subs || [];
db.invites = db.invites || [];
db.recoveries = db.recoveries || [];
db.recoveryRequests = db.recoveryRequests || [];
db.restAlerts = Array.isArray(db.restAlerts) ? db.restAlerts : [];
// Shared staff access is an authentication subsystem in db.json, never part of per-user Sync V2.
db.sharedDevices = Array.isArray(db.sharedDevices) ? db.sharedDevices : [];
db.staffPins = Array.isArray(db.staffPins) ? db.staffPins : [];
db.sharedStaffSessions = Array.isArray(db.sharedStaffSessions) ? db.sharedStaffSessions : [];
db.sharedStaffAudit = Array.isArray(db.sharedStaffAudit) ? db.sharedStaffAudit : [];
// Account-security events (sign-ins, recovery, passkeys, roles, sessions): lib/security-audit.js. Never holds a secret, an IP or a user-agent.
db.securityEvents = Array.isArray(db.securityEvents) ? db.securityEvents : [];
// One record per signed-in browser or app (lib/device-labels.js labels it): the minimum that lets a person see and end a single session.
// No IP, no raw user-agent. Cookies made before this existed carry no session id and keep working until they expire or "sign out everywhere".
db.deviceSessions = Array.isArray(db.deviceSessions) ? db.deviceSessions : [];
// Scanned-machine → library-exercise links (frontend/src/lib/machine-scan.js) — gym-wide, not
// per-member: it's the same physical machine for every socio who scans it, so one member's
// pick benefits everyone's next scan. Keyed by a normalised form of the AI's own recognised
// name (see machine-scan.js's norm()) since there's no physical id printed on the equipment
// itself to key off instead. { key, exId, name, updatedAt }.
db.machineAliases = db.machineAliases || [];
// CSV-import exercise aliases (frontend/src/lib/import-match.js) — gym-wide, same reasoning as
// db.machineAliases just above: once one member confirms "Press inclinado con mancuernas" from
// Hevy means library id X, every member's next import of a Hevy/Gravl/etc. file with that same
// external name resolves it instantly, no repeat picker and no repeat Gemini call. Keyed by
// source+normalised-external-name (not just the name) since the same free-text name can mean
// different things — or at least isn't guaranteed not to — across different exporting apps.
// { key, exerciseId, source, externalName, updatedAt }.
db.importExerciseAliases = db.importExerciseAliases || [];
// A Platform SSO session is member-level only: readSession gives it admin:false / trainer:false claims and refuses accounts listed in ADMIN_UIDS.
// F9e: while Platform decides the staff roles, a linked staff account whose Platform role is none right now (suspended there) is PAUSED: no staff
// powers, but its flags and its members' assignments are kept. ADMIN_UIDS are never linked, so never paused.
const staffPaused = user => PLATFORM_HUB_CONFIG.staffRolesEnabled === true && user.platformStaffLink?.state === 'active' && user.platformStaffLink.role === null;
const isAdmin = user => !!user && !staffPaused(user) && (user.admin === true || ADMIN_UIDS.includes(user.id));
// Trainer: gym staff, granted by the owner (admin) from the admin panel — a persisted flag on
// the user record, same shape as `admin` itself. Admins keep trainer powers so the owner never
// has to grant themselves a separate flag to use the trainer-only endpoints below.
const isTrainer = user => !!user && !staffPaused(user) && (user.trainer === true || isAdmin(user));
function saveDb() { atomicWrite(dbFile, JSON.stringify(db, null, 2)); }
function revokeSharedStaffSessions(userId, actorId, reason) {
  const at = new Date().toISOString(); let revoked = 0;
  db.sharedStaffSessions.filter(s => s.userId === userId && s.active).forEach(s => {
    s.active = false; s.revokedAt = at; revoked++;
    const device = db.sharedDevices.find(d => d.id === s.deviceId);
    if (device?.activeSessionId === s.id) device.activeSessionId = null;
  });
  if (revoked) appendSharedAudit(db, { event: 'staff_sessions_revoked', userId, actorId, reason });
}
const secEvent = (event, { userId = null, actorId = null, meta = null } = {}) => appendSecurityEvent(db, { event, userId, actorId, meta });
// Ends every session of one person at once: the version in every cookie they were ever given stops matching, and any shared-computer
// session they hold is closed. Passkeys are untouched; signing in again works immediately.
function endAllSessions(user, actorId, reason) {
  user.sv = (user.sv || 0) + 1;
  revokeSharedStaffSessions(user.id, actorId, reason);
  revokeDeviceSessions(user.id);
}
// What the staff Seguimiento shows of one routine-review cycle.
const cycleView = r => ({ kind: r.kind || 'routine', routineId: r.routineId || null, programId: r.programId || null, routineIds: r.routineIds || [], name: r.name, start: r.start, startManual: !!r.startManual, dueDate: r.dueDate, nextReviewAt: r.nextReviewAt || r.dueDate, dueManual: !!r.dueManual,
  lastReviewAt: r.lastReviewAt || null, reviewed: !!r.reviewed, adherence: r.adherence || null, progression: r.progression || null, plateau: r.plateau || null, reasons: r.reasons || [], status: r.status, week: r.week, sessions: r.sessions, early: !!r.early, late: !!r.late });
function atomicWrite(file, content) {
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, content);
  fs.renameSync(tmp, file);
}
// Amigos add-by-username needs a short, unique handle — display names aren't unique and never
// were. Derived from the name (accents stripped, lowercased, non-alphanumerics dropped) with a
// numeric suffix on collision; editable later from Perfil (POST /api/me/username) for anyone who
// wants a nicer one.
function slugifyUsername(name) {
  return String(name || 'user').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '').slice(0, 20) || 'user';
}
function generateUsername(name) {
  const base = slugifyUsername(name);
  let candidate = base, i = 0;
  while (db.users.some(u => u.username === candidate)) { i++; candidate = base + i; }
  return candidate;
}
// One-time backfill for accounts created before usernames existed.
if (db.users.some(u => !u.username)) {
  db.users.forEach(u => { if (!u.username) u.username = generateUsername(u.name); });
  saveDb();
}
// Gym-wide exercise blacklist — ids the owner has hidden from every member's search/picker
// (equipment this gym doesn't have, movements they'd rather not offer). Not a deletion: a
// hidden id still resolves fine for anyone who already has it logged or in a routine.
const hiddenExFile = path.join(DATA, 'hidden-exercises.json');
let hiddenEx = readJsonStore(hiddenExFile, { initial: [], validate: Array.isArray });
function saveHiddenEx() { atomicWrite(hiddenExFile, JSON.stringify(hiddenEx)); }

// Equipment this location is temporarily without (a Smith machine out for repair, etc) — a
// second, orthogonal way an exercise can be unavailable, alongside the per-exercise blacklist
// above. Same file-per-list, gym-wide, backend-only shape as hiddenEx: a plain array of `eq`
// string values (exercises-data.js's own equipment vocabulary — see lib/exercises.js's
// equipmentOf()), never touching the exercise library, routines or programs themselves.
// Restoring the equipment (removing it from this list) immediately un-blocks every exercise
// that depends on it — nothing is deleted or rewritten anywhere else.
const unavailableEqFile = path.join(DATA, 'unavailable-equipment.json');
let unavailableEq = readJsonStore(unavailableEqFile, { initial: [], validate: Array.isArray });
function saveUnavailableEq() { atomicWrite(unavailableEqFile, JSON.stringify(unavailableEq)); }

// state-<uid>.json (the member's own workout history, body-weight log and measurements) is
// encrypted at rest — readState/writeState live in lib/state-store.js, the one place that
// knows the on-disk format, so nothing here parses it as plain JSON directly.

// Social: routines and programs members publish for each other (and trainers publish
// separately), plus the Wall of real logged PRs. Shared across every user, unlike
// state-<uid>.json — same module-level cache + atomicWrite-the-whole-object shape as hiddenEx
// above, just with content many different users contribute to instead of only the admin.
const socialFile = path.join(DATA, 'social.json');
const socialDisk = readJsonStore(socialFile, {
  initial: { routines: [], programs: [], wall: [], challenges: [], goals: [], topics: [], board: [] },
  validate: value => isJsonRecord(value) && ['routines', 'programs', 'wall', 'challenges', 'goals', 'topics', 'board']
    .every(key => value[key] === undefined || Array.isArray(value[key]))
});
// Wall now doubles as "Marcas": legacy posts predate the public/private toggle and remain public.
const social = {
  routines: socialDisk.routines || [], programs: socialDisk.programs || [],
  wall: (socialDisk.wall || []).map(w => ({ public: true, ...w })),
  challenges: socialDisk.challenges || [], goals: socialDisk.goals || [], topics: socialDisk.topics || [], board: socialDisk.board || []
};
function saveSocial() { atomicWrite(socialFile, JSON.stringify(social, null, 2)); }

// Uploaded images — a routine/program's own cover (set from Plan, see POST /api/media/upload)
// or a Social routine/program post's cover (POST /api/social/routines|programs). Either way,
// the one place this app stores a user-provided file. DATA is a private volume nginx never sees
// (docker-compose.yml), so these have to be served back through the api itself (see GET
// /api/social/media below) rather than through the static img/ and gif/ dirs exercise media uses.
const uploadsDir = path.join(DATA, 'uploads');
try { fs.mkdirSync(uploadsDir, { recursive: true }); } catch {}
const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
// dataUrl -> stored filename, or throws. The client resizes/compresses before sending (see
// Social.jsx's ImagePicker) — this cap is a safety net, not the primary size control.
function saveUploadedImage(dataUrl) {
  if (typeof dataUrl !== 'string' || !/^data:image\/[a-zA-Z0-9.+-]+;base64,/.test(dataUrl))
    throw new Error('not a valid image');
  const b64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
  const buf = Buffer.from(b64, 'base64');
  if (!buf.length || buf.length > MAX_IMAGE_BYTES) throw new Error('image too large');
  const name = crypto.randomBytes(9).toString('base64url').replace(/[^a-zA-Z0-9_-]/g, '') + '.jpg';
  fs.writeFileSync(path.join(uploadsDir, name), buf);
  return name;
}
// A routine/program cover travelling inside a trainer save (member-routine / member-program), same id the member's own editor stores in `image`.
// Absent key = keep what the member already has (a rebuilt object must never silently drop it); null/'' = back to the 2J cover; a string must be a file
// this server itself stored (never an arbitrary path). Returns { image } or { error }.
function coverFromBody(body, existing) {
  if (!Object.prototype.hasOwnProperty.call(body, 'image')) return { image: existing?.image || null };
  if (body.image === null || body.image === '') return { image: null };
  const id = typeof body.image === 'string' ? body.image : '';
  if (/^[a-zA-Z0-9_-]{1,40}\.jpg$/.test(id) && fs.existsSync(path.join(uploadsDir, id))) return { image: id };
  return { error: 'portada no válida' };
}
function deleteUploadedImage(name) {
  if (!name) return;
  try { fs.unlinkSync(path.join(uploadsDir, String(name).replace(/[^a-zA-Z0-9_.-]/g, ''))); } catch {}
}

// Optional "spec sheet" fields on a Social routine/program post — level and goal are fixed
// choices (mirrors frontend/src/lib/starter.js's GOALS), duration and days/week are free-ish so
// publishing never blocks on filling in every field. All four are entirely optional.
const LEVELS = ['beginner', 'intermediate', 'advanced'];
const GOALS = ['hypertrophy', 'toning', 'fatloss', 'power', 'plyometrics', 'longevity'];
function readSpecFields(body) {
  const out = {};
  if (LEVELS.includes(body.level)) out.level = body.level;
  if (GOALS.includes(body.goal)) out.goal = body.goal;
  const duration = String(body.duration || '').trim().slice(0, 30);
  if (duration) out.duration = duration;
  const daysPerWeek = Math.round(Number(body.daysPerWeek));
  if (Number.isInteger(daysPerWeek) && daysPerWeek >= 1 && daysPerWeek <= 7) out.daysPerWeek = daysPerWeek;
  return out;
}

/* ---------- push notifications (Web Push / VAPID) ---------- */
const vapidFile = path.join(DATA, 'vapid.json');
let vapid;
const envVapidPublic = process.env.VAPID_PUBLIC_KEY || '';
const envVapidPrivate = process.env.VAPID_PRIVATE_KEY || '';
if (!!envVapidPublic !== !!envVapidPrivate) throw new Error('both VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY are required');
if (envVapidPublic && envVapidPrivate) vapid = { publicKey: envVapidPublic, privateKey: envVapidPrivate };
else {
  vapid = readJsonStore(vapidFile, {
    initial: null,
    validate: value => isJsonRecord(value) && typeof value.publicKey === 'string' && value.publicKey.length > 0 &&
      typeof value.privateKey === 'string' && value.privateKey.length > 0
  });
  if (!vapid) { vapid = webpush.generateVAPIDKeys(); fs.writeFileSync(vapidFile, JSON.stringify(vapid), { mode: 0o600 }); }
}
const VAPID_SUBJECT = process.env.VAPID_SUBJECT || (SECURE ? ORIGIN : 'mailto:admin@localhost');
webpush.setVapidDetails(VAPID_SUBJECT, vapid.publicKey, vapid.privateKey);

async function sendPush(userId, payload) {
  const subs = db.subs.filter(s => s.userId === userId);
  if (!subs.length) return;
  const body = JSON.stringify(payload);
  let dirty = false;
  await Promise.all(subs.map(async sub => {
    // urgency 'high' is the one lever we have over delivery speed — iOS/Android throttle
    // low-urgency background push more aggressively under battery-saving modes. TTL is left
    // at the library default (long) so a briefly-offline device still gets it once reconnected,
    // rather than risking it being dropped for the sake of shaving off latency that TTL doesn't
    // actually control anyway.
    try { await webpush.sendNotification({ endpoint: sub.endpoint, keys: sub.keys }, body, { urgency: 'high' }); }
    catch (e) {
      console.error('push send failed', userId, e.statusCode, e.body || e.message);
      if (e.statusCode === 404 || e.statusCode === 410) {
        db.subs = db.subs.filter(s => s.endpoint !== sub.endpoint); dirty = true;
      }
    }
  }));
  if (dirty) saveDb();
}
async function sendPushToSubscription(sub, payload) {
  return webpush.sendNotification({ endpoint: sub.endpoint, keys: sub.keys }, JSON.stringify(payload), { urgency: 'high', TTL: 300 });
}
const restAlertScheduler = createRestAlertScheduler({ db, saveDb, send: sendPushToSubscription });
restAlertScheduler.recover();
const restAlertTimer = setInterval(() => { restAlertScheduler.processDue().catch(() => {}) }, 1000);
restAlertTimer.unref?.();
const restAlertRateLimit = createRestAlertRateLimiter();
function pushSession(req, res) {
  const user = readSession(req);
  const error = pushRequestError({ origin: req.headers.origin, expectedOrigin: new URL(ORIGIN).origin, user });
  if (error === 'origin_not_allowed') { json(res, 403, { error: 'origen no permitido' }); return null }
  if (error === 'not_authenticated') { json(res, 401, { error: 'no has iniciado sesión' }); return null }
  if (error === 'passkey_required') { json(res, 403, { error: 'se requiere acceso con passkey' }); return null }
  return user;
}
async function sendSocialPush(userId, payload, type) {
  const prefs = notificationStore.preferencesFor(userId);
  if (!prefs.push || !notificationStore.allows(userId, type)) return;
  return sendPush(userId, payload);
}

// Rest-timer alerts: client schedules on start/extend, cancels on skip or on-screen completion —
// this only fires when the tab was backgrounded/suspended and never got to cancel it itself.
const restTimers = new Map(); // userId -> Timeout
function scheduleRestTimer(userId, sec, exercise) {
  const t = restTimers.get(userId);
  if (t) clearTimeout(t);
  restTimers.set(userId, setTimeout(() => {
    restTimers.delete(userId);
    sendPush(userId, {
      title: 'Descanso terminado 💪',
      body: exercise ? `Tu próxima serie: ${exercise}` : 'Es hora de tu siguiente serie.',
      tag: 'rest-timer'
    });
  }, sec * 1000));
}
function cancelRestTimer(userId) {
  const t = restTimers.get(userId);
  if (t) { clearTimeout(t); restTimers.delete(userId); }
}

// Outbound webhooks (member-owned, off unless WEBHOOKS_ENABLED=1). Own file under DATA_DIR; see api/webhooks/*.js and docs/WEBHOOKS_SECURITY_REVIEW.md.
const webhookStore = createWebhookStore({ dataDir: DATA });
const webhooks = createWebhookService({ store: webhookStore, enabled: process.env.WEBHOOKS_ENABLED === '1' });
setStateWriteHook((uid, prev, next) => webhooks.onStateWritten(uid, prev, next));
// Private calendar address (member-owned, off unless CALENDAR_FEED_ENABLED=1). Own file under DATA_DIR; see api/calendar/*.js and docs/CALENDAR.md.
const calendarStore = createCalendarStore({ dataDir: DATA });
// Read-only connection for assistants (off unless ASSISTANTS_ENABLED=1). Own file under DATA_DIR; see api/assistant/*.js and docs/ASSISTANTS.md.
const assistantStore = createAssistantStore({ dataDir: DATA });
const assistantSignInLimit = new AttemptLimiter({ limit: 30, windowMs: 60000, blockMs: 60000 });

// Everything lib/account-erasure.js needs, in one place: the stores that hold a person's data.
const erasureDeps = () => ({
  db, social, saveDb, saveSocial, readState, stateFile, uploadsDir, deleteUploadedImage,
  followupPhotosDir,
  chat: chatStore, friends: friendsStore, notifications: notificationStore, sharing: sharingStore, bunker: bunkerStore, exerciseNotes, webhooks: webhookStore, calendar: calendarStore, assistants: assistantStore,
  isStaff: isTrainer, clearCoach: coachJobs.clearUser,
  forgetRuntime: uid => { cancelRestTimer(uid); presence.delete(uid); userSummaries.forget(uid); dropScanJobsFor(uid); trainerJobs.forgetMember?.(uid); },
});

// "Workout planned today" reminder — one per user per day, at their chosen time.
// Duplicated (not imported) from frontend/src/lib/history.js activeWeek/effectiveRoutineId — tiny pure helpers, not worth sharing across the two runtimes.
function activeWeek(S) {
  const p = S.activeProgramId && (S.programs || []).find(x => x.id === S.activeProgramId);
  return p ? (p.week || {}) : (S.week || {});
}
function effectiveRoutineId(S, iso) {
  const ov = S.dayPlan?.[iso];
  if (ov === 'rest') return null;
  if (ov && S.routines?.some(r => r.id === ov)) return ov;
  const wd = new Date(iso + 'T12:00:00').getDay();
  return activeWeek(S)[wd] || null;
}

// ---------- challenge/goal progress (Social's "Desafíos y Metas") ----------
// Computed fresh from each participant's own workouts every time a challenge/goal is read,
// never stored — the workout log is already the source of truth, and a stored running total
// would just be one more thing to keep in sync with it. Same "duplicate the tiny pure helper
// instead of importing the frontend module" precedent as activeWeek/effectiveRoutineId above.
function workoutsInRange(S, from, to) {
  return (S.workouts || []).filter(w => w.d && w.d >= from && w.d <= to);
}
// Sets/reps/volume for one exercise, within a date range, same "done && not warmup" inclusion
// rule as frontend/src/lib/history.js's workoutVolume (a drop set still counts, a warmup never does).
function exerciseTotals(S, exId, from, to) {
  let sets = 0, reps = 0, volume = 0;
  workoutsInRange(S, from, to).forEach(w => (w.entries || []).forEach(e => {
    if (e.id !== exId) return;
    (e.sets || []).forEach(s => {
      if (!s.done || s.type === 'warmup') return;
      sets++; reps += (s.r || 0); volume += (s.w || 0) * (s.r || 0);
    });
  }));
  return { sets, reps, volume };
}
// A challenge participant's single progress number, whatever its metric is.
function challengeProgress(ch, S) {
  if (!S) return 0;
  if (ch.type === 'frequency') return workoutsInRange(S, ch.startDate, ch.endDate).length;
  const t = exerciseTotals(S, ch.exId, ch.startDate, ch.endDate);
  return t[ch.metric] || 0;
}
// Best weight ever logged for one exercise — same "heaviest done, non-warmup set" idea
// frontend/src/lib/history.js's bestWeightFor uses, for comparing a published exercise goal
// against what the person has actually lifted.
function bestWeightForServer(S, exId) {
  let best = 0;
  (S.workouts || []).forEach(w => (w.entries || []).forEach(e => {
    if (e.id !== exId) return;
    (e.sets || []).forEach(s => { if (s.done && s.type !== 'warmup' && s.w > best) best = s.w; });
  }));
  return best;
}
// Computes "now" in an arbitrary IANA zone (e.g. "Europe/Lisbon") instead of the server's own —
// each user's reminder fires by their own clock, wherever they and their phone actually are.
function userNow(tz) {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz, hour12: false,
      year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit'
    }).formatToParts(new Date());
    const g = t => parts.find(p => p.type === t)?.value;
    const date = `${g('year')}-${g('month')}-${g('day')}`;
    // Weekday is derived from the zone's own date, not the server's — a Sunday-evening review
    // has to be Sunday where the user is, which is what the reminder already assumes for time.
    return { date, hhmm: `${g('hour')}:${g('minute')}`, weekday: new Date(date + 'T12:00:00Z').getUTCDay() };
  } catch { return null; } // unknown/invalid tz string — skip this user rather than guess
}
setInterval(() => {
  for (const user of db.users) {
    if (!db.subs.some(s => s.userId === user.id)) continue;
    const S = readState(user.id);
    if (!S?.reminder?.on) continue;
    const now = userNow(S.reminder.tz || 'UTC');
    if (!now || S.reminder.time !== now.hhmm) continue;
    if (user.lastReminder === now.date) continue;
    if ((S.workouts || []).some(w => w.d === now.date)) continue;
    const rid = effectiveRoutineId(S, now.date);
    if (!rid) continue; // rest day — nothing planned
    const routine = (S.routines || []).find(r => r.id === rid);
    console.log('reminder firing', user.id, rid);
    user.lastReminder = now.date;
    saveDb();
    sendPush(user.id, {
      title: routine ? `${routine.emoji || '🏋️'} ${routine.name} hoy` : 'Entreno planeado hoy',
      body: 'Está en tu plan — vamos 💪',
      tag: 'day-reminder'
    });
  }
// Checked every 10s (not 60s) — ticks aren't aligned to the top of the minute, so a 60s
// interval could sit on your target minute for up to 59s before noticing. 10s caps that at ~9s.
}, 10000).unref();

/* ---------- sessions (signed cookie) ---------- */
function sign(payload) {
  const mac = crypto.createHmac('sha256', SECRET).update(payload).digest('base64url');
  return payload + '.' + mac;
}
function verifySig(token) {
  const i = token.lastIndexOf('.');
  if (i < 0) return null;
  const payload = token.slice(0, i), mac = token.slice(i + 1);
  const expect = crypto.createHmac('sha256', SECRET).update(payload).digest('base64url');
  try {
    if (!crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(expect))) return null;
  } catch { return null; }
  return payload;
}
// Session payload is `<uid>:<expiry>:<version>`, where the version is the user's `sv` counter.
// Bumping `sv` (POST /api/logout/all) makes every cookie ever handed out for that account stop
// verifying, which is the only revocation there was before short of deleting ./data/secret and
// signing out the whole instance. Cookies minted before `sv` existed have no third field and are
// read as version 0, matching a user who has never bumped — they stay valid until they expire.
const sessionVersion = user => user.sv || 0;
const userById = uid => db.users.find(u => u.id === uid) || null;
const SESSION_TOUCH_MS = 10 * 60_000;     // last use is written at most this often
const SESSIONS_PER_PERSON = 25;
function makeSession(user, claims = {}) {
  const issuedAt = claims.issuedAt || Date.now();
  const exp = claims.exp || Date.now() + SESSION_DAYS * 86400000;
  const parts = [user.id, exp, sessionVersion(user), claims.authLevel || 'passkey'];
  if (claims.authLevel === 'pin') parts.push(claims.sharedDeviceId, claims.sessionId, claims.role, issuedAt);
  else { parts.push(issuedAt); if (claims.sid) parts.push(claims.sid); }
  return sign(parts.join(':'));
}
function requestCookies(req) {
  return Object.fromEntries((req.headers.cookie || '').split(';').map(c => {
    const i = c.indexOf('='); return i < 0 ? ['', ''] : [c.slice(0, i).trim(), c.slice(i + 1).trim()];
  }));
}
const sharedDeviceTokenHash = token => crypto.createHash('sha256').update(String(token || '')).digest('hex');
function deviceForRequest(req) {
  const token = requestCookies(req).j2shared;
  if (!token) return null;
  const hash = sharedDeviceTokenHash(token);
  return db.sharedDevices.find(d => d.active && !d.revokedAt && d.tokenHash === hash) || null;
}
const pinLimiter = createPinLimiter();
function readSession(req) {
  const tok = requestCookies(req).gymsid;
  if (!tok) return null;
  const payload = verifySig(tok);
  if (!payload) return null;
  const [uid, exp, ver, authLevelRaw, field5, field6, field7, field8] = payload.split(':');
  if (!uid || +exp < Date.now()) return null;
  if (authLevelRaw !== undefined && !['pin', 'passkey', 'sso'].includes(authLevelRaw)) return null;
  const user = db.users.find(u => u.id === uid) || null;
  if (!user) return null;
  if (user.disabled) return null;           // disabled accounts are locked out everywhere
  // Missing third field = pre-versioning cookie = version 0. Anything non-numeric is a malformed
  // payload (it still had to pass the HMAC, so this is belt-and-braces) and is refused outright.
  const claimed = ver === undefined ? 0 : Number(ver);
  if (!Number.isInteger(claimed) || claimed !== sessionVersion(user)) return null;
  const authLevel = authLevelRaw === 'pin' ? 'pin' : authLevelRaw === 'sso' ? 'sso' : 'passkey';
  if (authLevelRaw === 'pin' && payload.split(':').length !== 8) return null;
  if (authLevelRaw === 'sso' && (payload.split(':').length !== 6 || !Number.isSafeInteger(Number(field5)) || Number(field5) <= 0 || !field6)) return null;
  if (authLevelRaw === 'passkey' && field5 !== undefined && (!Number.isSafeInteger(Number(field5)) || Number(field5) <= 0)) return null;
  let claims = { authLevel, issuedAt: authLevelRaw ? Number(field5) || 0 : 0 };
  if (authLevelRaw === 'passkey' && field6 !== undefined) {
    // A session with its own record: it dies the moment the record is revoked, whatever the cookie says.
    const record = db.deviceSessions.find(x => x.id === field6);
    if (!record || record.userId !== uid || record.revokedAt) return null;
    claims.sid = record.id;
    if (Date.now() - Date.parse(record.lastUsedAt) > SESSION_TOUCH_MS) { record.lastUsedAt = new Date().toISOString(); saveDb(); }
  }
  if (authLevel === 'sso') {
    // Always backed by a revocable session record created by a Platform SSO redemption; never staff.
    const record = db.deviceSessions.find(x => x.id === field6);
    if (ADMIN_UIDS.includes(uid)) return null;            // environment-listed administrators never get an sso session
    if (!record || record.userId !== uid || record.via !== 'sso' || record.revokedAt || record.expiresAt <= Date.now()) return null;
    // F9e: a STAFF entry from 2J Hub Admin (record.staff, roles switch on, active staff link) keeps the account's role, which Platform decides;
    // every other sso session stays member-level. Either way it is `sso`: it never satisfies a passkey check.
    const staffSso = record.staff === true && PLATFORM_HUB_CONFIG.staffRolesEnabled && user.platformStaffLink?.state === 'active';
    claims = { authLevel, issuedAt: Number(field5), sid: record.id, ...(staffSso ? { staffSso: true } : { admin: false, trainer: false }) };
    if (Date.now() - Date.parse(record.lastUsedAt) > SESSION_TOUCH_MS) { record.lastUsedAt = new Date().toISOString(); saveDb(); }
  }
  if (authLevel === 'pin') {
    const sharedDeviceId = field5, sessionId = field6, role = field7, issuedAt = Number(field8) || 0;
    const device = db.sharedDevices.find(d => d.id === sharedDeviceId && d.active && !d.revokedAt);
    const pinSession = db.sharedStaffSessions.find(s => s.id === sessionId && s.active && s.userId === uid && s.deviceId === sharedDeviceId);
    const cookieDevice = deviceForRequest(req);
    const currentRole = isAdmin(user) ? 'admin' : isTrainer(user) ? 'trainer' : null;
    const now = Date.now();
    if (!device || !pinSession || device.activeSessionId !== sessionId || !cookieDevice || cookieDevice.id !== sharedDeviceId ||
        pinSession.expiresAt <= now || !Number.isFinite(pinSession.lastActivityAt) || now - pinSession.lastActivityAt >= 15 * 60_000 ||
        +exp !== pinSession.expiresAt || !currentRole || role !== currentRole || pinSession.role !== role || issuedAt !== pinSession.issuedAt) return null;
    claims = { authLevel, sharedDeviceId, sessionId, role, issuedAt, strongUntil: pinSession.strongUntil || 0 };
  }
  // Keep existing route handlers' writes attached to the actual db user while exposing
  // request-specific auth claims without leaking those fields into db.json.
  return new Proxy(user, {
    get(target, key, receiver) { if (Object.prototype.hasOwnProperty.call(claims, key)) return claims[key]; return Reflect.get(target, key, receiver); },
    set(target, key, value, receiver) { return Reflect.set(target, key, value, receiver); }
  });
}
// Guard for /api/admin/* — resolves the caller and 401/403s if they aren't an admin.
function requireAdmin(req, res) {
  const user = readSession(req);
  if (!user) { json(res, 401, { error: 'no has iniciado sesión' }); return null; }
  if (!isAdmin(user)) { json(res, 403, { error: 'prohibido' }); return null; }
  return user;
}
// Guard for /api/trainer/* — resolves the caller and 401/403s if they aren't a trainer (or admin).
function requireTrainer(req, res) {
  const user = readSession(req);
  if (!user) { json(res, 401, { error: 'no has iniciado sesión' }); return null; }
  if (!isTrainer(user)) { json(res, 403, { error: 'prohibido' }); return null; }
  return user;
}
// V3 routine/program versioning: lib/plan-versions.js (shared with platform-hub/routines.js, F38).
function sessionCookie(user, claims = {}) {
  const maxAge = claims.authLevel === 'pin' ? Math.floor((claims.exp - Date.now()) / 1000) : SESSION_DAYS * 86400;
  return `gymsid=${makeSession(user, claims)}; Path=/; Max-Age=${maxAge}; HttpOnly;${SECURE} SameSite=Lax`;
}
const clearCookie = `gymsid=; Path=/; Max-Age=0; HttpOnly;${SECURE} SameSite=Lax`;
// A passkey sign-in (or recovery, or an approved QR link) gets a session record and a cookie that names it.
function newSession(req, user, { via = 'passkey', credId = null } = {}) {
  const now = Date.now();
  const record = {
    id: crypto.randomBytes(9).toString('base64url'), userId: user.id, platform: deviceLabel(req.headers['user-agent']), via,
    createdAt: new Date(now).toISOString(), lastUsedAt: new Date(now).toISOString(), expiresAt: now + SESSION_DAYS * 86400000,
    ...(credId ? { credHandle: credHandle(credId) } : {}),
  };
  db.deviceSessions.push(record);
  pruneSessions(user.id);
  saveDb();   // the record must be on disk before the cookie that names it leaves, or a restart would sign everyone out
  return sessionCookie(user, { authLevel: 'passkey', exp: record.expiresAt, issuedAt: now, sid: record.id });
}
// A Platform SSO sign-in: a short-lived, revocable session record (via: 'sso'). It is member-level and never satisfies a passkey check.
const SSO_SESSION_MS = 12 * 3600_000;
function newSsoSession(req, user) {
  const now = Date.now();
  // One live sso session per person: a new sign-in retires the previous one, so repeated sign-ins never crowd out passkey sessions.
  for (const old of db.deviceSessions) if (old.userId === user.id && old.via === 'sso' && !old.revokedAt) old.revokedAt = new Date(now).toISOString();
  const record = {
    id: crypto.randomBytes(9).toString('base64url'), userId: user.id, platform: deviceLabel(req.headers['user-agent']), via: 'sso',
    createdAt: new Date(now).toISOString(), lastUsedAt: new Date(now).toISOString(), expiresAt: now + SSO_SESSION_MS,
  };
  db.deviceSessions.push(record);
  pruneSessions(user.id);
  saveDb();
  return `gymsid=${makeSession(user, { authLevel: 'sso', exp: record.expiresAt, issuedAt: now, sid: record.id })}; Path=/; Max-Age=${SSO_SESSION_MS / 1000}; HttpOnly;${SECURE} SameSite=Lax`;
}
// Expired records go, long-revoked ones go, and one person never keeps more than SESSIONS_PER_PERSON (the oldest-used are dropped first).
function pruneSessions(userId) {
  const now = Date.now();
  db.deviceSessions = db.deviceSessions.filter(x => x.expiresAt > now - 7 * 86400000 && !(x.revokedAt && now - Date.parse(x.revokedAt) > 30 * 86400000));
  const mine = db.deviceSessions.filter(x => x.userId === userId && !x.revokedAt).sort((a, b) => Date.parse(a.lastUsedAt) - Date.parse(b.lastUsedAt));
  for (const old of mine.slice(0, Math.max(0, mine.length - SESSIONS_PER_PERSON))) old.revokedAt = new Date().toISOString();
}
const sessionIsLive = x => !x.revokedAt && x.expiresAt > Date.now();
function revokeDeviceSessions(userId, { exceptId = null, credHandleOf = null } = {}) {
  const at = new Date().toISOString(); let n = 0;
  for (const x of db.deviceSessions) {
    if (x.userId !== userId || x.revokedAt || x.id === exceptId) continue;
    if (credHandleOf && x.credHandle !== credHandleOf) continue;
    x.revokedAt = at; n++;
  }
  return n;
}
const sharedDeviceCookie = token => `j2shared=${token}; Path=/; Max-Age=${365 * 86400}; HttpOnly;${SECURE} SameSite=Strict`;
const clearSharedDeviceCookie = `j2shared=; Path=/; Max-Age=0; HttpOnly;${SECURE} SameSite=Strict`;

/* ---------- challenge store (in-memory, 5 min TTL) ---------- */
const challenges = new Map(); // cid -> {challenge, name?, uid?, exp}
function putChallenge(data) {
  const cid = crypto.randomBytes(16).toString('base64url');
  challenges.set(cid, { ...data, exp: Date.now() + 5 * 60000 });
  return cid;
}
function takeChallenge(cid) {
  const c = challenges.get(cid);
  challenges.delete(cid);
  if (!c || c.exp < Date.now()) return null;
  return c;
}
setInterval(() => { for (const [k, v] of challenges) if (v.exp < Date.now()) challenges.delete(k); }, 60000).unref();

// Public auth routes: per-IP limits (bunker/rate-limit.js's authLimiters) plus a hard ceiling on
// outstanding challenges, so a distributed flood can't grow the map without bound either.
const authLimits = authLimiters();
const MAX_OPEN_CHALLENGES = 10000;
function authGate(req, res, limiter, { countNow = false } = {}) {
  const ip = bunkerClientIp(req);
  const attempt = limiter.check(ip);
  if (!attempt.allowed) { json(res, 429, { error: 'demasiados intentos; espera un momento' }, { 'Retry-After': String(attempt.retryAfter) }); return null; }
  if (countNow) limiter.fail(ip);
  return ip;
}
function challengeGate(req, res) {
  if (!authGate(req, res, authLimits.challenge, { countNow: true })) return false;
  if (challenges.size >= MAX_OPEN_CHALLENGES) { json(res, 503, { error: 'servicio ocupado; inténtalo en un momento' }, { 'Retry-After': '30' }); return false; }
  return true;
}
/* ---------- passkey management: ownership, step-up ---------- */
// A fresh passkey assertion (user verification required) proves a person is still there. The token it earns is signed, bound to the person and
// to one purpose, and lives five minutes: it gates the actions that would let a stolen session dig in (adding or removing a passkey).
const STEP_UP_MS = 5 * 60_000;
const STEP_UP_PURPOSES = ['passkeys', 'device-link', 'platform-link-issue', 'admin-promote'];
function stepUpToken(user, purpose) {
  const expiresAt = Date.now() + STEP_UP_MS;
  return { token: sign(`stepup.${user.id}:${expiresAt}:${purpose}`), expiresAt };
}
function stepUpValid(req, user, purpose) {
  const tok = String(req.headers['x-step-up'] || '');
  const payload = tok && verifySig(tok);
  if (!payload) return false;
  const [who, exp, p] = payload.split(':');
  return who === `stepup.${user.id}` && Number(exp) > Date.now() && p === purpose;
}
// A step-up for a high-impact action is spent by using it: the same token cannot authorise a second issuance.
const spentStepUps = new Map();
function consumeStepUp(req, user, purpose) {
  if (!stepUpValid(req, user, purpose)) return false;
  const token = String(req.headers['x-step-up']);
  const now = Date.now();
  for (const [spent, until] of spentStepUps) if (until <= now) spentStepUps.delete(spent);
  if (spentStepUps.has(token)) return false;
  spentStepUps.set(token, now + STEP_UP_MS + 1000);
  return true;
}
function requireStepUp(req, res, user, purpose) {
  if (stepUpValid(req, user, purpose)) return true;
  json(res, 403, { error: 'confirma con tu passkey para continuar', code: 'step_up_required' });
  return false;
}
// Passkeys and devices are managed from a passkey session only: a shared-computer PIN session never edits the keys it was granted by.
function requirePasskeySession(req, res) {
  const user = readSession(req);
  if (!user) { json(res, 401, { error: 'no has iniciado sesión' }); return null; }
  if (user.authLevel !== 'passkey') { json(res, 403, { error: 'esta acción requiere iniciar sesión con passkey', code: 'passkey_required' }); return null; }
  return user;
}
const credHandle = id => crypto.createHash('sha256').update(String(id)).digest('base64url').slice(0, 16);
const passkeyView = c => ({ id: credHandle(c.id), name: c.name || null, createdAt: c.createdAt || null, lastUsedAt: c.lastUsedAt || null, transports: c.transports || [], legacy: !c.createdAt });
const MAX_PASSKEYS = 10;

// Device linking by QR (lib/device-link.js): pending links live in memory only, three minutes, approved once, claimed once.
const deviceLinks = createLinkStore();
setInterval(() => deviceLinks.sweep(), 60000).unref();

// Verify routes count only failed attempts (any 4xx/5xx the handler answers with).
// Login CSRF: a prepared, valid sign-in of someone else's account must not be accepted from another website. A cross-site form can only send
// text/plain, urlencoded or multipart (no preflight), and a browser always states its Origin on a cross-origin fetch, so JSON is required and an
// Origin, when there is one, must be ours. The Android shell loads the app from ORIGIN itself. Checked before the limiter: these are not the visitor's tries.
const APP_ORIGIN = new URL(ORIGIN).origin;
function fromThisApp(req) {
  const type = String(req.headers['content-type'] || '').split(';', 1)[0].trim().toLowerCase();
  const origin = req.headers.origin;
  return type === 'application/json' && (origin === undefined || origin === APP_ORIGIN);
}
const verifyGate = handler => async (req, res) => {
  if (!fromThisApp(req)) return json(res, 403, { error: 'origen no permitido', code: 'origin_rejected' });
  const ip = authGate(req, res, authLimits.verify);
  if (!ip) return;
  await handler(req, res);
  if (res.statusCode >= 400) authLimits.verify.fail(ip);
};

// The shared-device flow uses the existing WebAuthn keys and challenge store. A passkey session
// is the trust root; PIN sessions can regain strong authority only through a fresh assertion.
async function staffPasskeyOptions(req, res, { user, purpose, subjectId = null }) {
  if (!challengeGate(req, res)) return null;
  const credentials = db.creds.filter(c => c.userId === user.id);
  if (!credentials.length) return json(res, 409, { error: 'esta cuenta no tiene passkeys registradas' });
  const options = await generateAuthenticationOptions({
    rpID: RP_ID, userVerification: 'required',
    allowCredentials: credentials.map(c => ({ id: c.id, transports: c.transports || [] }))
  });
  const cid = putChallenge({ challenge: options.challenge, uid: user.id, purpose, subjectId });
  json(res, 200, { cid, options });
}
async function verifyStaffPasskey(req, res, body, { purpose, subjectId = null }) {
  const ip = authGate(req, res, authLimits.verify);
  if (!ip) return null;
  const fail = (status, payload) => { authLimits.verify.fail(ip); json(res, status, payload); return null; };
  const user = readSession(req);
  if (!user) return fail(401, { error: 'no has iniciado sesión' });
  const challenge = takeChallenge(body.cid);
  if (!challenge || challenge.uid !== user.id || challenge.purpose !== purpose || (challenge.subjectId || null) !== subjectId) {
    return fail(400, { error: 'el desafío ha caducado — inténtalo de nuevo' });
  }
  const cred = db.creds.find(c => c.id === body.credential?.id && c.userId === user.id);
  if (!cred) return fail(403, { error: 'esa passkey no pertenece a esta cuenta' });
  let verification;
  try {
    verification = await verifyAuthenticationResponse({
      response: body.credential, expectedChallenge: challenge.challenge,
      expectedOrigin: WEBAUTHN_ORIGINS, expectedRPID: RP_ID, requireUserVerification: true,
      credential: { id: cred.id, publicKey: b64uToBuf(cred.publicKey), counter: cred.counter, transports: cred.transports || [] }
    });
  } catch { return fail(400, { error: 'no se pudo verificar la passkey' }); }
  if (!verification.verified) return fail(400, { error: 'no verificado' });
  cred.counter = verification.authenticationInfo.newCounter;
  authLimits.verify.success(ip);
  saveDb();
  return user;
}
function requireSharedDevice(req, res) {
  const device = deviceForRequest(req);
  if (!device) { json(res, 403, { error: 'este ordenador no está autorizado para acceso de entrenadores' }); return null; }
  return device;
}
function requireStrongAuth(req, res, key = null) {
  const user = readSession(req);
  if (!user) { json(res, 401, { error: 'no has iniciado sesión' }); return null; }
  if (user.authLevel === 'sso' || (user.authLevel === 'pin' && !(user.strongUntil > Date.now()))) {
    // F9o: a linked staff session of 2J Hub may confirm this action with its 2J Hub passkey (closed list; only with the switch on).
    const staffStepUp = key && platformHub.staffStepUp.offered(req, key) ? { staffStepUp: true } : {};
    json(res, 403, { error: 'confirma con tu passkey para continuar', code: 'passkey_required', ...staffStepUp }); return null;
  }
  return user;
}
const STRONG_AUTH_ACTIONS = new Set([
  'POST /api/me/delete', 'POST /api/logout/all', 'POST /api/admin/user/role', 'POST /api/admin/user/disable',
  'POST /api/admin/user/trainer', 'POST /api/admin/user/recovery-link',
  'POST /api/admin/invites/new', 'POST /api/admin/invites/revoke',
]);
const requiresStrongAuth = key => STRONG_AUTH_ACTIONS.has(key);
const pinLoginIpLimiter = authLimiters().verify;
const DUMMY_STAFF_PIN = await hashStaffPin('684205');

/* ---------- helpers ---------- */
function json(res, code, obj, extraHeaders) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...(extraHeaders || {}) });
  res.end(body);
}
function socialFriends(a, b) {
  return friendsStore.friendIdsOf(b).includes(a) && !friendsStore.isBlocked(a, b) && !friendsStore.isBlocked(b, a);
}
const socialLimiter = createLimiter();
const socialLimit = (uid, bucket, max, windowMs) => socialLimiter.hit(uid + ':' + bucket, max, windowMs);
// Answers 429 and returns true when this person is going too fast on that bucket(s).
function throttled(res, user, ...buckets) {
  for (const [bucket, max, windowMs] of buckets) {
    const r = socialLimit(user.id, bucket, max, windowMs);
    if (!r.ok) { json(res, 429, { error: 'vas demasiado rápido; espera un momento', code: 'rate_limited' }, { 'Retry-After': String(r.retryAfter) }); return true; }
  }
  return false;
}
// A block cuts every social surface in both directions. Admins keep seeing everything (they moderate); nobody else sees or touches content from
// somebody they blocked or who blocked them.
const blockedBetween = (a, b) => !!a && !!b && a !== b && (friendsStore.isBlocked(a, b) || friendsStore.isBlocked(b, a));
const hiddenByBlock = (viewer, otherId) => !isAdmin(viewer) && blockedBetween(viewer.id, otherId);
// The admin's switches ("Funciones de la app") are enforced here, not only in the UI. Privacy preferences stay reachable whatever is switched off.
function featureOfRoute(p) {
  if (p.startsWith('/api/chat/')) return 'chat';
  if (p === '/api/friends' || p.startsWith('/api/friends/') || p === '/api/social/profile') return 'friends';
  if (p.startsWith('/api/social/challenges') || p.startsWith('/api/social/goals')) return 'challenges';
  if (p === '/api/social/preferences') return null;
  if (p.startsWith('/api/social/')) return 'social';
  return null;
}
function canViewSocialShare(user, authorId, kind) {
  if (user.id !== authorId && blockedBetween(user.id, authorId)) return false;
  return canViewSharedContent({ authorId, viewerId: user.id, kind, privacy: notificationStore.privacyFor(authorId), isFriend: socialFriends });
}
// The optional numbers a member may add to a shared workout. Only what they ticked, only numbers computed here from the workout itself:
// body weight, measurements, health, notes and check-ins have no path into this object.
function workoutExtras(w, S, include) {
  const want = new Set(Array.isArray(include) ? include : []);
  const out = {};
  const sets = (w.entries || []).flatMap(e => e.sets || []).filter(x => x && x.done && x.type !== 'warmup');
  if (want.has('duration')) { const m = Math.round((Number(w.end) - Number(w.start)) / 60000); if (m > 0 && m < 1440) out.duration = m; }
  if (want.has('volume')) {
    const v = Number.isFinite(Number(w.vol)) && Number(w.vol) > 0 ? Number(w.vol) : sets.reduce((n, x) => n + (Number(x.w) > 0 && Number(x.r) > 0 ? Number(x.w) * Number(x.r) : 0), 0);
    if (v > 0) { out.volume = Math.round(v); out.unit = S?.unit === 'lb' ? 'lb' : 'kg'; }
  }
  if (want.has('prs')) { const n = Array.isArray(w.prs) ? w.prs.length : 0; if (n) out.prs = n; }
  if (want.has('cardio')) { const m = sets.reduce((n, x) => n + (Number(x.min) > 0 && x.speed != null ? Number(x.min) : 0), 0); if (m > 0) out.cardio = Math.round(m); }
  return Object.keys(out).length ? out : null;
}
function resolveShareTarget(ownerId, kind, targetId, include) {
  const u = db.users.find(x => x.id === ownerId);
  if (!u) return null;
  const clean = value => String(value || '').replace(/[\u0000-\u001f]/g, '').slice(0, 90);
  if (kind === 'workout') {
    const w = readState(ownerId)?.workouts?.find(x => x.id === targetId);
    if (!w) return null;
    const sets = (w.entries || []).flatMap(e => e.sets || []).filter(s => s.done).length;
    const extras = workoutExtras(w, readState(ownerId), include);
    return { title: clean(w.name) || 'Workout completed', metric: `${sets} sets · ${(w.entries || []).length} exercises`, date: clean(w.d), ...(extras ? { extras } : {}) };
  }
  if (kind === 'achievement') {
    const badge = readState(ownerId)?.badges?.[targetId];
    if (!badge?.unlockedAt) return null;
    return { title: 'Achievement unlocked', metric: '2J badge', date: clean(String(badge.unlockedAt).slice(0, 10)) };
  }
  if (kind === 'streak') {
    const workouts = readState(ownerId)?.workouts || [];
    const weeks = [...new Set(workouts.map(w => { const d = new Date(`${w.d}T12:00:00Z`); if (Number.isNaN(+d)) return ''; const day = (d.getUTCDay() + 6) % 7; d.setUTCDate(d.getUTCDate() - day); return d.toISOString().slice(0, 10); }).filter(Boolean))].sort().reverse();
    if (!weeks.length) return null;
    const currentWeek = new Date(); const day = (currentWeek.getUTCDay() + 6) % 7; currentWeek.setUTCHours(0, 0, 0, 0); currentWeek.setUTCDate(currentWeek.getUTCDate() - day);
    if (weeks[0] !== currentWeek.toISOString().slice(0, 10)) return null;
    let count = 1;
    for (let i = 1; i < weeks.length; i++) { const prev = new Date(`${weeks[i - 1]}T12:00:00Z`); prev.setUTCDate(prev.getUTCDate() - 7); if (prev.toISOString().slice(0, 10) !== weeks[i]) break; count++; }
    if (String(count) !== String(targetId)) return null;
    return { title: 'Training streak', metric: `${count} ${count === 1 ? 'week' : 'weeks'}`, date: weeks[0] };
  }
  if (kind === 'record') {
    const post = social.wall.find(x => x.id === targetId && x.authorId === ownerId);
    if (!post) return null;
    return { title: clean(post.exName), metric: clean(post.mode === 'reps' ? `${post.value?.w} kg × ${post.value?.r}` : post.mode === 'time' ? `${post.value?.sec} sec` : 'Cardio PR'), date: clean(post.sourceDate) };
  }
  if (kind === 'routine' || kind === 'program') {
    const post = social[kind === 'routine' ? 'routines' : 'programs'].find(x => x.id === targetId && x.authorId === ownerId);
    if (!post) return null;
    return { title: clean(post.name), metric: kind === 'routine' ? `${post.ex?.length || 0} exercises` : `${post.routines?.length || 0} routines`, date: clean(new Date(post.createdAt).toISOString().slice(0, 10)) };
  }
  if (kind === 'challenge') {
    const c = social.challenges.find(x => x.id === targetId && (x.authorId === ownerId || x.participants?.includes(ownerId) || canViewSocialShare({ id: ownerId }, x.authorId, 'challenge')));
    if (!c) return null;
    return { title: clean(c.name), metric: c.type === 'frequency' ? `${c.targetWorkouts || 0} workouts` : 'Community challenge', date: clean(c.endDate) };
  }
  return null;
}
// A private snapshot is open to its sender and to the one friend it was sent to (while they are still friends and nobody blocked anybody).
const canOpenPrivateShare = (share, viewer) => !!share.snapshot && (share.authorId === viewer.id || (share.recipientId === viewer.id && socialFriends(share.authorId, viewer.id)));
// Staff removing somebody else's content: one audit event (who it happened to, who did it, what kind, which id, a general reason; never the words) and one notice
// to the author ("removed", with a general reason). Removing your own content is not moderation and leaves nothing here.
function moderationRemoved(actor, authorId, targetType, targetId, reason = 'rules') {
  if (!authorId || authorId === actor.id || !db.users.some(u => u.id === authorId)) return;
  appendSecurityEvent(db, { event: 'content_removed', userId: authorId, actorId: actor.id, meta: { kind: targetType, target: targetId, reason } });
  saveDb();
  notificationStore.create(authorId, { type: 'moderation', target: { kind: 'removed', id: targetType }, deepLink: '/notifications', meta: { reason } });
}
const chatCanRead = makeCanRead({ isTrainer, isFriend: socialFriends, canReachMember: (staff, memberId) => { const m = db.users.find(u => u.id === memberId); return !!m && canAccessMember(staff, m, isAdmin); } });
const COMMENT_HOLDERS = { wall: () => social.wall, topic: () => social.topics, board: () => social.board };
function findComment(id) {
  const [kind, postId, commentId] = String(id).split(':');
  const post = COMMENT_HOLDERS[kind]?.().find(x => x.id === postId);
  const comment = post?.comments?.find(c => c.id === commentId);
  return comment ? { kind, post, comment } : null;
}
const snippet = s => String(s || '').replace(/[\u0000-\u001f]/g, ' ').slice(0, 80);
// The one place a role changes (members, trainers, admins): the protections for ADMIN_UIDS and the last admin, the revocations, the dropped assignments and the audit event.
function changeRole(admin, u, role) {
  if (!['member', 'trainer', 'admin'].includes(role)) return { status: 400, body: { error: 'rol no válido' } };
  const oldRole = isAdmin(u) ? 'admin' : isTrainer(u) ? 'trainer' : 'member';
  // F9e: while Platform decides the staff roles (PLATFORM_HUB_STAFF_ROLES_ENABLED), a linked staff account's role only changes from 2J Hub.
  if (admin?.id !== STAFF_PLATFORM_ACTOR.id && platformHub.staff.governs(u)) return { status: 409, body: { error: 'el rol de esta cuenta lo decide 2J Hub', code: 'role_from_platform' } };
  if (role !== 'admin' && ADMIN_UIDS.includes(u.id)) return { status: 409, body: { error: 'este administrador viene de la configuración del servidor (ADMIN_UIDS)', code: 'admin_by_config' } };
  if (role !== 'admin' && isAdmin(u) && !db.users.some(x => x.id !== u.id && !x.disabled && isAdmin(x))) return { status: 409, body: { error: 'no puede quedar el sistema sin administradores', code: 'last_admin' } };
  if (role === 'admin') { u.admin = true; delete u.trainer; }
  else { delete u.admin; if (role === 'trainer') u.trainer = true; else delete u.trainer; }
  const newRole = isAdmin(u) ? 'admin' : isTrainer(u) ? 'trainer' : 'member';
  if (oldRole !== newRole) { revokeSharedStaffSessions(u.id, admin.id, 'role_changed'); secEvent('role_changed', { userId: u.id, actorId: admin.id, meta: { from: oldRole, to: newRole } }); }
  if (newRole === 'member') dropTrainerAssignments(u.id);
  saveDb();
  return { status: 200, body: { ok: true, id: u.id, role: newRole, admin: isAdmin(u), trainer: isTrainer(u) } };
}
function resolveReportedContent(viewer, type, id) {
  if (type === 'message') {
    const [threadId, messageId] = String(id).split(':');
    const thread = chatStore.findThread(threadId), m = chatStore.findMessage(threadId, messageId);
    if (!thread || !m || m.type === 'removed' || m.authorId === viewer.id) return null;
    if (!isAdmin(viewer) && !chatCanRead(thread, viewer)) return null;
    return { id, authorId: m.authorId, authorName: db.users.find(u => u.id === m.authorId)?.name || null, title: m.type === 'share' ? 'Shared content' : snippet(m.text), kind: 'message' };
  }
  if (type === 'comment') {
    const found = findComment(id);
    if (!found || found.comment.authorId === viewer.id) return null;
    const { kind, post, comment } = found;
    if (!isAdmin(viewer)) {
      if (hiddenByBlock(viewer, comment.authorId) || hiddenByBlock(viewer, post.authorId)) return null;
      if (kind === 'wall' && post.authorId !== viewer.id && (!post.public || !canViewSocialShare(viewer, post.authorId, 'pr'))) return null;
    }
    return { id, authorId: comment.authorId, authorName: comment.authorName, title: snippet(comment.text), kind: 'comment' };
  }
  if (type === 'share') {
    const s = sharingStore.findShare(id);
    if (s?.snapshot) return (isAdmin(viewer) || canOpenPrivateShare(s, viewer)) && s.authorId !== viewer.id ? { id: s.id, authorId: s.authorId, authorName: s.authorName, title: snapshotCard(s).title, kind: s.kind } : null;
    const accessKind = s?.kind === 'record' ? 'pr' : ['routine', 'program'].includes(s?.kind) ? 'routine' : ['achievement', 'streak'].includes(s?.kind) ? 'achievement' : s?.kind;
    if (s && !isAdmin(viewer) && !canViewSocialShare(viewer, s.authorId, accessKind)) return null;
    const card = s && resolveShareTarget(s.authorId, s.kind, s.targetId, s.include);
    return s && card ? { id: s.id, authorId: s.authorId, authorName: s.authorName, title: card.title, kind: s.kind } : null;
  }
  const list = ({ wall: social.wall, routine: social.routines, program: social.programs, challenge: social.challenges, topic: social.topics })[type] || [];
  const post = list.find(x => x.id === id);
  if (!post || post.authorId === viewer.id) return null;
  const category = ({ wall: 'pr', routine: 'routine', program: 'program', challenge: 'challenge', topic: 'routine' })[type];
  if (!isAdmin(viewer) && !canViewSocialShare(viewer, post.authorId, category)) return null;
  return { id: post.id, authorId: post.authorId, authorName: post.authorName, title: String(post.name || post.exName || post.title || 'Community post').slice(0, 90), kind: type };
}
function removeReportedContent(type, id, actor, reason) {
  if (type === 'share') {
    const s = sharingStore.findShare(id);
    const ok = sharingStore.deleteShare(id, actor.id, true);
    if (ok && s) moderationRemoved(actor, s.authorId, 'share', id, reason);
    return ok;
  }
  if (type === 'message') {
    const [threadId, messageId] = String(id).split(':');
    const removed = chatStore.removeMessage(threadId, messageId);
    if (!removed) return false;
    moderationRemoved(actor, removed.authorId, 'message', id, reason);
    return true;
  }
  if (type === 'comment') {
    const found = findComment(id);
    if (!found) return false;
    found.post.comments = found.post.comments.filter(c => c.id !== found.comment.id);
    saveSocial();
    moderationRemoved(actor, found.comment.authorId, 'comment', id, reason);
    return true;
  }
  const key = ({ wall: 'wall', routine: 'routines', program: 'programs', challenge: 'challenges', topic: 'topics' })[type];
  if (!key) return false;
  const list = social[key], before = list.length, gone = list.find(x => x.id === id);
  social[key] = list.filter(x => x.id !== id);
  if (social[key].length === before) return false;
  saveSocial();
  if (gone) moderationRemoved(actor, gone.authorId, type, id, reason);
  return true;
}
function readBody(req, maxBytes = MAX_BODY) {
  if (req._body !== undefined) return Promise.resolve(req._body);   // already read once (F9b staff-for-member gate reads it before the handler)
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', d => {
      size += d.length;
      if (size > maxBytes) { reject(new Error('body too large')); req.destroy(); return; }
      chunks.push(d);
    });
    req.on('end', () => {
      try { const parsed = chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}; req._body = parsed; resolve(parsed); }
      catch { reject(new Error('bad json')); }
    });
    req.on('error', reject);
  });
}
const b64uToBuf = s => Buffer.from(s, 'base64url');

/* ---------- live presence (in-memory) ---------- */
// Clients heartbeat /api/activity while a workout is on screen; the admin dashboard reads who's
// live. Purely ephemeral — never persisted. Expires shortly after the last ping.
const presence = new Map();               // uid -> { name, exIdx, exTotal, setsDone, setsTotal, startedAt, updatedAt }
const PRESENCE_TTL = 70000;               // ~3.5× the 20s client heartbeat
function livePresence(uid) {
  const p = presence.get(uid);
  if (!p) return null;
  if (Date.now() - p.updatedAt > PRESENCE_TTL) { presence.delete(uid); return null; }
  return p;
}
setInterval(() => { for (const [k, v] of presence) if (Date.now() - v.updatedAt > PRESENCE_TTL) presence.delete(k); }, 30000).unref();

/* ---------- routes ---------- */
// The ONE rule for every staff route that targets a member: admin → any user; trainer → every member, independent of assignedTrainers. Staff accounts remain outside
// the trainer's member scope; unknown ids answer 403 to trainers and 404 to admins.
function memberFor(res, staff, memberId, notFound) {
  const m = db.users.find(x => x.id === String(memberId || ''));
  if (!m && isAdmin(staff)) { json(res, 404, { error: notFound }); return null; }
  if (!m || !canAccessMember(staff, m, isAdmin)) { json(res, 403, { error: 'prohibido' }); return null; }
  return m;
}
// Coach & Seguimiento PRO V3 (api/lib/coach-followup-routes.js): staff-only, all-member trainer scope, roster-side private data.
const coachDeps = { db, json, readBody, requireTrainer, requireAdmin, isAdmin, isTrainer, saveDb, readState, encryptAtRest, decryptAtRest, info: FOLLOWUP_PRIVATE_CRYPTO_INFO, ai: followUpAI, cycleView };
// Optional explicit list of the reverse proxies in front of the API (see bunker/rate-limit.js). Unset keeps the legacy "private peer" rule; an invalid value stops the start-up.
setTrustedProxies(parseTrustedProxies(process.env.TRUSTED_PROXIES));
const ssoLimiter = new AttemptLimiter({ limit: 20, windowMs: 60000, blockMs: 60000 });
const platformIntegration = createPlatformIntegration({
  config: PLATFORM_INTEGRATION_CONFIG, db, saveDb, secEvent, json, readBody, readSession, requireAdmin, isTrainer,
  proofStore: platformProofStore, origin: new URL(ORIGIN).origin, newSsoSession, secureCookie: SECURE !== '', isEnvAdmin: id => ADMIN_UIDS.includes(id),
  // Its own limiter: SSO failures must never lock people out of passkey login, nor an SSO success reset the login limiter.
  rateLimit: { gate: (req, res) => authGate(req, res, ssoLimiter), fail: ip => ssoLimiter.fail(ip) },
  retainDelivered: PLATFORM_HUB_CONFIG.enforcementEnabled, enforcementEnabled: PLATFORM_HUB_CONFIG.enforcementEnabled,
});
const assistedLink = createAssistedLink({
  config: { enabled: PLATFORM_ASSISTED_LINK_ENABLED, issuers: PLATFORM_LINK_ISSUERS, ledgerFile: path.join(DATA, 'platform-link-ledger.jsonl'), ledgerKey: process.env.PLATFORM_LINK_LEDGER_KEY || '' },
  db, saveDb, json, readBody, requireStaff: requireTrainer, requirePasskeySession,
    store: platformProofStore,
  stepUp: { valid: (req, user) => stepUpValid(req, user, ASSIST_STEP_UP), consume: (req, user) => consumeStepUp(req, user, ASSIST_STEP_UP) },
});
if (PLATFORM_ASSISTED_LINK_ENABLED && !PLATFORM_LINK_ISSUERS.length) console.warn('[platform-link] assisted activation is enabled but PLATFORM_LINK_ISSUERS is empty: nobody can issue');
const platformLinkRoutes = createPlatformLinkRoutes({
  assisted: assistedLink,
  config: { lifecycleEnabled: PLATFORM_LINK_LIFECYCLE_ENABLED, provisioningEnabled: PLATFORM_PROVISIONING_ENABLED, signalsEnabled: PLATFORM_SIGNALS_ENABLED },
  db, saveDb, secEvent, json, store: platformProofStore, serviceKeys: PLATFORM_SERVICE_AUTH_KEYS,
  revokeSsoSessions: platformIntegration.revokeSsoSessions, applySignal: platformIntegration.applySignal, generateUsername,
});
const platformHub = createPlatformHub({
  hub: PLATFORM_HUB_CONFIG, integrationConfig: PLATFORM_INTEGRATION_CONFIG,
  db, saveDb, secEvent, json, readBody, readSession, newSsoSession, integration: platformIntegration, isEnvAdmin: id => ADMIN_UIDS.includes(id),
  isStaff: isTrainer,   // F9d: trainers and admins (incl. ADMIN_UIDS) are never affected by PLATFORM_LOGIN_RETIRED
  // F9e (inert unless PLATFORM_HUB_STAFF_ROLES_ENABLED): staff roles from Platform, through the same changeRole and its protections.
  isAdmin, changeRole, envAdminIds: ADMIN_UIDS,
  revokeSsoStaffSessions: userId => { const at = new Date().toISOString(); for (const x of db.deviceSessions) if (x.userId === userId && x.via === 'sso' && x.staff === true && !x.revokedAt) x.revokedAt = at; },
  rateLimit: { gate: (req, res) => authGate(req, res, ssoLimiter), fail: ip => ssoLimiter.fail(ip) },
  store: platformProofStore, generateUsername, legacyProvision: platformLinkRoutes['POST /api/platform/v1/provision'],
  // F9c (all inert unless PLATFORM_HUB_SETTINGS_ENABLED): settings from 2J Home and the end-of-link notice after an account erasure.
  readState, writeState, notifications: notificationStore, dataDir: DATA,
});
// F9o: retiring the staff login without the 2J Hub passkey path leaves linked staff without the strong actions (roles, invites, sessions).
if (PLATFORM_HUB_CONFIG.staffLoginRetired && !PLATFORM_HUB_CONFIG.staffStepupEnabled) {
  console.warn('[platform-hub] PLATFORM_STAFF_LOGIN_RETIRED está encendido sin PLATFORM_HUB_STAFF_STEPUP_ENABLED: el personal vinculado no podrá cambiar roles, invitar ni cerrar sus sesiones (solo ADMIN_UIDS con su passkey de Búnker).');
}
// The erasure itself, once the person is proven (Búnker passkey, or a Platform passkey grant for `delete`, F9d-2). Irreversible; clears the cookie.
function eraseNow(res, user) {
  try {
    const hubSubject = platformHub.erasure.before(db.users.find(u => u.id === user.id));   // F9c: null unless the settings switch is on
    const report = eraseMember(erasureDeps(), user.id);
    platformHub.erasure.after(hubSubject);   // F9c: after a SUCCESSFUL erasure only; never blocks or undoes it
    return json(res, 200, { ok: true, report }, { 'Set-Cookie': clearCookie });
  } catch (e) {
    if (e instanceof ErasureError) return json(res, e.status, { error: e.message, code: e.code });
    throw e;
  }
}
const routes = {
  ...platformIntegration.routes,
  ...platformLinkRoutes,
  ...platformHub.routes,          // F9b: same provision key — the contract-F9a handler only with the bridge on, otherwise the one above unchanged
  ...assistedLink.routes,
  ...centerRoutes({ db, json, requireTrainer, isAdmin, isTrainer, readState, stateFingerprint, livePresence }),
  ...coachFollowUpRoutes(coachDeps),
  ...reviewRequestRoutes({ db, json, readSession, isTrainer, readState, saveDb, sendPush }),
  ...nextRoutineRoutes({ json, readBody, requireTrainer, memberFor, isTrainer, readState, ai: nextRoutineAI, sendPush }),
  ...followUpV2Routes({ db, json, readBody, readSession, requireAdmin, requireTrainer, isAdmin, isTrainer, saveDb, readState, dataDir: DATA, followupPhotosDir,
    existingTimeline: (member, S) => {
      const encrypted = member.followUp?.privateNotesEncrypted;
      let priv = emptyPrivate();
      if (encrypted) { try { priv = normalizePrivate(decryptAtRest(encrypted, FOLLOWUP_PRIVATE_CRYPTO_INFO)) || emptyPrivate(); } catch { priv = emptyPrivate(); } }
      const names = Object.fromEntries(db.users.filter(isTrainer).map(u => [u.id, u.name]));
      return followupProfessionalTimeline({ S, f: member.followUp, priv, names, limit: 80 });
    } }),
  ...sharedStaffRoutes({
    db, json, readBody, readSession, requireAdmin, requireSharedDevice, isAdmin, isTrainer,
    deviceForRequest, deviceTokenHash: sharedDeviceTokenHash, sessionCookie, clearCookie,
    sharedDeviceCookie, staffPasskeyOptions, verifyStaffPasskey, pinLimiter,
    pinLoginGate: (req, res) => authGate(req, res, pinLoginIpLimiter),
    pinLoginFailure: ip => pinLoginIpLimiter.fail(ip), pinLoginSuccess: ip => pinLoginIpLimiter.success(ip),
    dummyPin: DUMMY_STAFF_PIN, saveDb
  }),
  ...createPlatformProofRoutes({
    json, readSession, store: platformProofStore, users: () => db.users, readState, stateFingerprint,
    issuanceEnabled: PLATFORM_PROOF_ISSUANCE_ENABLED,
    exchangeEnabled: PLATFORM_PROOF_EXCHANGE_ENABLED,
    reconciliationEnabled: PLATFORM_PROOF_RECONCILIATION_ENABLED,
    trainingSummaryEnabled: PLATFORM_TRAINING_SUMMARY_ENABLED,
    trainingEvolutionEnabled: PLATFORM_TRAINING_EVOLUTION_ENABLED,
    serviceKeys: PLATFORM_SERVICE_AUTH_KEYS,
  }),
  'GET /api/health': async (req, res) => json(res, 200, { ok: true, users: db.users.length }),
  // Operations view for the administrator (docs/SECURITY_OPS_V1.md): backup / restore-rehearsal / deploy marker / disk / recent 5xx. Read-only, no secrets.
  'GET /api/admin/ops': async (req, res) => { if (!requireAdmin(req, res)) return; json(res, 200, opsStatus({ dataDir: DATA, startedAt: STARTED_AT, users: db.users.length, errors: opsErrors.snapshot() })); },

  // Public config the login screen needs before anyone is signed in. `coach` is absent unless
  // the instance has both switched the Coach on and successfully connected a provider — the
  // single flag every piece of Coach UI hangs off, so an unconfigured instance is byte-for-byte
  // the app it was before the feature existed.
  'GET /api/config': async (req, res) => {
    const coach = coachConfig.publicConfig();
    // The gym's other two AIs, each with its own credential: named only when connected, so no button offers what would answer "not configured".
    const ai = { scan: !!auxConfig.publicConfig(), trainer: !!trainerAI.publicConfig() };
    json(res, 200, {
      invite_only: INVITE_ONLY, hiddenExercises: hiddenEx, unavailableEquipment: unavailableEq, ...(coach ? { coach } : {}), ...(ai.scan || ai.trainer ? { ai } : {}),
      gymProfile: { availableEquipment: gymProfileConfig.load() },
      gymInventory: officialGymInventory() || undefined,      // machines, loads and outages of the centre, once an admin has filled them in
      // Gym-wide, like the equipment: the admin's library corrections and the catalogue revision, so
      // every device (and its offline copy) learns about an edit the next time it asks.
      libraryOverlay: libraryAdmin.publicOverlay(), guidedRev: guidedStore.contentRev(),
      strava: stravaConfig.isConfigured(), whoop: whoopConfig.isConfigured(),
      ...platformHub.publicConfig()   // F9b: `platformBridge: true` only while the bridge is on (absent = byte-identical config)
    });
  },

  'GET /api/me': async (req, res) => {
    const user = readSession(req);
    if (!user) return json(res, 401, { error: 'no has iniciado sesión' });
    json(res, 200, { user: {
      id: user.id, name: user.name, username: user.username || null, created: user.created || null,
      avatar: user.avatar || null,
      admin: isAdmin(user), trainer: isTrainer(user),
      strava: !!user.stravaAuth, whoop: !!user.whoopAuth, authLevel: user.authLevel
    } });
  },

  // Public read keeps the official gym context available before login and offline clients can
  // retain the last-known value. Writes are deliberately stricter: only the owner/admin role.
  'POST /api/admin/gym-profile/official': async (req, res) => {
    if (!requireAdmin(req, res)) return;
    const body = await readBody(req);
    if (!Array.isArray(body.availableEquipment) || body.availableEquipment.length > EQUIPMENT.length || body.availableEquipment.some(id => typeof id !== 'string' || !EQUIPMENT.some(e => e.id === id)))
      return json(res, 400, { error: 'equipamiento no válido' });
    if (body.inventory != null && (typeof body.inventory !== 'object' || Array.isArray(body.inventory)))
      return json(res, 400, { error: 'inventario no válido' });
    const availableEquipment = cleanEquipment(body.availableEquipment);
    try {
      const previous = gymProfileConfig.loadInventory();
      let inventory = previous;
      if ('inventory' in body) {
        const next = cleanInventory(body.inventory);
        inventory = next && { ...next, rev: (previous?.rev || 0) + 1 };
        gymProfileConfig.saveWithInventory(availableEquipment, inventory);
      } else gymProfileConfig.save(availableEquipment);
      setOfficialGymEquipment(availableEquipment);
      setOfficialGymInventory(inventory);
      json(res, 200, { ok: true, availableEquipment, ...(inventory ? { inventory } : {}) });
    } catch {
      json(res, 500, { error: 'no se pudo guardar el equipamiento oficial' });
    }
  },

  // Lets someone pick a nicer handle than the auto-generated one — the only thing "Nombre de
  // usuario" friend-adding actually needs from them.
  'POST /api/me/username': async (req, res) => {
    const user = readSession(req);
    if (!user) return json(res, 401, { error: 'no has iniciado sesión' });
    const body = await readBody(req);
    const username = String(body.username || '').trim().toLowerCase();
    if (!/^[a-z0-9_]{3,20}$/.test(username)) return json(res, 400, { error: 'usa 3–20 letras minúsculas, números o guiones bajos' });
    if (db.users.some(u => u.id !== user.id && u.username === username)) return json(res, 409, { error: 'ese nombre de usuario ya está en uso' });
    user.username = username;
    saveDb();
    json(res, 200, { username });
  },

  // Profile photo. body: { avatar: '<dataURL>' } to set one, or { avatar: null } to remove it.
  // Reuses the exact same private-upload storage as a routine/program cover
  // (saveUploadedImage/GET /api/social/media) — an avatar is just another opaque file id, this
  // time stored on the user record instead of on a routine, so it survives in `user` on every
  // login/GET /api/me rather than needing its own sync path.
  'POST /api/me/avatar': async (req, res) => {
    const user = readSession(req);
    if (!user) return json(res, 401, { error: 'no has iniciado sesión' });
    const body = await readBody(req);
    if (body.avatar === null) {
      deleteUploadedImage(user.avatar);
      user.avatar = null;
      saveDb();
      return json(res, 200, { avatar: null });
    }
    try {
      const id = saveUploadedImage(body.avatar);
      const old = user.avatar;
      user.avatar = id;
      saveDb();
      deleteUploadedImage(old);
      json(res, 200, { avatar: id });
    } catch (e) { json(res, 400, { error: e.message }); }
  },

  'POST /api/register/options': async (req, res) => {
    if (!challengeGate(req, res)) return;
    const body = await readBody(req);
    const name = String(body.name || '').trim().slice(0, 60);
    if (!name) return json(res, 400, { error: 'se requiere un nombre' });
    const code = String(body.code || '').trim().toUpperCase();
    if (INVITE_ONLY && !db.invites.some(i => i.code === code && !i.usedBy && !i.revoked))
      return json(res, 403, { error: 'se necesita un código de invitación válido' });
    const uid = crypto.randomBytes(12).toString('base64url');
    const options = await generateRegistrationOptions({
      rpName: RP_NAME, rpID: RP_ID,
      userID: Buffer.from(uid), userName: name, userDisplayName: name,
      attestationType: 'none',
      authenticatorSelection: { residentKey: 'required', userVerification: 'preferred' },
      excludeCredentials: []
    });
    const cid = putChallenge({ challenge: options.challenge, name, uid, code });
    json(res, 200, { cid, options });
  },

  'POST /api/register/verify': verifyGate(async (req, res) => {
    const body = await readBody(req);
    const c = takeChallenge(body.cid);
    if (!c || !c.uid) return json(res, 400, { error: 'el desafío ha caducado — inténtalo de nuevo' });
    let verification;
    try {
      verification = await verifyRegistrationResponse({
        response: body.credential,
        expectedChallenge: c.challenge,
        expectedOrigin: WEBAUTHN_ORIGINS,
        expectedRPID: RP_ID,
        requireUserVerification: false
      });
    } catch (e) { return json(res, 400, { error: 'verificación fallida: ' + e.message }); }
    if (!verification.verified) return json(res, 400, { error: 'no verificado' });
    const { credential } = verification.registrationInfo;
    if (db.creds.find(x => x.id === credential.id)) return json(res, 409, { error: 'esta credencial ya está registrada' });
    // Re-check the invite at the last moment (it may have been used/revoked since options), then burn it.
    let invite = null;
    if (INVITE_ONLY) {
      invite = db.invites.find(i => i.code === c.code && !i.usedBy && !i.revoked);
      if (!invite) return json(res, 403, { error: 'el código de invitación ya no es válido — pide uno nuevo' });
    }
    const user = { id: c.uid, name: c.name, created: new Date().toISOString(), username: generateUsername(c.name) };
    if (invite) { user.invitedBy = invite.code; invite.usedBy = user.id; invite.usedAt = user.created; }
    db.users.push(user);
    db.creds.push({
      id: credential.id, userId: user.id,
      publicKey: Buffer.from(credential.publicKey).toString('base64url'),
      counter: credential.counter || 0,
      transports: body.credential?.response?.transports || [],
      name: deviceLabel(req.headers['user-agent']), createdAt: new Date().toISOString()
    });
    secEvent('account_created', { userId: user.id });
    saveDb();
    json(res, 200, { user: {
      id: user.id, name: user.name, username: user.username || null, created: user.created || null,
      avatar: user.avatar || null,
      admin: isAdmin(user), trainer: isTrainer(user),
      strava: !!user.stravaAuth, whoop: !!user.whoopAuth, authLevel: 'passkey'
    } }, { 'Set-Cookie': newSession(req, user, { credId: body.credential?.id }) });
  }),

  'POST /api/login/options': async (req, res) => {
    if (!challengeGate(req, res)) return;
    const options = await generateAuthenticationOptions({
      rpID: RP_ID, userVerification: 'preferred', allowCredentials: []
    });
    const cid = putChallenge({ challenge: options.challenge });
    json(res, 200, { cid, options });
  },

  'POST /api/login/verify': verifyGate(async (req, res) => {
    const body = await readBody(req);
    const c = takeChallenge(body.cid);
    if (!c) return json(res, 400, { error: 'el desafío ha caducado — inténtalo de nuevo' });
    const cred = db.creds.find(x => x.id === body.credential?.id);
    if (!cred) return json(res, 404, { error: 'passkey desconocida — crea un perfil primero' });
    let verification;
    try {
      verification = await verifyAuthenticationResponse({
        response: body.credential,
        expectedChallenge: c.challenge,
        expectedOrigin: WEBAUTHN_ORIGINS,
        expectedRPID: RP_ID,
        requireUserVerification: false,
        credential: {
          id: cred.id,
          publicKey: b64uToBuf(cred.publicKey),
          counter: cred.counter,
          transports: cred.transports
        }
      });
    } catch (e) { secEvent('login_failed', { userId: cred.userId, meta: { reason: 'verification' } }); saveDb(); return json(res, 400, { error: 'verificación fallida: ' + e.message }); }
    if (!verification.verified) { secEvent('login_failed', { userId: cred.userId, meta: { reason: 'not_verified' } }); saveDb(); return json(res, 400, { error: 'no verificado' }); }
    cred.counter = verification.authenticationInfo.newCounter;
    cred.lastUsedAt = new Date().toISOString();
    const user = db.users.find(u => u.id === cred.userId);
    if (!user) { saveDb(); return json(res, 500, { error: 'falta el usuario' }); }
    if (user.disabled) { saveDb(); return json(res, 403, { error: 'esta cuenta ha sido desactivada' }); }
    // F9d: a linked member is sent to 2J Home instead of getting a session here (inert unless PLATFORM_LOGIN_RETIRED). The assertion was
    // verified first, so only the real owner sees it; the counter update above is kept as for any other verified assertion.
    if (platformHub.loginRetire.appliesTo(user)) return platformHub.loginRetire.refuse(res, user, 'passkey');
    // Whether the authenticator verified the person (PIN, biometrics) is recorded, not enforced: it is the data the decision on requireUserVerification needs.
    secEvent('login_ok', { userId: user.id, meta: { uv: !!verification.authenticationInfo.userVerified } });
    saveDb();
    json(res, 200, { user: {
      id: user.id, name: user.name, username: user.username || null, created: user.created || null,
      avatar: user.avatar || null,
      admin: isAdmin(user), trainer: isTrainer(user),
      strava: !!user.stravaAuth, whoop: !!user.whoopAuth, authLevel: 'passkey'
    } }, { 'Set-Cookie': newSession(req, user, { credId: body.credential?.id }) });
  }),

  // ---------- admin-assisted account recovery ----------
  // Passkeys have no "forgotten password" — the one gap that leaves is a member who loses
  // their only device with no synced backup (iCloud Keychain / Google Password Manager cover
  // every other case on their own). This is the deliberate alternative to adding real
  // passwords + email back into the app: a short-lived, single-use, admin-issued token that
  // lets that member register a brand-new passkey onto their EXISTING account in person at the
  // gym, instead of creating a second, empty one. Same shape as an invite code, but it grants
  // access to an existing profile rather than creating a fresh one, hence the short expiry.
  // The member-facing half of the flow above: someone locked out taps "I lost my passkey" on
  // the login screen and types their name. This never issues a recovery link itself (only an
  // admin, standing with the member or otherwise sure who they're talking to, does that via
  // POST /api/admin/user/recovery-link) — it just raises a hand. Public/unauthenticated by
  // necessity (the whole point is the caller can't sign in), and deliberately answers the same
  // way whether or not the name matches anyone, so this can't be used to probe the member list.
  'POST /api/recover/request': async (req, res) => {
    if (!authGate(req, res, authLimits.recoveryRequest, { countNow: true })) return;
    const body = await readBody(req);
    const name = String(body.name || '').trim().slice(0, 60);
    if (!name) return json(res, 400, { error: 'escribe tu nombre' });
    const matches = db.users.filter(u => !u.disabled && u.name.trim().toLowerCase() === name.toLowerCase());
    const reqRecord = {
      id: crypto.randomBytes(9).toString('base64url'),
      name, matchedUserId: matches.length === 1 ? matches[0].id : null,
      at: new Date().toISOString(), resolved: false
    };
    db.recoveryRequests.push(reqRecord);
    secEvent('recovery_requested', { userId: reqRecord.matchedUserId });
    saveDb();
    db.users.filter(isAdmin).forEach(a => sendPush(a.id, {
      title: 'Solicitud de recuperación', body: `${name} ha perdido su passkey`,
      tag: 'recovery-request-' + reqRecord.id, url: '#/center?tab=members'
    }));
    json(res, 200, { ok: true });
  },

  'POST /api/recover/options': async (req, res) => {
    if (!challengeGate(req, res)) return;
    const body = await readBody(req);
    const token = String(body.token || '').trim().toUpperCase();
    const rec = db.recoveries.find(r => r.token === token && !r.usedAt && !r.revoked);
    if (!rec || rec.expiresAt < Date.now()) return json(res, 400, { error: 'este enlace de recuperación ya no es válido — pide uno nuevo al personal' });
    const user = db.users.find(u => u.id === rec.userId);
    if (!user) return json(res, 404, { error: 'la cuenta ya no existe' });
    if (user.disabled) return json(res, 403, { error: 'esta cuenta ha sido desactivada' });
    const existing = db.creds.filter(c => c.userId === user.id);
    const options = await generateRegistrationOptions({
      rpName: RP_NAME, rpID: RP_ID,
      userID: Buffer.from(user.id), userName: user.name, userDisplayName: user.name,
      attestationType: 'none',
      authenticatorSelection: { residentKey: 'required', userVerification: 'preferred' },
      // Same device the member lost isn't in this list — this only stops re-registering one
      // they still have (a phone that's fine, a saved passkey on another browser, etc).
      excludeCredentials: existing.map(c => ({ id: c.id, transports: c.transports || [] }))
    });
    const cid = putChallenge({ challenge: options.challenge, uid: user.id, recoveryToken: token });
    json(res, 200, { cid, options, name: user.name });
  },

  'POST /api/recover/verify': verifyGate(async (req, res) => {
    const body = await readBody(req);
    const c = takeChallenge(body.cid);
    if (!c || !c.uid || !c.recoveryToken) return json(res, 400, { error: 'el desafío ha caducado — inténtalo de nuevo' });
    // Re-checked at the last moment — same reasoning as the invite-code re-check: it may have
    // been used or have expired in the seconds since the options were issued.
    const rec = db.recoveries.find(r => r.token === c.recoveryToken && !r.usedAt && !r.revoked);
    if (!rec || rec.expiresAt < Date.now()) return json(res, 400, { error: 'este enlace de recuperación ya no es válido — pide uno nuevo al personal' });
    const user = db.users.find(u => u.id === c.uid);
    if (!user) return json(res, 404, { error: 'la cuenta ya no existe' });
    let verification;
    try {
      verification = await verifyRegistrationResponse({
        response: body.credential,
        expectedChallenge: c.challenge,
        expectedOrigin: WEBAUTHN_ORIGINS,
        expectedRPID: RP_ID,
        requireUserVerification: false
      });
    } catch (e) { return json(res, 400, { error: 'verificación fallida: ' + e.message }); }
    if (!verification.verified) return json(res, 400, { error: 'no verificado' });
    const { credential } = verification.registrationInfo;
    if (db.creds.find(x => x.id === credential.id)) return json(res, 409, { error: 'esta credencial ya está registrada' });
    db.creds.push({
      id: credential.id, userId: user.id,
      publicKey: Buffer.from(credential.publicKey).toString('base64url'),
      counter: credential.counter || 0,
      transports: body.credential?.response?.transports || [],
      name: deviceLabel(req.headers['user-agent']), createdAt: new Date().toISOString()
    });
    // A recovery exists because a device or a passkey is lost, so nothing it could still sign in with may stay valid: every earlier session ends
    // (the session version moves on) and, unless the admin who made the link said the old passkeys are still fine (keepExisting), every earlier
    // passkey of this account is removed. The new passkey is added first and never removed, so the account is never left without a way in.
    const previous = db.creds.filter(c => c.userId === user.id && c.id !== credential.id).length;
    if (rec.revokeOld !== false) db.creds = db.creds.filter(c => c.userId !== user.id || c.id === credential.id);
    endAllSessions(user, rec.createdBy, 'account_recovered');
    rec.usedAt = new Date().toISOString();
    secEvent('recovery_completed', { userId: user.id, actorId: rec.createdBy, meta: { revokedPasskeys: rec.revokeOld !== false ? previous : 0, kept: rec.revokeOld === false, sessionsEnded: true } });
    saveDb();
    json(res, 200, { recovery: { revokedPasskeys: rec.revokeOld !== false ? previous : 0 }, user: {
      id: user.id, name: user.name, username: user.username || null, created: user.created || null,
      avatar: user.avatar || null,
      admin: isAdmin(user), trainer: isTrainer(user),
      strava: !!user.stravaAuth, whoop: !!user.whoopAuth, authLevel: 'passkey'
    } }, { 'Set-Cookie': newSession(req, user, { via: 'recovery', credId: body.credential?.id }) });
  }),

  /* ---------- the member's own passkeys ---------- */
  'GET /api/me/passkeys': async (req, res) => {
    const user = requirePasskeySession(req, res); if (!user) return;
    const mine = db.creds.filter(c => c.userId === user.id).map(passkeyView)
      .sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
    json(res, 200, { passkeys: mine, max: MAX_PASSKEYS });
  },
  'POST /api/me/step-up/options': async (req, res) => {
    const user = requirePasskeySession(req, res); if (!user) return;
    await staffPasskeyOptions(req, res, { user, purpose: 'step-up' });
  },
  'POST /api/me/step-up': async (req, res) => {
    const user = requirePasskeySession(req, res); if (!user) return;
    const body = await readBody(req);
    const purpose = STEP_UP_PURPOSES.includes(body.purpose) ? body.purpose : 'passkeys';
    const verified = await verifyStaffPasskey(req, res, body, { purpose: 'step-up' });
    if (!verified) return;
    secEvent('step_up', { userId: user.id, meta: { purpose } });
    saveDb();
    json(res, 200, stepUpToken(user, purpose));
  },
  // Add another passkey to this very account, from a signed-in session (no admin, no recovery link). Needs a fresh step-up.
  'POST /api/me/passkeys/options': async (req, res) => {
    const user = requirePasskeySession(req, res); if (!user) return;
    if (!requireStepUp(req, res, user, 'passkeys')) return;
    if (!challengeGate(req, res)) return;
    const existing = db.creds.filter(c => c.userId === user.id);
    if (existing.length >= MAX_PASSKEYS) return json(res, 409, { error: 'has alcanzado el máximo de passkeys; elimina alguna primero', code: 'passkey_limit' });
    const options = await generateRegistrationOptions({
      rpName: RP_NAME, rpID: RP_ID,
      userID: Buffer.from(user.id), userName: user.name, userDisplayName: user.name,
      attestationType: 'none',
      authenticatorSelection: { residentKey: 'required', userVerification: 'preferred' },
      excludeCredentials: existing.map(c => ({ id: c.id, transports: c.transports || [] }))
    });
    const cid = putChallenge({ challenge: options.challenge, uid: user.id, purpose: 'add-passkey' });
    json(res, 200, { cid, options });
  },
  'POST /api/me/passkeys/verify': verifyGate(async (req, res) => {
    const user = requirePasskeySession(req, res); if (!user) return;
    if (!requireStepUp(req, res, user, 'passkeys')) return;
    const body = await readBody(req);
    const c = takeChallenge(body.cid);
    if (!c || c.uid !== user.id || c.purpose !== 'add-passkey') return json(res, 400, { error: 'el desafío ha caducado — inténtalo de nuevo' });
    let verification;
    try {
      verification = await verifyRegistrationResponse({ response: body.credential, expectedChallenge: c.challenge, expectedOrigin: WEBAUTHN_ORIGINS, expectedRPID: RP_ID, requireUserVerification: false });
    } catch (e) { return json(res, 400, { error: 'verificación fallida: ' + e.message }); }
    if (!verification.verified) return json(res, 400, { error: 'no verificado' });
    const { credential } = verification.registrationInfo;
    if (db.creds.find(x => x.id === credential.id)) return json(res, 409, { error: 'esta credencial ya está registrada' });
    if (db.creds.filter(x => x.userId === user.id).length >= MAX_PASSKEYS) return json(res, 409, { error: 'has alcanzado el máximo de passkeys', code: 'passkey_limit' });
    const record = {
      id: credential.id, userId: user.id,
      publicKey: Buffer.from(credential.publicKey).toString('base64url'),
      counter: credential.counter || 0,
      transports: body.credential?.response?.transports || [],
      name: cleanName(body.name) || deviceLabel(req.headers['user-agent']), createdAt: new Date().toISOString()
    };
    db.creds.push(record);
    secEvent('passkey_added', { userId: user.id, meta: { handle: credHandle(record.id), platform: deviceLabel(req.headers['user-agent']) } });
    saveDb();
    json(res, 200, { passkey: passkeyView(record) });
  }),
  'POST /api/me/passkeys/rename': async (req, res) => {
    const user = requirePasskeySession(req, res); if (!user) return;
    const body = await readBody(req);
    const cred = db.creds.find(c => c.userId === user.id && credHandle(c.id) === String(body.id || ''));
    if (!cred) return json(res, 404, { error: 'esa passkey no existe' });
    const name = cleanName(body.name);
    if (!name) return json(res, 400, { error: 'escribe un nombre' });
    cred.name = name;
    secEvent('passkey_renamed', { userId: user.id, meta: { handle: credHandle(cred.id) } });
    saveDb();
    json(res, 200, { passkey: passkeyView(cred) });
  },
  // Removing a passkey needs a fresh step-up, and the last one can never be removed: the account must always keep a way in.
  'POST /api/me/passkeys/revoke': async (req, res) => {
    const user = requirePasskeySession(req, res); if (!user) return;
    if (!requireStepUp(req, res, user, 'passkeys')) return;
    const body = await readBody(req);
    const mine = db.creds.filter(c => c.userId === user.id);
    const target = mine.find(c => credHandle(c.id) === String(body.id || ''));
    if (!target) return json(res, 404, { error: 'esa passkey no existe' });
    if (mine.length <= 1) return json(res, 409, { error: 'es tu única passkey: añade otra antes de eliminarla', code: 'last_passkey' });
    db.creds = db.creds.filter(c => c !== target);
    // Whoever signed in with it is signed out too: a removed passkey must not leave its sessions behind.
    const endedSessions = revokeDeviceSessions(user.id, { credHandleOf: credHandle(target.id) });
    secEvent('passkey_revoked', { userId: user.id, meta: { handle: credHandle(target.id), count: endedSessions } });
    saveDb();
    json(res, 200, { ok: true, endedSessions, passkeys: db.creds.filter(c => c.userId === user.id).map(passkeyView) });
  },
  /* ---------- link a device with a QR code ---------- */
  // Device A, signed out: asks for a link and gets a public id (for the QR), a four-digit code to show, and a secret only it keeps.
  'POST /api/link/start': async (req, res) => {
    if (!challengeGate(req, res)) return;
    const link = deviceLinks.start({ platform: deviceLabel(req.headers['user-agent']) });
    if (!link) return json(res, 503, { error: 'servicio ocupado; inténtalo en un momento' }, { 'Retry-After': '30' });
    json(res, 200, link);
  },
  // Device B, signed in with a passkey: what it is being asked to approve (the platform of A and how long is left) — never the code or the secret.
  'GET /api/link/info': async (req, res) => {
    const user = requirePasskeySession(req, res); if (!user) return;
    const ip = authGate(req, res, authLimits.verify); if (!ip) return;
    const info = deviceLinks.info(new URL(req.url, 'http://x').searchParams.get('id') || '');
    if (!info) { authLimits.verify.fail(ip); return json(res, 404, { error: 'este enlace no existe o ha caducado' }); }
    json(res, 200, info);
  },
  // B approves: a fresh passkey step-up for the purpose, plus the code shown on A. Three wrong codes end the link.
  'POST /api/link/approve': verifyGate(async (req, res) => {
    const user = requirePasskeySession(req, res); if (!user) return;
    if (!stepUpValid(req, user, 'device-link')) return json(res, 403, { error: 'confirma con tu passkey para continuar', code: 'step_up_required' });
    const body = await readBody(req);
    const r = deviceLinks.approve(String(body.id || ''), user.id, body.code);
    if (r.error) return json(res, r.status, { error: r.error === 'wrong_code' ? 'el código no coincide' : r.error === 'denied' ? 'demasiados intentos; empieza de nuevo en el otro dispositivo' : r.error === 'taken' ? 'este enlace ya se aprobó' : 'este enlace no existe o ha caducado', code: r.error, ...(r.triesLeft != null ? { triesLeft: r.triesLeft } : {}) });
    json(res, 200, { ok: true });
  }),
  // Device A polls with its secret. Pending → 202; approved → a normal session of the approver's account, handed out once.
  'POST /api/link/claim': verifyGate(async (req, res) => {
    const body = await readBody(req);
    const r = deviceLinks.claim(String(body.id || ''), body.secret);
    if (r.error) return json(res, r.status, { error: 'este enlace no es válido', code: r.error });
    if (r.status === 'pending') return json(res, 202, { status: 'pending' });
    const user = db.users.find(u => u.id === r.userId);
    if (!user || user.disabled) return json(res, 403, { error: 'esta cuenta no está disponible' });
    if (platformHub.loginRetire.appliesTo(user)) return platformHub.loginRetire.refuse(res, user, 'qr');   // F9d: linked members enter from 2J Home
    secEvent('device_linked', { userId: user.id, meta: { platform: r.platform, kind: 'qr' } });
    const cookie = newSession(req, user, { via: 'qr' });
    json(res, 200, { user: {
      id: user.id, name: user.name, username: user.username || null, created: user.created || null, avatar: user.avatar || null,
      admin: isAdmin(user), trainer: isTrainer(user), strava: !!user.stravaAuth, whoop: !!user.whoopAuth, authLevel: 'passkey'
    } }, { 'Set-Cookie': cookie });
  }),

  /* ---------- the member's own sessions / devices ---------- */
  'GET /api/me/sessions': async (req, res) => {
    const user = requirePasskeySession(req, res); if (!user) return;
    const live = db.deviceSessions.filter(x => x.userId === user.id && sessionIsLive(x))
      .sort((a, b) => Date.parse(b.lastUsedAt) - Date.parse(a.lastUsedAt))
      .map(x => ({ id: x.id, platform: x.platform, via: x.via, createdAt: x.createdAt, lastUsedAt: x.lastUsedAt, current: x.id === user.sid }));
    // A cookie made before sessions had records is valid but cannot be listed or ended one by one.
    json(res, 200, { sessions: live, thisSessionListed: !!user.sid });
  },
  'POST /api/me/sessions/revoke': async (req, res) => {
    const user = requirePasskeySession(req, res); if (!user) return;
    const body = await readBody(req);
    const rec = db.deviceSessions.find(x => x.id === String(body.id || '') && x.userId === user.id && sessionIsLive(x));
    if (!rec) return json(res, 404, { error: 'esa sesión no existe o ya terminó' });
    rec.revokedAt = new Date().toISOString();
    secEvent('session_revoked', { userId: user.id, meta: { platform: rec.platform } });
    saveDb();
    json(res, 200, { ok: true, current: rec.id === user.sid }, rec.id === user.sid ? { 'Set-Cookie': clearCookie } : undefined);
  },
  // The member's own security activity (newest first). Somebody else having done it is shown; who is not.
  'GET /api/me/security-events': async (req, res) => {
    const user = readSession(req);
    if (!user) return json(res, 401, { error: 'no has iniciado sesión' });
    json(res, 200, { events: eventsFor(db, user.id, 40) });
  },
  'POST /api/logout': async (req, res) => {
    const user = readSession(req);
    if (user?.authLevel === 'pin') {
      const session = db.sharedStaffSessions.find(s => s.id === user.sessionId && s.active);
      if (session) { session.active = false; session.revokedAt = new Date().toISOString(); }
      const device = db.sharedDevices.find(d => d.id === user.sharedDeviceId);
      if (device?.activeSessionId === user.sessionId) device.activeSessionId = null;
      appendSharedAudit(db, { event: 'staff_locked', deviceId: user.sharedDeviceId, userId: user.id });
      saveDb();
    }
    if (user?.sid) { const rec = db.deviceSessions.find(x => x.id === user.sid); if (rec && !rec.revokedAt) { rec.revokedAt = new Date().toISOString(); saveDb(); } }
    json(res, 200, { ok: true }, { 'Set-Cookie': clearCookie });
  },

  // "Sign out everywhere" — bumps this user's session version, which invalidates every cookie
  // ever issued for the account, on every device, including a copy someone else walked off with.
  // The caller's own cookie is cleared here too, so the browser doing it doesn't sit on a token
  // it no longer accepts. Passkeys are untouched: signing back in works immediately.
  'POST /api/logout/all': async (req, res) => {
    const user = readSession(req);
    if (!user) return json(res, 401, { error: 'no has iniciado sesión' });
    user.sv = sessionVersion(user) + 1;
    db.sharedStaffSessions.filter(s => s.userId === user.id && s.active).forEach(s => { s.active = false; s.revokedAt = new Date().toISOString(); });
    revokeDeviceSessions(user.id);
    secEvent('logout_all', { userId: user.id });
    saveDb();
    json(res, 200, { ok: true }, { 'Set-Cookie': clearCookie });
  },

  /* ---------- the member's own data: export and erasure ---------- */
  // Everything the server holds about the signed-in member, as one JSON download (account, state, chat they wrote, friends, community posts,
  // notifications, shares). No passkey public keys and no other person's text. See lib/account-erasure.js.
  'GET /api/me/export': async (req, res) => {
    const user = readSession(req);
    if (!user) return json(res, 401, { error: 'no has iniciado sesión' });
    // F9d-2: an SSO session reaches here only with a Platform passkey grant for `export`, spent now (one download).
    if (user.authLevel === 'sso' && !platformHub.stepUp.consume(req, user, 'export')) return json(res, 403, { error: 'esta acción requiere iniciar sesión con passkey', code: 'passkey_required' });
    const name = '2jfitness-export-' + (user.username || 'cuenta') + '-' + new Date().toISOString().slice(0, 10) + '.json';
    json(res, 200, exportMember(erasureDeps(), user.id), { 'Content-Disposition': 'attachment; filename="' + name.replace(/[^a-zA-Z0-9._-]/g, '_') + '"' });
  },
  // Erasure needs a FRESH passkey assertion from this very account (a stolen cookie is not enough) plus the typed username. Step 1: challenge.
  'POST /api/me/delete/options': async (req, res) => {
    if (!challengeGate(req, res)) return;
    const user = readSession(req);
    if (!user) return json(res, 401, { error: 'no has iniciado sesión' });
    if (isTrainer(user)) return json(res, 403, { code: 'staff', error: 'las cuentas de administración o entrenador no se pueden borrar desde aquí: un administrador debe quitar antes el rol' });
    const mine = db.creds.filter(c => c.userId === user.id);
    if (!mine.length) return json(res, 409, { error: 'esta cuenta no tiene passkeys con las que confirmar' });
    const options = await generateAuthenticationOptions({
      rpID: RP_ID, userVerification: 'preferred',
      allowCredentials: mine.map(c => ({ id: c.id, transports: c.transports }))
    });
    const cid = putChallenge({ challenge: options.challenge, uid: user.id, purpose: 'delete-account' });
    json(res, 200, { cid, options, confirmWith: user.username || null });
  },
  // Step 2: assertion + typed username. Irreversible; the response clears the cookie.
  'POST /api/me/delete': verifyGate(async (req, res) => {
    const user = readSession(req);
    if (!user) return json(res, 401, { error: 'no has iniciado sesión' });
    const body = await readBody(req);
    if (String(body.confirm || '').trim().toLowerCase() !== String(user.username || '').toLowerCase() || !user.username) return json(res, 400, { error: 'escribe tu nombre de usuario exactamente para confirmar' });
    // F9d-2: a Platform passkey grant for `delete` of THIS session replaces Búnker's own assertion (one use; the typed username still applies).
    if (isTrainer(user) && body.platformStepUp === true) return json(res, 403, { code: 'staff', error: 'las cuentas de administración o entrenador no se pueden borrar desde aquí: un administrador debe quitar antes el rol' });
    if (body.platformStepUp === true || user.authLevel === 'sso') {
      if (!platformHub.stepUp.consume(req, user, 'delete')) return json(res, 403, { error: 'confirma con tu passkey para continuar', code: 'step_up_required' });
      return eraseNow(res, user);
    }
    const c = takeChallenge(body.cid);
    if (!c || c.purpose !== 'delete-account' || c.uid !== user.id) return json(res, 400, { error: 'el desafío ha caducado — inténtalo de nuevo' });
    const cred = db.creds.find(x => x.id === body.credential?.id && x.userId === user.id);
    if (!cred) return json(res, 403, { error: 'esa passkey no pertenece a esta cuenta' });
    let verification;
    try {
      verification = await verifyAuthenticationResponse({
        response: body.credential, expectedChallenge: c.challenge, expectedOrigin: WEBAUTHN_ORIGINS, expectedRPID: RP_ID,
        requireUserVerification: false,
        credential: { id: cred.id, publicKey: b64uToBuf(cred.publicKey), counter: cred.counter, transports: cred.transports }
      });
    } catch (e) { return json(res, 400, { error: 'verificación fallida: ' + e.message }); }
    if (!verification.verified) return json(res, 400, { error: 'no verificado' });
    return eraseNow(res, user);
  }),

  'GET /api/sync': async (req, res) => {
    const user = readSession(req);
    if (!user) return json(res, 401, { error: 'no has iniciado sesión' });
    const owner = new URL(req.url, 'http://x').searchParams.get('owner');
    if (owner && owner !== user.id) return json(res, 403, { error: 'La cuenta cambió', code: 'SYNC_ACCOUNT_CHANGED' });
    json(res, 200, openSync(user.id));
  },
  'POST /api/sync': async (req, res) => {
    const user = readSession(req);
    if (!user) return json(res, 401, { error: 'no has iniciado sesión' });
    const op = await readBody(req);
    if (op.owner && op.owner !== user.id) return json(res, 403, { error: 'La cuenta cambió', code: 'SYNC_ACCOUNT_CHANGED' });
    // The same route writes free personal content and paid subtrees: authorize the CONTENT (platform-sso/state-policy.js), not just the route.
    let platformStripped = [];
    if (['save', 'replace', 'reset'].includes(op.type) && op.state) {
      const verdict = await platformIntegration.authorizeStateWrite(user, op.state, readState(user.id));
      if (verdict.denied.length) return json(res, 403, { error: 'tu cuenta no tiene acceso a esta función', code: 'capability_required', capabilities: verdict.denied.map(item => item.capability), scopes: verdict.denied.map(item => item.scope) });
      op.state = verdict.state; platformStripped = verdict.stripped;
    }
    try { json(res, 200, platformStripped.length ? { ...mutate(user.id, op), platformStripped } : mutate(user.id, op)); }
    catch (e) {
      if (e.status === 409) return json(res, 409, { error: e.message, code: e.code, ...openSync(user.id) });
      throw e;
    }
  },
  'GET /api/data': async (req, res) => {
    const user = readSession(req);
    if (!user) return json(res, 401, { error: 'no has iniciado sesión' });
    json(res, 200, { state: readState(user.id) });
  },

  // v1.3.1 (A1 fix) — a PUT is a full-file write (`writeState(user.id, body.state)` below), and
  // until now the only thing protected from a stale client's own snapshot was `active`. A phone
  // that pulled state before a Bunker finish, or before a trainer re-saved a routine, could sync
  // anything at all afterward and silently erase what the server had gained since — a real,
  // reproduced data-loss bug (see the session's own cross-audit report, item A1).
  //
  // Fixed for exactly the fields that are provably safe to protect without breaking a real,
  // legitimate deletion the OWNER intended:
  //   - workouts: union-merged by id, never shrunk by a normal PUT. A workout the server already
  //     has and this payload doesn't mention survives — the only two ways one is actually removed
  //     server-side now are POST /api/workouts/delete (one at a time, explicit) and `wipe: true`
  //     below (Settings → "Reset everything", a deliberate full wipe). Both are a real signal of
  //     intent; a plain PUT simply not mentioning an id never again is.
  //   - routineVersions/programVersions: exactly like `active` — 100% server-authored (only
  //     POST /api/trainer/member-routine|program ever write them; see snapshotVersionIfChanged),
  //     so no client build has ever had a legitimate reason to send a different value. The
  //     server's own copy always wins, full stop.
  //
  // routines/programs/dayPlan are deliberately NOT touched here: a member can legitimately edit
  // or delete their own routine/program/day-override from their phone, and today's single
  // full-state snapshot gives no reliable way to tell "my own deliberate edit" apart from "my
  // phone is just stale" for those fields without a real per-record version/timestamp the
  // schema doesn't have yet — inventing a silent merge there risks the opposite failure (a
  // trainer's edit looking "stuck" because a member's stale phone keeps winning, or a member's
  // real deletion never sticking). Left as a known gap — see AI_HANDOFF.md.
  'PUT /api/data': async (req, res) => {
    const user = readSession(req);
    if (!user) return json(res, 401, { error: 'no has iniciado sesión' });
    const body = await readBody(req);
    if (!body.state || typeof body.state !== 'object' || Array.isArray(body.state)) return json(res, 400, { error: 'se requiere el estado' });
    delete body.state.active;              // the client never has authority over this field
    {
      const verdict = await platformIntegration.authorizeStateWrite(user, body.state, readState(user.id));
      if (verdict.denied.length) return json(res, 403, { error: 'tu cuenta no tiene acceso a esta función', code: 'capability_required', capabilities: verdict.denied.map(item => item.capability), scopes: verdict.denied.map(item => item.scope) });
      body.state = verdict.state;
    }
    // A normal push still never lets the client SET `active` — but until now it also wiped
    // whatever the server already had there, because this write replaces the whole state file.
    // That silently erased a session the Bunker (or a V3.1-B handoff) had put there, the moment
    // the phone synced anything else at all (E2E finding, Bunker V3.1-B). Carry the server's own
    // current value forward instead of discarding it — not a merge of the rest of the state,
    // just this one field surviving its own deletion. A finished session already wrote `active:
    // null` (not absent) via POST /api/bunker/finish, and `null` is falsy, so this never
    // resurrects one that has already ended.
    const current = readState(user.id);
    if (current?._sync?.enabled) return json(res, 409, { error: 'Actualiza la aplicación: se requiere Sync V2', code: 'SYNC_UPGRADE_REQUIRED' });
    if (current && current.active) body.state.active = current.active;
    // `wipe: true` (Settings → "Reset everything" only) opts OUT of the reconciliation below —
    // the one place a client is deliberately asking for zero workouts/version-history, not
    // merely failing to mention what it doesn't know about yet.
    if (!body.wipe && current) {
      const clientWorkoutIds = new Set((body.state.workouts || []).map(w => w.id));
      const missingWorkouts = (current.workouts || []).filter(w => !clientWorkoutIds.has(w.id));
      if (missingWorkouts.length) {
        body.state.workouts = [...(body.state.workouts || []), ...missingWorkouts].sort((a, b) => (a.d < b.d ? -1 : 1));
      }
      if (current.routineVersions) body.state.routineVersions = current.routineVersions;
      if (current.programVersions) body.state.programVersions = current.programVersions;
    }
    writeState(user.id, body.state);
    json(res, 200, { ok: true, ts: body.state._ts || null });
  },

  // The one explicit, authorized way S.workouts actually shrinks by one now that a normal PUT
  // union-merges it back (see PUT /api/data's own comment) — same shape as POST
  // /api/active/clear: normal cookie session, scoped to the caller's own account, idempotent
  // (deleting an id that's already gone, or never existed, is a harmless no-op).
  'POST /api/workouts/delete': async (req, res) => {
    const user = readSession(req);
    if (!user) return json(res, 401, { error: 'no has iniciado sesión' });
    const body = await readBody(req);
    const id = String(body.id || '');
    if (!id) return json(res, 400, { error: 'falta el id del entreno' });
    const S = readState(user.id);
    if (S?._sync?.enabled) return json(res, 409, { error: 'Se requiere una operación Sync V2', code: 'SYNC_UPGRADE_REQUIRED' });
    if (S) {
      S.workouts = (S.workouts || []).filter(w => w.id !== id);
      writeState(user.id, S);
    }
    json(res, 200, { ok: true });
  },

  'GET /api/push/public-key': async (req, res) => json(res, 200, { key: vapid.publicKey }),

  'POST /api/push/subscribe': async (req, res) => {
    const user = pushSession(req, res);
    if (!user) return;
    const body = await readBody(req, 8192);
    const normalized = normalizePushSubscription(body.subscription, user.id, body.deviceId);
    if (normalized.error) return json(res, 400, { error: 'suscripción no válida' });
    const sub = normalized.subscription;
    upsertPushSubscription(db, sub);
    saveDb();
    json(res, 200, { ok: true, subscriptionId: sub.id });
  },

  'POST /api/push/unsubscribe': async (req, res) => {
    const user = pushSession(req, res);
    if (!user) return;
    const body = await readBody(req, 4096);
    const sub = db.subs.find(item => item.userId === user.id && item.endpoint === body.endpoint);
    if (sub) {
      for (const alert of db.restAlerts) if (alert.subscriptionId === sub.id && ['scheduled', 'sending'].includes(alert.status)) {
        alert.status = 'cancelled'; alert.updatedAt = new Date().toISOString();
      }
    }
    db.subs = db.subs.filter(item => !(item.userId === user.id && item.endpoint === body.endpoint));
    saveDb();
    json(res, 200, { ok: true });
  },

  'POST /api/push/test': async (req, res) => {
    const user = pushSession(req, res);
    if (!user) return;
    if (!restAlertRateLimit(`test:${user.id}`, 3, 10 * 60_000)) return json(res, 429, { error: 'demasiadas pruebas; inténtalo más tarde' });
    await sendPush(user.id, { title: '2J Fitness Center', body: 'Notificación de prueba ✅ — así se ven las alertas.', tag: 'test' });
    json(res, 200, { ok: true });
  },

  'POST /api/rest-alert': async (req, res) => {
    const user = pushSession(req, res);
    if (!user) return;
    const body = await readBody(req, 1024);
    if (!restAlertRateLimit(`schedule:${user.id}`, 40, 60 * 60_000)) return json(res, 429, { error: 'demasiados avisos; inténtalo más tarde' });
    const result = restAlertScheduler.schedule({ userId: user.id, subscriptionId: body.subscriptionId, alertId: body.alertId, endsAt: body.endsAt });
    if (result.error) return json(res, result.error === 'subscription_not_found' ? 404 : 400, { error: result.error });
    json(res, 200, { ok: true, duplicate: result.duplicate });
  },

  'POST /api/rest-alert/cancel': async (req, res) => {
    const user = pushSession(req, res);
    if (!user) return;
    const body = await readBody(req, 1024);
    if (!restAlertRateLimit(`cancel:${user.id}`, 60, 60_000)) return json(res, 429, { error: 'demasiadas solicitudes' });
    const result = restAlertScheduler.cancel({ userId: user.id, subscriptionId: body.subscriptionId, alertId: body.alertId });
    if (result.error) return json(res, 404, { error: result.error });
    json(res, 200, { ok: true, cancelled: result.cancelled });
  },

  'POST /api/rest-alert/test': async (req, res) => {
    const user = pushSession(req, res);
    if (!user) return;
    const body = await readBody(req, 1024);
    const subscriptionId = String(body.subscriptionId || '');
    if (!restAlertRateLimit(`test:${user.id}`, 3, 10 * 60_000)) return json(res, 429, { error: 'máximo 3 pruebas cada 10 minutos' });
    const result = restAlertScheduler.schedule({ userId: user.id, subscriptionId, alertId: crypto.randomUUID(), endsAt: Date.now() + 5000, kind: 'test' });
    if (result.error) return json(res, result.error === 'subscription_not_found' ? 404 : 400, { error: result.error });
    json(res, 200, { ok: true, scheduledFor: result.alert.endsAt });
  },

  'POST /api/push/rest-timer': async (req, res) => {
    const user = readSession(req);
    if (!user) return json(res, 401, { error: 'no has iniciado sesión' });
    const body = await readBody(req);
    const sec = Math.max(1, Math.min(3600, Math.round(+body.seconds || 0)));
    if (!sec) return json(res, 400, { error: 'se requieren los segundos' });
    const exercise = String(body.exercise || '').slice(0, 60).trim() || null;
    scheduleRestTimer(user.id, sec, exercise);
    json(res, 200, { ok: true });
  },

  'POST /api/push/rest-timer/cancel': async (req, res) => {
    const user = readSession(req);
    if (!user) return json(res, 401, { error: 'no has iniciado sesión' });
    cancelRestTimer(user.id);
    json(res, 200, { ok: true });
  },

  // Live-workout heartbeat: client pings while a workout is on screen; { active:false } drops it.
  'POST /api/activity': async (req, res) => {
    const user = readSession(req);
    if (!user) return json(res, 401, { error: 'no has iniciado sesión' });
    const body = await readBody(req);
    if (body.active) {
      presence.set(user.id, {
        name: String(body.name || '').slice(0, 60),
        exIdx: +body.exIdx || 0, exTotal: +body.exTotal || 0,
        setsDone: +body.setsDone || 0, setsTotal: +body.setsTotal || 0,
        startedAt: +body.startedAt || Date.now(),
        updatedAt: Date.now()
      });
    } else presence.delete(user.id);
    json(res, 200, { ok: true });
  },

  /* ---------- admin dashboard ---------- */
  // One row per user, cheap enough for a personal instance (reads each state file once).
  'GET /api/admin/users': async (req, res) => {
    if (!requireAdmin(req, res)) return;
    // The list reads a light derived summary per member (lib/user-summary.js), not every encrypted state file: a stat per file, a decrypt only for the
    // member whose file changed behind the summary's back. lastSync (when the app last synced) and lastWorkoutAt (the newest workout date) are different facts.
    userSummaries.prune(db.users.map(u => u.id));
    const users = db.users.map(u => {
      const sum = userSummaries.summaryFor(u.id, { fingerprint: () => stateFingerprint(u.id), read: () => readState(u.id) });
      const live = livePresence(u.id);
      return {
        id: u.id, name: u.name, created: u.created || null,
        disabled: !!u.disabled, admin: isAdmin(u), trainer: isTrainer(u), invitedBy: u.invitedBy || null,
        role: isAdmin(u) ? 'admin' : isTrainer(u) ? 'trainer' : 'member',
        assignedTrainers: Array.isArray(u.assignedTrainers) ? u.assignedTrainers : [],
        workoutCount: sum.workoutCount, lastWorkoutAt: sum.lastWorkoutAt,
        lastSync: sum.lastSync,
        hasPush: db.subs.some(s => s.userId === u.id),
        live, activeNow: !!live,
        ...(sum.unreadable ? { stateUnreadable: true } : {})
      };
    });
    json(res, 200, { users, invite_only: INVITE_ONLY, now: Date.now() });
  },

  // Drill-down: full workout history + body-weight log for one user.
  'GET /api/admin/user': async (req, res) => {
    if (!requireAdmin(req, res)) return;
    const id = new URL(req.url, 'http://x').searchParams.get('id');
    const u = db.users.find(x => x.id === id);
    if (!u) return json(res, 404, { error: 'ese usuario no existe' });
    const S = readState(u.id) || {};
    const bw = S.bodyweight || [];
    json(res, 200, {
      user: { id: u.id, name: u.name, created: u.created || null, disabled: !!u.disabled, admin: isAdmin(u), trainer: isTrainer(u), invitedBy: u.invitedBy || null, adminByConfig: ADMIN_UIDS.includes(u.id) },
      unit: S.unit || 'kg',
      lastSync: S._ts || null,
      sync: S._sync ? { revision: S._sync.revision, generation: S._sync.generation } : null,
      // Basic profile — set at registration or edited here, read by the AI Coach too
      // (api/coach/payload.js). birthDate stays a date, never a stored age.
      birthDate: S.birthDate || null,
      body: ['female', 'male'].includes(S.body) ? S.body : null,   // null = the member never said
      height: Number.isFinite(S.height) && S.height > 0 ? S.height : null,
      // Muscle priorities (frontend/src/lib/muscle-priority.js slugs) — feed both the quick PPL plan
      // (starter.js's buildPlan, mirrored below) and the AI Coach's exercise selection.
      priorityMuscles: Array.isArray(S.priorityMuscles) ? S.priorityMuscles : [],
      secondaryMuscles: Array.isArray(S.secondaryMuscles) ? S.secondaryMuscles : [],
      // The two per-member toggles POST /api/admin/user/features can flip remotely.
      enableTrainingZones: S.enableTrainingZones !== false,
      enableRpVolumeZones: !!S.enableRpVolumeZones,
      latestWeight: bw.reduce((latest, entry) => !latest || entry.d > latest.d || (entry.d === latest.d && (entry.t || 0) > (latest.t || 0)) ? entry : latest, null),
      // Latest reading per measurement key — see /api/admin/user/measurements. Full history
      // stays on the member's own device; the admin card only needs "what's the number now".
      measurements: Object.fromEntries(
        Object.entries(S.measurements || {}).map(([k, list]) => [k, list.length ? list[list.length - 1] : null])
      ),
      routines: (S.routines || []).map(r => ({ id: r.id, name: r.name, emoji: r.emoji, count: (r.ex || []).length })),
      bodyweight: bw,
      // Newest first for display. Where a member trains outside the centre is theirs: staff see the kind of place, never the name they gave it.
      workouts: (S.workouts || []).map(w => (w?.gym && !['2j', 'home', 'hotel'].includes(w.gym.id) ? { ...w, gym: { id: 'private', type: w.gym.type === 'other' ? 'other' : 'custom' } } : w)).reverse()
    });
  },

  // Staff edit of a member's own basic info — same fields the registration screen and
  // Settings' "Basic info" section collect, just editable by an admin on someone else's
  // profile. Bumping _ts means the member's own device picks this up on next sync exactly
  // like any other change (see pullState's _ts comparison in useStore.js).
  'POST /api/admin/user/profile': async (req, res) => {
    if (!requireAdmin(req, res)) return;
    const body = await readBody(req);
    const u = db.users.find(x => x.id === body.id);
    if (!u) return json(res, 404, { error: 'ese usuario no existe' });
    const S = readState(u.id);
    if (!S) {
      // No synchronized state exists yet; the roster name is a separate db.json field.
      if (body.name !== undefined) {
        const name = String(body.name).trim().slice(0, 60);
        if (!name) return json(res, 400, { error: 'se requiere un nombre' });
        u.name = name; saveDb();
      }
      return json(res, 200, { ok: true });
    }
    const replay = directReceipt(S, body, 'admin-profile');
    if (replay) return json(res, 200, replay);
    if (body.name !== undefined) {
      const name = String(body.name).trim().slice(0, 60);
      if (!name) return json(res, 400, { error: 'se requiere un nombre' });
      u.name = name;
      saveDb();
    }
    if (body.birthDate !== undefined) {
      S.birthDate = body.birthDate && /^\d{4}-\d{2}-\d{2}$/.test(body.birthDate) ? body.birthDate : null;
    }
    if (body.body !== undefined) S.body = ['female', 'male'].includes(body.body) ? body.body : null;
    if (body.height !== undefined) {
      const h = Math.round(Number(body.height));
      S.height = h > 0 && h <= 250 ? h : null;
    }
    // Same 10-slug list as frontend/src/lib/muscle-priority.js's MUSCLES — silently drop anything else
    // rather than reject the whole save, same tolerance the rest of this endpoint gives bad input.
    const MUSCLES = ['quads', 'glutes', 'hamstrings', 'calves', 'chest', 'back', 'shoulders', 'biceps', 'triceps', 'abs'];
    if (body.priorityMuscles !== undefined) {
      S.priorityMuscles = Array.isArray(body.priorityMuscles) ? body.priorityMuscles.filter(m => MUSCLES.includes(m)) : [];
    }
    if (body.secondaryMuscles !== undefined) {
      S.secondaryMuscles = Array.isArray(body.secondaryMuscles) ? body.secondaryMuscles.filter(m => MUSCLES.includes(m)) : [];
    }
    S._ts = Date.now();
    saveDirect(u.id, S, body, 'admin-profile', { ok: true });
    json(res, 200, { ok: true, sync: { revision: S._sync.revision, generation: S._sync.generation } });
  },

  // Admin/trainer switching Training zones or Weekly volume zones on or off for one member
  // remotely (AdminMembers.jsx) — the same two Settings toggles the member has themselves,
  // just reachable from the gym side for someone who'd otherwise never find or use them.
  // body: { id, enableTrainingZones?, enableRpVolumeZones? }.
  'POST /api/admin/user/features': async (req, res) => {
    if (!requireAdmin(req, res)) return;
    const body = await readBody(req);
    const u = db.users.find(x => x.id === body.id);
    if (!u) return json(res, 404, { error: 'ese usuario no existe' });
    const S = readState(u.id);
    if (!S) return json(res, 404, { error: 'este socio aún no ha sincronizado ningún dato' });
    const replay = directReceipt(S, body, 'admin-features');
    if (replay) return json(res, 200, replay);
    if (typeof body.enableTrainingZones === 'boolean') S.enableTrainingZones = body.enableTrainingZones;
    if (typeof body.enableRpVolumeZones === 'boolean') S.enableRpVolumeZones = body.enableRpVolumeZones;
    S._ts = Date.now();
    const result = { ok: true, enableTrainingZones: S.enableTrainingZones !== false, enableRpVolumeZones: !!S.enableRpVolumeZones };
    saveDirect(u.id, S, body, 'admin-features', result);
    json(res, 200, { ...result, sync: { revision: S._sync.revision, generation: S._sync.generation } });
  },

  // Staff entering a bioimpedance scan (this gym's Tanita, typically) straight onto a member's
  // profile — the same S.measurements[key] time series frontend/src/lib/measurements.js reads,
  // just written from the admin side instead of the member's own device. body: { id, values:
  // {key: number, ...}, d? }. `values` may carry any subset of MEASUREMENTS' keys — a scan that
  // only gave a body-fat reading shouldn't force every other field. `d` defaults to today so a
  // same-day re-entry (a mis-typed number, say) overwrites rather than duplicating.
  'POST /api/admin/user/measurements': async (req, res) => {
    if (!requireAdmin(req, res)) return;
    const body = await readBody(req);
    const u = db.users.find(x => x.id === body.id);
    if (!u) return json(res, 404, { error: 'ese usuario no existe' });
    const S = readState(u.id);
    if (!S) return json(res, 400, { error: 'este miembro nunca ha sincronizado — todavía no hay nada donde añadir medidas' });
    const replay = directReceipt(S, body, 'admin-measurements');
    if (replay) return json(res, 200, replay);
    const KEYS = ['neck', 'shoulders', 'chest', 'bicepsL', 'bicepsR', 'forearmL', 'forearmR', 'waist', 'hips',
      'thighL', 'thighR', 'calfL', 'calfR', 'bodyFat', 'muscleMass', 'waterPct', 'visceralFat', 'boneMass',
      'segFatArmL', 'segFatArmR', 'segFatLegL', 'segFatLegR', 'segFatTrunk',
      'segMuscleArmL', 'segMuscleArmR', 'segMuscleLegL', 'segMuscleLegR', 'segMuscleTrunk',
      'skinTriceps', 'skinSubscapular', 'skinSuprailiac', 'skinAbdominal'];
    const iso = /^\d{4}-\d{2}-\d{2}$/.test(body.d || '') ? body.d : new Date().toISOString().slice(0, 10);
    const values = body.values && typeof body.values === 'object' ? body.values : {};
    S.measurements = S.measurements || {};
    let n = 0;
    for (const key of KEYS) {
      const v = values[key];
      if (v === undefined || v === null || v === '') continue;
      const num = Math.round(Number(v) * 10) / 10;
      if (!Number.isFinite(num) || num <= 0) continue;
      const list = S.measurements[key] = S.measurements[key] || [];
      const ex = list.find(x => x.d === iso);
      if (ex) { ex.v = num; ex.t = Date.now(); ex.src = 'staff'; } else list.push({ d: iso, v: num, t: Date.now(), src: 'staff' });
      list.sort((a, b) => (a.d < b.d ? -1 : 1));
      n++;
    }
    // Same upsert-by-date, but onto S.bodyweight (shape {d, w, t}) rather than S.measurements —
    // a bioimpedance scan prints the member's weight too, and BwSheet already writes exactly this
    // shape from the client side.
    const weight = body.weight;
    if (weight !== undefined && weight !== null && weight !== '') {
      const w = Math.round(Number(weight) * 10) / 10;
      if (Number.isFinite(w) && w > 0) {
        S.bodyweight = S.bodyweight || [];
        const ex = S.bodyweight.find(x => x.d === iso);
        if (ex) { ex.w = w; ex.t = Date.now(); ex.src = 'staff'; } else S.bodyweight.push({ d: iso, w, t: Date.now(), src: 'staff' });
        S.bodyweight.sort((a, b) => (a.d < b.d ? -1 : 1));
        n++;
      }
    }
    if (!n) return json(res, 400, { error: 'no se han dado valores válidos' });
    S._ts = Date.now();
    saveDirect(u.id, S, body, 'admin-measurements', { ok: true, saved: n });
    json(res, 200, { ok: true, saved: n, sync: { revision: S._sync.revision, generation: S._sync.generation } });
  },

  /* ---------- Seguimiento V2: staff follow-up (api/lib/followup.js has the access rationale) ---------- */
  // Admin-only (the routine-cycle / routine-reviewed writes below also accept the trainer role), like the rest of /api/admin/user*: it reads nothing GET /api/admin/user doesn't
  // already show, except check-ins, which are included only when the member shared them. The
  // follow-up config lives on the roster entry, never in the member's synced state, so it can't
  // race Sync V2. Nothing here is logged.
  'GET /api/admin/user/followup': async (req, res) => {
    if (!requireAdmin(req, res)) return;
    const id = new URL(req.url, 'http://x').searchParams.get('id');
    const u = db.users.find(x => x.id === id);
    if (!u) return json(res, 404, { error: 'ese usuario no existe' });
    const today = new Date().toISOString().slice(0, 10);
    const f = u.followUp || null;
    const S = readState(u.id) || {};
    const { summary, alerts } = followUpSummary(S, f, today);
    const { privateNotesEncrypted, ...publicFollowUp } = f || {};
    const privateData = privateNotesEncrypted ? decryptAtRest(privateNotesEncrypted, FOLLOWUP_PRIVATE_CRYPTO_INFO) : { notes: '', events: [] };
    // The routine-review cycles the staff can adjust (start / review date, automatic or manual) — see lib/routine-review.js.
    const routineCycles = routineReviews(S, today).map(cycleView);
    // sync = the revision a staff write on this member (e.g. "Rutina revisada") must present, same contract as GET /api/admin/user.
    const privateNotesValid = privateData?.version === 1 && typeof privateData.notes === 'string' && Array.isArray(privateData.events);
    const privateHistory = privateNotesValid ? privateData.events.filter(e => e && typeof e.at === 'string' && typeof e.action === 'string' && typeof e.by === 'string').slice(-5).reverse() : [];
    json(res, 200, { followUp: f && { ...publicFollowUp, keys: templateKeys(f) }, privateNotes: privateNotesValid ? privateData.notes.slice(0, 2000) : '', privateHistory, privateNotesAvailable: !privateNotesEncrypted || privateNotesValid, summary, alerts, routineCycles, sync: S._sync ? { revision: S._sync.revision, generation: S._sync.generation } : null });
  },
  // body: { id, template: basic|intermediate|pro|custom, keys?, cadence: weekly|biweekly|monthly|custom, days?, startedAt? } — or { id, stop: true }.
  'POST /api/admin/user/followup': async (req, res) => {
    if (!requireAdmin(req, res)) return;
    const body = await readBody(req);
    const u = db.users.find(x => x.id === body.id);
    if (!u) return json(res, 404, { error: 'ese usuario no existe' });
    if (body.stop === true) { delete u.followUp; saveDb(); return json(res, 200, { ok: true, followUp: null }); }
    const r = sanitizeFollowUp(body, u.followUp, new Date().toISOString().slice(0, 10));
    if (r.error) return json(res, 400, { error: r.error });
    u.followUp = r.value; saveDb();
    const { privateNotesEncrypted, ...publicFollowUp } = u.followUp;
    json(res, 200, { ok: true, followUp: { ...publicFollowUp, keys: templateKeys(u.followUp) } });
  },
  // This legacy private admin-note surface remains admin-only. Trainers use the separate
  // encrypted Coach V3 note flow; neither surface writes these notes into member state/Sync, AI or Community.
  'POST /api/admin/user/followup/notes': async (req, res) => {
    const admin = requireAdmin(req, res); if (!admin) return;
    const body = await readBody(req);
    const u = db.users.find(x => x.id === body.id);
    if (!u) return json(res, 404, { error: 'ese usuario no existe' });
    if (!u.followUp) return json(res, 400, { error: 'activa el seguimiento antes de guardar notas' });
    if (typeof body.notes !== 'string' || body.notes.length > 2000) return json(res, 400, { error: 'la nota debe tener hasta 2000 caracteres' });
    const current = u.followUp.privateNotesEncrypted ? decryptAtRest(u.followUp.privateNotesEncrypted, FOLLOWUP_PRIVATE_CRYPTO_INFO) : { version: 1, notes: '', events: [] };
    if (!current || current.version !== 1 || typeof current.notes !== 'string' || !Array.isArray(current.events)) return json(res, 409, { error: 'no se pudo leer la nota privada guardada; no se ha sobrescrito' });
    const notes = body.notes.trim();
    const events = current.events.slice();
    if (notes !== current.notes) events.push({ at: new Date().toISOString(), by: admin.id, action: notes ? 'note_updated' : 'note_cleared' });
    u.followUp.privateNotesEncrypted = encryptAtRest({ version: 1, notes, events: events.slice(-50) }, FOLLOWUP_PRIVATE_CRYPTO_INFO);
    saveDb();
    json(res, 200, { ok: true, privateNotes: notes, privateHistory: events.slice(-5).reverse() });
  },
  // Marks today's review as done. Measurements themselves go through /api/admin/user/measurements.
  'POST /api/admin/user/review': async (req, res) => {
    const staff = requireAdmin(req, res); if (!staff) return;
    const body = await readBody(req);
    const u = db.users.find(x => x.id === body.id);
    if (!u) return json(res, 404, { error: 'ese usuario no existe' });
    if (!u.followUp) return json(res, 400, { error: 'este miembro no tiene seguimiento activo' });
    u.followUp = addReview(u.followUp, new Date().toISOString().slice(0, 10), staff.id); saveDb();
    json(res, 200, { ok: true, followUp: { ...u.followUp, keys: templateKeys(u.followUp) } });
  },
  // The routine-review cycles of one member for the TRAINER panel (same data the cycle editor needs, nothing from the follow-up/health summary). Trainer or admin.
  'GET /api/trainer/routine-cycles': async (req, res) => {
    const staff = requireTrainer(req, res); if (!staff) return;
    const u = memberFor(res, staff, new URL(req.url, 'http://x').searchParams.get('id'), 'ese usuario no existe'); if (!u) return;
    const S = readState(u.id);
    if (!S) return json(res, 200, { routineCycles: [], sync: null });
    json(res, 200, { routineCycles: routineReviews(S, new Date().toISOString().slice(0, 10)).map(cycleView), sync: S._sync ? { revision: S._sync.revision, generation: S._sync.generation } : null });
  },
  // Manual control of one routine's review cycle (Seguimiento, staff): body { id, routineId, start?, due? } — a YYYY-MM-DD sets it, null/'' returns to automatic,
  // absent leaves it. Additive fields on S.routineReviews[routineId]; nothing else is written. Admin-only; replay-safe like the other admin edits.
  'POST /api/admin/user/routine-cycle': async (req, res) => {
    const staff = requireTrainer(req, res); if (!staff) return;       // trainer or admin — the existing trainer permission, nothing wider
    const body = await readBody(req);
    const u = memberFor(res, staff, body.id, 'ese usuario no existe'); if (!u) return;
    const S = readState(u.id);
    if (!S) return json(res, 400, { error: 'este miembro nunca ha sincronizado' });
    const replay = directReceipt(S, body, 'admin-routine-cycle');
    if (replay) return json(res, 200, replay);
    const patch = {};
    for (const k of ['start', 'due']) if (Object.prototype.hasOwnProperty.call(body, k)) patch[k] = body[k];
    if (!Object.keys(patch).length) return json(res, 400, { error: 'nada que cambiar' });
    const isProgram = typeof body.programId === 'string' && !!body.programId;
    const saved = isProgram ? setProgramCycleDates(S, body.programId, patch, staff.id) : setCycleDates(S, String(body.routineId || ''), patch, staff.id);
    if (!saved) return json(res, 400, { error: 'fechas o rutina no válidas' });
    S._ts = Date.now();
    const cycle = routineReviews(S, new Date().toISOString().slice(0, 10)).map(cycleView).find(c => isProgram ? c.programId === body.programId : c.routineId === body.routineId) || null;
    saveDirect(u.id, S, body, 'admin-routine-cycle', { ok: true, cycle });
    // The decision trail (staff only, roster side): a moved review date is something the trainer chose.
    if (Object.prototype.hasOwnProperty.call(patch, 'due')) recordPrivateEvent(coachDeps, u, { kind: 'review_rescheduled', by: staff.id, ref: isProgram ? { kind: 'program', id: body.programId } : { kind: 'routine', id: String(body.routineId || '') } });
    json(res, 200, { ok: true, cycle, sync: { revision: S._sync.revision, generation: S._sync.generation } });
  },
  // "Rutina revisada" from the staff side (Requiere atención): closes the routine-review notice and restarts that routine's cycle from today. Writes only
  // S.routineReviews[routineId] on the member's state (same admin write path and replay receipt as the other admin edits); the routine itself is never touched.
  // body: { id, routineId }. Admin-only, like the rest of /api/admin/user*.
  'POST /api/admin/user/routine-reviewed': async (req, res) => {
    const staff = requireTrainer(req, res); if (!staff) return;       // trainer or admin
    const body = await readBody(req);
    const u = memberFor(res, staff, body.id, 'ese usuario no existe'); if (!u) return;
    const S = readState(u.id);
    if (!S) return json(res, 400, { error: 'este miembro nunca ha sincronizado' });
    const replay = directReceipt(S, body, 'admin-routine-reviewed');
    if (replay) return json(res, 200, replay);
    const isProgram = typeof body.programId === 'string' && !!body.programId;
    const marked = isProgram ? markProgramReviewed(S, body.programId, new Date().toISOString().slice(0, 10), staff.id)
      : markReviewed(S, String(body.routineId || ''), new Date().toISOString().slice(0, 10), staff.id);
    if (!marked) return json(res, 400, { error: isProgram ? 'ese programa no está activo en este miembro' : 'esa rutina no existe en este miembro' });
    S._ts = Date.now();
    saveDirect(u.id, S, body, 'admin-routine-reviewed', { ok: true });
    json(res, 200, { ok: true, sync: { revision: S._sync.revision, generation: S._sync.generation } });
  },
  // Role of a user: member | trainer | admin (admin ⇒ trainer, as isTrainer already says). Admin-only. It rewrites only the existing flags on the roster entry
  // (u.admin / u.trainer — no second source of truth) and the next request already sees them (readSession reads the roster). Guards: the system never ends up
  // without an enabled admin (also covers an admin demoting themselves), and an admin that comes from ADMIN_UIDS (configuration) cannot be changed here.
  // body: { id, role }.
  'POST /api/admin/user/role': async (req, res) => {
    const admin = requireAdmin(req, res); if (!admin) return;
    const body = await readBody(req);
    const u = db.users.find(x => x.id === body.id);
    if (!u) return json(res, 404, { error: 'ese usuario no existe' });
    const role = String(body.role || '');
    // Promoting somebody to administrator is the step that would let a stolen admin session dig in: it needs the admin's own fresh passkey, spent by this very use.
    const promoting = role === 'admin' && !isAdmin(u);
    if (promoting && ADMIN_PROMOTION_STEP_UP) {
      if (!stepUpValid(req, admin, 'admin-promote')) return json(res, 403, { error: 'confirma con tu passkey para continuar', code: 'step_up_required' });
      if (!consumeStepUp(req, admin, 'admin-promote')) return json(res, 403, { error: 'confirma con tu passkey para continuar', code: 'step_up_required' });
    }
    const r = changeRole(admin, u, role);
    if (r.status === 200 && promoting) { assistedLink.noteAdminPromotion(admin.id, u.id); saveDb(); }
    json(res, r.status, r.body);
  },

  // The member's own view of their follow-up: only the schedule, never who reviewed.
  'GET /api/followup': async (req, res) => {
    const user = readSession(req);
    if (!user) return json(res, 401, { error: 'no has iniciado sesión' });
    const f = db.users.find(x => x.id === user.id)?.followUp;
    json(res, 200, f ? { active: true, template: f.template, days: f.days, lastReview: lastReview(f), nextReview: nextReview(f) } : { active: false });
  },

  // Applies the same Push/Pull/Legs starter plan "Load starter plan" offers a member, straight
  // onto a member's profile from the admin side — mirrors frontend/src/lib/starter.js's
  // buildPlan() exactly (exercise ids, SPEC_B, GOAL_RULES, DAY_SPREAD, routineOrder); kept in
  // sync by hand, same trade-off payload.js already makes for logic shared with the frontend
  // but not build-step-shared with it. body: { id, goal?, days? } — goal defaults to
  // 'longevity', days (2-6) to 3, same defaults the member-facing intake sheet starts on.
  // Muscle priorities aren't a body param — they come from the member's own saved profile
  // (S.priorityMuscles/secondaryMuscles), same as age/sex/height already do here.
  'POST /api/admin/user/apply-starter-plan': async (req, res) => {
    if (!requireAdmin(req, res)) return;
    const body = await readBody(req);
    const u = db.users.find(x => x.id === body.id);
    if (!u) return json(res, 404, { error: 'ese usuario no existe' });
    const S = readState(u.id);
    if (!S) return json(res, 400, { error: 'este miembro nunca ha sincronizado — todavía no hay nada donde añadir un plan' });
    const replay = directReceipt(S, body, 'admin-starter-plan');
    if (replay) return json(res, 200, replay);
    // Names hardcoded in Spanish — this admin endpoint has no i18n layer (the frontend's
    // equivalent, frontend/src/lib/starter.js, runs the same English keys through t()).
    const SPEC = [
      ['Día de empuje', 'barbell', ['0025', '0047', '0426', '0334', '0241', '0251']],
      ['Día de tirón', 'pullup', ['2330', '0027', '1323', '0031', '0313']],
      ['Día de piernas', 'legs', ['0043', '0085', '0739', '0585', '0586', '0605']]
    ];
    // A second, equally-curated exercise choice per slot/position — no longer "the whole
    // repeat-day routine" (see makeRoutine below, which blends SPEC/SPEC_B position by position
    // instead of picking one array wholesale), so its own names are never read anymore.
    const SPEC_B = [
      [null, 'barbell', ['0289', '0314', '0405', '0178', '0060', '0308']],
      [null, 'pullup', ['0818', '3017', '0861', '0070', '0165']],
      [null, 'legs', ['0046', '1459', '0760', '0585', '0599', '0594']]
    ];
    // [styleA, styleB] per position — 'free' (barbell/dumbbell-family) vs 'machine'
    // (cable/leverage/sled/smith) vs null (bodyweight/other) — precomputed from the live
    // exercise dataset's `eq` field, which this backend has no access to at runtime. Mirrors
    // frontend/src/lib/starter.js's styleOf(); regenerate by hand if SPEC/SPEC_B ever change.
    const STYLE = {
      0: [['free', 'free'], ['free', 'free'], ['free', 'free'], ['free', 'machine'], ['machine', 'free'], [null, 'free']],
      1: [['machine', 'machine'], ['free', 'free'], ['machine', 'machine'], ['free', 'free'], ['free', 'machine']],
      2: [['free', 'free'], ['free', 'free'], ['machine', 'machine'], ['machine', 'machine'], ['machine', 'machine'], ['machine', 'machine']]
    };
    // Same character-per-goal mapping as starter.js's GOAL_STYLE — power/plyometrics lean free-
    // weight, toning/fatloss/longevity lean machine; hypertrophy has no preference (its own goal
    // note calls for variety instead).
    const GOAL_STYLE = { power: 'free', plyometrics: 'free', toning: 'machine', fatloss: 'machine', longevity: 'machine' };
    const GOAL_RULES = {
      hypertrophy: { compound: [8, 4], accessory: [12, 3], superset: false },
      toning: { compound: [10, 4], accessory: [15, 3], superset: false },
      fatloss: { compound: [8, 4], accessory: [12, 3], superset: true },
      power: { compound: [3, 5], accessory: [5, 3], superset: false },
      plyometrics: { compound: [5, 4], accessory: [5, 3], superset: false },
      longevity: { compound: [10, 3], accessory: [12, 2], superset: false }
    };
    const DAY_SPREAD = { 2: [1, 4], 3: [1, 3, 5], 4: [1, 2, 4, 5], 5: [1, 2, 3, 4, 5], 6: [1, 2, 3, 4, 5, 6] };
    // Mirrors frontend/src/locales/es.js's goal labels, for the auto-created program's name.
    const GOAL_LABEL_ES = {
      hypertrophy: 'Ganar músculo', toning: 'Tonificar', fatloss: 'Perder grasa',
      power: 'Potencia', plyometrics: 'Pliometría', longevity: 'Salud y longevidad'
    };
    const rules = GOAL_RULES[body.goal] || GOAL_RULES.longevity;
    const days = DAY_SPREAD[body.days] || DAY_SPREAD[3];
    // Optional — mirrors frontend/src/lib/starter.js's exerciseCountFor: trims a routine's
    // exercise count down for a shorter session (never grows past the curated list) and turns
    // supersets on for short sessions, kept in sync by hand like every other duplication here.
    const sessionMin = Number(body.sessionMin) || null;
    const exerciseCountFor = poolSize => {
      if (!sessionMin) return poolSize;
      const target = Math.round(5 + (sessionMin - 30) * 7 / 90);
      return Math.max(3, Math.min(poolSize, target));
    };
    // Picks 'A' (SPEC) or 'B' (SPEC_B) for one position — goal-biased where the two differ in
    // equipment style, a coin flip otherwise, forced to the other letter on a within-week repeat.
    const pickVariant = (styleA, styleB, exclude) => {
      if (exclude === 'A') return 'B';
      if (exclude === 'B') return 'A';
      const style = GOAL_STYLE[body.goal];
      if (style) {
        const aFits = styleA === style, bFits = styleB === style;
        if (aFits && !bFits) return 'A';
        if (bFits && !aFits) return 'B';
      }
      return Math.random() < 0.5 ? 'A' : 'B';
    };
    const makeRoutine = (slot, excludeLetters) => {
      const [name, emoji, idsA] = SPEC[slot];
      const [, , idsB] = SPEC_B[slot];
      const count = exerciseCountFor(idsA.length);
      const letters = [];
      const ex = [];
      for (let i = 0; i < count; i++) {
        const [styleA, styleB] = STYLE[slot][i];
        const letter = pickVariant(styleA, styleB, excludeLetters && excludeLetters[i]);
        letters.push(letter);
        const [reps, sets] = i === 0 ? rules.compound : rules.accessory;
        ex.push({ id: letter === 'A' ? idsA[i] : idsB[i], sets, reps, weight: 0 });
      }
      if (rules.superset || (sessionMin && sessionMin <= 45)) {
        for (let i = 1; i + 1 < ex.length; i += 2) { const tag = 'a' + i; ex[i].sg = tag; ex[i + 1].sg = tag; }
      }
      return { routine: { id: crypto.randomBytes(9).toString('base64url'), name, emoji, ex }, letters };
    };
    // Which of the 3 SPEC slots each muscle priority trains — see starter.js's MUSCLE_ROUTINE
    // for the full rationale. Ranks the slots so, under 3 days, the routine(s) that train the
    // prioritized muscles are the ones kept, and over 3 days they're the ones repeated first.
    const MUSCLE_ROUTINE = { chest: 0, shoulders: 0, triceps: 0, back: 1, biceps: 1, quads: 2, glutes: 2, hamstrings: 2, calves: 2 };
    const score = [0, 0, 0];
    (S.priorityMuscles || []).forEach(m => { const s = MUSCLE_ROUTINE[m]; if (s !== undefined) score[s] += 2; });
    (S.secondaryMuscles || []).forEach(m => { const s = MUSCLE_ROUTINE[m]; if (s !== undefined) score[s] += 1; });
    const order = [0, 1, 2].sort((a, b) => score[b] - score[a] || a - b);
    let slots;
    if (days.length <= 3) {
      const chosen = new Set(order.slice(0, days.length));
      slots = [0, 1, 2].filter(s => chosen.has(s));
    } else {
      slots = [0, 1, 2];
      for (let extra = 0; slots.length < days.length; extra++) slots.push(order[extra % 3]);
    }
    const usedByLap0 = {};   // slot -> letters[] picked on that slot's first occurrence this week
    const routines = slots.map((slot, i) => {
      const lap = slots.slice(0, i).filter(s => s === slot).length;
      const { routine, letters } = makeRoutine(slot, lap === 0 ? null : usedByLap0[slot]);
      if (lap === 0) usedByLap0[slot] = letters;
      return routine;
    });
    S.routines = [...(S.routines || []), ...routines];
    const week = {};
    days.forEach((d, i) => { week[d] = routines[i].id; });
    const program = {
      id: crypto.randomBytes(9).toString('base64url'),
      name: `Plan rápido (${GOAL_LABEL_ES[body.goal] || GOAL_LABEL_ES.longevity})`,
      emoji: 'sparkles', routineIds: routines.map(r => r.id), week, activatedAt: Date.now()
    };
    S.programs = [...(S.programs || []), program];
    S.activeProgramId = program.id;
    S._ts = Date.now();
    saveDirect(u.id, S, body, 'admin-starter-plan', { ok: true });
    json(res, 200, { ok: true, sync: { revision: S._sync.revision, generation: S._sync.generation } });
  },

  // The exercise blacklist itself — ids only. The 1324-exercise catalogue (names, body parts,
  // equipment) already ships inside the frontend bundle, so the admin page browses that
  // directly rather than this server sending it again; this just says which ids are off.
  'GET /api/admin/exercises/hidden': async (req, res) => {
    if (!requireAdmin(req, res)) return;
    json(res, 200, { hidden: hiddenEx });
  },

  'POST /api/admin/exercises/hidden': async (req, res) => {
    if (!requireAdmin(req, res)) return;
    const body = await readBody(req);
    const id = String(body.id || '');
    if (!id) return json(res, 400, { error: 'se requiere un id' });
    const on = hiddenEx.includes(id);
    if (body.hidden && !on) hiddenEx.push(id);
    else if (!body.hidden && on) hiddenEx = hiddenEx.filter(x => x !== id);
    saveHiddenEx();
    json(res, 200, { ok: true, hidden: hiddenEx });
  },

  // Equipment-level availability (unavailableEq above) — same "ids only, catalogue already
  // ships in the frontend bundle" shape as the exercise blacklist just above, just keyed by the
  // `eq` string values exercises-data.js's own catalogue uses instead of exercise ids.
  'GET /api/admin/equipment/unavailable': async (req, res) => {
    if (!requireAdmin(req, res)) return;
    json(res, 200, { unavailable: unavailableEq });
  },

  'POST /api/admin/equipment/unavailable': async (req, res) => {
    if (!requireAdmin(req, res)) return;
    const body = await readBody(req);
    const eq = String(body.eq || '');
    if (!eq) return json(res, 400, { error: 'se requiere un equipamiento' });
    const on = unavailableEq.includes(eq);
    if (body.unavailable && !on) unavailableEq.push(eq);
    else if (!body.unavailable && on) unavailableEq = unavailableEq.filter(x => x !== eq);
    saveUnavailableEq();
    json(res, 200, { ok: true, unavailable: unavailableEq });
  },

  'POST /api/admin/user/disable': async (req, res) => {
    const admin = requireAdmin(req, res); if (!admin) return;
    const body = await readBody(req);
    const u = db.users.find(x => x.id === body.id);
    if (!u) return json(res, 404, { error: 'ese usuario no existe' });
    if (isAdmin(u)) return json(res, 400, { error: 'no se puede desactivar a un administrador' });
    u.disabled = !!body.disabled;
    if (u.disabled) revokeSharedStaffSessions(u.id, admin.id, 'account_disabled');
    if (u.disabled) presence.delete(u.id);   // drop them off "training now" at once
    secEvent(u.disabled ? 'account_disabled' : 'account_enabled', { userId: u.id, actorId: admin.id });
    saveDb();
    json(res, 200, { ok: true, id: u.id, disabled: u.disabled });
  },

  // Grants/revokes the Trainer role — gym staff who can publish routines to Social's
  // "Entrenadores" section and assign one directly onto a member's plan. Admins are always
  // trainers too (isTrainer), so this flag only matters for non-admin staff accounts.
  // DEPRECATED (nothing in the app calls it): kept for old clients, but it is only a spelling of the canonical role change, so ADMIN_UIDS, the last-admin rule,
  // the Shared Staff revocations, the dropped assignments and the audit event all apply. trainer:true → trainer (an admin stays admin); trainer:false → member (an admin stays admin).
  'POST /api/admin/user/trainer': async (req, res) => {
    const admin = requireAdmin(req, res); if (!admin) return;
    const body = await readBody(req);
    const u = db.users.find(x => x.id === body.id);
    if (!u) return json(res, 404, { error: 'ese usuario no existe' });
    const r = changeRole(admin, u, isAdmin(u) ? 'admin' : body.trainer ? 'trainer' : 'member');
    json(res, r.status, r.status === 200 ? { ok: true, id: u.id, trainer: isTrainer(u), deprecated: 'use /api/admin/user/role' } : r.body, { Deprecation: 'true' });
  },


  // Admin-assisted recovery: a short-lived, single-use link that lets a member who lost their
  // only device register a new passkey onto their EXISTING account — see /api/recover/options
  // for the full rationale. Meant to be handed over in person (shown on screen, AirDropped,
  // read out as a code), not sent unattended, so 15 minutes is deliberately tight: an admin
  // generates it right when the member is standing there, not ahead of time.
  'POST /api/admin/user/recovery-link': async (req, res) => {
    const admin = requireAdmin(req, res); if (!admin) return;
    const body = await readBody(req);
    const u = db.users.find(x => x.id === body.id);
    if (!u) return json(res, 404, { error: 'ese usuario no existe' });
    // Only one live link per member — generating a new one retires any still-unused one, so a
    // link an admin forgot about can't be found and used later.
    db.recoveries.forEach(r => { if (r.userId === u.id && !r.usedAt) r.revoked = true; });
    let token;
    do { token = crypto.randomBytes(8).toString('hex').toUpperCase(); } while (db.recoveries.some(r => r.token === token));
    const expiresAt = Date.now() + 15 * 60000;
    // By default the link retires every passkey the account had (the lost-device case); keepExisting: true is for a member who only needs one more.
    const revokeOld = body.keepExisting !== true;
    db.recoveries.push({ token, userId: u.id, createdBy: admin.id, created: new Date().toISOString(), expiresAt, revokeOld });
    secEvent('recovery_link_created', { userId: u.id, actorId: admin.id, meta: { kept: !revokeOld } });
    saveDb();
    json(res, 200, { token, expiresAt, revokesOldPasskeys: revokeOld });
  },

  // Pending "I lost my passkey" requests raised from the login screen — see POST
  // /api/recover/request above. Newest first; resolved ones drop off after being marked so this
  // never grows without bound.
  // Admin view of the security log: optionally one person, with names resolved here (the log itself holds ids only).
  'GET /api/admin/security-events': async (req, res) => {
    if (!requireAdmin(req, res)) return;
    const q = new URL(req.url, 'http://x').searchParams;
    const name = id => (id ? (db.users.find(u => u.id === id) || {}).name || null : null);
    const events = eventsForAdmin(db, { userId: q.get('userId') || null, limit: Number(q.get('limit')) || 100 })
      .map(e => ({ ...e, userName: name(e.userId), actorName: name(e.actorId) }));
    json(res, 200, { events });
  },
  'GET /api/admin/recovery-requests': async (req, res) => {
    if (!requireAdmin(req, res)) return;
    const open = db.recoveryRequests.filter(r => !r.resolved).map(r => ({
      ...r, matchedUserName: r.matchedUserId ? (db.users.find(u => u.id === r.matchedUserId) || {}).name || null : null
    })).reverse();
    json(res, 200, { requests: open });
  },

  'POST /api/admin/recovery-requests/resolve': async (req, res) => {
    if (!requireAdmin(req, res)) return;
    const body = await readBody(req);
    const r = db.recoveryRequests.find(x => x.id === body.id);
    if (!r) return json(res, 404, { error: 'esa solicitud ya no existe' });
    r.resolved = true;
    saveDb();
    json(res, 200, { ok: true });
  },

  'GET /api/admin/invites': async (req, res) => {
    if (!requireAdmin(req, res)) return;
    // resolve usedBy uid → name for display
    const invites = db.invites.map(i => ({
      ...i, usedByName: i.usedBy ? (db.users.find(u => u.id === i.usedBy) || {}).name || null : null
    }));
    json(res, 200, { invites, invite_only: INVITE_ONLY });
  },

  'POST /api/admin/invites/new': async (req, res) => {
    const admin = requireAdmin(req, res); if (!admin) return;
    const body = await readBody(req);
    let code;
    // 16 hex chars = 64 bits, up from 8 chars / 32 bits. The app has no rate limiting by design
    // (that's the reverse proxy's job) and /api/register/options tells a caller whether a code is
    // good, so the code itself has to be the thing that isn't worth guessing. Codes already in
    // db.json keep working — validation is an exact string compare, never a length or format check.
    do { code = crypto.randomBytes(8).toString('hex').toUpperCase(); } while (db.invites.some(i => i.code === code));
    const invite = { code, note: String(body.note || '').slice(0, 60), createdBy: admin.id, created: new Date().toISOString() };
    db.invites.push(invite);
    saveDb();
    json(res, 200, { invite });
  },

  'POST /api/admin/invites/revoke': async (req, res) => {
    if (!requireAdmin(req, res)) return;
    const body = await readBody(req);
    const inv = db.invites.find(i => i.code === String(body.code || '').toUpperCase());
    if (!inv) return json(res, 404, { error: 'ese código no existe' });
    if (inv.usedBy) return json(res, 400, { error: 'ya se ha usado — no se puede revocar' });
    db.invites = db.invites.filter(i => i.code !== inv.code);
    saveDb();
    json(res, 200, { ok: true });
  },

  /* ---------- Social: member/trainer routines + the Wall of real PRs ---------- */
  // Every route here requires a signed-in session — this is a private single-gym app, nothing
  // is reachable by someone who hasn't registered a profile. Publishing is unmoderated (goes
  // live immediately); the escape hatch is that the author or an admin can always delete a post.
  'GET /api/social/routines': async (req, res) => {
    const user = readSession(req);
    if (!user) return json(res, 401, { error: 'no has iniciado sesión' });
    const routines = social.routines.filter(r => canViewSocialShare(user, r.authorId, 'routine')).map(r => {
      const ratings = r.ratings || [];
      const avgStars = ratings.length ? Math.round((ratings.reduce((s, x) => s + x.stars, 0) / ratings.length) * 10) / 10 : null;
      const mine = ratings.find(x => x.uid === user.id);
      const { ratings: _drop, ...rest } = r;
      return { ...rest, avgStars, ratingCount: ratings.length, myStars: mine ? mine.stars : null };
    });
    json(res, 200, { routines });
  },

  // body: { name, emoji, prog?, ex, customExDefs?, image?, description? } — a deep-cloned member
  // routine, exactly the shape frontend/src/views/RoutineEdit.jsx produces. `authorKind` is
  // computed here from the caller's OWN trainer status at the moment of publishing, never
  // trusted from the client and never recomputed later — a trainer role revoked afterwards
  // doesn't retroactively move their past posts out of "Entrenadores".
  'POST /api/social/routines': async (req, res) => {
    const user = readSession(req);
    if (!user) return json(res, 401, { error: 'no has iniciado sesión' });
    const body = await readBody(req);
    const name = String(body.name || '').trim().slice(0, 60);
    const ex = Array.isArray(body.ex) ? body.ex : null;
    if (!name || !ex || !ex.length) return json(res, 400, { error: 'una rutina necesita un nombre y al menos un ejercicio' });
    const customExDefs = Array.isArray(body.customExDefs)
      ? body.customExDefs.filter(d => d && typeof d.id === 'string' && typeof d.n === 'string') : [];
    const customIds = new Set(customExDefs.map(d => d.id));
    // Every custom-exercise id the routine references has to travel with its full definition —
    // EXIDX is per-browser-tab and rebuilt from whichever user's customEx last loaded, so a
    // custom exercise id alone would resolve to "Unknown exercise" for anyone else.
    if (ex.some(e => typeof e.id === 'string' && e.id.startsWith('c') && !customIds.has(e.id)))
      return json(res, 400, { error: 'faltan definiciones de uno o más ejercicios personalizados en esta rutina' });
    let image = null;
    if (body.image) { try { image = saveUploadedImage(body.image); } catch (e) { return json(res, 400, { error: e.message }); } }
    const post = {
      id: crypto.randomBytes(9).toString('base64url'),
      authorId: user.id, authorName: user.name, authorKind: isTrainer(user) ? 'trainer' : 'member',
      name, emoji: String(body.emoji || 'dumbbell').slice(0, 20),
      image, description: String(body.description || '').trim().slice(0, 300) || null,
      ...readSpecFields(body),
      ex, customExDefs,
      createdAt: Date.now(),
      ratings: []
    };
    if (body.prog) post.prog = String(body.prog).slice(0, 20);
    social.routines.push(post);
    saveSocial();
    json(res, 200, { ok: true, id: post.id });
  },

  'POST /api/social/routines/rate': async (req, res) => {
    const user = readSession(req);
    if (!user) return json(res, 401, { error: 'no has iniciado sesión' });
    const body = await readBody(req);
    const stars = Math.round(Number(body.stars));
    if (!Number.isInteger(stars) || stars < 1 || stars > 5) return json(res, 400, { error: 'las estrellas deben ser de 1 a 5' });
    const post = social.routines.find(r => r.id === body.id);
    if (!post || (post.authorId !== user.id && !canViewSocialShare(user, post.authorId, 'routine'))) return json(res, 404, { error: 'esa rutina no existe' });
    post.ratings = post.ratings || [];
    const existing = post.ratings.find(x => x.uid === user.id);
    if (existing) { existing.stars = stars; existing.at = Date.now(); }
    else post.ratings.push({ uid: user.id, stars, at: Date.now() });
    saveSocial();
    const avgStars = Math.round((post.ratings.reduce((s, x) => s + x.stars, 0) / post.ratings.length) * 10) / 10;
    json(res, 200, { ok: true, avgStars, ratingCount: post.ratings.length, myStars: stars });
  },

  'POST /api/social/routines/delete': async (req, res) => {
    const user = readSession(req);
    if (!user) return json(res, 401, { error: 'no has iniciado sesión' });
    const body = await readBody(req);
    const post = social.routines.find(r => r.id === body.id);
    if (!post) return json(res, 404, { error: 'esa rutina no existe' });
    if (post.authorId !== user.id && !isAdmin(user)) return json(res, 403, { error: 'prohibido' });
    if (post.authorId !== user.id) moderationRemoved(user, post.authorId, 'routine', post.id);
    deleteUploadedImage(post.image);
    social.routines = social.routines.filter(r => r.id !== body.id);
    saveSocial();
    json(res, 200, { ok: true });
  },

  // A routine's/program's image lives on disk, not in social.json — DATA is a private volume
  // nginx never sees, so this is the one place an uploaded file gets served back.
  'GET /api/social/media': async (req, res) => {
    const user = readSession(req);
    if (!user) return json(res, 401, { error: 'no has iniciado sesión' });
    const id = String(new URL(req.url, 'http://x').searchParams.get('id') || '').replace(/[^a-zA-Z0-9_.-]/g, '');
    if (!id) return json(res, 400, { error: 'se requiere un id' });
    try {
      const buf = fs.readFileSync(path.join(uploadsDir, id));
      res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=31536000, immutable' });
      res.end(buf);
    } catch { json(res, 404, { error: 'esa imagen no existe' }); }
  },

  // A routine's or program's own cover photo, set from Plan (not tied to publishing it to
  // Social — see frontend/src/sheets.jsx's glyphPicker) — any signed-in member, body: { image }
  // a data URL. Nothing here tracks which routine/program a file belongs to (the client stores
  // just the returned id on the routine/program itself, same as every other opaque S field), so
  // an orphaned cover from a since-deleted routine is never cleaned up — an accepted trade-off
  // for a small single-gym instance rather than building real reference-counted GC for it.
  'POST /api/media/upload': async (req, res) => {
    const user = readSession(req);
    if (!user) return json(res, 401, { error: 'no has iniciado sesión' });
    const body = await readBody(req);
    try { json(res, 200, { id: saveUploadedImage(body.image) }); }
    catch (e) { json(res, 400, { error: e.message }); }
  },

  // The three AI scans (bioimpedance report, routine sheet, machine photo): see lib/scan-routes.js.
  ...scanRoutes({ json, readBody, readSession }),
  // Reliability counters of every AI flow: numbers only (lib/ai-metrics.js), never prompts, photos or answers.
  'GET /api/admin/ai-metrics': async (req, res) => {
    if (!requireAdmin(req, res)) return;
    json(res, 200, { flows: aiMetrics.snapshot() });
  },

  // Gym-wide machine→exercise alias lookup/save (db.machineAliases above). Any member can read
  // it, while only trainer/admin may change a mapping used by everybody in the gym.
  'GET /api/exercises/alias': async (req, res) => {
    const user = readSession(req);
    if (!user) return json(res, 401, { error: 'no has iniciado sesión' });
    const key = String(new URL(req.url, 'http://x').searchParams.get('key') || '').trim();
    if (!key) return json(res, 400, { error: 'falta key' });
    const alias = db.machineAliases.find(a => a.key === key);
    json(res, 200, { exId: alias ? alias.exId : null });
  },
  'POST /api/exercises/alias': async (req, res) => {
    if (!requireTrainer(req, res)) return;
    const body = await readBody(req);
    const key = String(body.key || '').trim();
    const exId = String(body.exId || '').trim();
    const name = String(body.name || '').trim().slice(0, 100);
    if (!key || !exId) return json(res, 400, { error: 'faltan datos' });
    const existing = db.machineAliases.find(a => a.key === key);
    if (existing) { existing.exId = exId; existing.name = name; existing.updatedAt = Date.now(); }
    else db.machineAliases.push({ key, exId, name, updatedAt: Date.now() });
    saveDb();
    json(res, 200, { ok: true });
  },

  // Gym-wide CSV-import exercise alias table (db.importExerciseAliases above) — same "first
  // member to confirm one saves everyone's next import" reasoning as the machine-alias table.
  // Returned as the whole (bounded, gym-wide) list in one call rather than one lookup per
  // external name: an import can carry dozens of distinct unresolved names, and this table
  // never grows large enough for that to matter. frontend/src/lib/import-match.js builds the
  // per-item key (source + normalised external name) and does the lookup client-side.
  'GET /api/exercises/import-aliases': async (req, res) => {
    const user = readSession(req);
    if (!user) return json(res, 401, { error: 'no has iniciado sesión' });
    json(res, 200, { aliases: db.importExerciseAliases });
  },
  // v1.3.1 (X1 fix) — this table is gym-wide (every member's future import reads it, see the
  // GET handler's own comment), so writing to it is a trainer/admin action now, not something
  // any signed-in member can do. A regular member's OWN import still resolves and saves
  // correctly either way (applyImportResolutions already rewrites THEIR OWN entries' ids before
  // this call ever fires) — the only thing this actually changes is that a regular member's
  // confirmation no longer propagates to the shared table for everyone else's future imports;
  // the frontend's own call already silently swallows a failure here
  // (`frontend/src/sheets.jsx`'s `.catch(() => {})`), so a member simply sees nothing happen,
  // same as today's "offline" case — no new user-facing error to handle.
  'POST /api/exercises/import-alias': async (req, res) => {
    if (!requireTrainer(req, res)) return;
    const body = await readBody(req);
    const key = String(body.key || '').trim();
    const exerciseId = String(body.exerciseId || '').trim();
    const source = String(body.source || '').trim().slice(0, 40);
    const externalName = String(body.externalName || '').trim().slice(0, 120);
    if (!key || !exerciseId) return json(res, 400, { error: 'faltan datos' });
    // A human confirmation always wins over anything stored before it (a prior AI suggestion is
    // never persisted here at all — see import-exercise-match.js's own header comment — so this
    // is always either a fresh alias or a deliberate correction of a previous human choice).
    const existing = db.importExerciseAliases.find(a => a.key === key);
    if (existing) { existing.exerciseId = exerciseId; existing.source = source; existing.externalName = externalName; existing.updatedAt = Date.now(); }
    else db.importExerciseAliases.push({ key, exerciseId, source, externalName, updatedAt: Date.now() });
    saveDb();
    json(res, 200, { ok: true });
  },

  // Batched Gemini exercise-matching for the CSV importer's review step (auxiliary-AI profile —
  // see lib/aux-ai-config.js/import-exercise-match.js). Any signed-in user: it only reads
  // candidate names and returns a suggestion, never writes anything itself — saving a confirmed
  // equivalence goes through POST /api/exercises/import-alias above once a human accepts it.
  // body: { items: [{name, source?, equipment?, muscle?, candidates:[{id,name,equipment?,muscles?}]}] }.
  'POST /api/exercises/import-match': async (req, res) => {
    const user = readSession(req);
    if (!user) return json(res, 401, { error: 'no has iniciado sesión' });
    const body = await readBody(req);
    const items = Array.isArray(body.items) ? body.items : [];
    const r = await matchImportExercises(items, user.id);
    if (!r.ok) return json(res, r.code === 'DAILY_CAP' ? 429 : 400, { error: r.error, code: r.code });
    json(res, 200, { results: r.results });
  },

  /* ---------- Social: Programs (a named group of routines, published as one unit) ---------- */
  'GET /api/social/programs': async (req, res) => {
    const user = readSession(req);
    if (!user) return json(res, 401, { error: 'no has iniciado sesión' });
    const programs = social.programs.filter(p => canViewSocialShare(user, p.authorId, 'program')).map(p => {
      const ratings = p.ratings || [];
      const avgStars = ratings.length ? Math.round((ratings.reduce((s, x) => s + x.stars, 0) / ratings.length) * 10) / 10 : null;
      const mine = ratings.find(x => x.uid === user.id);
      const { ratings: _drop, ...rest } = p;
      return { ...rest, avgStars, ratingCount: ratings.length, myStars: mine ? mine.stars : null };
    });
    json(res, 200, { programs });
  },

  // body: { name, emoji, image?, description?, routines: [{name, emoji, prog?, ex, customExDefs?}, ...] }
  // — the full embedded routine objects (not ids: S.programs[].routineIds only mean something on
  // the publishing member's own device), one customExDefs check per embedded routine.
  'POST /api/social/programs': async (req, res) => {
    const user = readSession(req);
    if (!user) return json(res, 401, { error: 'no has iniciado sesión' });
    const body = await readBody(req);
    const name = String(body.name || '').trim().slice(0, 60);
    const routinesIn = Array.isArray(body.routines) ? body.routines : null;
    if (!name || !routinesIn || !routinesIn.length) return json(res, 400, { error: 'un programa necesita un nombre y al menos una rutina' });
    const routines = [];
    for (const r of routinesIn) {
      const rname = String(r?.name || '').trim().slice(0, 60);
      const ex = Array.isArray(r?.ex) ? r.ex : null;
      if (!rname || !ex || !ex.length) return json(res, 400, { error: 'cada rutina necesita un nombre y al menos un ejercicio' });
      const customExDefs = Array.isArray(r.customExDefs)
        ? r.customExDefs.filter(d => d && typeof d.id === 'string' && typeof d.n === 'string') : [];
      const customIds = new Set(customExDefs.map(d => d.id));
      if (ex.some(e => typeof e.id === 'string' && e.id.startsWith('c') && !customIds.has(e.id)))
        return json(res, 400, { error: 'faltan definiciones de uno o más ejercicios personalizados en este programa' });
      const routine = { name: rname, emoji: String(r.emoji || 'dumbbell').slice(0, 20), ex, customExDefs };
      if (r.prog) routine.prog = String(r.prog).slice(0, 20);
      routines.push(routine);
    }
    let image = null;
    if (body.image) { try { image = saveUploadedImage(body.image); } catch (e) { return json(res, 400, { error: e.message }); } }
    const post = {
      id: crypto.randomBytes(9).toString('base64url'),
      authorId: user.id, authorName: user.name, authorKind: isTrainer(user) ? 'trainer' : 'member',
      name, emoji: String(body.emoji || 'folder').slice(0, 20),
      image, description: String(body.description || '').trim().slice(0, 300) || null,
      ...readSpecFields(body),
      routines,
      createdAt: Date.now(),
      ratings: []
    };
    social.programs.push(post);
    saveSocial();
    json(res, 200, { ok: true, id: post.id });
  },

  'POST /api/social/programs/rate': async (req, res) => {
    const user = readSession(req);
    if (!user) return json(res, 401, { error: 'no has iniciado sesión' });
    const body = await readBody(req);
    const stars = Math.round(Number(body.stars));
    if (!Number.isInteger(stars) || stars < 1 || stars > 5) return json(res, 400, { error: 'las estrellas deben ser de 1 a 5' });
    const post = social.programs.find(p => p.id === body.id);
    if (!post || (post.authorId !== user.id && !canViewSocialShare(user, post.authorId, 'program'))) return json(res, 404, { error: 'ese programa no existe' });
    post.ratings = post.ratings || [];
    const existing = post.ratings.find(x => x.uid === user.id);
    if (existing) { existing.stars = stars; existing.at = Date.now(); }
    else post.ratings.push({ uid: user.id, stars, at: Date.now() });
    saveSocial();
    const avgStars = Math.round((post.ratings.reduce((s, x) => s + x.stars, 0) / post.ratings.length) * 10) / 10;
    json(res, 200, { ok: true, avgStars, ratingCount: post.ratings.length, myStars: stars });
  },

  'POST /api/social/programs/delete': async (req, res) => {
    const user = readSession(req);
    if (!user) return json(res, 401, { error: 'no has iniciado sesión' });
    const body = await readBody(req);
    const post = social.programs.find(p => p.id === body.id);
    if (!post) return json(res, 404, { error: 'ese programa no existe' });
    if (post.authorId !== user.id && !isAdmin(user)) return json(res, 403, { error: 'prohibido' });
    if (post.authorId !== user.id) moderationRemoved(user, post.authorId, 'program', post.id);
    deleteUploadedImage(post.image);
    social.programs = social.programs.filter(p => p.id !== body.id);
    saveSocial();
    json(res, 200, { ok: true });
  },

  // "Marcas": a caller sees every public mark plus their own regardless of visibility — privacy
  // is a personal choice, so even staff's moderation rights (delete-by-id, no browsing) don't
  // bypass it here.
  'GET /api/social/wall': async (req, res) => {
    const user = readSession(req);
    if (!user) return json(res, 401, { error: 'no has iniciado sesión' });
    const visible = social.wall.filter(w => w.authorId === user.id || (w.public && canViewSocialShare(user, w.authorId, 'pr')));
    json(res, 200, { wall: [...visible].sort((a, b) => b.createdAt - a.createdAt).map(w => ({ ...w, comments: (w.comments || []).filter(c => !hiddenByBlock(user, c.authorId)) })) });
  },

  // body: { exId, exName, mode, value, sourceDate, note?, public? } — re-checked against the
  // CALLER's own logged history below, so this can never be a made-up number: the picker in the
  // app is a convenience, this check is the actual guarantee. `public` defaults to false: a Marca
  // is private unless the member deliberately shares it.
  'POST /api/social/wall': async (req, res) => {
    const user = readSession(req);
    if (!user) return json(res, 401, { error: 'no has iniciado sesión' });
    const body = await readBody(req);
    const exId = String(body.exId || '');
    const mode = ['reps', 'time', 'cardio'].includes(body.mode) ? body.mode : null;
    const sourceDate = String(body.sourceDate || '');
    const value = body.value && typeof body.value === 'object' ? body.value : null;
    if (!exId || !mode || !value || !/^\d{4}-\d{2}-\d{2}$/.test(sourceDate))
      return json(res, 400, { error: 'se necesitan un ejercicio, modo, valor y fecha válidos' });
    const S = readState(user.id);
    if (!S) return json(res, 400, { error: 'todavía no hay nada sincronizado' });
    const workout = (S.workouts || []).find(w => w.d === sourceDate);
    const entry = workout && workout.entries.find(e => e.id === exId);
    const matches = s => {
      if (!s.done) return false;
      if (mode === 'cardio') return Number(s.min) === Number(value.min) && Number(s.speed) === Number(value.speed);
      if (mode === 'time') return Number(s.sec) === Number(value.sec) && Number(s.w || 0) === Number(value.w || 0);
      return Number(s.w) === Number(value.w) && Number(s.r) === Number(value.r);
    };
    if (!entry || !entry.sets.some(matches)) return json(res, 400, { error: 'esto no coincide con ninguna serie de tu propio historial registrado' });
    const post = {
      id: crypto.randomBytes(9).toString('base64url'),
      authorId: user.id, authorName: user.name, authorKind: isTrainer(user) ? 'trainer' : 'member',
      exId, exName: String(body.exName || '').trim().slice(0, 60) || exId, mode, value, sourceDate,
      note: String(body.note || '').trim().slice(0, 140) || null,
      public: !!body.public,
      createdAt: Date.now(),
      comments: []
    };
    social.wall.push(post);
    saveSocial();
    json(res, 200, { ok: true, id: post.id });
  },

  'POST /api/social/wall/visibility': async (req, res) => {
    const user = readSession(req);
    if (!user) return json(res, 401, { error: 'no has iniciado sesión' });
    const body = await readBody(req);
    const post = social.wall.find(w => w.id === body.id);
    if (!post) return json(res, 404, { error: 'esa marca ya no existe' });
    if (post.authorId !== user.id) return json(res, 403, { error: 'prohibido' });
    post.public = !!body.public;
    saveSocial();
    json(res, 200, { ok: true, public: post.public });
  },

  // body: { id, text } — id is the Wall post, not a comment id. A flat list, no replies/likes:
  // this is meant to be a quick "nice work" / "how many reps did that leave you" thread, not a
  // forum.
  'POST /api/social/wall/comment': async (req, res) => {
    const user = readSession(req);
    if (!user) return json(res, 401, { error: 'no has iniciado sesión' });
    const body = await readBody(req);
    const text = String(body.text || '').trim().slice(0, 300);
    if (!text) return json(res, 400, { error: 'el comentario no puede estar vacío' });
    const post = social.wall.find(w => w.id === body.id);
    if (!post) return json(res, 404, { error: 'esa publicación no existe' });
    if (post.authorId !== user.id && (!post.public || !canViewSocialShare(user, post.authorId, 'pr'))) return json(res, 404, { error: 'esa publicación no existe' });
    if (hiddenByBlock(user, post.authorId)) return json(res, 404, { error: 'esa publicación no existe' });
    if (throttled(res, user, LIMITS.commentBurst, LIMITS.commentHour)) return;
    post.comments = post.comments || [];
    const comment = { id: crypto.randomBytes(9).toString('base64url'), authorId: user.id, authorName: user.name, authorKind: isTrainer(user) ? 'trainer' : 'member', text, createdAt: Date.now() };
    post.comments.push(comment);
    saveSocial();
    json(res, 200, { ok: true, comment });
  },

  'POST /api/social/wall/comment/delete': async (req, res) => {
    const user = readSession(req);
    if (!user) return json(res, 401, { error: 'no has iniciado sesión' });
    const body = await readBody(req);
    const post = social.wall.find(w => w.id === body.postId);
    if (!post) return json(res, 404, { error: 'esa publicación no existe' });
    const comment = (post.comments || []).find(c => c.id === body.commentId);
    if (!comment) return json(res, 404, { error: 'ese comentario no existe' });
    if (comment.authorId !== user.id && !isAdmin(user)) return json(res, 403, { error: 'prohibido' });
    if (comment.authorId !== user.id) moderationRemoved(user, comment.authorId, 'comment', 'wall:' + post.id + ':' + comment.id);
    post.comments = post.comments.filter(c => c.id !== body.commentId);
    saveSocial();
    json(res, 200, { ok: true });
  },

  'POST /api/social/wall/delete': async (req, res) => {
    const user = readSession(req);
    if (!user) return json(res, 401, { error: 'no has iniciado sesión' });
    const body = await readBody(req);
    const post = social.wall.find(w => w.id === body.id);
    if (!post) return json(res, 404, { error: 'esa publicación no existe' });
    if (post.authorId !== user.id && !isAdmin(user)) return json(res, 403, { error: 'prohibido' });
    if (post.authorId !== user.id) moderationRemoved(user, post.authorId, 'wall', post.id);
    social.wall = social.wall.filter(w => w.id !== body.id);
    saveSocial();
    json(res, 200, { ok: true });
  },

  /* ---------- Muro ("Wall" chat): members open topics and comment on each other's. Gym-wide,
     flat comments same shape as the Wall's own — moderation is wider than Wall's though: any
     trainer or admin can remove any topic/comment, not just its own author. ---------- */

  'GET /api/social/topics': async (req, res) => {
    const user = readSession(req);
    if (!user) return json(res, 401, { error: 'no has iniciado sesión' });
    const topics = social.topics.filter(tp => !hiddenByBlock(user, tp.authorId)).map(tp => ({ ...tp, comments: (tp.comments || []).filter(c => !hiddenByBlock(user, c.authorId)) }));
    json(res, 200, { topics: topics.sort((a, b) => b.createdAt - a.createdAt) });
  },

  'POST /api/social/topics': async (req, res) => {
    const user = readSession(req);
    if (!user) return json(res, 401, { error: 'no has iniciado sesión' });
    const body = await readBody(req);
    const title = String(body.title || '').trim().slice(0, 80);
    const text = String(body.text || '').trim().slice(0, 1000);
    if (!title || !text) return json(res, 400, { error: 'el tema necesita un título y un mensaje' });
    if (throttled(res, user, LIMITS.topic)) return;
    const topic = {
      id: crypto.randomBytes(9).toString('base64url'),
      authorId: user.id, authorName: user.name, authorKind: isTrainer(user) ? 'trainer' : 'member',
      title, text, createdAt: Date.now(), comments: []
    };
    social.topics.push(topic);
    saveSocial();
    json(res, 200, { ok: true, id: topic.id });
  },

  'POST /api/social/topics/comment': async (req, res) => {
    const user = readSession(req);
    if (!user) return json(res, 401, { error: 'no has iniciado sesión' });
    const body = await readBody(req);
    const text = String(body.text || '').trim().slice(0, 300);
    if (!text) return json(res, 400, { error: 'el comentario no puede estar vacío' });
    const topic = social.topics.find(t => t.id === body.id);
    if (!topic || hiddenByBlock(user, topic.authorId)) return json(res, 404, { error: 'ese tema ya no existe' });
    if (throttled(res, user, LIMITS.commentBurst, LIMITS.commentHour)) return;
    topic.comments = topic.comments || [];
    const comment = { id: crypto.randomBytes(9).toString('base64url'), authorId: user.id, authorName: user.name, authorKind: isTrainer(user) ? 'trainer' : 'member', text, createdAt: Date.now() };
    topic.comments.push(comment);
    saveSocial();
    json(res, 200, { ok: true, comment });
  },

  'POST /api/social/topics/comment/delete': async (req, res) => {
    const user = readSession(req);
    if (!user) return json(res, 401, { error: 'no has iniciado sesión' });
    const body = await readBody(req);
    const topic = social.topics.find(t => t.id === body.topicId);
    if (!topic) return json(res, 404, { error: 'ese tema ya no existe' });
    const comment = (topic.comments || []).find(c => c.id === body.commentId);
    if (!comment) return json(res, 404, { error: 'ese comentario no existe' });
    if (comment.authorId !== user.id && !isAdmin(user) && !isTrainer(user)) return json(res, 403, { error: 'prohibido' });
    if (comment.authorId !== user.id) moderationRemoved(user, comment.authorId, 'comment', 'topic:' + topic.id + ':' + comment.id);
    topic.comments = topic.comments.filter(c => c.id !== body.commentId);
    saveSocial();
    json(res, 200, { ok: true });
  },

  'POST /api/social/topics/delete': async (req, res) => {
    const user = readSession(req);
    if (!user) return json(res, 401, { error: 'no has iniciado sesión' });
    const body = await readBody(req);
    const topic = social.topics.find(t => t.id === body.id);
    if (!topic) return json(res, 404, { error: 'ese tema ya no existe' });
    if (topic.authorId !== user.id && !isAdmin(user) && !isTrainer(user)) return json(res, 403, { error: 'prohibido' });
    if (topic.authorId !== user.id) moderationRemoved(user, topic.authorId, 'topic', topic.id);
    social.topics = social.topics.filter(t => t.id !== body.id);
    saveSocial();
    json(res, 200, { ok: true });
  },

  /* ---------- Tablón de Entrenadores: news/tests trainers post for the gym to read. Read-only
     by default — a trainer/admin can flip `commentsEnabled` on their own post, and only then does
     the comment endpoint below accept anything, enforced server-side, not just hidden in the UI.
     ---------- */

  'GET /api/social/board': async (req, res) => {
    const user = readSession(req);
    if (!user) return json(res, 401, { error: 'no has iniciado sesión' });
    const board = social.board.filter(b => !hiddenByBlock(user, b.authorId)).map(b => ({ ...b, comments: (b.comments || []).filter(c => !hiddenByBlock(user, c.authorId)) }));
    json(res, 200, { board: board.sort((a, b) => b.createdAt - a.createdAt) });
  },

  'POST /api/social/board': async (req, res) => {
    const trainer = requireTrainer(req, res); if (!trainer) return;
    const body = await readBody(req);
    const title = String(body.title || '').trim().slice(0, 80);
    const text = String(body.text || '').trim().slice(0, 2000);
    if (!title || !text) return json(res, 400, { error: 'el aviso necesita un título y un mensaje' });
    const post = {
      id: crypto.randomBytes(9).toString('base64url'),
      authorId: trainer.id, authorName: trainer.name, authorKind: isTrainer(trainer) ? 'trainer' : 'member',
      title, text, commentsEnabled: false, createdAt: Date.now(), comments: []
    };
    social.board.push(post);
    saveSocial();
    json(res, 200, { ok: true, id: post.id });
  },

  'POST /api/social/board/toggle-comments': async (req, res) => {
    const user = readSession(req);
    if (!user) return json(res, 401, { error: 'no has iniciado sesión' });
    if (!isTrainer(user) && !isAdmin(user)) return json(res, 403, { error: 'prohibido' });
    const body = await readBody(req);
    const post = social.board.find(b => b.id === body.id);
    if (!post) return json(res, 404, { error: 'ese aviso ya no existe' });
    post.commentsEnabled = !!body.commentsEnabled;
    saveSocial();
    json(res, 200, { ok: true, commentsEnabled: post.commentsEnabled });
  },

  'POST /api/social/board/comment': async (req, res) => {
    const user = readSession(req);
    if (!user) return json(res, 401, { error: 'no has iniciado sesión' });
    const body = await readBody(req);
    const post = social.board.find(b => b.id === body.id);
    if (!post || hiddenByBlock(user, post.authorId)) return json(res, 404, { error: 'ese aviso ya no existe' });
    if (!post.commentsEnabled) return json(res, 403, { error: 'los comentarios están desactivados en este aviso' });
    const text = String(body.text || '').trim().slice(0, 300);
    if (!text) return json(res, 400, { error: 'el comentario no puede estar vacío' });
    if (throttled(res, user, LIMITS.commentBurst, LIMITS.commentHour)) return;
    post.comments = post.comments || [];
    const comment = { id: crypto.randomBytes(9).toString('base64url'), authorId: user.id, authorName: user.name, authorKind: isTrainer(user) ? 'trainer' : 'member', text, createdAt: Date.now() };
    post.comments.push(comment);
    saveSocial();
    json(res, 200, { ok: true, comment });
  },

  'POST /api/social/board/comment/delete': async (req, res) => {
    const user = readSession(req);
    if (!user) return json(res, 401, { error: 'no has iniciado sesión' });
    const body = await readBody(req);
    const post = social.board.find(b => b.id === body.postId);
    if (!post) return json(res, 404, { error: 'ese aviso ya no existe' });
    const comment = (post.comments || []).find(c => c.id === body.commentId);
    if (!comment) return json(res, 404, { error: 'ese comentario no existe' });
    if (comment.authorId !== user.id && !isAdmin(user) && !isTrainer(user)) return json(res, 403, { error: 'prohibido' });
    if (comment.authorId !== user.id) moderationRemoved(user, comment.authorId, 'comment', 'board:' + post.id + ':' + comment.id);
    post.comments = post.comments.filter(c => c.id !== body.commentId);
    saveSocial();
    json(res, 200, { ok: true });
  },

  'POST /api/social/board/delete': async (req, res) => {
    const user = readSession(req);
    if (!user) return json(res, 401, { error: 'no has iniciado sesión' });
    const body = await readBody(req);
    const post = social.board.find(b => b.id === body.id);
    if (!post) return json(res, 404, { error: 'ese aviso ya no existe' });
    if (post.authorId !== user.id && !isAdmin(user)) return json(res, 403, { error: 'prohibido' });
    if (post.authorId !== user.id) moderationRemoved(user, post.authorId, 'board', post.id);
    social.board = social.board.filter(b => b.id !== body.id);
    saveSocial();
    json(res, 200, { ok: true });
  },

  /* ---------- Challenges & Goals ("Desafíos y Metas") ---------- */
  // A challenge is gym-wide and trainer-authored (same requireTrainer gate as assigning a
  // routine directly) — members opt in, and progress is never typed in by hand, only ever
  // computed fresh from what they already logged (challengeProgress above). A goal is the
  // opposite direction: personal and private by default (mirrors S.targetW's bodyweight goal,
  // now generalised to a target weight on any exercise too) — publishing one is the one
  // deliberate act that puts a single number of theirs in front of the rest of the gym.

  'GET /api/social/challenges': async (req, res) => {
    const user = readSession(req);
    if (!user) return json(res, 401, { error: 'no has iniciado sesión' });
    const today = new Date().toISOString().slice(0, 10);
    const list = social.challenges.filter(c => !hiddenByBlock(user, c.authorId)).map(c => ({
      id: c.id, name: c.name, description: c.description, type: c.type,
      targetWorkouts: c.targetWorkouts || null, exId: c.exId || null, exName: c.exName || null,
      metric: c.metric || null, targetValue: c.targetValue || null,
      startDate: c.startDate, endDate: c.endDate, authorName: c.authorName, createdAt: c.createdAt,
      participantCount: c.participants.length, joined: c.participants.includes(user.id),
      active: c.endDate >= today
    })).sort((a, b) => b.createdAt - a.createdAt);
    json(res, 200, { challenges: list });
  },

  // Full leaderboard — reads every participant's own state file, same cross-user read the
  // trainer/admin routes already rely on (readState), just fanned out over a whole list.
  'GET /api/social/challenges/detail': async (req, res) => {
    const user = readSession(req);
    if (!user) return json(res, 401, { error: 'no has iniciado sesión' });
    const id = new URL(req.url, 'http://x').searchParams.get('id') || '';
    const c = social.challenges.find(x => x.id === id);
    if (!c || hiddenByBlock(user, c.authorId)) return json(res, 404, { error: 'ese desafío ya no existe' });
    const leaderboardVisible = c.participants.includes(user.id) || user.id === c.authorId || isTrainer(user);
    const leaderboard = (leaderboardVisible ? c.participants : []).filter(uid => !hiddenByBlock(user, uid) && canViewSocialShare(user, uid, 'challenge')).map(uid => {
      const u = db.users.find(x => x.id === uid);
      return { userId: uid, userName: u ? u.name : 'Socio', value: challengeProgress(c, readState(uid)) };
    }).sort((a, b) => b.value - a.value);
    json(res, 200, {
      challenge: {
        id: c.id, name: c.name, description: c.description, type: c.type,
        targetWorkouts: c.targetWorkouts || null, exId: c.exId || null, exName: c.exName || null,
        metric: c.metric || null, targetValue: c.targetValue || null,
        startDate: c.startDate, endDate: c.endDate, authorId: c.authorId, authorName: c.authorName
      },
      leaderboard, leaderboardVisible, joined: c.participants.includes(user.id)
    });
  },

  'POST /api/social/challenges/new': async (req, res) => {
    const trainer = requireTrainer(req, res); if (!trainer) return;
    const body = await readBody(req);
    const name = String(body.name || '').trim().slice(0, 60);
    const description = String(body.description || '').trim().slice(0, 300);
    const type = ['frequency', 'exercise'].includes(body.type) ? body.type : null;
    const startDate = String(body.startDate || '');
    const endDate = String(body.endDate || '');
    if (!name || !type || !/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate) || endDate < startDate)
      return json(res, 400, { error: 'faltan datos o las fechas no son válidas' });
    const ch = {
      id: crypto.randomBytes(9).toString('base64url'), name, description, type, startDate, endDate,
      authorId: trainer.id, authorName: trainer.name, authorKind: isTrainer(trainer) ? 'trainer' : 'member',
      createdAt: Date.now(), participants: []
    };
    if (type === 'frequency') {
      const n = Math.round(+body.targetWorkouts);
      if (!(n > 0)) return json(res, 400, { error: 'indica cuántos entrenos hay que completar' });
      ch.targetWorkouts = Math.min(60, n);
    } else {
      const exId = String(body.exId || '');
      const metric = ['sets', 'reps', 'volume'].includes(body.metric) ? body.metric : null;
      const targetValue = +body.targetValue;
      if (!exId || !metric || !(targetValue > 0)) return json(res, 400, { error: 'indica el ejercicio, la métrica y el objetivo' });
      ch.exId = exId; ch.exName = String(body.exName || '').trim().slice(0, 60) || exId; ch.metric = metric; ch.targetValue = targetValue;
    }
    social.challenges.push(ch);
    saveSocial();
    json(res, 200, { ok: true, id: ch.id });
  },

  'POST /api/social/challenges/join': async (req, res) => {
    const user = readSession(req);
    if (!user) return json(res, 401, { error: 'no has iniciado sesión' });
    const body = await readBody(req);
    const c = social.challenges.find(x => x.id === body.id);
    if (!c || hiddenByBlock(user, c.authorId)) return json(res, 404, { error: 'ese desafío ya no existe' });
    if (!c.participants.includes(user.id)) {
      c.participants.push(user.id);
      if (c.authorId !== user.id) {
        const n = notificationStore.create(c.authorId, { type: 'challenge', actor: { id: user.id, name: user.name }, target: { kind: 'challenge', id: c.id }, deepLink: '/social?tab=challenges&id=' + c.id, dedupeKey: 'challenge-join:' + c.id + ':' + user.id });
        if (n) sendSocialPush(c.authorId, { title: 'Nuevo participante', body: `${user.name} se ha unido a ${c.name}`, tag: 'challenge-' + c.id, url: '#/social?tab=challenges&id=' + c.id }, 'challenge');
      }
    }
    saveSocial();
    json(res, 200, { ok: true });
  },

  'POST /api/social/challenges/leave': async (req, res) => {
    const user = readSession(req);
    if (!user) return json(res, 401, { error: 'no has iniciado sesión' });
    const body = await readBody(req);
    const c = social.challenges.find(x => x.id === body.id);
    if (!c) return json(res, 404, { error: 'ese desafío ya no existe' });
    c.participants = c.participants.filter(id => id !== user.id);
    saveSocial();
    json(res, 200, { ok: true });
  },

  'POST /api/social/challenges/delete': async (req, res) => {
    const user = readSession(req);
    if (!user) return json(res, 401, { error: 'no has iniciado sesión' });
    const body = await readBody(req);
    const c = social.challenges.find(x => x.id === body.id);
    if (!c) return json(res, 404, { error: 'ese desafío ya no existe' });
    if (c.authorId !== user.id && !isAdmin(user)) return json(res, 403, { error: 'prohibido' });
    if (c.authorId !== user.id) moderationRemoved(user, c.authorId, 'challenge', c.id);
    social.challenges = social.challenges.filter(x => x.id !== body.id);
    saveSocial();
    json(res, 200, { ok: true });
  },

  // Published goals only ever hold ONE number — the target — snapshotted at publish time;
  // "current" is always read live off the publisher's own state, same live-computation
  // principle as challenges, just for a party of one instead of a leaderboard.
  'GET /api/social/goals': async (req, res) => {
    const user = readSession(req);
    if (!user) return json(res, 401, { error: 'no has iniciado sesión' });
    // A goal is somebody's own number: the author sees theirs; an exercise goal follows the "records" privacy like a mark; body weight is health data and
    // only ever reaches accepted friends who may see the profile. Blocks cut both.
    const goalVisible = g => {
      if (g.userId === user.id) return true;
      if (hiddenByBlock(user, g.userId)) return false;
      if (g.kind === 'bodyweight') { const p = notificationStore.privacyFor(g.userId); return p.profile !== 'private' && p.activity !== 'nobody' && socialFriends(g.userId, user.id); }
      return canViewSocialShare(user, g.userId, 'pr');
    };
    const list = social.goals.filter(goalVisible).map(g => {
      const S = readState(g.userId);
      const current = !S ? 0 : g.kind === 'bodyweight'
        ? ((S.bodyweight || []).length ? S.bodyweight[S.bodyweight.length - 1].w : 0)
        : bestWeightForServer(S, g.exId);
      return { ...g, current, unit: S?.unit || 'kg' };
    }).sort((a, b) => b.createdAt - a.createdAt);
    json(res, 200, { goals: list });
  },

  'POST /api/social/goals/publish': async (req, res) => {
    const user = readSession(req);
    if (!user) return json(res, 401, { error: 'no has iniciado sesión' });
    const body = await readBody(req);
    const kind = ['bodyweight', 'exercise'].includes(body.kind) ? body.kind : null;
    if (!kind) return json(res, 400, { error: 'tipo de meta no válido' });
    const target = +body.target;
    if (!(target > 0)) return json(res, 400, { error: 'indica un objetivo válido' });
    const exId = kind === 'exercise' ? String(body.exId || '') : null;
    if (kind === 'exercise' && !exId) return json(res, 400, { error: 'indica el ejercicio' });
    const exName = kind === 'exercise' ? (String(body.exName || '').trim().slice(0, 60) || exId) : null;
    // One published goal per person per kind (and per exercise, for exercise goals) —
    // publishing again just updates the target instead of piling up duplicates.
    let g = social.goals.find(x => x.userId === user.id && x.kind === kind && (kind !== 'exercise' || x.exId === exId));
    if (g) { g.target = target; g.updatedAt = Date.now(); }
    else {
      g = {
        id: crypto.randomBytes(9).toString('base64url'), userId: user.id, userName: user.name,
        authorKind: isTrainer(user) ? 'trainer' : 'member', kind, exId, exName, target, createdAt: Date.now()
      };
      social.goals.push(g);
    }
    saveSocial();
    json(res, 200, { ok: true, id: g.id });
  },

  'POST /api/social/goals/unpublish': async (req, res) => {
    const user = readSession(req);
    if (!user) return json(res, 401, { error: 'no has iniciado sesión' });
    const body = await readBody(req);
    const g = social.goals.find(x => x.id === body.id);
    if (!g) return json(res, 200, { ok: true });
    if (g.userId !== user.id && !isAdmin(user)) return json(res, 403, { error: 'prohibido' });
    social.goals = social.goals.filter(x => x.id !== body.id);
    saveSocial();
    json(res, 200, { ok: true });
  },

  // Trimmed member list for trainer actions — searchable across the centre, without admin-only profile fields.
  'GET /api/trainer/members': async (req, res) => {
    const staff = requireTrainer(req, res); if (!staff) return;
    const members = db.users.filter(u => !u.disabled && canAccessMember(staff, u, isAdmin)).map(u => ({ id: u.id, name: u.name, avatar: u.avatar || null }));
    json(res, 200, { members });
  },

  // Pushes one of the TRAINER'S OWN published routines straight onto any member's plan — same
  // mechanism as apply-starter-plan below: mutate the member's state file directly, bump _ts, let
  // their own device pick it up on next pullState(). Content authorship remains a separate rule.
  'POST /api/trainer/assign-routine': async (req, res) => {
    const trainer = requireTrainer(req, res); if (!trainer) return;
    const body = await readBody(req);
    const post = social.routines.find(r => r.id === body.routineId);
    if (!post) return json(res, 404, { error: 'esa rutina no existe' });
    if (post.authorId !== trainer.id) return json(res, 403, { error: 'solo puedes asignar rutinas que hayas publicado tú mismo' });
    const member = memberFor(res, trainer, body.memberId, 'ese miembro no existe'); if (!member) return;
    const S = readState(member.id);
    if (!S) return json(res, 400, { error: 'este miembro nunca ha sincronizado — todavía no hay nada donde asignar' });
    const replay = directReceipt(S, body, 'assign-routine');
    if (replay) return json(res, 200, replay);
    S.customEx = S.customEx || [];
    (post.customExDefs || []).forEach(def => { if (!S.customEx.some(x => x.id === def.id)) S.customEx.push(def); });
    const routine = { id: crypto.randomBytes(9).toString('base64url'), name: post.name, emoji: post.emoji, ex: JSON.parse(JSON.stringify(post.ex)) };
    if (post.prog) routine.prog = post.prog;
    S.routines = [...(S.routines || []), routine];
    S._ts = Date.now();
    saveDirect(member.id, S, body, 'assign-routine', { ok: true, routineId: routine.id });
    json(res, 200, { ok: true, routineId: routine.id, sync: { revision: S._sync.revision, generation: S._sync.generation } });
  },

  // Same as assign-routine, but for a whole Program: every embedded routine lands in the
  // member's S.routines with a fresh id, then one new S.programs entry groups them — so the
  // member gets the whole plan, not loose routines they'd have to group themselves.
  'POST /api/trainer/assign-program': async (req, res) => {
    const trainer = requireTrainer(req, res); if (!trainer) return;
    const body = await readBody(req);
    const post = social.programs.find(p => p.id === body.programId);
    if (!post) return json(res, 404, { error: 'ese programa no existe' });
    if (post.authorId !== trainer.id) return json(res, 403, { error: 'solo puedes asignar programas que hayas publicado tú mismo' });
    const member = memberFor(res, trainer, body.memberId, 'ese miembro no existe'); if (!member) return;
    const S = readState(member.id);
    if (!S) return json(res, 400, { error: 'este miembro nunca ha sincronizado — todavía no hay nada donde asignar' });
    const replay = directReceipt(S, body, 'assign-program');
    if (replay) return json(res, 200, replay);
    S.customEx = S.customEx || [];
    const routineIds = [];
    for (const r of post.routines) {
      (r.customExDefs || []).forEach(def => { if (!S.customEx.some(x => x.id === def.id)) S.customEx.push(def); });
      const routine = { id: crypto.randomBytes(9).toString('base64url'), name: r.name, emoji: r.emoji, ex: JSON.parse(JSON.stringify(r.ex)) };
      if (r.prog) routine.prog = r.prog;
      routineIds.push(routine.id);
      S.routines = [...(S.routines || []), routine];
    }
    S.programs = [...(S.programs || []), { id: crypto.randomBytes(9).toString('base64url'), name: post.name, emoji: post.emoji, routineIds }];
    S._ts = Date.now();
    saveDirect(member.id, S, body, 'assign-program', { ok: true });
    json(res, 200, { ok: true, sync: { revision: S._sync.revision, generation: S._sync.generation } });
  },

  /* ---------- Trainer panel (desktop): build/edit a member's plan directly ---------- */
  // Same "mutate the member's state file directly" mechanism as assign-routine/assign-program
  // above, but for the desktop trainer panel: the trainer supplies the routine/program content
  // themselves instead of pointing at something already published to Social. Read-only here on
  // purpose — never the member's workout history or body weight, same reduced blast radius
  // GET /api/trainer/members already keeps to.
  'GET /api/trainer/member-plan': async (req, res) => {
    const staff = requireTrainer(req, res); if (!staff) return;
    const member = memberFor(res, staff, new URL(req.url, 'http://x').searchParams.get('id') || '', 'ese miembro no existe'); if (!member) return;
    const S = readState(member.id);
    json(res, 200, { routines: S?.routines || [], programs: S?.programs || [],
      gym: S ? { availableEquipment: gymEquipmentContext(S).availableEquipment } : null, place: S ? placeForStaff(S) : null,
      sync: S ? { revision: S._sync.revision, generation: S._sync.generation } : null });
  },

  // body: { memberId, routineId?, name, emoji, ex, customExDefs?, prog? } — same validation as
  // POST /api/social/routines. Passing `routineId` for a routine already on that member's plan
  // replaces it in place (same id, so a program's routineIds referencing it stay valid);
  // omitting it (or passing one that doesn't match) appends a new routine instead.
  'POST /api/trainer/member-routine': async (req, res) => {
    const staff = requireTrainer(req, res); if (!staff) return;
    const body = await readBody(req);
    const member = memberFor(res, staff, body.memberId, 'ese miembro no existe'); if (!member) return;
    const name = String(body.name || '').trim().slice(0, 60);
    const ex = Array.isArray(body.ex) ? body.ex : null;
    if (!name || !ex || !ex.length) return json(res, 400, { error: 'una rutina necesita un nombre y al menos un ejercicio' });
    const customExDefs = Array.isArray(body.customExDefs)
      ? body.customExDefs.filter(d => d && typeof d.id === 'string' && typeof d.n === 'string') : [];
    const customIds = new Set(customExDefs.map(d => d.id));
    if (ex.some(e => typeof e.id === 'string' && e.id.startsWith('c') && !customIds.has(e.id)))
      return json(res, 400, { error: 'faltan definiciones de uno o más ejercicios personalizados en esta rutina' });
    // 2J protocol, when the save carries its context (Constructor V2): declared restrictions are
    // never overridable; a methodological FAIL needs a conscious override with a reason.
    const policy = enforcePlanPolicy([ex], sanitizePlanMeta(body.meta), blockTypesOf(sanitizeRoutineBlocks(body.blocks, ex)));
    if (policy) return json(res, policy.status, { error: policy.error, validation: policy.validation });
    const S = readState(member.id);
    if (!S) return json(res, 400, { error: 'este miembro nunca ha sincronizado — todavía no hay nada donde asignar' });
    const replay = trainerReceipt(S, body, 'member-routine');
    if (replay) return json(res, 200, replay);
    S.customEx = S.customEx || [];
    customExDefs.forEach(def => { if (!S.customEx.some(x => x.id === def.id)) S.customEx.push(def); });
    S.routines = S.routines || [];
    const existingIdx = body.routineId ? S.routines.findIndex(r => r.id === body.routineId) : -1;
    const routine = { id: existingIdx >= 0 ? body.routineId : crypto.randomBytes(9).toString('base64url'), name, emoji: String(body.emoji || 'dumbbell').slice(0, 20), ex };
    if (body.prog) routine.prog = String(body.prog).slice(0, 20);
    const cover = coverFromBody(body, existingIdx >= 0 ? S.routines[existingIdx] : null);
    if (cover.error) return json(res, 400, { error: cover.error });
    if (cover.image) routine.image = cover.image;
    // Constructor V2: which blocks the day was built from, and under which goal/level/restrictions.
    const blocks = sanitizeRoutineBlocks(body.blocks, ex);
    if (blocks.length) routine.blocks = blocks;
    const meta = sanitizePlanMeta(body.meta);
    if (meta) routine.meta = meta;
    if (existingIdx >= 0) {
      snapshotVersionIfChanged(S, 'routineVersions', S.routines[existingIdx], routine);
      S.routines[existingIdx] = routine;
    } else {
      S.routines.push(routine);
    }
    S._ts = Date.now();
    saveTrainer(member.id, S, body, 'member-routine', { ok: true, routineId: routine.id });
    json(res, 200, { ok: true, sync: { revision: S._sync.revision, generation: S._sync.generation }, routineId: routine.id });
  },

  // body: { memberId, routineId, name? } — a copy of one routine of this member's plan, as a loose routine (no program, no schedule, no cover:
  // a cover file belongs to the original). Same staff access as member-routine.
  'POST /api/trainer/member-routine-duplicate': async (req, res) => {
    const staff = requireTrainer(req, res); if (!staff) return;
    const body = await readBody(req);
    const member = memberFor(res, staff, body.memberId, 'ese miembro no existe'); if (!member) return;
    const S = readState(member.id);
    if (!S) return json(res, 400, { error: 'este miembro nunca ha sincronizado — todavía no hay nada donde asignar' });
    const replay = trainerReceipt(S, body, 'member-routine-duplicate');
    if (replay) return json(res, 200, replay);
    const src = (S.routines || []).find(r => r.id === String(body.routineId || ''));
    if (!src) return json(res, 404, { error: 'esa rutina no existe' });
    const copy = JSON.parse(JSON.stringify(src));
    delete copy.image;
    copy.id = crypto.randomBytes(9).toString('base64url');
    copy.name = (String(body.name || '').trim() || src.name + ' (copia)').slice(0, 60);
    S.routines.push(copy);
    S._ts = Date.now();
    saveTrainer(member.id, S, body, 'member-routine-duplicate', { ok: true, routineId: copy.id });
    json(res, 200, { ok: true, sync: { revision: S._sync.revision, generation: S._sync.generation }, routineId: copy.id });
  },

  // body: { memberId, routineId } or { memberId, routineIds } — takes routines off this member's plan (same staff access as member-routine above).
  // Only the plan changes: workouts, marks, progression and stats are never touched, and the old content stays in the
  // member's routineVersions trace. If a routine drove the week (weekday map, a program's own map, a planned day) that slot
  // is cleared, and an active program left with no routine at all is deactivated, so the member is left with no active routine.
  'POST /api/trainer/member-routine-delete': async (req, res) => {
    const staff = requireTrainer(req, res); if (!staff) return;
    const body = await readBody(req);
    const member = memberFor(res, staff, body.memberId, 'ese miembro no existe'); if (!member) return;
    const S = readState(member.id);
    if (!S) return json(res, 400, { error: 'este miembro nunca ha sincronizado — todavía no hay nada donde asignar' });
    const replay = trainerReceipt(S, body, 'member-routine-delete');
    if (replay) return json(res, 200, replay);
    const removed = dropRoutines(S, body.routineIds ? idList(body.routineIds) : [String(body.routineId || '')], (key, before, after) => snapshotVersionIfChanged(S, key, before, after));
    if (!removed.length) return json(res, 404, { error: 'esa rutina no existe' });
    S._ts = Date.now();
    const result = { ok: true, routineId: removed[0], removed: removed.length };
    saveTrainer(member.id, S, body, 'member-routine-delete', result);
    json(res, 200, { ...result, sync: { revision: S._sync.revision, generation: S._sync.generation } });
  },

  // body: { memberId, programId, withRoutines? } — takes a program off this member's plan. Its routines stay as loose ones unless
  // `withRoutines`, which also removes those no other program uses. Same guarantees as member-routine-delete.
  'POST /api/trainer/member-program-delete': async (req, res) => {
    const staff = requireTrainer(req, res); if (!staff) return;
    const body = await readBody(req);
    const member = memberFor(res, staff, body.memberId, 'ese miembro no existe'); if (!member) return;
    const S = readState(member.id);
    if (!S) return json(res, 400, { error: 'este miembro nunca ha sincronizado — todavía no hay nada donde asignar' });
    const replay = trainerReceipt(S, body, 'member-program-delete');
    if (replay) return json(res, 200, replay);
    const dropped = dropProgram(S, String(body.programId || ''), { withRoutines: body.withRoutines === true }, (key, before, after) => snapshotVersionIfChanged(S, key, before, after));
    if (!dropped) return json(res, 404, { error: 'ese programa no existe' });
    S._ts = Date.now();
    const result = { ok: true, programId: body.programId, ...dropped };
    saveTrainer(member.id, S, body, 'member-program-delete', result);
    json(res, 200, { ...result, sync: { revision: S._sync.revision, generation: S._sync.generation } });
  },

  // body: { memberId, programId? | name, routineIds?, programIds? } — brings routines already on the plan, and/or whole programs,
  // together in one program (lib/plan-organize.js). Grouping prescribes nothing new, so only a declared restriction stops it; the
  // protocol's advice on the resulting week is shown by the Constructor, where the trainer arranges the days.
  'POST /api/trainer/member-program-merge': async (req, res) => {
    const staff = requireTrainer(req, res); if (!staff) return;
    const body = await readBody(req);
    const member = memberFor(res, staff, body.memberId, 'ese miembro no existe'); if (!member) return;
    const S = readState(member.id);
    if (!S) return json(res, 400, { error: 'este miembro nunca ha sincronizado — todavía no hay nada donde asignar' });
    const replay = trainerReceipt(S, body, 'member-program-merge');
    if (replay) return json(res, 200, replay);
    const merged = mergeIntoProgram(S, body, (key, before, after) => snapshotVersionIfChanged(S, key, before, after),
      (program, routines) => enforcePlanPolicy(routines.map(r => r.ex || []), program.meta && { ...program.meta, override: program.meta.override || { reason: 'grouping' } },
        Object.assign({}, ...routines.map(r => blockTypesOf(r.blocks)))));
    if (merged.error) return json(res, merged.status, { error: merged.error, ...(merged.validation ? { validation: merged.validation } : {}) });
    S._ts = Date.now();
    const result = { ok: true, programId: merged.program.id };
    saveTrainer(member.id, S, body, 'member-program-merge', result);
    json(res, 200, { ...result, sync: { revision: S._sync.revision, generation: S._sync.generation } });
  },

  // body: { memberId, programId?, name, emoji, routineIds, week? } — routineIds must already be
  // on this member's plan (build them with member-routine first). Unlike assign-program above,
  // `week` travels with it (weekday -> routineId), since here the trainer is scheduling it
  // directly rather than leaving that step for the member to do afterward.
  'POST /api/trainer/member-program': async (req, res) => {
    const staff = requireTrainer(req, res); if (!staff) return;
    const body = await readBody(req);
    const member = memberFor(res, staff, body.memberId, 'ese miembro no existe'); if (!member) return;
    const name = String(body.name || '').trim().slice(0, 60);
    const routineIds = Array.isArray(body.routineIds) ? body.routineIds : null;
    const guidedProgramId = typeof body.guidedProgramId === 'string' ? body.guidedProgramId : '';
    if (!guidedProgramId && (!name || !routineIds || !routineIds.length)) return json(res, 400, { error: 'un programa necesita un nombre y al menos una rutina' });
    const S = readState(member.id);
    if (!S) return json(res, 400, { error: 'este miembro nunca ha sincronizado — todavía no hay nada donde asignar' });
    const replay = trainerReceipt(S, body, 'member-program');
    if (replay) return json(res, 200, replay);
    if (guidedProgramId) {
      const seed = guidedStore.findProgram(guidedProgramId);
      if (!seed) return json(res, 404, { error: 'ese programa oficial no existe' });
      const sourceIds = [...new Set(seed.weeks.flatMap(w => w.sessions.map(s => s.routineId)))];
      const sourceRoutines = sourceIds.map(id => guidedStore.find(id, { id: '__official_program__' })).filter(Boolean);
      if (sourceRoutines.length !== sourceIds.length || sourceRoutines.some(r => r.official !== true || r.active === false))
        return json(res, 409, { error: 'una rutina del programa ya no está disponible' });
      const restrictions = [...new Set([...(S.programs || []), ...(S.routines || [])].flatMap(x => x?.meta?.restrictions || []))];
      const policy = enforcePlanPolicy(sourceRoutines.map(r => r.ex), sanitizePlanMeta({ goal: seed.goal, level: seed.level, restrictions }), Object.assign({}, ...sourceRoutines.map(r => blockTypesOf(r.blocks))));
      if (policy) return json(res, policy.status, { error: policy.error, validation: policy.validation });
      const routineIdsBySource = Object.fromEntries(sourceIds.map(id => [id, crypto.randomBytes(9).toString('base64url')]));
      const memberRoutines = sourceRoutines.map(r => ({ id: routineIdsBySource[r.id], name: r.name, emoji: 'sparkles', ex: JSON.parse(JSON.stringify(r.ex)),
        blocks: JSON.parse(JSON.stringify(r.blocks || [])), meta: { goal: r.goal, level: r.level, restrictions, v: r.protocolVersion || '1.0' } }));
      const routineSnapshots = Object.fromEntries(sourceRoutines.map(r => [r.id, JSON.parse(JSON.stringify(r))]));
      const programId = crypto.randomBytes(9).toString('base64url');
      const assigned = { id: programId, name: seed.name, emoji: 'sparkles', routineIds: sourceIds.map(id => routineIdsBySource[id]),
        week: Object.fromEntries((seed.weeks[0]?.sessions || []).map(s => [String(s.day), routineIdsBySource[s.routineId]])),
        source: 'guided-v2', schemaVersion: 1, catalogId: seed.id, status: 'assigned', meta: { goal: seed.goal, level: seed.level, restrictions },
        weeksCount: seed.weeksCount, sessionsPerWeek: seed.sessionsPerWeek, durationLabel: seed.durationLabel, equipment: seed.equipment,
        profileTypes: seed.profileTypes, lowImpact: seed.lowImpact, featured: seed.featured, cover: seed.cover,
        weeks: JSON.parse(JSON.stringify(seed.weeks)), routineSnapshots };
      S.routines = [...(S.routines || []), ...memberRoutines];
      S.programs = [...(S.programs || []), assigned];
      S._ts = Date.now();
      saveTrainer(member.id, S, body, 'member-program', { ok: true, programId });
      return json(res, 200, { ok: true, programId, sync: { revision: S._sync.revision, generation: S._sync.generation } });
    }
    const memberRoutineIds = new Set((S.routines || []).map(r => r.id));
    if (routineIds.some(id => !memberRoutineIds.has(id))) return json(res, 400, { error: 'una de las rutinas no pertenece a este miembro' });
    const progRoutines = routineIds.map(id => S.routines.find(r => r.id === id) || {});
    const programPolicy = enforcePlanPolicy(progRoutines.map(r => r.ex || []), sanitizePlanMeta(body.meta), Object.assign({}, ...progRoutines.map(r => blockTypesOf(r.blocks))));
    if (programPolicy) return json(res, programPolicy.status, { error: programPolicy.error, validation: programPolicy.validation });
    const week = {};
    if (body.week && typeof body.week === 'object') {
      for (const [d, rid] of Object.entries(body.week)) { if (routineIds.includes(rid)) week[d] = rid; }
    }
    S.programs = S.programs || [];
    const existingIdx = body.programId ? S.programs.findIndex(p => p.id === body.programId) : -1;
    const program = { id: existingIdx >= 0 ? body.programId : crypto.randomBytes(9).toString('base64url'), name, emoji: String(body.emoji || 'folder').slice(0, 20), routineIds, week };
    const programMeta = sanitizePlanMeta(body.meta);
    if (programMeta) program.meta = programMeta;
    if (S.programs[existingIdx]?.activatedAt) program.activatedAt = S.programs[existingIdx].activatedAt;
    const cover = coverFromBody(body, existingIdx >= 0 ? S.programs[existingIdx] : null);
    if (cover.error) return json(res, 400, { error: cover.error });
    if (cover.image) program.image = cover.image;
    if (existingIdx >= 0) {
      snapshotVersionIfChanged(S, 'programVersions', S.programs[existingIdx], program);
      S.programs[existingIdx] = program;
    } else {
      S.programs.push(program);
    }
    S._ts = Date.now();
    saveTrainer(member.id, S, body, 'member-program', { ok: true, programId: program.id });
    json(res, 200, { ok: true, sync: { revision: S._sync.revision, generation: S._sync.generation }, programId: program.id });
  },

  // GET /api/trainer/routine-versions?memberId=&routineId= — traceability only (V3): the
  // current (active) routine plus its past versions, newest first. No restore endpoint — the
  // brief only asks to be able to SEE that a meaningfully-changed assignment used to look
  // different, not to revert it.
  'GET /api/trainer/routine-versions': async (req, res) => {
    const staff = requireTrainer(req, res); if (!staff) return;
    const q = new URL(req.url, 'http://x').searchParams;
    const member = memberFor(res, staff, q.get('memberId') || '', 'ese miembro no existe'); if (!member) return;
    const S = readState(member.id);
    const routineId = q.get('routineId') || '';
    const current = (S?.routines || []).find(r => r.id === routineId) || null;
    const versions = ((S?.routineVersions || {})[routineId] || []).slice().reverse();
    json(res, 200, { current, versions });
  },

  // Same idea for programs.
  'GET /api/trainer/program-versions': async (req, res) => {
    const staff = requireTrainer(req, res); if (!staff) return;
    const q = new URL(req.url, 'http://x').searchParams;
    const member = memberFor(res, staff, q.get('memberId') || '', 'ese miembro no existe'); if (!member) return;
    const S = readState(member.id);
    const programId = q.get('programId') || '';
    const current = (S?.programs || []).find(p => p.id === programId) || null;
    const versions = ((S?.programVersions || {})[programId] || []).slice().reverse();
    json(res, 200, { current, versions });
  },

  /* ---------- AI Coach ---------- */
  // Routes live in coach/routes.js and are handed the helpers above rather than importing
  // them: they are closures over db and SECRET, and passing them in keeps that module free of
  // a cycle. Every one of them is inert while the feature is unconfigured.
  ...coachRoutes({ json, readBody, readSession, requireAdmin }),

  /* ---------- IA del panel de entrenador (siempre Claude, independiente del Coach) ---------- */
  // Same factory shape as coachRoutes, but its own file (coach/trainer-ai.js) so this instance's
  // member-facing Coach and the trainer panel's "Generate with AI" can be configured, connected
  // and even enabled/disabled completely independently of each other.
  ...trainerAIRoutes({ json, readBody, requireAdmin, requireTrainer, memberFor }),

  /* ---------- IA auxiliar de 2J (siempre Gemini, hoy solo exercise_import_matching) ---------- */
  // Same factory shape again — its own file (lib/aux-ai-config.js), its own credential, its own
  // log, no shared state with the Coach or the trainer panel's AI above.
  ...auxAIRoutes({ json, readBody, requireAdmin }),

  /* ---------- Amigos + chat con entrenadores ---------- */
  // Same factory shape as coachRoutes — their own data/friends.json and data/chat.json, no
  // per-member/per-trainer assignment concept to hook into (trainer status is global, see
  // isTrainer above), so chat is one shared inbox every trainer/admin can see and reply to.
  ...friendsRoutes({ json, readBody, readSession, limit: socialLimit, sendPush: (uid, payload) => sendSocialPush(uid, payload, 'friend_request'), users: () => db.users, notify: notificationStore.create }),
  ...chatRoutes({ json, readBody, readSession, limit: socialLimit, sendPush: (uid, payload) => sendSocialPush(uid, payload, 'message'), isTrainer, canReachMember: (staff, memberId) => { const m = db.users.find(u => u.id === memberId); return !!m && canAccessMember(staff, m, isAdmin); }, users: () => db.users, notify: notificationStore.create, markThreadNotificationsRead: (uid, id) => notificationStore.markTargetRead(uid, 'chat', id), resolveShare: (id, viewer) => {
    const share = sharingStore.findShare(id); if (!share) return null;
    if (share.snapshot) return canOpenPrivateShare(share, viewer) ? { id: share.id, kind: share.kind, authorName: share.authorName, card: snapshotCard(share), private: true } : null;
    const pref = notificationStore.privacyFor(share.authorId);
    const kind = share.kind === 'record' ? 'pr' : ['routine', 'program'].includes(share.kind) ? 'routine' : ['achievement', 'streak'].includes(share.kind) ? 'achievement' : share.kind;
    if (!canViewSocialShare(viewer, share.authorId, kind)) return null;
    const card = resolveShareTarget(share.authorId, share.kind, share.targetId, share.include);
    return card ? { id: share.id, kind: share.kind, authorName: share.authorName, card } : null;
  }, isFriend: (a, b) => {
    // Friend graph is the existing authoritative relationship model.
    return friendsStore.friendIdsOf(a).includes(b) && !friendsStore.isBlocked(a, b) && !friendsStore.isBlocked(b, a);
  } }),
  ...sharingRoutes({ json, readBody, readSession, limit: socialLimit, moderated: (actor, authorId, type, id) => moderationRemoved(actor, authorId, type, id), featureOn: key => featuresStore.isOn(key), postSnapshot: (ownerId, kind, targetId) => {
    const p = (kind === 'routine' ? social.routines : social.programs).find(x => x.id === targetId && x.authorId === ownerId);
    if (!p) return null;
    const meta = { level: p.level, goal: p.goal, duration: p.duration, origin: 'community' };
    return kind === 'routine' ? { snapshot: { name: p.name, emoji: p.emoji, prog: p.prog, ex: p.ex, customExDefs: p.customExDefs }, meta }
      : { snapshot: { name: p.name, emoji: p.emoji, routines: p.routines, daysPerWeek: p.daysPerWeek }, meta };
  }, users: () => db.users, isAdmin, resolveTarget: resolveShareTarget, canShareWith: (ownerId, viewerId, kind) => canViewSocialShare({ id: viewerId }, ownerId, kind === 'record' ? 'pr' : ['routine', 'program'].includes(kind) ? 'routine' : ['achievement', 'streak'].includes(kind) ? 'achievement' : kind), resolveReported: resolveReportedContent, removeReported: removeReportedContent, notify: notificationStore.create, sendPush: (uid, payload, type) => sendSocialPush(uid, payload, type) }),
  ...notificationRoutes({ json, readBody, readSession }),
  ...webhookRoutes({ json, readBody, readSession, store: webhookStore, service: webhooks }),
  ...calendarRoutes({ json, readBody, readSession, store: calendarStore, enabled: process.env.CALENDAR_FEED_ENABLED === '1', origin: new URL(ORIGIN).origin,
    userById, sessionVersion, readState, memberGate: (user, names) => platformIntegration.memberGate(user, names),
    limiter: new AttemptLimiter({ limit: 30, windowMs: 60000, blockMs: 60000 }) }),
  ...assistantRoutes({ json, readBody, readSession, store: assistantStore, enabled: process.env.ASSISTANTS_ENABLED === '1', origin: new URL(ORIGIN).origin,
    userById, sessionVersion, readState, memberGate: (user, names) => platformIntegration.memberGate(user, names),
    secEvent: (type, event) => { secEvent(type, event); saveDb(); }, publicGate: (req, res) => authGate(req, res, assistantSignInLimit, { countNow: true }),
    limiter: new AttemptLimiter({ limit: 120, windowMs: 60000, blockMs: 60000 }) }),

  /* ---------- Bunker (gym-floor kiosk) ---------- */
  // Its own data/bunker.json (PINs, admin codes, room settings) — see bunker/store.js's doc
  // comment for why the live session board itself is in-memory instead, same as `presence`
  // above. sign/verifySig are the exact functions the signed session cookie itself uses, reused
  // for the kiosk's own short-lived, narrowly-scoped tokens (never a full login).
  ...bunkerRoutes({
    audit: (actorId, kind, userId, meta) => { secEvent('admin_action', { userId: userId || null, actorId, meta: { kind, ...meta } }); saveDb(); },
    json, readBody, readSession, sign, verifySig, isTrainer, users: () => db.users,
    memberGate: (user, names) => platformIntegration.memberGate(user, names),
    registerInactivitySweep: sweep => {
      // Independent deadlines live in each persisted active workout, never in this tick.
      setTimeout(sweep, 0).unref();
      setInterval(sweep, 30000).unref();
    },
    todayPrs: () => publicTodayPrs({ wall: social.wall, readState }),
  }),

  /* ---------- connected apps: Strava (push workouts), Whoop (pull recovery) ---------- */
  ...stravaRoutes({ json, readBody, readSession, requireAdmin, saveDb, origin: ORIGIN }),
  ...whoopRoutes({ json, readBody, readSession, requireAdmin, saveDb, origin: ORIGIN }),
  /* ---------- Constructor V2: block library (official 2J + personal) ---------- */
  ...blocksRoutes({ json, readBody, requireTrainer, isAdmin, unavailableEq: () => unavailableEq }),
  /* ---------- Entrena con 2J: official guided routines + collections ---------- */
  ...guidedRoutes({ json, readBody, readSession, requireTrainer, requireAdmin, isAdmin, isTrainer, unavailableEq: () => unavailableEq,
    hiddenExercises: () => new Set(hiddenEx), availableEquipment: () => gymProfileConfig.load() }),
  /* ---------- Premium Training Programs: structured methods with their own state (the member's side lives in their own S.premium) ---------- */
  ...premiumRoutes({ json, readBody, readSession, requireTrainer, requireAdmin, isAdmin, isTrainer, featureOn: () => featuresStore.isOn('premium') }),
  /* ---------- Entrena tus Oposiciones: the official-profile catalogue (the member's plan lives in their own S.opposition and runs on the Premium engine) ---------- */
  ...oppositionRoutes({ json, readBody, readSession, requireAdmin, isAdmin, isTrainer, featureOn: () => featuresStore.isOn('premium') }),
  // The shared note per member + exercise (the member and the staff who may reach them edit the same text).
  ...exerciseNotes.exerciseNoteRoutes({ db, json, readBody, readSession, isAdmin, isTrainer, canAccessMember }),
  /* ---------- Exercise Library quality: the admin's corrections to the 2J layer ---------- */
  ...libraryAdminRoutes({ json, readBody, requireAdmin }),
  ...featuresRoutes({ json, readBody, readSession, requireAdmin }),
  ...newsRoutes({ json, readBody, readSession, requireAdmin, saveImage: saveUploadedImage, deleteImage: deleteUploadedImage })
};

// Route-table dump for the security review (scripts/route-matrix.mjs and the route-classification test): print the keys of the EFFECTIVE router and exit
// before anything listens or runs. Run it against an empty temporary DATA_DIR.
platformHub.wrapStaffForMember(routes);   // F9b: no-op unless PLATFORM_ENFORCEMENT_ENABLED
if (process.env.DUMP_ROUTES === '1') { process.stdout.write(JSON.stringify(Object.keys(routes)) + String.fromCharCode(10)); process.exit(0); }

/* ---------- Coach: boot recovery, notifications, scheduled reviews ---------- */
// A job that was running when the process died is not coming back; say so rather than leaving
// a spinner that never resolves.
coachJobs.recoverOnBoot();
trainerJobs.recoverOnBoot();
// A ready proposal is the one Coach event worth a notification. Failures and "nothing to
// change" stay silent on purpose (FR-38/E4).
coachJobs.setProposalHook((uid, pending) => {
  const n = (pending?.changes || []).length;
  if (!n) return;
  sendPush(uid, {
    title: 'Tu Coach ha estado leyendo',
    body: n === 1 ? '1 sugerencia tras esta semana' : `${n} sugerencias tras esta semana`,
    tag: 'coach-proposal', url: '#/coach'
  });
});
startCadence({ users: () => db.users, userNow });

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const key = calendarRouteKey(req.method, url.pathname) || req.method + ' ' + url.pathname;
  const handler = routes[key] || platformHub.resolve(req.method, url.pathname);   // F9b: parametrised directory route, null while off
  if (!handler) return json(res, 404, { error: 'no encontrado' });
  const gate = featureOfRoute(url.pathname);
  if (gate && !featuresStore.isOn(gate)) return json(res, 403, { error: 'esta función está desactivada por el gimnasio', code: 'feature_off' });
  // F9d-2: a live Platform passkey grant of THIS session opens exactly its own export / erasure (closed list in platform-hub/stepup.js).
  const hubStepUp = platformHub.stepUp.admits(req, key);
  // F9o: a live 2J Hub passkey grant of THIS staff session for THIS action and exact body (closed list in platform-hub/staff-stepup.js).
  const staffStepUp = requiresStrongAuth(key) && !hubStepUp ? await platformHub.staffStepUp.admits(req, key) : false;
  if (requiresStrongAuth(key) && !hubStepUp && !staffStepUp && !requireStrongAuth(req, res, key)) return;
  // F9o: a staff grant already validated above (closed list, exact body) opens its route like the F9d-2 grant does.
  try { if (!(await platformIntegration.gate(req, res, key, { stepUp: hubStepUp || staffStepUp }))) return; }
  catch (e) {
    console.error('platform gate', key, e);
    if (res.headersSent) return;
    // A failure of the integration must never take access away from a historical (legacy) user or an anonymous caller: only users who opted in to
    // Platform enforcement fail closed.
    let legacyOrAnonymous = true;
    try { const who = readSession(req); legacyOrAnonymous = !PLATFORM_HUB_CONFIG.enforcementEnabled || gateFailureMayProceed(who); } catch { legacyOrAnonymous = true; }
    if (!legacyOrAnonymous) return json(res, 503, { error: 'servicio no disponible', code: 'platform_gate_unavailable' });
  }
  try { await handler(req, res); }
  catch (e) {
    console.error(key, e);
    if ((e.status || 500) >= 500) opsErrors.record(key, e.status || 500);
    if (!res.headersSent) json(res, e.status || 500, { error: e.status ? e.message : 'error del servidor', code: e.code });
  }
  // An administrator's successful write leaves one audit event (what, whom, at most a target id or a count; never a value). See lib/admin-audit.js.
  const rule = ADMIN_AUDIT[key];
  if (rule && res.statusCode < 400) {
    try {
      const actor = readSession(req);
      if (actor && isAdmin(actor)) { const d = describeAction(rule, req._body); secEvent('admin_action', { userId: d.userId, actorId: actor.id, meta: d.meta }); saveDb(); }
    } catch (e) { console.error('admin audit', key, e); }
  }
});
server.listen(PORT, () => console.log(`gym-api on :${server.address().port} (rpID=${RP_ID}, origin=${ORIGIN})`));
platformHub.staff.start();   // F9e: the 60-second staff state refresh; no-op unless PLATFORM_HUB_STAFF_ROLES_ENABLED
