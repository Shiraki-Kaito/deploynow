import test from 'node:test';
import assert from 'node:assert/strict';
import { viewportBounds } from '../public/js/viewport.js';
test('ブラウザバーで狭まった高さ・右端を固定UIの余白へ変換する', () => {
  assert.deepEqual(
    viewportBounds(390, 844, { width: 374, height: 700, scale: 1, offsetTop: 0, offsetLeft: 0 }),
    { width: 374, height: 700, right: 16, bottom: 144 },
  );
});
test('縦横切替・バーを閉じた場合とAPI非対応でも範囲内になる', () => {
  assert.deepEqual(viewportBounds(844, 390, { width: 844, height: 300, scale: 1 }), {
    width: 844,
    height: 300,
    right: 0,
    bottom: 90,
  });
  assert.deepEqual(viewportBounds(390, 844, { width: 390, height: 844, scale: 1 }), {
    width: 390,
    height: 844,
    right: 0,
    bottom: 0,
  });
  assert.deepEqual(viewportBounds(390, 844), { width: 390, height: 844, right: 0, bottom: 0 });
});
test('ピンチ拡大をページの縮小で打ち消さない', () => {
  assert.deepEqual(viewportBounds(390, 844, { width: 195, height: 422, scale: 2 }), {
    width: 390,
    height: 844,
    right: 0,
    bottom: 0,
  });
});
