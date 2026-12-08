import { applyPlantSway } from './plant-sway.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { erodedRockGeometry, naturalSurface } from './natural-surfaces.js';
import { seaProfile } from './sea-profiles.js';

function kelpGeometry() {
  const parts = [];
  const stem = new THREE.CylinderGeometry(0.018, 0.045, 3.8, 6, 12);
  stem.translate(0, 1.9, 0);
  parts.push(stem.toNonIndexed());
  stem.dispose();
  for (let i = 0; i < 16; i++) {
    const leaf = new THREE.PlaneGeometry(0.26, 0.95, 6, 18);
    const positions = leaf.attributes.position;
    for (let j = 0; j < positions.count; j++) {
      const t = (positions.getY(j) + 0.475) / 0.95;
      positions.setXYZ(
        j,
        positions.getX(j) * Math.sin(Math.PI * t) * (1 + 0.12 * Math.sin(t * 27 + i)),
        t * 0.8,
        Math.sin(t * 2) * 0.35 +
          (Math.sin(t * 18 + i) * 0.035 * Math.abs(positions.getX(j))) / 0.13,
      );
    }
    leaf.rotateZ((i % 2 ? 1 : -1) * 0.8);
    leaf.rotateY(i * 2.4);
    leaf.translate(0, 0.3 + i * 0.2, 0);
    parts.push(leaf.toNonIndexed());
    leaf.dispose();
  }
  const result = mergeGeometries(parts);
  parts.forEach((part) => part.dispose());
  result.computeVertexNormals();
  return result;
}

/** 航路の外側の岩棚と、海底・水面の海藻群落を再利用する。 */
export function createSeaRelief(parent, tileIndex) {
  const root = new THREE.Group();
  root.name = 'sea-relief';
  parent.add(root);
  const rocks = new THREE.InstancedMesh(
    erodedRockGeometry(7, tileIndex * 1.7),
    naturalSurface(new THREE.MeshStandardMaterial({ roughness: 0.98 }), 'rock'),
    24,
  );
  rocks.name = 'reef-ridges';
  rocks.castShadow = true;
  rocks.receiveShadow = true;
  const material = naturalSurface(
    new THREE.MeshStandardMaterial({
      roughness: 0.88,
      side: THREE.DoubleSide,
    }),
    'kelp',
  );
  const time = { value: 0 },
    compile = material.onBeforeCompile;
  const programKey = material.customProgramCacheKey();
  material.onBeforeCompile = (shader) => {
    compile(shader);
    applyPlantSway(shader, time, 4, 0.36);
  };
  material.customProgramCacheKey = () => programKey + '-kelp-canopy';
  let compact = false,
    currentSea;
  const plants = new THREE.InstancedMesh(kelpGeometry(), material, 48);
  plants.name = 'kelp-canopy';
  plants.receiveShadow = true;
  root.add(rocks, plants);
  return {
    set(sea) {
      currentSea = sea;
      const p = seaProfile(sea),
        transform = new THREE.Object3D();
      rocks.material.color.setHex(p.rock);
      plants.material.color.setHex(p.plant);
      for (let i = 0; i < 24; i++) {
        const side = i % 2 ? 1 : -1;
        transform.position.set(side * (10 + (i % 4) * 1.3), -1.8, -23 + i * 0.95);
        transform.rotation.set(0.07 * Math.sin(i), i * 2.4 + tileIndex, 0.12 * Math.cos(i));
        transform.scale.set(1.2 + (i % 3) * 0.3, p.relief * (0.7 + (i % 4) * 0.25), 1.3);
        transform.updateMatrix();
        rocks.setMatrixAt(i, transform.matrix);
      }
      const floating = p.vegetation === 'floating';
      plants.count = p.vegetation === 'kelp' ? 48 : floating ? 36 : 0;
      if (compact) plants.count = Math.ceil(plants.count * 0.65);
      plants.visible = plants.count > 0;
      for (let i = 0; i < plants.count; i++) {
        transform.position.set(
          (i % 2 ? 1 : -1) * (6.7 + (i % 5) * 1.2),
          floating ? 4.9 + Math.sin(i) * 0.35 : -1.7,
          -23 + ((i * 1.73) % 24),
        );
        transform.rotation.set(floating ? Math.PI : 0, i * 2.4 + tileIndex, 0.08 * Math.sin(i));
        const scale = 0.65 + (i % 7) * 0.09;
        transform.scale.set(scale, floating ? 0.35 : scale, scale);
        transform.updateMatrix();
        plants.setMatrixAt(i, transform.matrix);
      }
      for (const mesh of [rocks, plants]) {
        mesh.instanceMatrix.needsUpdate = true;
        mesh.computeBoundingSphere();
        if (mesh === plants) mesh.boundingSphere.radius += 0.65;
      }
    },
    setCompact(value) {
      if (compact === value) return;
      compact = value;
      if (currentSea) this.set(currentSea);
    },
    update(seconds) {
      time.value = seconds;
    },
  };
}
