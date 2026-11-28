import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { previewBounds, followingDistance } from '../public/js/framing.js';

test('追従視点は横長画面の子供へ寄り、縦長画面と大型個体には余白を確保する', () => {
  const child = { radius: 0.6, halfHeight: 0.2 };
  const desktop = followingDistance(child, 43, 1280 / 496);
  const phone = followingDistance(child, 52, 390 / 844);
  assert.ok(desktop < 2.6);
  assert.ok(phone > desktop);
  const adult = followingDistance({ radius: 1.2, halfHeight: 0.4 }, 43, 1280 / 496);
  assert.ok(Math.abs(adult - desktop * 2) < 1e-10);
  assert.ok(followingDistance(child, 43, 1280 / 496, 0.64) >= desktop);
  for (const aspect of [0.46, 1, 2.58]) {
    const distance = followingDistance(child, 43, aspect);
    const halfAngle = Math.atan(Math.tan((43 * Math.PI) / 360) * aspect);
    assert.ok(Math.asin(child.radius / distance) < halfAngle);
  }
});

test('選択画面の寸法と中心は、直前の遊泳位置や表示倍率に影響されない', () => {
  const holder = new THREE.Group();
  const model = new THREE.Mesh(new THREE.BoxGeometry(4, 1, 2));
  model.position.set(0.3, 0.2, -0.4);
  holder.add(model);
  const rotation = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -1.15);
  const expected = previewBounds(model, holder, rotation);
  for (const scale of [0.15, 0.55, 1, 3]) {
    holder.position.set(2, -0.5, 4);
    holder.rotation.set(0.2, 1.1, 0.1);
    holder.scale.setScalar(scale);
    const actual = previewBounds(model, holder, rotation);
    assert.ok(actual.min.distanceTo(expected.min) < 1e-10);
    assert.ok(actual.max.distanceTo(expected.max) < 1e-10);
  }
  model.geometry.dispose();
  model.material.dispose();
});

test('縦に長い生きものもスマートフォンの編集パネルより上に収まる', () => {
  const body = { radius: 0.6, halfHeight: 0.6 };
  const availableHeight = 402;
  const camera = new THREE.PerspectiveCamera(52, 390 / 844, 0.05, 65);
  camera.setViewOffset(390, 844, 0, (844 - availableHeight) / 2, 390, 844);
  camera.position.set(
    0,
    0.35,
    followingDistance(body, 52, 390 / 844, 0.9, (availableHeight / 844) * 0.78),
  );
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld(true);
  for (let i = 0; i < 64; i++)
    for (const y of [-body.halfHeight, body.halfHeight]) {
      const angle = (i * Math.PI) / 32;
      const p = new THREE.Vector3(
        Math.cos(angle) * body.radius,
        y,
        Math.sin(angle) * body.radius,
      ).project(camera);
      assert.ok(Math.abs(p.x) < 1);
      assert.ok(p.y > 1 - (2 * availableHeight) / 844 && p.y < 1);
    }
});
