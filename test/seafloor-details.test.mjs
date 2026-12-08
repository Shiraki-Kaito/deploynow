import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createSeafloorDetails } from '../public/js/seafloor-details.js';
import { seabedHeight } from '../public/js/seabed-height.js';
import { SEA_PLACES } from '../public/js/world.js';

test('群落は海域別の容量内で増え、軽量表示から元へ戻せる', () => {
  const parent = new THREE.Group();
  const details = createSeafloorDetails(parent);
  const meshes = parent.children[0].children;
  for (const sea of SEA_PLACES) {
    details.set(sea);
    const counts = meshes.map((mesh) => mesh.count);
    for (const mesh of meshes)
      assert.ok(mesh.count >= 0 && mesh.count <= mesh.instanceMatrix.count);
    details.setCompact(true);
    meshes.forEach((mesh, i) => assert.ok(mesh.count <= counts[i]));
    details.setCompact(false);
    assert.deepEqual(
      meshes.map((mesh) => mesh.count),
      counts,
    );
  }
  details.dispose();
  assert.equal(parent.children.length, 0);
});

test('移動・回転・潜水した景観でも小物の根元が海底に追従する', () => {
  const parent = new THREE.Group();
  const details = createSeafloorDetails(parent);
  details.set(SEA_PLACES.find((sea) => sea.id === 'okinawa'));
  parent.position.set(3, -2, 9);
  parent.rotation.y = 0.7;
  details.update(3);
  const matrix = new THREE.Matrix4(),
    point = new THREE.Vector3();
  for (const mesh of parent.children[0].children) {
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix);
      point.setFromMatrixPosition(matrix).applyMatrix4(parent.matrixWorld);
      assert.ok(
        Math.abs(point.y - (seabedHeight(point.x, point.z) + parent.position.y - 0.025)) < 1e-5,
      );
    }
  }
  details.dispose();
});
