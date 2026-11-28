import * as THREE from 'three';
import { addMarineSkin, finGeometry } from './marine-surface.js';

// +Zが吻。寸法は全長約1.4の制作座標で、実測値ではなくゲーム画面向けの比率。
const PROFILE = [
  [-0.59, 0.021, 0.025, 0.004],
  [-0.48, 0.031, 0.033, 0.002],
  [-0.34, 0.052, 0.056, 0.004],
  [-0.19, 0.079, 0.085, 0.006],
  [-0.02, 0.108, 0.116, 0.008],
  [0.13, 0.137, 0.151, 0.008],
  [0.25, 0.128, 0.129, 0.012],
  [0.35, 0.105, 0.091, 0.015],
  [0.44, 0.07, 0.052, 0.018],
  [0.49, 0.037, 0.027, 0.018],
  [0.518, 0.0005, 0.001, 0.018],
];
const BODY_RINGS = 96;
const BODY_SIDES = 48;
const topColor = new THREE.Color('#465965');
const bellyColor = new THREE.Color('#e3e3d9');

function surface(color, tintable = true) {
  const material = new THREE.MeshStandardMaterial({ color, roughness: 0.48, metalness: 0.025 });
  material.userData.petTint = tintable;
  return material;
}

// 形状とは独立した微細な濃淡。写真の貼り付けではなく編集色と重ねられる肌表現。
function skinMaterial() {
  const skin = surface(0xffffff);
  skin.vertexColors = true;
  return addMarineSkin(skin);
}

function addMesh(parent, geometry, material, name) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  parent.add(mesh);
  return mesh;
}
function line(parent, points, material, radius, name) {
  return addMesh(
    parent,
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))),
      32,
      radius,
      6,
      false,
    ),
    material,
    name,
  );
}
function oval(parent, position, scale, material, name) {
  const mesh = addMesh(parent, new THREE.SphereGeometry(1, 20, 12), material, name);
  mesh.position.set(...position);
  mesh.scale.set(...scale);
  return mesh;
}

// Catmull-Romを半径にだけ適用して、少ない断面の折れ目を滑らかにする。
function section(z) {
  let i = 0;
  while (i < PROFILE.length - 2 && z > PROFILE[i + 1][0]) i++;
  const t = THREE.MathUtils.clamp((z - PROFILE[i][0]) / (PROFILE[i + 1][0] - PROFILE[i][0]), 0, 1);
  const result = [];
  for (let component = 1; component < 4; component++) {
    const p0 = PROFILE[Math.max(0, i - 1)][component],
      p1 = PROFILE[i][component];
    const p2 = PROFILE[i + 1][component],
      p3 = PROFILE[Math.min(PROFILE.length - 1, i + 2)][component];
    result.push(
      0.5 *
        (2 * p1 +
          (-p0 + p2) * t +
          (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t +
          (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t),
    );
  }
  return {
    width: Math.max(0.0005, result[0]),
    height: Math.max(0.001, result[1]),
    center: result[2],
  };
}
function bodySurface(root, skin) {
  const positions = [],
    colors = [],
    indices = [];
  for (let ring = 0; ring <= BODY_RINGS; ring++) {
    const z = THREE.MathUtils.lerp(PROFILE[0][0], PROFILE.at(-1)[0], ring / BODY_RINGS);
    const { width, height, center } = section(z);
    for (let spoke = 0; spoke <= BODY_SIDES; spoke++) {
      const angle = (spoke / BODY_SIDES) * Math.PI * 2,
        vertical = Math.sin(angle);
      const x = Math.cos(angle) * width,
        y = center + vertical * height;
      positions.push(x, y, z);
      // 側面の不規則な白い境界と、背側の低いコントラストを分ける。
      const boundary = -0.22 + Math.sin(z * 45) * 0.025 + Math.sin(z * 83 + x * 21) * 0.018;
      const white = 1 - THREE.MathUtils.smoothstep(vertical, boundary - 0.09, boundary + 0.04);
      const color = topColor
        .clone()
        .multiplyScalar(
          0.82 + 0.26 * (1 - Math.max(0, vertical)) + 0.025 * Math.sin(z * 24 + angle * 6),
        )
        .lerp(bellyColor, white);
      colors.push(color.r, color.g, color.b);
      if (ring < BODY_RINGS && spoke < BODY_SIDES) {
        const a = ring * (BODY_SIDES + 1) + spoke,
          b = a + BODY_SIDES + 1;
        indices.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  // 周方向の継ぎ目は同じ法線にして、背中に縦筋が出ないようにする。
  const normals = geometry.attributes.normal;
  for (let ring = 0; ring <= BODY_RINGS; ring++) {
    const a = ring * (BODY_SIDES + 1),
      b = a + BODY_SIDES;
    const normal = new THREE.Vector3()
      .fromBufferAttribute(normals, a)
      .add(new THREE.Vector3().fromBufferAttribute(normals, b))
      .normalize();
    normals.setXYZ(a, ...normal.toArray());
    normals.setXYZ(b, ...normal.toArray());
  }
  return addMesh(root, geometry, skin, 'great-white-body');
}

// 前縁に厚み、後縁と先端に薄さを持たせた閉じたひれ。凹形状を保つ分割で尾の切れ込みを維持する。
function sculptedFin(parent, outline, axis, thickness, skin, name) {
  const geometry = finGeometry(outline, axis, thickness, topColor);
  const material = addMarineSkin(skin.clone());
  material.side = THREE.DoubleSide;
  return addMesh(parent, geometry, material, name);
}

/** ホホジロザメ専用の造形。動作・所有権・色編集は既存actorが管理する。 */
export function buildGreatWhite(root, animation, details) {
  const skin = skinMaterial(),
    groove = surface('#485458', false),
    lip = surface('#858b86', false);
  const body = bodySurface(root, skin);
  animation.bodies.push({ mesh: body, original: body.geometry.attributes.position.array.slice() });
  // 顎を別の球として足さず、胴体表面に沿う口裂を作る。
  const mouth = [];
  for (let i = 0; i <= 24; i++) {
    const t = -1 + i / 12,
      z = 0.312 + 0.132 * (1 - t * t),
      r = section(z),
      x = t * r.width * 0.96;
    const y = r.center - r.height * Math.sqrt(Math.max(0, 1 - (x / r.width) ** 2)) - 0.001;
    mouth.push([x, y, z]);
  }
  line(root, mouth, groove, 0.0018, 'mouth-seam');
  line(
    root,
    mouth.map(([x, y, z]) => [x, y - 0.002, z - 0.004]),
    lip,
    0.0013,
    'lower-lip',
  );
  const eyeSurface = surface('#060b0e', false);
  eyeSurface.roughness = 0.14;
  const eyeRim = surface('#48545a', false);
  for (const side of [-1, 1]) {
    const r = section(0.365);
    oval(
      root,
      [side * (r.width - 0.0008), 0.032, 0.365],
      [0.0035, 0.011, 0.012],
      eyeRim,
      'eye-rim',
    );
    oval(
      root,
      [side * (r.width + 0.0015), 0.032, 0.365],
      [0.003, 0.0082, 0.0086],
      eyeSurface,
      'eye',
    );
    oval(root, [side * 0.037, -0.002, 0.474], [0.009, 0.002, 0.0035], groove, 'nostril');
    for (let i = 0; i < 5; i++) {
      const z = 0.255 - i * 0.022,
        radius = section(z),
        points = [];
      for (let j = 0; j <= 10; j++) {
        const a = THREE.MathUtils.lerp(0.58, -0.72, j / 10);
        points.push([
          side * (Math.cos(a) * radius.width + 0.001),
          radius.center + Math.sin(a) * radius.height,
          z - 0.009 * Math.sin((j / 10) * Math.PI),
        ]);
      }
      // 五本すべてが識別点なので軽量モードでも残す。
      line(root, points, groove, 0.0008, 'gill-slit');
    }
    const pectoral = new THREE.Group();
    pectoral.position.set(side * 0.105, -0.053, 0.118);
    root.add(pectoral);
    sculptedFin(
      pectoral,
      [
        [0, 0.014, 0.053],
        [side * 0.105, -0.013, -0.017],
        [side * 0.246, -0.055, -0.182],
        [side * 0.179, -0.041, -0.167],
        [side * 0.064, -0.008, -0.105],
        [0, 0, -0.073],
      ],
      'y',
      0.009,
      skin,
      'pectoral-fin',
      true,
    );
    animation.fins.push({ group: pectoral, side, strength: 0.018 });
    sculptedFin(
      root,
      [
        [side * 0.055, -0.05, -0.225],
        [side * 0.122, -0.073, -0.322],
        [side * 0.059, -0.055, -0.306],
      ],
      'y',
      0.004,
      skin,
      'pelvic-fin',
      true,
    );
    sculptedFin(
      root,
      [
        [side * 0.019, 0, -0.44],
        [side * 0.046, 0.002, -0.55],
        [side * 0.022, 0, -0.61],
      ],
      'y',
      0.003,
      skin,
      'caudal-keel',
    );
    // 体側の小さな感覚孔。軽量時は間引き可能な装飾だけを登録。
    for (let i = 0; i < 9; i++) {
      const z = 0.405 + i * 0.01,
        r = section(z);
      details.push(
        oval(
          root,
          [side * r.width * 0.7, r.center + r.height * 0.716, z],
          [0.0011, 0.0011, 0.0011],
          groove,
          'sensory-pore',
        ),
      );
    }
  }
  sculptedFin(
    root,
    [
      [0, 0.109, 0.075],
      [0, 0.263, -0.062],
      [0, 0.282, -0.091],
      [0, 0.145, -0.115],
      [0, 0.071, -0.202],
      [0, 0.083, -0.09],
    ],
    'x',
    0.012,
    skin,
    'dorsal-fin',
  );
  sculptedFin(
    root,
    [
      [0, 0.041, -0.347],
      [0, 0.086, -0.397],
      [0, 0.029, -0.451],
    ],
    'x',
    0.0035,
    skin,
    'second-dorsal-fin',
  );
  sculptedFin(
    root,
    [
      [0, -0.037, -0.375],
      [0, -0.074, -0.429],
      [0, -0.026, -0.475],
    ],
    'x',
    0.003,
    skin,
    'anal-fin',
  );
  const tail = new THREE.Group();
  tail.position.z = -0.565;
  root.add(tail);
  // 三日月の上下葉を分け、凹形状を中心扇で埋めてしまうことを避ける。
  for (const [name, outline] of [
    [
      'upper-caudal-fin',
      [
        [0, -0.012, 0.012],
        [0, 0.115, -0.046],
        [0, 0.25, -0.199],
        [0, 0.264, -0.223],
        [0, 0.147, -0.151],
        [0, 0.035, -0.069],
        [0, -0.018, -0.06],
      ],
    ],
    [
      'lower-caudal-fin',
      [
        [0, 0.012, 0.012],
        [0, -0.065, -0.025],
        [0, -0.18, -0.142],
        [0, -0.208, -0.211],
        [0, -0.128, -0.142],
        [0, -0.025, -0.064],
        [0, 0.017, -0.035],
      ],
    ],
  ])
    sculptedFin(tail, outline, 'x', 0.007, skin, name);
  animation.tails.push({ group: tail, axis: 'y', strength: 0.18, followBody: true });
}
