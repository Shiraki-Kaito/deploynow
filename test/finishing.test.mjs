import test from 'node:test';
import assert from 'node:assert/strict';
import { apiRequest } from '../public/js/api-request.js';
import { createConnectionUI } from '../public/js/connection-ui.js';
import { arrivalSummary, RETURN_INTERVAL_MS } from '../public/js/arrival-summary.js';

test('保存失敗は読み取り成功だけでは消さず、同じ操作の保存成功で解消する', async () => {
  const original = globalThis.document;
  const elements = Object.fromEntries(
    ['network-notice', 'network-message', 'network-retry'].map((id) => [id, {}]),
  );
  globalThis.document = { getElementById: (id) => elements[id] };
  try {
    const ui = createConnectionUI({ reconnect: async () => {} });
    await assert.rejects(
      ui.run('care', 'POST', async () => {
        throw new Error('保存失敗');
      }),
    );
    assert.equal(elements['network-message'].textContent, '保存失敗');
    await ui.run('me', 'GET', async () => ({}));
    assert.equal(elements['network-message'].textContent, '保存失敗');
    assert.equal(elements['network-retry'].hidden, false);
    await ui.run('care', 'POST', async () => ({}));
    assert.equal(elements['network-message'].textContent, '海に保存しました');
    assert.equal(elements['network-retry'].hidden, true);
  } finally {
    globalThis.document = original;
  }
});

test('通信は成功結果を返し、競合のstatusを保持する', async () => {
  assert.deepEqual(
    await apiRequest('me', 'GET', undefined, {
      fetch: async () => ({ ok: true, json: async () => ({ pet: 'saved' }) }),
    }),
    { pet: 'saved' },
  );
  await assert.rejects(
    apiRequest(
      'pet',
      'PATCH',
      {},
      {
        fetch: async () => ({ ok: false, status: 409, json: async () => ({ error: '競合' }) }),
      },
    ),
    (error) => error.status === 409 && error.message === '競合',
  );
});
test('保存の通信切断・タイムアウトでは自動再送しない', async () => {
  let calls = 0;
  await assert.rejects(
    apiRequest(
      'care',
      'POST',
      {},
      {
        fetch: async () => {
          calls++;
          throw new TypeError('offline');
        },
      },
    ),
    /通信環境/,
  );
  assert.equal(calls, 1);
  await assert.rejects(
    apiRequest(
      'care',
      'POST',
      {},
      {
        timeoutMs: 5,
        fetch: async (_, { signal }) =>
          new Promise((resolve, reject) => {
            signal.addEventListener('abort', () => reject(new Error('aborted')));
          }),
      },
    ),
    /保存状態を確認/,
  );
});
test('JSONでない応答も保存確認へ案内する', async () => {
  await assert.rejects(
    apiRequest('me', 'GET', undefined, {
      fetch: async () => ({
        ok: true,
        json: async () => {
          throw new Error('html');
        },
      }),
    }),
    /応答を読めません/,
  );
});
const pet = {
  onboardingComplete: true,
  growth: { progress: 0.4, stage: '成長中' },
  memories: {
    readAt: 100,
    letters: [
      { at: 200, text: '貝を見つけた', seaId: 'okinawa' },
      { at: 50, text: '古い便り' },
    ],
    seas: { okinawa: { lastAt: 200, name: '沖縄の海' } },
  },
};
test('再訪の便りは新しい実記録と成長差分だけを表示する', () => {
  const result = arrivalSummary(pet, { at: 100, progress: 0.3 }, RETURN_INTERVAL_MS + 100);
  assert.equal(result.seaId, 'okinawa');
  assert.equal(result.lines.length, 3);
  assert.match(result.lines.join(''), /30%から40%/);
  assert.doesNotMatch(result.lines.join(''), /古い便り/);
});
test('短い離席・初回選択中・変化なしでは便りを出さない', () => {
  assert.equal(arrivalSummary(pet, { at: 100, progress: 0.4 }, 101), null);
  assert.equal(arrivalSummary({ ...pet, onboardingComplete: false }, null, 9999999), null);
  assert.equal(arrivalSummary(pet, { at: 201, progress: 0.4 }, 9999999), null);
  assert.equal(arrivalSummary(pet, null, 9999999).lines.length, 2);
});
