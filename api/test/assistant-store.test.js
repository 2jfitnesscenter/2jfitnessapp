// Time and storage rules of the assistant connections (assistant/store.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createAssistantStore, ACCESS_MS, GRACE_MS, GRANT_MS } from '../assistant/store.js';
const make = () => createAssistantStore({ dataDir: fs.mkdtempSync(path.join(os.tmpdir(), '2j-ast-')) });
const grant = (s, now = 0, uid = 'u') => s.grant({ uid, sv: 0, client: 'c', name: 'Claude', assistant: 'claude', now });
const ok = () => true;
test('an access key lasts a day; the connection ends for good after its term, however often it is refreshed', () => {
  const s = make(); let k = grant(s);
  assert.ok(s.byAccess(k.access, ACCESS_MS - 1)); assert.equal(s.byAccess(k.access, ACCESS_MS), null);
  k = s.refresh({ token: k.refresh, client: 'c', valid: ok, now: GRANT_MS - 1000 }); assert.equal(k.expiresIn, 1);
  assert.equal(s.byAccess(k.access, GRANT_MS), null); assert.equal(s.refresh({ token: k.refresh, client: 'c', valid: ok, now: GRANT_MS }), null); assert.equal(s.list('u', 0, GRANT_MS).length, 0);
});
test('the previous refresh key: a retry within a minute works, a later one ends the connection', () => {
  const s = make(), k = grant(s), r = now => s.refresh({ token: k.refresh, client: 'c', valid: ok, now });
  assert.ok(r(1000)); const again = r(1000 + GRACE_MS); assert.ok(again, 'the answer was lost: retry');
  assert.equal(r(1000 + GRACE_MS * 3), null); assert.equal(s.byAccess(again.access, 1000 + GRACE_MS * 3), null, 'ended for both holders');
});
test('erasing a member leaves the others; a member keeps at most five connections; clients are bounded', () => {
  const s = make(); for (let i = 0; i < 7; i++) grant(s, i); const other = grant(s, 9, 'v');
  assert.equal(s.list('u', 0, 10).length, 5); assert.equal(s.removeUser('u').removed, 5); assert.ok(s.byAccess(other.access, 10));
  const first = s.addClient({ name: 'x', redirects: ['https://x.example/'], now: 0 }); for (let i = 1; i <= 320; i++) s.addClient({ name: 'x', redirects: ['https://x.example/'], now: i });
  assert.equal(s.client(first.id), null);
});
