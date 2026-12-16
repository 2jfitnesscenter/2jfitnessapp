import test from 'node:test';
import assert from 'node:assert/strict';
import { bootSocial } from './social-http.mjs';

const S = await bootSocial({ tag: 'public-config' });
test.after(() => S.stop());

test('/api/config names the AIs only when connected; with none, it says nothing about them', async () => {
  const { data } = await S.call(null, 'GET', '/api/config');
  assert.equal('ai' in data, false);
  assert.equal('coach' in data, false);
});

test('a member who never chose a sex reads as null, and staff can set or clear it', async () => {
  const body = async () => (await S.call('admin', 'GET', '/api/admin/user?id=a')).data.body;
  assert.equal(await body(), null);
  for (const [sent, kept] of [['female', 'female'], ['nonsense', null], ['male', 'male'], [null, null]]) {
    assert.equal((await S.call('admin', 'POST', '/api/admin/user/profile', { id: 'a', body: sent })).status, 200);
    assert.equal(await body(), kept);
  }
});
