import test from 'node:test';
import assert from 'node:assert/strict';
import { createLayoutHistory } from '../public/js/layout-history.js';
test('配置の取り消し・やり直しは独立した状態を復元し、新規操作で未来を破棄する', () => {
  const h = createLayoutHistory(2),
    value = { items: [{ x: 0 }] };
  h.remember(value);
  value.items[0].x = 1;
  const restored = h.undo(value);
  assert.equal(restored.items[0].x, 0);
  assert.equal(h.redo(restored).items[0].x, 1);
  h.undo(value);
  h.remember({ items: [] });
  assert.equal(h.canRedo, false);
  h.reset();
  assert.equal(h.canUndo, false);
});
test('履歴の上限を超えると最古だけを捨てる', () => {
  const h = createLayoutHistory(2);
  h.remember(1);
  h.remember(2);
  h.remember(3);
  assert.equal(h.undo(4), 3);
  assert.equal(h.undo(3), 2);
  assert.equal(h.undo(2), null);
});
