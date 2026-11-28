import test from 'node:test';
import assert from 'node:assert/strict';
import { createStateRefresher } from '../public/js/state-refresh.js';

function fixture() {
  let state = { revision: 1 },
    allowed = true,
    calls = 0,
    resolve,
    reject;
  const applied = [],
    errors = [];
  const refresh = createStateRefresher({
    canRefresh: () => allowed,
    getState: () => state,
    read: () => {
      calls++;
      return new Promise((yes, no) => {
        resolve = yes;
        reject = no;
      });
    },
    accept: (value) => {
      applied.push(value);
      state = value;
    },
    onError: (error) => errors.push(error.message),
  });
  return {
    refresh,
    applied,
    errors,
    calls: () => calls,
    block: (value) => {
      allowed = !value;
    },
    save: (value) => {
      state = value;
    },
    resolve: (value) => resolve(value),
    reject: (error) => reject(error),
  };
}
test('更新の重複を防ぎ、取得できた最新状態を適用する', async () => {
  const f = fixture();
  const pending = f.refresh();
  await f.refresh();
  assert.equal(f.calls(), 1);
  f.resolve({ revision: 2 });
  await pending;
  assert.deepEqual(f.applied, [{ revision: 2 }]);
});
test('取得中に保存や編集開始があれば遅れた応答を適用しない', async () => {
  for (const action of ['save', 'edit']) {
    const f = fixture(),
      pending = f.refresh();
    if (action === 'save') f.save({ revision: 3 });
    else f.block(true);
    f.resolve({ revision: 2 });
    await pending;
    assert.deepEqual(f.applied, []);
  }
});
test('編集中は取得せず、再開後の通信失敗は通知して次回再試行できる', async () => {
  const f = fixture();
  f.block(true);
  await f.refresh();
  assert.equal(f.calls(), 0);
  f.block(false);
  const failed = f.refresh();
  f.reject(new Error('海につながりません'));
  await failed;
  assert.deepEqual(f.errors, ['海につながりません']);
  const retried = f.refresh();
  f.resolve({ revision: 2 });
  await retried;
  assert.equal(f.calls(), 2);
  assert.equal(f.applied.length, 1);
});
test('状態を適用する途中の障害を古い通信として握りつぶさない', async () => {
  let state = {},
    message;
  const refresh = createStateRefresher({
    canRefresh: () => true,
    getState: () => state,
    read: async () => ({ revision: 2 }),
    accept: async (value) => {
      state = value;
      throw new Error('表示の更新に失敗');
    },
    onError: (error) => {
      message = error.message;
    },
  });
  await refresh();
  assert.equal(message, '表示の更新に失敗');
});
