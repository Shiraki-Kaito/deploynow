import test from 'node:test';
import assert from 'node:assert/strict';
import { seaLightAt } from '../public/js/sea-light.js';
const hour = 3600000;
test('海の照明は経度と時刻から朝昼夜を選び、日付変更線で連続する', () => {
  for (const [time, expected] of [
    [0, 'moon'],
    [6, 'sunset'],
    [8, 'day'],
    [17, 'sunset'],
    [19, 'moon'],
    [24, 'moon'],
  ])
    assert.equal(seaLightAt(time * hour, 0), expected);
  assert.equal(seaLightAt(0, 135), 'day');
  assert.equal(seaLightAt(0, -135), 'day');
  assert.equal(seaLightAt(12 * hour, 135), 'moon');
  assert.equal(seaLightAt(-hour, 0), 'moon');
  for (let h = 0; h < 24; h++) assert.equal(seaLightAt(h * hour, 180), seaLightAt(h * hour, -180));
});
