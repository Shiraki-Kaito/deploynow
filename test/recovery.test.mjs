import test from 'node:test';
import assert from 'node:assert/strict';
import {
  issueRecovery,
  restoreOwner,
  resolveOwner,
  tokenHash,
  SESSION_SECONDS,
} from '../src/server/recovery.js';

test('追加端末の鍵は有効期限を持ち、期限切れを片づけて復元できる', () => {
  const now = 1000000;
  const legacyToken = 'a'.repeat(64);
  const key = tokenHash(legacyToken);
  const pet = { revision: 0 };
  const state = { owners: { [key]: pet } };
  const code = issueRecovery(pet, now);
  const restored = restoreOwner(state, code, now);
  assert.equal(resolveOwner(state, legacyToken, now), key);
  assert.equal(resolveOwner(state, restored.token, now), key);
  const expiry = now + SESSION_SECONDS * 1000;
  assert.equal(resolveOwner(state, restored.token, expiry - 1), key);
  assert.equal(resolveOwner(state, restored.token, expiry), undefined);
  assert.equal(resolveOwner(state, 'b'.repeat(64), now), undefined);
  restoreOwner(state, code, expiry);
  assert.equal(Object.keys(state.sessions).length, 1);
  assert.equal(state.sessions[tokenHash(restored.token)], undefined);
});

test('復元の繰り返しで保存量が無制限に増えず、再発行は旧コードだけを失効させる', () => {
  const pet = { revision: 0 };
  const state = { owners: { owner: pet } };
  const oldCode = issueRecovery(pet, 100);
  const linked = restoreOwner(state, oldCode, 100);
  const code = issueRecovery(pet, 101);
  assert.throws(() => restoreOwner(state, oldCode, 101), /無効/);
  assert.equal(resolveOwner(state, linked.token, 101), 'owner');
  for (let i = 1; i < 32; i++) restoreOwner(state, code, 101);
  assert.throws(() => restoreOwner(state, code, 101), /上限/);
  assert.equal(Object.keys(state.sessions).length, 32);
  assert.equal(Object.keys(state.owners).length, 1);
});
