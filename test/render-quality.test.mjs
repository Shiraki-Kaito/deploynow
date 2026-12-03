import test from 'node:test';
import assert from 'node:assert/strict';
import { renderQuality } from '../public/js/render-quality.js';
test('スマホは向きを変えても同じ描画予算で、PCの通常解像度を維持する', () => {
  assert.deepEqual(renderQuality(390, 844, 3), { pixelRatio: 1.35, shadowSize: 1024 });
  assert.deepEqual(renderQuality(844, 390, 3), renderQuality(390, 844, 3));
  assert.deepEqual(renderQuality(1280, 800, 2, true), renderQuality(390, 844, 3));
  assert.deepEqual(renderQuality(1280, 800, 2), { pixelRatio: 1.8, shadowSize: 2048 });
  assert.equal(renderQuality(390, 844, 1).pixelRatio, 1);
});
