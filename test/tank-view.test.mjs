import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { tankViewPose } from '../public/js/tank-view.js';

test('斜め・上面の確認視点は、大小の水槽を編集パネルの外へ収める', () => {
  for (const [width, height, visibleWidth, visibleHeight] of [
    [1280, 550, 830, 550],
    [390, 844, 390, 400],
    [568, 320, 230, 320],
    [320, 568, 320, 250],
  ]) {
    for (const size of [1, 1.8]) {
      const water = {
        minX: -3.4 * size,
        maxX: 3.4 * size,
        minY: -1.6,
        maxY: 2.7 * size,
        minZ: -4.6 * size,
        maxZ: 1.2 * size,
      };
      for (const view of ['angled', 'top']) {
        const camera = new THREE.PerspectiveCamera(43, width / height, 0.05, 65);
        const pose = tankViewPose(
          water,
          view,
          43,
          width / height,
          visibleWidth / width,
          visibleHeight / height,
        );
        camera.position.copy(pose.position);
        camera.lookAt(pose.target);
        camera.setViewOffset(
          width,
          height,
          (width - visibleWidth) / 2,
          (height - visibleHeight) / 2,
          width,
          height,
        );
        camera.updateMatrixWorld(true);
        for (const x of [water.minX, water.maxX])
          for (const y of [water.minY, water.maxY])
            for (const z of [water.minZ, water.maxZ]) {
              const projected = new THREE.Vector3(x, y, z).project(camera);
              const pixelX = ((projected.x + 1) * width) / 2;
              const pixelY = ((1 - projected.y) * height) / 2;
              assert.ok(pixelX > 0 && pixelX < visibleWidth, `${view} 横 ${pixelX}`);
              assert.ok(pixelY > 0 && pixelY < visibleHeight, `${view} 縦 ${pixelY}`);
              assert.ok(projected.z > -1 && projected.z < 1);
            }
      }
    }
  }
});
