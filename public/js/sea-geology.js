import * as THREE from 'three';
import { naturalSurface, erodedRockGeometry } from './natural-surfaces.js';
import { seaGeography } from './sea-geography.js';
import { seaProfile } from './sea-profiles.js';

function craterGeometry() {
  // 斜面から火口の内壁へ連続する断面。尖った円錐ではなく、浸食した火口縁にする。
  const section = [
    [5, 0],
    [4.3, 0.4],
    [3.4, 1.1],
    [2.7, 2],
    [2, 2.8],
    [1.45, 3.25],
    [1.05, 3.1],
    [0.8, 2.5],
    [0.4, 2.1],
    [0, 2.05],
  ].map((p) => new THREE.Vector2(...p));
  const geometry = new THREE.LatheGeometry(section, 80);
  const p = geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i),
      angle = Math.atan2(z, x);
    const erosion = 1 + 0.06 * Math.sin(angle * 7) + 0.035 * Math.cos(angle * 13 + y * 2);
    p.setXYZ(i, x * erosion, y + Math.sin(angle * 9) * 0.09 * Math.min(y, 1), z * erosion);
  }
  geometry.computeVertexNormals();
  return geometry;
}

function coastalWallGeometry() {
  const geometry = new THREE.PlaneGeometry(24, 9, 64, 32);
  const p = geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const z = p.getX(i),
      height = p.getY(i) + 4.5;
    // 地層の間隔・強さを場所でずらし、均一な横縞の壁に見せない。
    const phase = 0.7 * Math.sin((z * Math.PI) / 6) + 0.25 * Math.sin((z * Math.PI) / 3);
    const strata =
      0.095 * Math.sin(height * 3.6 + phase) + 0.045 * Math.sin(height * 9.2 + phase * 2);
    const folds =
      0.65 * Math.sin((z * Math.PI) / 6) + 0.28 * Math.cos((z * Math.PI) / 3 + height * 0.7);
    const crest = 1 + 0.1 * Math.sin((z * Math.PI) / 6) + 0.04 * Math.cos((z * Math.PI) / 3);
    p.setXYZ(i, 11 + strata + folds, -1.7 + height * crest, z - 12);
  }
  geometry.computeVertexNormals();
  return geometry;
}

/** タイル端をつなぐ岸壁・火口・熱水の濁り。中央の魚の進路には配置しない。 */
export function createSeaGeology(parent, tileIndex) {
  const root = new THREE.Group();
  root.name = 'sea-geology';
  parent.add(root);
  const material = naturalSurface(new THREE.MeshStandardMaterial({ roughness: 0.96 }), 'rock');
  const wall = new THREE.Mesh(coastalWallGeometry(), material);
  wall.name = 'stratified-coastal-wall';
  wall.castShadow = true;
  wall.receiveShadow = true;
  root.add(wall);
  const cliffs = new THREE.InstancedMesh(erodedRockGeometry(8, tileIndex * 1.3), material, 12);
  cliffs.name = 'coastal-cliffs';
  cliffs.castShadow = true;
  cliffs.receiveShadow = true;
  const volcano = new THREE.Mesh(craterGeometry(), material);
  volcano.name = 'submarine-crater';
  volcano.position.set(8.6, -1.65, -10);
  volcano.scale.set(0.85, 1.55, 0.85);
  volcano.castShadow = true;
  volcano.receiveShadow = true;
  const vents = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.16, 0.4, 1.8, 14, 5),
    material,
    5,
  );
  vents.name = 'vent-chimneys';
  vents.castShadow = true;
  vents.receiveShadow = true;
  const plumeGeometry = new THREE.BufferGeometry();
  const positions = new Float32Array(72 * 3);
  plumeGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const plume = new THREE.Points(
    plumeGeometry,
    new THREE.PointsMaterial({
      color: 0x8ca8aa,
      size: 0.24,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
    }),
  );
  plume.material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      '#include <color_fragment>\nfloat radius=length(gl_PointCoord-.5)*2.; diffuseColor.a*=1.-smoothstep(.15,1.,radius);',
    );
  };
  plume.material.customProgramCacheKey = () => 'soft-vent-plume';
  plume.name = 'vent-plume';
  plume.frustumCulled = false;
  root.add(cliffs, volcano, vents, plume);
  return {
    set(sea) {
      const geo = seaGeography(sea),
        profile = seaProfile(sea),
        transform = new THREE.Object3D();
      material.color.setHex(profile.rock);
      const volcanic = geo.landform === 'volcano';
      volcano.visible = vents.visible = plume.visible = volcanic && tileIndex === 0;
      cliffs.visible = geo.landform !== 'open';
      wall.visible = geo.landform === 'cliff';
      const height = geo.landform === 'cliff' ? 5 : volcanic ? 2.2 : 1.7;
      for (let i = 0; i < 12; i++) {
        // 片側を連続する岩壁、反対側を低い岩棚として、閉じたトンネルを避ける。
        const side = i % 2 ? 1 : -1;
        transform.position.set(
          side * (13.5 + Math.sin(i) * 0.6),
          -1.7,
          -24 + Math.floor(i / 2) * 4.8,
        );
        transform.scale.set(
          2.5,
          height * (i % 2 ? 1 : 0.5) * (1 + 0.14 * Math.sin(i + tileIndex)),
          3.3,
        );
        transform.rotation.set(0, i * 0.9, 0.06 * Math.sin(i));
        transform.updateMatrix();
        cliffs.setMatrixAt(i, transform.matrix);
      }
      for (let i = 0; i < 5; i++) {
        transform.position.set(
          8.1 + Math.sin(i * 2) * 0.6,
          2.2 + (i % 2) * 0.3,
          -10 + Math.cos(i * 2) * 0.6,
        );
        transform.rotation.set(0.1 * Math.sin(i), i, 0.12 * Math.cos(i));
        transform.scale.setScalar(0.7 + i * 0.12);
        transform.updateMatrix();
        vents.setMatrixAt(i, transform.matrix);
      }
      for (const mesh of [cliffs, vents]) {
        mesh.instanceMatrix.needsUpdate = true;
        mesh.computeBoundingSphere();
      }
    },
    update(seconds) {
      if (!plume.visible) return;
      for (let i = 0; i < 72; i++) {
        const rise = (seconds * 0.28 + i * 0.083) % 5;
        positions[i * 3] = 8.2 + Math.sin(i * 2.4 + rise) * (0.15 + rise * 0.16);
        positions[i * 3 + 1] = 3.1 + rise;
        positions[i * 3 + 2] = -10 + Math.cos(i * 1.7 + rise * 0.5) * (0.2 + rise * 0.12);
      }
      plumeGeometry.attributes.position.needsUpdate = true;
    },
  };
}
