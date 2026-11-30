import { enableSceneryShadows } from './ocean-shadows.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { naturalSurface } from './natural-surfaces.js';

/** 浸水して砂に埋まった木造船。曲面外板、露出した肋骨と艤装を材質ごとにまとめる。 */
export function createShipwreck() {
  const root = new THREE.Group();
  const wood = naturalSurface(
    new THREE.MeshStandardMaterial({ color: 0x687065, roughness: 0.96 }),
    'wood',
  );
  const brokenWood = naturalSurface(
    new THREE.MeshStandardMaterial({ color: 0x8a8970, roughness: 1 }),
    'wood',
  );
  const iron = naturalSurface(
    new THREE.MeshStandardMaterial({ color: 0x665443, roughness: 0.91, metalness: 0.16 }),
    'rock',
  );
  const rope = naturalSurface(
    new THREE.MeshStandardMaterial({ color: 0x6b7361, roughness: 1 }),
    'wood',
  );
  const growth = naturalSurface(
    new THREE.MeshStandardMaterial({ color: 0x8b947f, roughness: 1 }),
    'coral',
  );
  const parts = new Map();
  function add(geometry, material, position = [0, 0, 0], rotation = [0, 0, 0]) {
    const transform = new THREE.Matrix4().compose(
      new THREE.Vector3(...position),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)),
      new THREE.Vector3(1, 1, 1),
    );
    const copy = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    copy.applyMatrix4(transform);
    geometry.dispose();
    if (!parts.has(material)) parts.set(material, []);
    parts.get(material).push(copy);
  }
  function tube(points, radius, material, segments = 24) {
    add(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))),
        segments,
        radius,
        10,
        false,
      ),
      material,
    );
  }
  const halfLength = 3.8;
  const widthAt = (z) => 1.28 * Math.pow(Math.max(0.03, 1 - (z / halfLength) ** 2), 0.6);
  // 外板を船首・船尾へ絞り込み、舷側の上部を欠損させる。
  for (const side of [-1, 1])
    for (let band = 0; band < 7; band++) {
      const start = -halfLength + (band > 3 ? 0.1 * band : 0);
      const end = band > 3 && side > 0 ? 1.5 + 0.27 * (band % 3) : halfLength - 0.06 * band;
      const geometry = new THREE.BoxGeometry(0.085, 0.19, end - start, 1, 1, 40);
      const positions = geometry.attributes.position;
      for (let i = 0; i < positions.count; i++) {
        const z = positions.getZ(i) + (start + end) / 2;
        const y = positions.getY(i) + 0.25 + band * 0.205 + 0.17 * (z / halfLength) ** 2;
        const hullWidth = widthAt(z) * Math.sqrt(Math.min(1, (y + 0.05) / 1.55));
        positions.setXYZ(i, side * hullWidth + positions.getX(i), y, z);
      }
      geometry.computeVertexNormals();
      add(geometry, band % 3 === 0 ? brokenWood : wood);
    }
  // 内部の曲がった肋骨と竜骨。甲板の隙間から構造が見える。
  for (let i = 0; i < 15; i++) {
    const z = -3.35 + i * 0.47,
      w = widthAt(z);
    tube(
      [
        [-w, 0.99, z],
        [-w * 0.8, 0.55, z],
        [-w * 0.35, 0.22, z],
        [0, 0.16, z],
        [w * 0.35, 0.22, z],
        [w * 0.8, 0.55, z],
        [w, 1.35, z],
      ],
      0.055,
      brokenWood,
      24,
    );
  }
  tube(
    [
      [0, 0.12, -3.7],
      [0, 0.1, 0],
      [0, 0.15, 3.7],
    ],
    0.095,
    wood,
  );
  for (let i = -5; i <= 5; i++) {
    const length = 5.8 - Math.abs(i) * 0.25 - (i % 3 === 0 ? 1.7 : 0);
    add(new THREE.BoxGeometry(0.18, 0.09, length, 1, 1, 12), wood, [i * 0.21, 0.72, -0.2]);
    // 欠けた甲板の短い破片を船の周りへ落とす。
    if (i % 2 === 0)
      add(
        new THREE.BoxGeometry(0.16, 0.065, 1.1 + Math.abs(i) * 0.1),
        brokenWood,
        [i * 0.3, 0.07, 3.3],
        [0.03, i * 0.28, 0.04],
      );
  }
  tube(
    [
      [0.05, 0.4, -0.5],
      [0.18, 1.8, -0.5],
      [0.55, 3.55, -0.65],
    ],
    0.085,
    wood,
    28,
  );
  tube(
    [
      [-1.05, 2.8, -0.57],
      [0.4, 2.73, -0.6],
      [1.45, 2.6, -0.63],
    ],
    0.05,
    wood,
  );
  tube(
    [
      [0.5, 3.3, -0.64],
      [0.98, 2.25, -1.4],
      [1.12, 0.8, -2.1],
    ],
    0.016,
    rope,
    40,
  );
  tube(
    [
      [-1.05, 2.8, -0.57],
      [-0.7, 1.9, -0.3],
      [-0.8, 0.75, 0.2],
    ],
    0.014,
    rope,
    32,
  );
  // 舷側の金属輪と鉄製の留め具。リングは滑らかな断面にする。
  for (const side of [-1, 1])
    for (let i = 0; i < 5; i++) {
      const z = -2.5 + i * 0.95,
        x = side * widthAt(z) * 0.94;
      add(new THREE.TorusGeometry(0.105, 0.018, 10, 28), iron, [x, 1.25, z], [0, Math.PI / 2, 0]);
      add(new THREE.SphereGeometry(0.023, 8, 6), iron, [x + side * 0.025, 1.45, z]);
    }
  // 船首に残った短い鎖と、砂へ倒れた錨。
  for (let i = 0; i < 12; i++)
    add(
      new THREE.TorusGeometry(0.075, 0.014, 8, 16),
      iron,
      [0.25 + i * 0.03, 0.1, 3.15 + i * 0.095],
      [Math.PI / 2, 0, ((i % 2) * Math.PI) / 2],
    );
  tube(
    [
      [0.55, 0.08, 3.9],
      [0.55, 0.08, 4.65],
    ],
    0.035,
    iron,
  );
  tube(
    [
      [0.18, 0.08, 4.4],
      [0.28, 0.08, 4.64],
      [0.55, 0.08, 4.72],
      [0.82, 0.08, 4.64],
      [0.92, 0.08, 4.4],
    ],
    0.035,
    iron,
  );
  // 石灰質の付着物は個々の厚みと穴を持たせる。
  for (let i = 0; i < 46; i++) {
    const z = -3.2 + (i % 12) * 0.54,
      side = i % 2 ? 1 : -1;
    add(
      new THREE.TorusGeometry(0.025 + (i % 3) * 0.008, 0.012, 6, 12),
      growth,
      [side * widthAt(z) * 0.88, 0.55 + (i % 4) * 0.19, z],
      [0, Math.PI / 2, 0.4 * i],
    );
  }
  for (const [material, geometries] of parts) {
    const geometry = mergeGeometries(geometries);
    for (const part of geometries) part.dispose();
    if (!geometry) throw new Error('沈没船の形状を結合できませんでした。');
    root.add(new THREE.Mesh(geometry, material));
  }
  root.rotation.set(0.035, 0.25, 0.1);
  enableSceneryShadows(root);
  return root;
}
