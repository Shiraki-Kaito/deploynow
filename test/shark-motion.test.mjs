import test from 'node:test';
import assert from 'node:assert/strict';
import { sharkProfile, photoMotionProfile, photoMouthAngle } from '../public/js/photo-motion.js';

for (const id of ['great_white', 'reef_shark', 'hammerhead', 'whale_shark', 'zebra_shark']) {
  test(`${id}: 普段は小さな開口、ごはんでは開いて閉じる`, () => {
    const profile = sharkProfile(id);
    const rest = [],
      feed = [];
    for (let i = 0; i <= 560; i++) {
      const time = i / 100;
      rest.push(photoMouthAngle(profile, 'swim', time, time * 1.4));
      feed.push(photoMouthAngle(profile, 'bite', time, time * 1.4));
    }
    assert.ok(Math.max(...rest) < 0.06, '普段の口の角度は約3.5度未満');
    assert.ok(Math.max(...feed) > Math.max(...rest) * 3, '食事時に開口量の違いが出る');
    assert.ok(Math.max(...feed) <= profile.feeding + 1e-12);
    assert.ok(feed[0] < 0.06 && feed[280] < 0.06 && feed[560] < 0.06, '周期の終わりは閉じる');
    for (let i = 1; i < feed.length; i++)
      assert.ok(Math.abs(feed[i] - feed[i - 1]) < 0.012, '顎の角度が急変しない');
    for (const motion of ['power', 'turn', 'hover', 'range', 'hooked', 'tired', 'air', 'landed'])
      for (const time of [0, 0.7, 1.5, 2.8, 10000]) {
        const angle = photoMouthAngle(profile, motion, time, time * 1.4);
        assert.ok(Number.isFinite(angle) && angle >= 0 && angle <= profile.feeding);
      }
  });
}
test('サメ以外は既存の泳動を使い、不正な時間は拒否する', () => {
  for (const id of ['aji', 'humpback', 'manta', 'jellyfish', 'unknown', '__proto__'])
    assert.equal(sharkProfile(id), null);
  assert.throws(() => photoMouthAngle(sharkProfile('great_white'), 'swim', NaN, 0), TypeError);
  assert.throws(() => photoMouthAngle(null, 'swim', 0, 0), TypeError);
});

test('クジラの普段の口は閉じ気味、翼・傘の種には顎を作らない', () => {
  const whale = photoMotionProfile('humpback');
  for (let i = 0; i < 100; i++) assert.ok(photoMouthAngle(whale, 'swim', i, i) < 0.01);
  for (const id of ['manta', 'jellyfish']) {
    const profile = photoMotionProfile(id);
    assert.ok(profile.frequency > 0 && profile.frequency < 1);
    assert.throws(() => photoMouthAngle(profile, 'swim', 0, 0), TypeError);
  }
  assert.equal(photoMotionProfile('aji'), null);
});
