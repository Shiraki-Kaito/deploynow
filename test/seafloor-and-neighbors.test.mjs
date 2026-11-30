import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { neighborPose } from '../public/js/neighbor-motion.js';
import { createSeafloorDetails } from '../public/js/seafloor-details.js';

test('周囲の魚は中央の子から12m以上離れ、進行方向を向いて連続遊泳する', () => {
  for (let lane = 0; lane < 6; lane++)
    for (let seconds = 0; seconds < 600; seconds += 0.5) {
      const p = neighborPose(seconds, lane),
        q = neighborPose(seconds + 0.01, lane);
      assert.ok(Math.hypot(p.x, p.z) >= 12);
      assert.ok(p.z <= -12);
      const dx = q.x - p.x,
        dz = q.z - p.z,
        speed = Math.hypot(dx, dz) / 0.01;
      assert.ok(speed < 1.5 && speed > 0.1);
      assert.ok((dx * Math.sin(p.heading) + dz * Math.cos(p.heading)) / Math.hypot(dx, dz) > 0.999);
    }
});
test('海底の素材は海域で切り替え、同じ形状を再利用し最後に資源を解放する', () => {
  const parent = new THREE.Group(),
    details = createSeafloorDetails(parent, 22),
    root = parent.children[0];
  assert.equal(root.children.length, 6);
  const ids = root.children.map((m) => m.geometry.uuid);
  let disposed = 0;
  for (const mesh of root.children) {
    assert.ok(mesh.isInstancedMesh);
    assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite));
    assert.ok(mesh.geometry.attributes.normal.array.every(Number.isFinite));
    mesh.geometry.addEventListener('dispose', () => disposed++);
    mesh.material.addEventListener('dispose', () => disposed++);
    const matrix = new THREE.Matrix4(),
      box = new THREE.Box3();
    mesh.geometry.computeBoundingBox();
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix);
      box.copy(mesh.geometry.boundingBox).applyMatrix4(matrix);
      assert.ok(box.min.x > 3 || box.max.x < -3, '高い群落が中央の航路を塞がない');
    }
  }
  details.set('reef');
  assert.equal(root.children.filter((m) => m.visible).length, 6);
  details.set('polar');
  assert.deepEqual(
    root.children.filter((m) => m.visible).map((m) => m.name),
    ['pebbles'],
  );
  details.set('kelp');
  assert.ok(!root.children.find((m) => m.name === 'plate-coral').visible);
  assert.deepEqual(
    root.children.map((m) => m.geometry.uuid),
    ids,
  );
  details.dispose();
  assert.equal(parent.children.length, 0);
  assert.equal(disposed, 12);
});
