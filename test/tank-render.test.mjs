import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createTank } from '../public/js/tank.js';
import { clearDecorations, swimTarget } from '../public/js/tank-layout.js';
test('岩・サンゴ・海藻の頂点と外接球は有限で、配置の更新・削除ができる', () => {
  const scene = new THREE.Scene(),
    tank = createTank(scene);
  const decorations = ['rock', 'coral', 'kelp'].map((type, i) => ({
    id: String(i),
    type,
    x: i - 1,
    z: -1,
    scale: 1.8,
    rotation: 125,
  }));
  tank.set({ decorations });
  tank.update(10);
  scene.traverse((part) => {
    if (!part.geometry) return;
    for (const value of part.geometry.attributes.position.array) assert.ok(Number.isFinite(value));
    part.geometry.computeBoundingSphere();
    assert.ok(Number.isFinite(part.geometry.boundingSphere.radius));
  });
  tank.set({ decorations: [] });
  let meshes = 0;
  scene.traverse((part) => {
    if (part.isMesh) meshes++;
  });
  assert.equal(meshes, 0);
});
test('飾りのすぐ隣のごはん位置へも近づける', () => {
  const items = [{ id: 'coral', type: 'coral', x: 0, z: 0, scale: 1.8, rotation: 0 }];
  const clearance = 0.2,
    target = clearDecorations({ x: 0.1, y: 0.1, z: 0.85 }, items, clearance);
  let p = { x: -1, y: 0, z: -1 };
  for (let i = 0; i < 2400; i++) {
    const next = swimTarget(p, target, items, clearance);
    p = clearDecorations(
      Object.fromEntries(['x', 'y', 'z'].map((k) => [k, p[k] + (next[k] - p[k]) * 0.03])),
      items,
      clearance,
    );
  }
  assert.ok(
    Math.hypot(p.x - target.x, p.y - target.y, p.z - target.z) < 0.2,
    JSON.stringify({ p, target }),
  );
});
