import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createTank } from '../public/js/tank.js';
import { DECOR_TYPES, TANK_FLOOR } from '../public/js/tank-layout.js';

test('飾りの色変更は形状と材質を再利用し、隣の飾りと接地影を変えない', () => {
  for (const type of Object.keys(DECOR_TYPES)) {
    const scene = new THREE.Scene(),
      tank = createTank(scene);
    const first = { id: 'one', type, x: -1, z: -1, scale: 1, rotation: 0 };
    const second = { ...first, id: 'two', x: 1 };
    tank.set({ decorations: [first, second] });
    const parts = [];
    scene.traverse((part) => {
      if (part.isMesh)
        parts.push({
          part,
          geometry: part.geometry,
          material: part.material,
          color: part.material.color.getHexString(),
        });
    });
    tank.set({ decorations: [{ ...first, color: '#af7ac5' }, second] });
    for (const { part, geometry, material, color } of parts) {
      assert.equal(part.geometry, geometry);
      assert.equal(part.material, material);
      let owner = part;
      while (owner.parent && !owner.userData.decorationId) owner = owner.parent;
      const changed = owner.userData.decorationId === first.id && !part.userData.contactShadow;
      assert.equal(part.material.color.getHexString(), changed ? 'af7ac5' : color);
    }
    tank.set({ decorations: [first, second] });
    for (const { part, color } of parts) assert.equal(part.material.color.getHexString(), color);
    tank.set({ decorations: [] });
  }
});

test('岩の面の継ぎ目で法線が連続し、近景でも三角形の陰影が割れない', () => {
  const scene = new THREE.Scene();
  const tank = createTank(scene);
  tank.set({ decorations: [{ id: 'smooth', type: 'rock', x: 0, z: 0, scale: 1, rotation: 0 }] });
  let checked = 0;
  scene.traverse((part) => {
    if (!part.isMesh || part.userData.contactShadow) return;
    const { position, normal } = part.geometry.attributes;
    const seen = new Map();
    for (let i = 0; i < position.count; i++) {
      const key = [position.getX(i), position.getY(i), position.getZ(i)]
        .map((v) => v.toFixed(6))
        .join(',');
      const direction = new THREE.Vector3().fromBufferAttribute(normal, i);
      if (seen.has(key)) {
        assert.ok(direction.dot(seen.get(key)) > 0.9999, '同じ位置の面が同じ法線を持つ');
        checked++;
      } else seen.set(key, direction);
    }
  });
  assert.ok(checked > 100);
  tank.set({ decorations: [] });
});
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

test('揺れる海藻を含む実形状が回避用の円柱に収まる', () => {
  for (const type of Object.keys(DECOR_TYPES)) {
    const scene = new THREE.Scene(),
      tank = createTank(scene),
      shape = DECOR_TYPES[type];
    tank.set({ decorations: [{ id: 'one', type, x: 0, z: 0, scale: 1, rotation: 125 }] });
    for (let time = 0; time < 15; time += 0.25) {
      tank.update(time);
      scene.updateMatrixWorld(true);
      scene.traverse((part) => {
        // 底砂に描く影は物体ではなく、回避対象にも選択対象にも含めない。
        if (!part.isMesh || part.userData.contactShadow) return;
        const vertices = part.geometry.attributes.position;
        for (let i = 0; i < vertices.count; i++) {
          const p = new THREE.Vector3()
            .fromBufferAttribute(vertices, i)
            .applyMatrix4(part.matrixWorld);
          assert.ok(
            Math.hypot(p.x, p.z) <= shape.radius + 1e-6,
            `${type}: horizontal ${Math.hypot(p.x, p.z)}`,
          );
          assert.ok(p.y <= TANK_FLOOR + shape.height + 1e-6, `${type}: vertical ${p.y}`);
        }
      });
    }
  }
});

test('選択の輪は移動と削除に追従し、接地影のテクスチャを解放する', () => {
  const scene = new THREE.Scene(),
    tank = createTank(scene);
  const item = { id: 'selected', type: 'rock', x: 1, z: -2, scale: 1, rotation: 0 };
  tank.set({ decorations: [item] });
  tank.highlight(item.id);
  const ring = scene.children[0].children.find((child) => child.isLineLoop);
  assert.equal(ring.visible, true);
  assert.equal(ring.position.x, 1);
  let disposed = 0,
    textures = 0;
  scene.traverse((part) => {
    if (part.material?.map) {
      textures++;
      part.material.map.addEventListener('dispose', () => disposed++);
    }
  });
  tank.set({ decorations: [{ ...item, x: 2, scale: 1.5 }] });
  assert.equal(ring.position.x, 2);
  tank.set({ decorations: [] });
  assert.equal(ring.visible, false);
  assert.equal(disposed, textures);
  assert.ok(textures > 0);
});

test('海藻の基点は砂に固定し、可視材質と影へ同じ時刻を渡す', () => {
  const scene = new THREE.Scene(),
    tank = createTank(scene);
  tank.set({ decorations: [{ id: 'kelp', type: 'kelp', x: 1, z: -2, scale: 1.8, rotation: 125 }] });
  const roots = new Map();
  for (const time of [0, 1, 3, 7, 12]) {
    tank.update(time);
    scene.updateMatrixWorld(true);
    scene.traverse((part) => {
      if (!part.customDepthMaterial) return;
      const surfaceShader = { uniforms: {}, ...THREE.ShaderLib.standard };
      surfaceShader.uniforms = {};
      const depthShader = { uniforms: {}, vertexShader: THREE.ShaderLib.depth.vertexShader };
      part.material.onBeforeCompile(surfaceShader);
      part.customDepthMaterial.onBeforeCompile(depthShader);
      assert.equal(surfaceShader.uniforms.plantTime.value, time);
      assert.equal(surfaceShader.uniforms.plantTime, depthShader.uniforms.plantTime);
      const vertices = part.geometry.attributes.position;
      for (let i = 0; i < vertices.count; i++) {
        if (Math.abs(vertices.getY(i)) > 1e-6) continue;
        const p = new THREE.Vector3()
          .fromBufferAttribute(vertices, i)
          .applyMatrix4(part.matrixWorld);
        assert.ok(Math.abs(p.y - TANK_FLOOR) < 1e-6);
        const key = `${part.uuid}:${i}`;
        if (roots.has(key)) assert.ok(p.distanceTo(roots.get(key)) < 1e-6);
        else roots.set(key, p);
      }
    });
  }
  assert.ok(roots.size >= 5);
});

test('サンゴを18個置いても静止部分と影は各1メッシュで、法線と色を保つ', () => {
  const scene = new THREE.Scene(),
    tank = createTank(scene);
  tank.set({
    decorations: Array.from({ length: 18 }, (_, i) => ({
      id: `coral-${i}`,
      type: 'coral',
      x: (i % 6) - 2.5,
      z: -Math.floor(i / 6),
      scale: 1,
      rotation: i * 15,
    })),
  });
  let solid = 0,
    shadows = 0;
  scene.traverse((part) => {
    if (!part.isMesh) return;
    if (part.material.map) shadows++;
    else {
      solid++;
      const { position, normal, color } = part.geometry.attributes;
      assert.equal(normal.count, position.count);
      assert.equal(color.count, position.count);
      assert.ok(part.geometry.groups.length === 0);
      for (const value of normal.array) assert.ok(Number.isFinite(value));
    }
  });
  assert.equal(solid, 18);
  assert.equal(shadows, 18);
});

test('最大配置を繰り返し編集しても、移動は資源を再利用し削除時に全て解放する', () => {
  const scene = new THREE.Scene(),
    tank = createTank(scene);
  const fixedChildren = scene.children[0].children.length;
  for (let cycle = 0; cycle < 12; cycle++) {
    const decorations = Array.from({ length: 18 }, (_, i) => ({
      id: `item-${i}`,
      type: ['rock', 'coral', 'kelp'][(i + cycle) % 3],
      x: (i % 6) - 2.5,
      z: -Math.floor(i / 6),
      scale: 1,
      rotation: i * 15,
    }));
    tank.set({ decorations });
    const resources = new Set();
    const ornaments = scene.children[0].children.slice(fixedChildren);
    for (const object of ornaments)
      object.traverse((part) => {
        if (part.geometry) resources.add(part.geometry);
        if (part.material) resources.add(part.material);
        if (part.material?.map) resources.add(part.material.map);
      });
    const disposed = new Map();
    for (const resource of resources)
      resource.addEventListener('dispose', () =>
        disposed.set(resource, (disposed.get(resource) || 0) + 1),
      );
    tank.set({
      decorations: decorations.map((item) => ({ ...item, scale: 1.5, z: item.z - 0.2 })),
    });
    tank.update(cycle);
    assert.deepEqual(scene.children[0].children.slice(fixedChildren), ornaments);
    assert.equal(disposed.size, 0, '移動・拡大では描画資源を破棄しない');
    tank.set({ decorations: [] });
    assert.equal(scene.children[0].children.length, fixedChildren);
    assert.equal(disposed.size, resources.size);
    for (const count of disposed.values()) assert.equal(count, 1);
  }
});

test('水槽内を指すと手前の飾りを選び、移動・非表示・削除を反映する', () => {
  const scene = new THREE.Scene(),
    tank = createTank(scene);
  const front = { id: 'front', type: 'rock', x: 0, z: 0, scale: 1, rotation: 0 };
  const back = { ...front, id: 'back', z: -2 };
  const ray = new THREE.Raycaster(
    new THREE.Vector3(0, TANK_FLOOR + 0.3, 5),
    new THREE.Vector3(0, 0, -1),
  );
  tank.set({ decorations: [back, front] });
  assert.equal(tank.pick(ray), 'front');
  const shadowOnly = new THREE.Raycaster(
    new THREE.Vector3(0.3, 5, 0.37),
    new THREE.Vector3(0, -1, 0),
  );
  assert.equal(tank.pick(shadowOnly), null, '飾りの外側の影だけでは選択しない');
  tank.set({ decorations: [back, { ...front, x: 2 }] });
  assert.equal(tank.pick(ray), 'back');
  tank.show(false);
  assert.equal(tank.pick(ray), null);
  tank.show(true);
  tank.set({ decorations: [] });
  assert.equal(tank.pick(ray), null);
});
