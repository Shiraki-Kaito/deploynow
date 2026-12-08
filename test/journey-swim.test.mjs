import test from 'node:test';
import assert from 'node:assert/strict';
import { JourneySwim } from '../public/js/journey-swim.js';
import { backwardFlow } from '../public/js/travel-motion.js';

test('自動遊泳が全6動作を選び、速度・旋回・深さを連続して変える', () => {
  const swim = new JourneySwim('reef-shark');
  const seen = new Set();
  let previous = null,
    minHeight = Infinity,
    maxHeight = 0,
    minSpeed = Infinity,
    maxSpeed = 0;
  for (let i = 0; i < 18000; i++) {
    const pose = swim.update(1 / 60, 5, 1.4);
    seen.add(pose.behavior);
    minHeight = Math.min(minHeight, pose.height);
    maxHeight = Math.max(maxHeight, pose.height);
    minSpeed = Math.min(minSpeed, pose.speed);
    maxSpeed = Math.max(maxSpeed, pose.speed);
    assert.ok(pose.height >= 0.1 && pose.height < 3.61);
    assert.ok(Math.abs(pose.turnRate) <= 0.091);
    assert.ok(Math.abs(Math.tan(pose.pitch) * pose.speed - pose.verticalSpeed) < 1e-9);
    if (previous) {
      assert.ok(Math.abs(pose.height - previous.height) <= 0.32 / 60 + 1e-9);
      assert.ok(Math.abs(pose.speed - previous.speed) < 0.02);
      if (previous.behavior === 'surge' && pose.behavior !== 'surge')
        assert.equal(pose.behavior, 'glide');
    }
    const flow = backwardFlow(pose.heading, pose.speed);
    assert.ok(flow.x * Math.sin(pose.heading) + flow.z * Math.cos(pose.heading) < 0);
    previous = pose;
  }
  assert.equal(seen.size, 6);
  assert.ok(maxHeight - minHeight > 2);
  assert.ok(maxSpeed - minSpeed > 0.8);
});
test('氷の海は水中を保ち、同じ個体は同じ泳ぎ、別の個体は異なる', () => {
  const a = new JourneySwim('a'),
    b = new JourneySwim('a'),
    c = new JourneySwim('c');
  let different = false;
  for (let i = 0; i < 6000; i++) {
    const first = a.update(0.05, 5, 1.4, false);
    assert.deepEqual(first, b.update(0.05, 5, 1.4, false));
    const other = c.update(0.05, 5, 1.4, false);
    different ||= first.behavior !== other.behavior;
    assert.equal(first.height, 0.12);
  }
  assert.ok(different);
});
test('クジラ・マンタは緩く旋回し、クラゲと動きを減らす設定は速すぎない', () => {
  for (const kind of ['fish', 'shark', 'whale', 'ray', 'jellyfish']) {
    for (const reduced of [false, true]) {
      const swim = new JourneySwim('species');
      for (let i = 0; i < 6000; i++) {
        const pose = swim.update(0.05, 5, 1.4, true, reduced, kind);
        const limit = kind === 'jellyfish' ? 0.035 : ['whale', 'ray'].includes(kind) ? 0.055 : 0.09;
        assert.ok(Math.abs(pose.turnRate) <= limit + 1e-9);
        assert.ok(Math.abs(pose.pitch) < 0.32);
        if (kind === 'jellyfish') assert.ok(pose.speed < 0.55);
        if (reduced) assert.ok(pose.speed < 0.5);
      }
    }
  }
});
