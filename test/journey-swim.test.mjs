import test from 'node:test';
import assert from 'node:assert/strict';
import { JourneySwim } from '../public/js/journey-swim.js';

test('海面への浮上と潜行は連続し、実速度に頭の傾きが一致する', () => {
  const swim = new JourneySwim();
  swim.setMode('surface');
  let previous = swim.height;
  for (let i = 0; i < 2400; i++) {
    const pose = swim.update(1 / 60, 5, 1.4);
    assert.ok(Math.abs(pose.height - previous) <= 0.38 / 60 + 1e-9);
    assert.ok(pose.height < 3.61);
    assert.ok(Math.abs(Math.tan(pose.pitch) * pose.speed - pose.verticalSpeed) < 1e-9);
    previous = pose.height;
  }
  assert.ok(swim.height > 3.5);
  swim.setMode('underwater');
  for (let i = 0; i < 2400; i++) swim.update(1 / 60, 5, 1.4);
  assert.ok(Math.abs(swim.height - 0.12) < 0.01);
});

test('おまかせは浮上と潜行を繰り返し、氷の海では水中を保つ', () => {
  const swim = new JourneySwim();
  let highest = 0;
  for (let i = 0; i < 2200; i++) highest = Math.max(highest, swim.update(0.05, 5, 1.4).height);
  assert.ok(highest > 3.4);
  assert.ok(swim.height < 0.3);
  swim.reset(0.12);
  swim.setMode('surface');
  for (let i = 0; i < 1200; i++) swim.update(0.05, 5, 1.4, false);
  assert.equal(swim.height, 0.12);
  assert.throws(() => swim.setMode('invalid'));
});
