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

import { seaHourAt, seaLightBlendAt, seaTimeLabel } from '../public/js/sea-light.js';
test('海の時計は経度と日付境界を扱い、朝夕の光を連続的に混ぜる', () => {
  const hour = 3600000;
  assert.equal(seaHourAt(0, 135), 9);
  assert.equal(seaHourAt(0, -150), 14);
  assert.equal(seaHourAt(-hour, 0), 23);
  assert.equal(seaHourAt(0, 180), seaHourAt(0, -180));
  assert.equal(seaTimeLabel(6.5 * hour, 0), '朝 · 海の時刻 06:30');
  const before = seaLightBlendAt(7 * hour - 1, 0),
    after = seaLightBlendAt(7 * hour + 1, 0);
  assert.equal(before.from, 'dawn');
  assert.equal(after.to, 'day');
  assert.ok(Math.abs(before.amount - after.amount) < 0.000001);
  for (let h = 0; h < 24; h += 0.1) {
    const blend = seaLightBlendAt(h * hour, 135);
    assert.ok(blend.amount >= 0 && blend.amount <= 1);
  }
  assert.deepEqual(seaLightBlendAt(24 * hour, 0), seaLightBlendAt(0, 0));
  assert.throws(() => seaHourAt(NaN, 0), TypeError);
  assert.throws(() => seaHourAt(0, Infinity), TypeError);
});
