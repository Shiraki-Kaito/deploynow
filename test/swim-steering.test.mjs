import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { SwimSteering } from '../public/js/swim-steering.js';
import { TankNavigation, distance3 } from '../public/js/tank-navigation.js';
import { TankRouteFollower } from '../public/js/tank-route-follower.js';
import { reactionProfile, headingTo } from '../public/js/pet-reaction.js';

test('横と後ろの呼びかけへ平行移動せず、頭の方向へ泳ぐ', () => {
  const nav = new TankNavigation([], { radius: 0.4, halfHeight: 0.2 });
  const steering = new SwimSteering();
  steering.speed = 0.55;
  const p = { x: 0, y: 0, z: 0 },
    forward = { x: 0, y: 0, z: 1 };
  for (const goal of [
    { x: 1, y: 0, z: 0 },
    { x: 0, y: 0, z: -1 },
  ]) {
    assert.deepEqual(steering.advance(p, forward, goal, 1, 1 / 60, 0.8, nav), p);
  }
});

test('各体形が旋回して到着し、移動方向が頭と一致して障害物を突き抜けない', () => {
  for (const species of ['madai', 'great_white', 'manta', 'humpback', 'jellyfish']) {
    for (const obstacles of [
      [],
      [{ id: 'rock', type: 'rock', x: 0, z: 0, scale: 1.8, rotation: 0 }],
    ]) {
      const nav = new TankNavigation(obstacles, { radius: 0.5, halfHeight: 0.2 });
      const follower = new TankRouteFollower(nav),
        steering = new SwimSteering();
      const profile = reactionProfile(species),
        rotation = new THREE.Quaternion();
      const goal = { x: 1.7, y: 0.25, z: 0.2 };
      let p = { x: -1.7, y: 0, z: -0.4 };
      for (let frame = 0; frame < 960; frame++) {
        const target = follower.target(p, goal, 'call', frame / 60);
        const desired = new THREE.Quaternion().setFromAxisAngle(
          new THREE.Vector3(0, 1, 0),
          headingTo(target.x - p.x, target.z - p.z),
        );
        rotation.rotateTowards(desired, profile.turnSpeed / 60);
        const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(rotation);
        const next = steering.advance(
          p,
          forward,
          target,
          distance3(p, goal),
          1 / 60,
          profile.speed,
          nav,
        );
        assert.ok(nav.segmentSafe(p, next), species);
        assert.ok(
          Math.abs((next.x - p.x) * forward.z - (next.z - p.z) * forward.x) < 1e-9,
          '横滑りしない',
        );
        assert.ok(Math.abs(next.y - p.y) <= 0.3 / 60 + 1e-9);
        p = next;
      }
      assert.ok(distance3(p, goal) < 0.2, `${species}: ${distance3(p, goal)}`);
    }
  }
});

test('速度の切替は連続し、フレームレートで加速時間が変わらない', () => {
  const a = new SwimSteering(),
    b = new SwimSteering();
  a.speed = b.speed = 0.55;
  assert.ok(a.updateSpeed(1 / 60, 0.95) < 0.58);
  for (let i = 1; i < 60; i++) a.updateSpeed(1 / 60, 0.95);
  for (let i = 0; i < 30; i++) b.updateSpeed(1 / 30, 0.95);
  assert.ok(Math.abs(a.speed - b.speed) < 1e-10);
});
