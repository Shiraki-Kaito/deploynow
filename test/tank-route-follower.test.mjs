import test from 'node:test';
import assert from 'node:assert/strict';
import { TankNavigation, distance3 } from '../public/js/tank-navigation.js';
import { TankRouteFollower } from '../public/js/tank-route-follower.js';

test('見通せる動く目標を待ち時間なく追い、途中で停止しない', () => {
  const nav = new TankNavigation([], { radius: 0.4, halfHeight: 0.2 }),
    follower = new TankRouteFollower(nav);
  let p = { x: 0, y: 0, z: 0 };
  for (let frame = 1; frame < 240; frame++) {
    const goal = { x: frame * 0.003, y: 0, z: 0 };
    follower.target(p, goal, 'swimming', frame / 60);
    const next = follower.advance(p, 1 / 60, 0.6);
    assert.ok(distance3(p, next) > 0.002, '更新間隔による停止を起こさない');
    assert.ok(nav.segmentSafe(p, next));
    p = next;
  }
});
test('移動目標を追う途中も岩を突き抜けず、目標が止まれば到着する', () => {
  const nav = new TankNavigation(
      [{ id: 'rock', type: 'rock', x: 0, z: 0, scale: 1.8, rotation: 0 }],
      { radius: 0.5, halfHeight: 0.2 },
    ),
    follower = new TankRouteFollower(nav);
  let p = { x: -2, y: 0, z: 0 },
    goal;
  for (let frame = 0; frame < 1200; frame++) {
    goal = { x: 2, y: 0, z: frame < 300 ? Math.sin(frame / 80) * 0.2 : 0 };
    follower.target(p, goal, 'swimming', frame / 60);
    const next = follower.advance(p, 1 / 60, 0.8);
    assert.ok(nav.segmentSafe(p, next));
    assert.ok(distance3(p, next) <= 0.8 / 60 + 1e-8);
    p = next;
  }
  assert.ok(distance3(p, goal) < 0.05);
});
test('呼びかけへの切り替えは古い遊泳経路を待たず、安全な新しい方向へ向く', () => {
  const nav = new TankNavigation([], { radius: 0.4, halfHeight: 0.2 }),
    follower = new TankRouteFollower(nav),
    p = { x: 0, y: 0, z: 0 };
  follower.target(p, { x: 2, y: 0, z: 0 }, 'swimming', 0);
  const call = { x: -1, y: 0, z: 0.5 };
  assert.deepEqual(follower.target(p, call, 'call', 0.01), call);
  follower.reset();
  assert.deepEqual(follower.advance(p, 1 / 60, 1), p);
});
