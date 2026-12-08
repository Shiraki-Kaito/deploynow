import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  OCEAN_OBJECTS,
  objectsForSea,
  OBJECT_CORRIDOR_HALF_WIDTH,
} from '../public/js/ocean-object-catalog.js';
import { oceanObjectGeometry } from '../public/js/ocean-object-geometry.js';
import { createOceanObjectField, createOceanObjectLibrary } from '../public/js/ocean-objects.js';
import { SEA_PLACES } from '../public/js/world.js';
import { seabedHeight } from '../public/js/seabed-height.js';
import { createWaterMedium, waterOpticsFor } from '../public/js/water-optics.js';

test('追加20種類は有限の接地形状で、全体の形状予算内に収まる', () => {
  assert.equal(OCEAN_OBJECTS.length, 20);
  assert.equal(new Set(OCEAN_OBJECTS.map((item) => item.id)).size, 20);
  let triangles = 0;
  for (const item of OCEAN_OBJECTS) {
    const geometry = oceanObjectGeometry(item.id);
    for (const attribute of Object.values(geometry.attributes))
      assert.ok(attribute.array.every(Number.isFinite), item.id);
    assert.ok(Math.abs(geometry.boundingBox.min.y) < 1e-6, item.id);
    assert.ok(geometry.boundingBox.max.y > 0 && geometry.boundingSphere.radius > 0);
    const count = geometry.attributes.position.count / 3;
    assert.ok(count < 20000, item.id);
    triangles += count;
    geometry.dispose();
  }
  assert.ok(triangles < 120000);
  assert.throws(() => oceanObjectGeometry('unknown'), TypeError);
});

test('20種類すべてを対応する海域で見られ、軽量版でも種類を失わない', () => {
  const seen = new Set(),
    compact = new Set();
  for (const sea of SEA_PLACES)
    for (let tile = 0; tile < 3; tile++) {
      const selected = objectsForSea(sea, tile);
      assert.ok(selected.length <= 8);
      assert.equal(new Set(selected.map((item) => item.id)).size, selected.length);
      for (const item of selected) {
        assert.ok(item.biomes.includes(sea.biome));
        seen.add(item.id);
      }
      selected.slice(0, 5).forEach((item) => compact.add(item.id));
    }
  assert.equal(seen.size, 20);
  assert.equal(compact.size, 20);
});

test('全海域で航路を空けて海底へ接地し、軽量版の描画数を抑える', () => {
  const root = new THREE.Group(),
    library = createOceanObjectLibrary();
  const field = createOceanObjectField(root, 0, library);
  for (const compact of [false, true]) {
    field.setCompact(compact);
    for (const sea of SEA_PLACES) {
      field.set(sea);
      const visible = root.children[0].children.filter(
        (mesh) => mesh.visible && mesh.name !== 'seabed-contact',
      );
      assert.ok(visible.length <= (compact ? 5 : 8));
      for (const mesh of visible) {
        assert.ok(mesh.count <= (compact ? 2 : 3));
        for (let i = 0; i < mesh.count; i++) {
          const matrix = new THREE.Matrix4();
          mesh.getMatrixAt(i, matrix);
          const box = mesh.geometry.boundingBox.clone().applyMatrix4(matrix);
          assert.ok(
            box.min.x > OBJECT_CORRIDOR_HALF_WIDTH || box.max.x < -OBJECT_CORRIDOR_HALF_WIDTH,
            mesh.name,
          );
          assert.ok(
            Math.abs(box.min.y - (seabedHeight(matrix.elements[12], matrix.elements[14]) - 0.025)) <
              1e-5,
            mesh.name,
          );
        }
      }
    }
  }
  field.dispose();
  library.dispose();
  assert.equal(root.children.length, 0);
});

test('タイルは形状と材質を共有し、共有資源は所有者だけが解放する', () => {
  const library = createOceanObjectLibrary();
  const resource = library.get(OCEAN_OBJECTS[0]);
  assert.equal(library.get(OCEAN_OBJECTS[0]), resource);
  let disposed = 0;
  for (const object of Object.values(resource))
    object.addEventListener('dispose', () => disposed++);
  const field = createOceanObjectField(new THREE.Group(), 0, library);
  field.set(SEA_PLACES.find((sea) => sea.biome === 'reef'));
  field.dispose();
  assert.equal(disposed, 0);
  library.dispose();
  assert.equal(disposed, 3);
  library.dispose();
  assert.equal(disposed, 3);
});

test('旅の移動と旋回の後も、新しい自然物の底面が砂丘の高さに追従する', () => {
  const root = new THREE.Group(),
    library = createOceanObjectLibrary();
  const field = createOceanObjectField(root, 0, library);
  field.set(SEA_PLACES[0]);
  for (const angle of [0, 0.8, 2.4])
    for (const z of [-24, 0, 20]) {
      root.rotation.y = angle;
      root.position.set(0, -2.5, z);
      field.updateGround();
      root.updateMatrixWorld(true);
      for (const mesh of root.children[0].children) {
        if (!mesh.visible || mesh.name === 'seabed-contact') continue;
        for (let i = 0; i < mesh.count; i++) {
          const matrix = new THREE.Matrix4();
          mesh.getMatrixAt(i, matrix);
          const point = new THREE.Vector3()
            .setFromMatrixPosition(matrix)
            .applyMatrix4(mesh.matrixWorld);
          assert.ok(
            Math.abs(point.y - (seabedHeight(point.x, point.z) - 2.5 - 0.025)) < 1e-5,
            mesh.name,
          );
        }
      }
    }
  field.dispose();
  library.dispose();
});

test('全海域の水質は有限で、外洋と海藻の森で吸収する色が異なる', () => {
  for (const sea of SEA_PLACES) {
    const profile = waterOpticsFor(sea);
    assert.ok(profile.density > 0 && profile.density < 0.1);
    assert.ok(
      profile.absorption.every((value) => Number.isFinite(value) && value > 0 && value < 0.1),
    );
    assert.ok(profile.particles > 0 && profile.particles < 1);
  }
  const blue = waterOpticsFor({ biome: 'blue' }),
    kelp = waterOpticsFor({ biome: 'kelp' });
  assert.ok(blue.absorption[0] > blue.absorption[1] && blue.absorption[1] > blue.absorption[2]);
  assert.ok(kelp.absorption[1] < kelp.absorption[2]);
  assert.deepEqual(waterOpticsFor({ biome: 'unknown' }), blue);
  assert.deepEqual(
    waterOpticsFor({ biome: 'reef' }, true),
    waterOpticsFor({ biome: 'polar' }, true),
  );
});

test('海域の水質は瞬間切替せず、時間をかけて目標へ近づく', () => {
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0, 0.065);
  const particles = new THREE.PointsMaterial({ opacity: 0.18 });
  const medium = createWaterMedium(scene, particles);
  medium.set({ biome: 'kelp' });
  medium.update(0);
  assert.equal(scene.fog.density, 0.065);
  medium.update(1 / 60);
  assert.ok(scene.fog.density > 0.065 && scene.fog.density < 0.0651);
  medium.update(30);
  assert.ok(Math.abs(scene.fog.density - 0.068) < 0.00001);
  medium.update(0, 0.5);
  assert.ok(Math.abs(scene.fog.density - 0.034) < 0.00001);
  particles.dispose();
});

test('水中シェーダーは魚の既存アニメーションを保ち、二重適用しない', () => {
  const material = new THREE.MeshStandardMaterial();
  material.onBeforeCompile = (shader) => {
    shader.vertexShader += '\n// existing animation';
  };
  material.customProgramCacheKey = () => 'fish';
  const root = new THREE.Mesh(new THREE.BoxGeometry(), material);
  const medium = createWaterMedium(new THREE.Scene(), new THREE.PointsMaterial());
  medium.apply(root);
  medium.apply(root);
  const shader = { uniforms: {}, vertexShader: '', fragmentShader: '#include <fog_fragment>' };
  material.onBeforeCompile(shader);
  assert.ok(shader.vertexShader.includes('existing animation'));
  assert.equal(shader.fragmentShader.match(/uniform vec3 waterAbsorption/g).length, 1);
  assert.equal(material.customProgramCacheKey(), 'fish-water-optics-v1');
  root.geometry.dispose();
  material.dispose();
});
