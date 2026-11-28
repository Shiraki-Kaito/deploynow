import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { previewBounds } from '../public/js/framing.js';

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
