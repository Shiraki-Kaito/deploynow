import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { SEA_PLACES } from '../public/js/world.js';
import { SEA_PROFILES, seaProfile } from '../public/js/sea-profiles.js';
import { createSeaRelief } from '../public/js/sea-relief.js';
import { createSeafloorDetails } from '../public/js/seafloor-details.js';

test('16海域に固有の景観があり、群落数は確保した描画容量内に収まる', () => {
  assert.equal(SEA_PLACES.length, 16);
  assert.equal(new Set(SEA_PLACES.map((s) => JSON.stringify(seaProfile(s)))).size, 16);
  const parent = new THREE.Group(),
    details = createSeafloorDetails(parent);
  const relief = createSeaRelief(parent, 0);
  const meshes = parent.children[0].children;
  const capacities = meshes.map((m) => m.instanceMatrix.count);
  for (const sea of SEA_PLACES) {
    assert.ok(SEA_PROFILES[sea.id]);
    details.set(sea);
    relief.set(sea);
    for (const mesh of meshes.slice(0, 2)) {
      mesh.geometry.computeBoundingBox();
      for (let i = 0; i < Math.floor(mesh.count / 3); i++) {
        const matrix = new THREE.Matrix4();
        mesh.getMatrixAt(i, matrix);
        const box = mesh.geometry.boundingBox.clone().applyMatrix4(matrix);
        assert.ok(box.max.y < -1.4, '航路上の小片は海底から浮き上がらない');
      }
    }
    meshes.forEach((m, i) => assert.ok(m.count >= 0 && m.count <= capacities[i]));
    parent.children[1].children.forEach((mesh) => {
      assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite));
      const matrix = new THREE.Matrix4();
      mesh.geometry.computeBoundingBox();
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, matrix);
        const box = mesh.geometry.boundingBox.clone().applyMatrix4(matrix);
        assert.ok(box.min.x > 3 || box.max.x < -3, sea.id + 'の航路を塞がない');
      }
    });
  }
  assert.equal(seaProfile({ biome: 'polar', id: 'unknown' }), SEA_PROFILES.arctic);
  details.dispose();
});
