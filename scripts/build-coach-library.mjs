#!/usr/bin/env node
/* Generates api/coach/library.json from the frontend's exercise dataset.
 *
 *   node scripts/build-coach-library.mjs           # write
 *   node scripts/build-coach-library.mjs --check   # fail if stale (CI)
 *
 * The API needs the catalogue for two things the client cannot do for it: validating that
 * every exercise id a proposal references actually exists (FR-16), and building payloads for
 * scheduled reviews, which run with nobody's browser open. Rather than teach the api build to
 * reach into frontend/, the index is generated and committed — the same arrangement the
 * translated instruction packs in src/instr/ already use.
 *
 * Only the fields the Coach reasons over are kept: an id, a name, and the three taxonomy
 * fields it filters on. Instructions, images and secondary muscles stay out — they would
 * quadruple a payload the model has no use for.
 *
 * Exercise Library V2 adds three compact fields from frontend/src/lib/library/core.js:
 *   mv    canonical movement (squat, row…) — lets the model avoid two of the same in a day
 *   rec   1 for Recommended 2J (preferred over the rest of the master library)
 *   pref  preferred id of a deprecated duplicate — the entry stays so old plans still validate,
 *         but it is never offered to the model (api/coach/payload.js librarySlice)
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { sameGeneratedText } from './generated-text.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'frontend', 'src', 'lib', 'exercises-data.js');
const out = join(root, 'api', 'coach', 'library.json');

const { EXDB } = await import(pathToFileURL(src).href);
const { facetsOf, aliasesOf } = await import(pathToFileURL(join(root, 'frontend', 'src', 'lib', 'library', 'core.js')).href);
const index = EXDB.map(e => {
  const f = facetsOf(e);
  // `al` = the code's aliases: the library admin overlay's checks (api/lib/library-admin.js) need
  // them to keep aliases unambiguous. It is never sent to a model (payload.js librarySlice).
  const al = aliasesOf(e.id);
  return { id: e.id, n: e.n, bp: e.bp, tg: e.tg, eq: e.eq, ...(f.movement ? { mv: f.movement } : {}),
    ...(f.recommended ? { rec: 1 } : {}), ...(f.preferredId ? { pref: f.preferredId } : {}), ...(al.length ? { al } : {}),
    // ext: imported from openGym (scripts/import-upstream-catalogue.mjs); the Coach is not offered these (payload.js librarySlice)
    ...(e.ext ? { ext: 1 } : {}) };
});
const json = JSON.stringify({ generated_from: 'frontend/src/lib/exercises-data.js', count: index.length, exercises: index }) + '\n';

// The Spanish names, for text the API writes itself (calendar feed, assistants): api/lib/exercise-names.js.
const namesOut = join(root, 'api', 'lib', 'exercise-names-es.json');
const { default: ES } = await import(pathToFileURL(join(root, 'frontend', 'src', 'names', 'es.js')).href);
const namesJson = JSON.stringify({ generated_from: 'frontend/src/names/es.js', names: ES }) + '\n';

if (process.argv.includes('--check')) {
  let names = null;
  try { names = readFileSync(namesOut, 'utf8'); } catch { /* missing counts as stale */ }
  if (!sameGeneratedText(names, namesJson)) {
    console.error('api/lib/exercise-names-es.json is out of date — run: node scripts/build-coach-library.mjs');
    process.exit(1);
  }
  let current = null;
  try { current = readFileSync(out, 'utf8'); } catch { /* missing counts as stale */ }
  if (!sameGeneratedText(current, json)) {
    console.error('api/coach/library.json is out of date — run: node scripts/build-coach-library.mjs');
    process.exit(1);
  }
  console.log(`api/coach/library.json in sync (${index.length} exercises).`);
} else {
  writeFileSync(namesOut, namesJson);
  writeFileSync(out, json);
  console.log(`Wrote ${out} — ${index.length} exercises, ${(json.length / 1024).toFixed(0)} KB.`);
}
