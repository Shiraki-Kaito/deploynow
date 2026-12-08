import { applyPlantSway } from './plant-sway.js';
import { seabedHeight } from './seabed-height.js';
import { seaProfile } from './sea-profiles.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { naturalSurface, erodedRockGeometry } from './natural-surfaces.js';

// 密度は見た目の調整値。軽量表示は従来の配置数を維持する。
const FULL_DENSITY_MULTIPLIER = 1.35;
const GROUND_EMBED_DEPTH = 0.025;
const GROUND_BOUNDS_MARGIN = 0.35;

function randomSequence(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
function merged(geometries) {
  const parts = geometries.map((g) => (g.index ? g.toNonIndexed() : g.clone()));
  const geometry = mergeGeometries(parts);
  for (const g of [...geometries, ...parts]) g.dispose();
  if (!geometry) throw new Error('海底素材の形状を結合できませんでした。');
  return geometry;
}
function plateCoral() {
  const parts = [];
  for (let i = 0; i < 4; i++) {
    const g = new THREE.SphereGeometry(0.65 - i * 0.09, 48, 20, 0, Math.PI * 2, 0, Math.PI / 2);
    g.scale(1, 0.15, 1);
    const positions = g.attributes.position;
    for (let j = 0; j < positions.count; j++) {
      const x = positions.getX(j),
        z = positions.getZ(j),
        angle = Math.atan2(z, x),
        radius = Math.hypot(x, z);
      const edge = 1 + 0.1 * Math.sin(angle * 5 + i) + 0.055 * Math.cos(angle * 9 - i);
      positions.setXYZ(
        j,
        x * edge,
        positions.getY(j) +
          (0.04 * Math.sin(angle * 6 + i) + 0.018 * Math.sin(angle * 19 + radius * 8)) * radius,
        z * edge,
      );
    }
    g.computeVertexNormals();
    g.rotateZ(Math.sin(i * 3) * 0.12);
    g.translate(Math.sin(i * 2) * 0.23, 0.08 + i * 0.11, Math.cos(i * 2) * 0.16);
    parts.push(g);
    const stem = new THREE.CylinderGeometry(0.09, 0.13, 0.12, 10);
    stem.translate(0, 0.06 + i * 0.11, 0);
    parts.push(stem);
  }
  return merged(parts);
}
function sponge() {
  const parts = [];
  for (let i = 0; i < 4; i++) {
    const h = 0.65 + (i % 3) * 0.21;
    const points = [
      [0.08, 0],
      [0.13, h * 0.35],
      [0.16, h * 0.85],
      [0.18, h],
      [0.12, h],
      [0.1, h * 0.72],
    ].map((p) => new THREE.Vector2(...p));
    const g = new THREE.LatheGeometry(points, 32);
    const surface = g.attributes.position;
    for (let j = 0; j < surface.count; j++) {
      const x = surface.getX(j),
        y = surface.getY(j),
        z = surface.getZ(j);
      const angle = Math.atan2(z, x);
      const swell = 1 + 0.065 * Math.sin(angle * 5 + y * 9 + i);
      surface.setXYZ(
        j,
        x * swell + 0.03 * Math.sin(y * 3 + i) * y,
        y + (0.018 * Math.sin(angle * 4 + i) * y) / h,
        z * swell,
      );
    }
    g.computeVertexNormals();
    g.rotateZ((i - 1.5) * 0.13);
    g.translate((i - 1.5) * 0.22, 0, Math.sin(i) * 0.13);
    parts.push(g);
  }
  return merged(parts);
}
function seaFan() {
  const parts = [];
  function branch(from, angle, length, radius, depth) {
    const to = new THREE.Vector3(
      from.x + Math.sin(angle) * length,
      from.y + Math.cos(angle) * length,
      0.035 * Math.sin(angle * 7 + depth),
    );
    const mid = from.clone().lerp(to, 0.5);
    mid.x += Math.sin(depth + angle) * 0.025;
    parts.push(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3([from, mid, to]), 6, radius, 6, false),
    );
    if (!depth) return;
    for (const side of [-1, 1])
      branch(
        to,
        THREE.MathUtils.clamp(angle + side * (0.45 + depth * 0.035), -1.2, 1.2),
        length * 0.79,
        radius * 0.72,
        depth - 1,
      );
  }
  branch(new THREE.Vector3(), 0, 0.34, 0.035, 5);
  return merged(parts);
}
function shell() {
  const g = new THREE.SphereGeometry(0.22, 28, 12, 0, Math.PI, 0, Math.PI);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i);
    const ridge = 1 + 0.055 * Math.cos(Math.atan2(x, y) * 24);
    p.setXYZ(i, x * ridge, 0.055 + z * 0.32, y * ridge);
  }
  g.computeVertexNormals();
  return g;
}
function grassClump() {
  const parts = [];
  for (let i = 0; i < 13; i++) {
    const h = 0.38 + (i % 4) * 0.12,
      g = new THREE.PlaneGeometry(0.055, h, 3, 12),
      p = g.attributes.position;
    for (let j = 0; j < p.count; j++) {
      const t = (p.getY(j) + h / 2) / h;
      p.setXYZ(
        j,
        p.getX(j) * (1 - t * 0.85) + Math.sin(t * 2) * 0.12,
        t * h,
        Math.sin(t * 3 + i * 0.4) * 0.07 + Math.abs(p.getX(j)) * Math.sin(t * 19 + i) * 0.35,
      );
    }
    g.rotateY(i * 2.4);
    g.translate(Math.sin(i * 2.4) * 0.1, 0, Math.cos(i * 2.4) * 0.1);
    g.computeVertexNormals();
    parts.push(g);
  }
  return merged(parts);
}

/** 海底の群落を少数のインスタンス描画にまとめ、海域更新時は表示だけを切り替える。 */
export function createSeafloorDetails(parent, seed = 1) {
  const root = new THREE.Group();
  root.name = 'seafloor-details';
  parent.add(root);
  const swayTime = { value: 0 };
  let compact = false,
    currentSea;
  let groundDirty = true;
  const previousGroundMatrix = new THREE.Matrix4();
  const rand = randomSequence(seed + 73),
    entries = [];
  const definitions = [
    [
      'pebbles',
      erodedRockGeometry(4),
      0x737e75,
      'rock',
      180,
      0.15,
      0.4,
      ['reef', 'blue', 'cold', 'kelp', 'polar'],
    ],
    ['shells', shell(), 0xb9b29b, 'rock', 44, 0.6, 1.1, ['reef', 'blue', 'cold', 'kelp']],
    ['plate-coral', plateCoral(), 0x9e9077, 'coral', 44, 0.7, 1.4, ['reef']],
    ['tube-sponges', sponge(), 0xa78b63, 'coral', 44, 0.7, 1.3, ['reef', 'blue']],
    ['sea-fans', seaFan(), 0x926c69, 'coral', 30, 0.65, 1.2, ['reef']],
    ['seagrass', grassClump(), 0x5e7960, 'kelp', 180, 0.7, 1.6, ['reef', 'kelp']],
  ];
  for (const [name, geometry, color, kind, count, minScale, maxScale, biomes] of definitions) {
    const material = naturalSurface(
      new THREE.MeshStandardMaterial({ color, roughness: 0.95, side: THREE.DoubleSide }),
      kind,
    );
    if (name === 'seagrass') {
      const compile = material.onBeforeCompile,
        key = material.customProgramCacheKey();
      material.onBeforeCompile = (shader) => {
        compile(shader);
        applyPlantSway(shader, swayTime, 1, 0.09);
      };
      material.customProgramCacheKey = () => key + '-rooted-grass';
    }
    const capacity = Math.ceil(count * FULL_DENSITY_MULTIPLIER);
    const mesh = new THREE.InstancedMesh(geometry, material, capacity);
    mesh.name = name;
    mesh.castShadow = name !== 'seagrass';
    mesh.receiveShadow = true;
    const transform = new THREE.Object3D();
    // 複数の群落を航路の左右に配置。背の高い素材は中央4m以内へ入れない。
    for (let i = 0; i < capacity; i++) {
      const cluster = i % 6,
        side = cluster % 2 ? 1 : -1;
      const x = side * (5.8 + (cluster % 3) * 1.4 + (rand() - 0.5) * 1.8);
      const z = -2 - Math.floor(cluster / 2) * 7 + (rand() - 0.5) * 5;
      transform.position.set(x, -1.68, z);
      const scale = minScale + (maxScale - minScale) * rand();
      transform.scale.setScalar(scale);
      transform.rotation.set(0, rand() * Math.PI * 2, 0);
      transform.updateMatrix();
      mesh.setMatrixAt(i, transform.matrix);
      const shade = 0.78 + rand() * 0.25;
      mesh.setColorAt(
        i,
        new THREE.Color().setRGB(
          shade,
          shade * (0.93 + rand() * 0.09),
          shade * (0.88 + rand() * 0.12),
        ),
      );
    }
    mesh.computeBoundingSphere();
    mesh.boundingSphere.radius += GROUND_BOUNDS_MARGIN;
    root.add(mesh);
    entries.push({ mesh, biomes, capacity });
  }
  return {
    update(seconds) {
      swayTime.value = seconds;
      root.updateWorldMatrix(true, false);
      if (!groundDirty && previousGroundMatrix.equals(root.matrixWorld)) return;
      previousGroundMatrix.copy(root.matrixWorld);
      groundDirty = false;
      for (const { mesh } of entries) {
        if (!mesh.visible) continue;
        const instances = mesh.instanceMatrix.array,
          world = root.matrixWorld.elements;
        for (let i = 0; i < mesh.count; i++) {
          const offset = i * 16,
            x = instances[offset + 12],
            y = instances[offset + 13],
            z = instances[offset + 14];
          const worldX = world[0] * x + world[4] * y + world[8] * z + world[12];
          const worldZ = world[2] * x + world[6] * y + world[10] * z + world[14];
          // 移動中も高さだけを更新し、全16成分のコピーを各小物に繰り返さない。
          instances[offset + 13] = seabedHeight(worldX, worldZ) - GROUND_EMBED_DEPTH;
        }
        mesh.instanceMatrix.needsUpdate = true;
      }
    },
    set(sea) {
      currentSea = sea;
      groundDirty = true;
      if (typeof sea === 'string') {
        for (const { mesh, biomes } of entries) mesh.visible = biomes.includes(sea);
        return;
      }
      const profile = seaProfile(sea);
      entries.forEach(({ mesh, capacity }, index) => {
        mesh.count = Math.min(
          capacity,
          Math.round(profile.density[index] * (compact ? 1 : FULL_DENSITY_MULTIPLIER)),
        );
        mesh.visible = mesh.count > 0;
        // 小片の影は小画面で判別しにくい。岩棚・サンゴの大きな影を優先する。
        mesh.castShadow = index !== 5 && (!compact || index > 1);
        // 航路内は海底すれすれの小片だけにし、魚の遊泳空間を確保する。
        if (index <= 1 || index === 5) {
          const random = randomSequence(seed + index * 109 + 31);
          const transform = new THREE.Object3D();
          for (let i = 0; i < Math.floor(mesh.count / 3); i++) {
            transform.position.set((random() - 0.5) * 9, -1.58, -24 + random() * 24);
            transform.rotation.set(0, random() * Math.PI * 2, 0);
            const width = index === 0 ? 0.1 + random() * 0.12 : 0.5 + random() * 0.4;
            transform.scale.set(width, index === 0 ? 0.06 : index === 5 ? 0.38 : 0.3, width);
            transform.updateMatrix();
            mesh.setMatrixAt(i, transform.matrix);
          }
          mesh.instanceMatrix.needsUpdate = true;
          mesh.computeBoundingSphere();
          mesh.boundingSphere.radius += GROUND_BOUNDS_MARGIN;
        }
        if (index === 0) mesh.material.color.setHex(profile.rock);
        if (index >= 2 && index <= 4) mesh.material.color.setHex(profile.coral);
        if (index === 5) mesh.material.color.setHex(profile.plant);
      });
    },
    setCompact(value) {
      if (compact === value) return;
      compact = value;
      if (currentSea) this.set(currentSea);
    },
    dispose() {
      root.removeFromParent();
      for (const { mesh } of entries) {
        mesh.geometry.dispose();
        mesh.material.dispose();
        mesh.dispose();
      }
    },
  };
}
