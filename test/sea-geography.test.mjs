import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { SEA_PLACES } from '../public/js/world.js';
import { seaGeography, seabedOffset } from '../public/js/sea-geography.js';
import { createSeaGeology } from '../public/js/sea-geology.js';
import { createSurfaceShips, shipPose } from '../public/js/surface-ships.js';

test('全海域の地形と深度は有限で、岸壁・火山が中央航路へ侵入しない', () => {
  const root = new THREE.Group(),
    geology = createSeaGeology(root, 0);
  for (const sea of SEA_PLACES) {
    const geo = seaGeography(sea);
    assert.ok(geo.depthMeters >= 8 && geo.depthMeters <= 65);
    assert.ok(seabedOffset(geo.depthMeters) <= 0 && seabedOffset(geo.depthMeters) >= -3.5);
    geology.set(sea);
    geology.update(30);
    root.updateMatrixWorld(true);
    root.traverse((mesh) => {
      if (!mesh.geometry) return;
      assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite));
      if (!mesh.visible || mesh.isPoints) return;
      mesh.geometry.computeBoundingBox();
      if (mesh.isInstancedMesh) {
        for (let i = 0; i < mesh.count; i++) {
          const matrix = new THREE.Matrix4();
          mesh.getMatrixAt(i, matrix);
          const box = mesh.geometry.boundingBox.clone().applyMatrix4(matrix);
          assert.ok(box.min.x > 3 || box.max.x < -3);
        }
      } else {
        const box = new THREE.Box3().setFromObject(mesh);
        assert.ok(box.min.x > 3 || box.max.x < -3);
      }
    });
  }
});
test('船は向きに沿って一定速度で進み、航路の端だけで向きを変える', () => {
  for (let seed = 0; seed < 10; seed++)
    for (let t = 1; t < 99; t += 0.5) {
      const a = shipPose(t, seed),
        b = shipPose(t + 0.01, seed);
      const dx = b.x - a.x,
        dz = b.z - a.z;
      assert.ok(Math.abs(Math.hypot(dx, dz) / 0.01 - 0.5) < 0.00001);
      assert.ok(
        (dx * Math.sin(a.heading) + dz * Math.cos(a.heading)) / Math.hypot(dx, dz) > 0.9999,
      );
    }
  const root = new THREE.Group(),
    ships = createSurfaceShips(root, 1);
  ships.set({ id: 'okinawa' }, true);
  ships.update(0);
  assert.equal(ships.height(), root.getObjectByName('ocean-surface').position.y);
  assert.ok(ships.height() > 4);
  root.updateMatrixWorld(true);
  assert.ok(root.getObjectByName('passing-hull').castShadow);
  assert.ok(new THREE.Box3().setFromObject(root.getObjectByName('passing-hull')).min.y > 3);
  ships.set({ id: 'arctic' }, true);
  ships.update(2);
  assert.equal(root.children[0].visible, false);
  ships.set({ id: 'okinawa' }, false);
  ships.update(3);
  assert.equal(root.children[0].visible, false);
});
