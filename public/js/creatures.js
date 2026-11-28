import * as THREE from 'three';
import { buildGreatWhite } from './great-white.js';
import { bodyGeometry, finGeometry, sampleSection, addMarineSkin } from './marine-surface.js';

/** Original procedural game models. Proportions are illustrative, not zoological measurements. */
export const EXTRA_SPECIES = [
  {
    id: 'reef_shark',
    ja: 'ツマグロ',
    en: 'Blacktip reef shark',
    typicalCm: 140,
    lengthCm: [90, 180],
    kind: 'shark',
    description: '黒いひれ先が目印。浅い海をゆったり巡るサメ。',
  },
  {
    id: 'hammerhead',
    ja: 'シュモクザメ',
    en: 'Hammerhead shark',
    typicalCm: 240,
    lengthCm: [150, 350],
    kind: 'shark',
    description: '横に広がった頭が特徴。大きなひれで海を進みます。',
  },
  {
    id: 'whale_shark',
    ja: 'ジンベエザメ',
    en: 'Whale shark',
    typicalCm: 600,
    lengthCm: [350, 1000],
    kind: 'shark',
    description: '白い点模様をまとった、ゆったり泳ぐ大きなサメ。',
  },
  {
    id: 'humpback',
    ja: 'ザトウクジラ',
    en: 'Humpback whale',
    typicalCm: 1100,
    lengthCm: [800, 1500],
    kind: 'whale',
    description: '長い胸びれと横に広がる尾びれを持つ海の仲間。',
  },
  {
    id: 'jellyfish',
    ja: 'ミズクラゲ',
    en: 'Moon jellyfish',
    typicalCm: 35,
    lengthCm: [15, 50],
    kind: 'jellyfish',
    description: '透ける傘を静かに動かし、流れに揺られます。',
  },
  {
    id: 'manta',
    ja: 'マンタ',
    en: 'Manta ray',
    typicalCm: 350,
    lengthCm: [200, 500],
    kind: 'ray',
    description: '翼のような胸びれを動かし、水中を滑るように泳ぎます。',
  },
  {
    id: 'great_white',
    ja: 'ホホジロザメ',
    en: 'Great white shark',
    typicalCm: 400,
    lengthCm: [250, 600],
    kind: 'shark',
    description: '太い胴体と円錐形の吻。力強い尾びれで堂々と泳ぎます。',
  },
  {
    id: 'zebra_shark',
    ja: 'トラフザメ',
    en: 'Zebra shark',
    typicalCm: 220,
    lengthCm: [150, 300],
    kind: 'shark',
    description: '砂色の体に細かな斑点。長い尾を揺らして海底近くを巡ります。',
  },
];

const FRAME_LIMIT_SECONDS = 1 / 15;
const VALID_MOTIONS = new Set([
  'swim',
  'power',
  'turn',
  'hover',
  'range',
  'bite',
  'hooked',
  'tired',
  'air',
  'landed',
]);

function material(color, recolorable = true, options = {}) {
  const result = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.58,
    metalness: 0.06,
    ...options,
  });
  result.userData.petTint = recolorable;
  return result;
}

function mesh(parent, geometry, surface, position = [0, 0, 0]) {
  const result = new THREE.Mesh(geometry, surface);
  result.position.set(...position);
  parent.add(result);
  return result;
}

function ellipsoid(parent, surface, position, scale, segments = 16) {
  const result = mesh(parent, new THREE.SphereGeometry(1, segments, 10), surface, position);
  result.scale.set(...scale);
  return result;
}

/** 共通の滑らかな断面と肌を用い、種類ごとの形と色は呼び出し側で指定する。 */
function torso(parent, profile, top, belly, pattern = 'plain') {
  const skin = addMarineSkin(
    material(0xffffff, true, { vertexColors: true, roughness: 0.5 }),
    pattern,
  );
  return mesh(parent, bodyGeometry(profile, top, belly), skin);
}
function fin(parent, outline, surface, axis = 'y', thickness = 0.008, tipColor = null) {
  const geometry = finGeometry(outline, axis, thickness, surface.color, tipColor);
  const skin = addMarineSkin(surface.clone(), surface.userData.skinPattern || 'plain');
  skin.color.set(0xffffff);
  skin.vertexColors = true;
  skin.side = THREE.DoubleSide;
  return mesh(parent, geometry, skin);
}

function curvedLine(parent, points, surface, radius = 0.0025, closed = false) {
  const curve = new THREE.CatmullRomCurve3(
    points.map((p) => new THREE.Vector3(...p)),
    closed,
  );
  return mesh(
    parent,
    new THREE.TubeGeometry(curve, Math.max(12, points.length * 5), radius, 5, closed),
    surface,
  );
}

function eyes(parent, positions, radius = 0.011) {
  const socket = material(0x263b3e, false, { roughness: 0.4 });
  const dark = material(0x050e13, false, { roughness: 0.16, metalness: 0.12 });
  for (const p of positions) {
    ellipsoid(parent, socket, p, [radius * 1.22, radius * 1.1, radius * 1.1]);
    const side = Math.sign(p[0]);
    ellipsoid(
      parent,
      dark,
      [p[0] + side * radius * 0.35, p[1], p[2] + radius * 0.18],
      [radius, radius, radius],
    );
  }
}

const SHARK_PROFILE = [
  [-0.43, 0.022, 0.028],
  [-0.36, 0.033, 0.038],
  [-0.25, 0.063, 0.065],
  [-0.1, 0.093, 0.093],
  [0.05, 0.112, 0.102],
  [0.2, 0.102, 0.087],
  [0.32, 0.079, 0.062],
  [0.4, 0.048, 0.033],
  [0.442, 0.001, 0.002],
];

function shark(root, variant, animation, details) {
  const whale = variant === 'whale_shark',
    hammer = variant === 'hammerhead';
  const zebra = variant === 'zebra_shark';
  const top = whale ? 0x3a5963 : zebra ? 0xaa946d : hammer ? 0x586b6b : 0x637b7b;
  const belly = whale ? 0xc1d4ca : zebra ? 0xe4d7b5 : 0xe2e5d8;
  const surface = material(top),
    underside = material(belly);
  const groove = material(whale ? 0x30464c : 0x596968, false);
  const profile = whale
    ? [
        [-0.43, 0.025, 0.031],
        [-0.34, 0.045, 0.046],
        [-0.2, 0.085, 0.077],
        [-0.03, 0.125, 0.108],
        [0.14, 0.153, 0.112],
        [0.29, 0.151, 0.09],
        [0.4, 0.132, 0.066],
        [0.46, 0.11, 0.046],
        [0.48, 0.001, 0.002],
      ]
    : zebra
      ? [
          [-0.43, 0.024, 0.024],
          [-0.33, 0.045, 0.037],
          [-0.18, 0.078, 0.056],
          [-0.02, 0.111, 0.077],
          [0.14, 0.12, 0.075],
          [0.28, 0.111, 0.062],
          [0.38, 0.082, 0.042],
          [0.43, 0.04, 0.022],
          [0.45, 0.001, 0.002],
        ]
      : hammer
        ? [
            [-0.45, 0.019, 0.025],
            [-0.32, 0.04, 0.047],
            [-0.14, 0.072, 0.079],
            [0.05, 0.092, 0.086],
            [0.2, 0.073, 0.065],
            [0.3, 0.053, 0.037],
            [0.38, 0.035, 0.022],
            [0.4, 0.0005, 0.0005],
          ]
        : SHARK_PROFILE;
  surface.userData.skinPattern = whale ? 'whale' : zebra ? 'zebra' : 'plain';
  const body = torso(root, profile, top, belly, surface.userData.skinPattern);
  animation.bodies.push({ mesh: body, original: body.geometry.attributes.position.array.slice() });
  if (hammer) {
    const head = fin(
      root,
      [
        [-0.29, 0, 0.3],
        [-0.305, 0, 0.385],
        [-0.265, 0, 0.419],
        [-0.15, 0, 0.407],
        [0, 0, 0.42],
        [0.15, 0, 0.407],
        [0.265, 0, 0.419],
        [0.305, 0, 0.385],
        [0.29, 0, 0.3],
        [0.13, 0, 0.321],
        [0, 0, 0.335],
        [-0.13, 0, 0.321],
      ],
      surface,
      'y',
      0.026,
    );
    head.name = 'cephalofoil';
    eyes(
      root,
      [
        [-0.297, 0.003, 0.385],
        [0.297, 0.003, 0.385],
      ],
      0.007,
    );
  } else {
    const eyeZ = whale ? 0.34 : 0.323;
    const eyeX = sampleSection(profile, eyeZ).width * 0.99;
    eyes(
      root,
      [
        [-eyeX, 0.016, eyeZ],
        [eyeX, 0.016, eyeZ],
      ],
      whale ? 0.006 : 0.0075,
    );
  }
  const mouthWidth = whale ? 0.104 : 0.043;
  const mouthZ = whale ? 0.445 : 0.367;
  const mouthY = -0.034;
  curvedLine(
    root,
    [
      [-mouthWidth, mouthY, mouthZ],
      [0, mouthY - 0.013, mouthZ + 0.018],
      [mouthWidth, mouthY, mouthZ],
    ],
    groove,
    whale ? 0.0035 : 0.002,
  );
  for (const side of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const z = (whale ? 0.23 : 0.21) - i * 0.023,
        r = sampleSection(profile, z),
        points = [];
      for (let j = 0; j <= 10; j++) {
        const a = THREE.MathUtils.lerp(0.58, -0.7, j / 10);
        points.push([
          side * (Math.cos(a) * r.width + 0.001),
          r.center + Math.sin(a) * r.height,
          z - 0.006 * Math.sin((j / 10) * Math.PI),
        ]);
      }
      const gill = curvedLine(root, points, groove, whale ? 0.0011 : 0.0008);
      gill.name = 'gill-slit';
    }
    if (!hammer) {
      const r = sampleSection(profile, whale ? 0.438 : 0.414);
      ellipsoid(
        root,
        groove,
        [side * r.width * 0.65, -r.height * 0.65, whale ? 0.438 : 0.414],
        [0.006, 0.0015, 0.003],
        12,
      );
    }
    const pectoral = new THREE.Group();
    pectoral.position.set(side * 0.08, -0.035, 0.13);
    root.add(pectoral);
    fin(
      pectoral,
      [
        [0, 0, 0.035],
        [side * (zebra ? 0.22 : 0.28), zebra ? -0.015 : -0.04, -0.18],
        [side * 0.12, -0.018, -0.145],
        [side * 0.035, 0, -0.105],
      ],
      surface,
      'y',
      0.009,
      variant === 'reef_shark' ? 0x182c32 : null,
    );
    animation.fins.push({ group: pectoral, side, strength: zebra ? 0.018 : whale ? 0.02 : 0.025 });
    fin(
      root,
      [
        [side * 0.045, -0.02, -0.19],
        [side * 0.13, -0.05, -0.29],
        [side * 0.055, -0.034, -0.29],
      ],
      surface,
      'y',
      0.005,
    );
  }
  if (zebra)
    fin(
      root,
      [
        [0, 0.06, -0.02],
        [0, 0.15, -0.13],
        [0, 0.04, -0.23],
      ],
      surface,
      'x',
      0.013,
    );
  else
    fin(
      root,
      [
        [0, 0.077, 0.11],
        [0, hammer ? 0.275 : whale ? 0.235 : 0.225, -0.065],
        [0, 0.105, -0.105],
        [0, 0.066, -0.16],
      ],
      surface,
      'x',
      0.012,
      variant === 'reef_shark' ? 0x182c32 : null,
    );
  fin(
    root,
    [
      [0, 0.039, -0.26],
      [0, 0.105, -0.3],
      [0, 0.028, -0.35],
    ],
    surface,
    'x',
    0.005,
  );
  const tail = new THREE.Group();
  tail.position.z = -0.4;
  root.add(tail);
  if (zebra) {
    const longTail = fin(
      tail,
      [
        [0, 0.022, 0.01],
        [0, 0.075, -0.17],
        [0, 0.062, -0.4],
        [0, 0.009, -0.72],
        [0, -0.014, -0.63],
        [0, -0.04, -0.24],
        [0, -0.024, 0],
      ],
      surface,
      'x',
      0.009,
    );
    animation.bodies.push({
      mesh: longTail,
      original: longTail.geometry.attributes.position.array.slice(),
    });
  } else
    fin(
      tail,
      [
        [0, 0.014, 0],
        [0, 0.11, -0.095],
        [0, 0.245, -0.215],
        [0, 0.255, -0.235],
        [0, 0.185, -0.205],
        [0, 0.07, -0.11],
        [0, 0.012, -0.085],
        [0, -0.055, -0.12],
        [0, -0.145, -0.205],
        [0, -0.13, -0.17],
        [0, -0.055, -0.06],
        [0, -0.015, 0.005],
      ],
      surface,
      'x',
      0.007,
      variant === 'reef_shark' ? 0x243940 : null,
    );
  animation.tails.push({
    group: tail,
    axis: 'y',
    strength: zebra ? 0.1 : whale ? 0.11 : 0.19,
    followBody: true,
  });
  if (zebra)
    for (const side of [-1, 1])
      curvedLine(
        root,
        [
          [side * 0.025, -0.025, 0.419],
          [side * 0.03, -0.047, 0.416],
          [side * 0.027, -0.06, 0.402],
        ],
        surface,
        0.0025,
      );
  if (whale || zebra) {
    for (const side of [-1, 1]) {
      const ridgePoints = [-0.25, -0.02, 0.17].map((z) => {
        const radius = radiusAt(profile, z);
        return [side * radius.width * 0.6, radius.height * 0.8 + 0.001, z];
      });
      curvedLine(root, ridgePoints, surface, 0.003);
    }
  }
}

function radiusAt(profile, z) {
  return sampleSection(profile, z);
}

function humpback(root, animation, details) {
  const surface = material(0x273b47),
    pale = material(0xd7d9cf),
    groove = material(0x445156, false);
  surface.userData.skinPattern = 'cetacean';
  pale.userData.skinPattern = 'cetacean';
  const profile = [
    [-0.51, 0.025, 0.033],
    [-0.39, 0.046, 0.054],
    [-0.24, 0.082, 0.087],
    [-0.07, 0.124, 0.126],
    [0.12, 0.144, 0.13],
    [0.27, 0.132, 0.1],
    [0.38, 0.107, 0.063],
    [0.46, 0.065, 0.032],
    [0.51, 0.001, 0.003],
  ];
  const body = torso(root, profile, 0x253946, 0xaebdb9, 'cetacean');
  animation.bodies.push({
    mesh: body,
    original: body.geometry.attributes.position.array.slice(),
    vertical: true,
  });
  const eyeRadius = sampleSection(profile, 0.29);
  eyes(
    root,
    [
      [-eyeRadius.width, -0.005, 0.29],
      [eyeRadius.width, -0.005, 0.29],
    ],
    0.0065,
  );
  const mouth = [];
  for (let i = 0; i <= 32; i++) {
    const t = -1 + i / 16,
      z = 0.28 + 0.224 * (1 - t * t),
      r = sampleSection(profile, z),
      x = t * r.width * 0.99;
    mouth.push([x, -r.height * Math.sqrt(Math.max(0, 1 - (x / r.width) ** 2)) - 0.001, z]);
  }
  curvedLine(root, mouth, groove, 0.0018);
  // 喉の畝は体表上に配置し、線が空中を横切らないよう断面から位置を決める。
  for (let i = -6; i <= 6; i++) {
    const points = [];
    for (let j = 0; j <= 22; j++) {
      const z = 0.445 - j * 0.025,
        r = sampleSection(profile, z),
        x = (i / 7) * r.width * 0.83;
      points.push([x, -r.height * Math.sqrt(Math.max(0, 1 - (x / r.width) ** 2)) - 0.001, z]);
    }
    const pleat = curvedLine(root, points, groove, 0.0009);
    pleat.name = 'throat-pleat';
  }
  for (const side of [-1, 1]) {
    const flipper = new THREE.Group();
    flipper.position.set(side * 0.119, -0.042, 0.17);
    root.add(flipper);
    fin(
      flipper,
      [
        [0, 0, 0.038],
        [side * 0.09, -0.016, -0.01],
        [side * 0.21, -0.032, -0.09],
        [side * 0.36, -0.048, -0.24],
        [side * 0.4, -0.046, -0.31],
        [side * 0.35, -0.038, -0.3],
        [side * 0.19, -0.017, -0.17],
        [side * 0.028, 0, -0.065],
      ],
      pale,
      'y',
      0.009,
    );
    animation.fins.push({ group: flipper, side, strength: 0.075 });
    for (let i = 0; i < 7; i++) {
      const t = (i + 1) / 9;
      details.push(
        ellipsoid(
          flipper,
          pale,
          [side * (0.04 + t * 0.32), -0.01 - t * 0.04, -0.005 - t * 0.22],
          [0.009 - t * 0.004, 0.005, 0.009],
          12,
        ),
      );
    }
    for (let i = 0; i < 7; i++) {
      const z = 0.32 + i * 0.024,
        r = sampleSection(profile, z),
        x = side * r.width * 0.65;
      details.push(ellipsoid(root, surface, [x, r.height * 0.765, z], [0.006, 0.004, 0.007], 12));
    }
    for (let i = 0; i < 4; i++) {
      const z = 0.36 + i * 0.028,
        r = sampleSection(profile, z);
      details.push(
        ellipsoid(
          root,
          pale,
          [side * r.width * 0.7, -r.height * 0.72, z],
          [0.0045, 0.003, 0.005],
          10,
        ),
      );
    }
  }
  fin(
    root,
    [
      [0, 0.101, -0.17],
      [0, 0.157, -0.24],
      [0, 0.161, -0.27],
      [0, 0.06, -0.34],
    ],
    surface,
    'x',
    0.012,
  );
  const tail = new THREE.Group();
  tail.position.z = -0.48;
  root.add(tail);
  fin(
    tail,
    [
      [0, 0, 0.025],
      [-0.12, 0.006, -0.05],
      [-0.3, 0.008, -0.16],
      [-0.31, 0.008, -0.19],
      [-0.23, 0.002, -0.197],
      [-0.16, -0.002, -0.185],
      [-0.09, -0.002, -0.18],
      [0, 0, -0.12],
      [0.09, -0.002, -0.18],
      [0.16, -0.002, -0.185],
      [0.23, 0.002, -0.197],
      [0.31, 0.008, -0.19],
      [0.3, 0.008, -0.16],
      [0.12, 0.006, -0.05],
    ],
    surface,
    'y',
    0.012,
  );
  animation.tails.push({ group: tail, axis: 'x', strength: 0.18, followBody: true });
  const blow = sampleSection(profile, 0.25);
  for (const side of [-1, 1])
    curvedLine(
      root,
      [
        [side * 0.003, blow.height + 0.001, 0.266],
        [side * 0.009, blow.height + 0.002, 0.252],
        [side * 0.007, blow.height + 0.001, 0.243],
      ],
      groove,
      0.0023,
    );
}

function ribbonArm(parent, surface, theta) {
  const positions = [],
    indices = [],
    rows = 40;
  for (let row = 0; row <= rows; row++) {
    const t = row / rows,
      y = 0.135 - t * 0.32,
      width = 0.022 * (1 - t * 0.65);
    for (let col = 0; col <= 6; col++) {
      const lateral = (col / 6 - 0.5) * 2;
      const radial = 0.035 + Math.sin(t * 8 + theta) * 0.009;
      const curl = Math.sin(t * 38 + lateral * 2) * 0.008 * Math.abs(lateral);
      positions.push(
        Math.cos(theta) * radial - Math.sin(theta) * (lateral * width),
        y + curl,
        Math.sin(theta) * radial + Math.cos(theta) * lateral * width,
      );
      if (row < rows && col < 6) {
        const a = row * 7 + col,
          b = a + 7;
        indices.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const arm = mesh(parent, geometry, surface);
  arm.name = 'oral-arm';
  return arm;
}
function jellyfish(root, animation, details) {
  const bellMaterial = material(0xb6d9df, true, {
    transparent: true,
    opacity: 0.28,
    roughness: 0.19,
    metalness: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const tissue = material(0xd8bbd2, false, {
    transparent: true,
    opacity: 0.56,
    roughness: 0.42,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const filaments = material(0xcce1dc, true, {
    transparent: true,
    opacity: 0.45,
    roughness: 0.45,
    depthWrite: false,
  });
  const bellGroup = new THREE.Group();
  bellGroup.position.y = 0.13;
  root.add(bellGroup);
  // 浅い皿状の傘と波打つ縁。半球と太いリングの組合せをやめる。
  const positions = [],
    indices = [],
    rings = 26,
    sides = 72;
  for (let r = 0; r <= rings; r++) {
    const t = r / rings,
      radius = 0.29 * t;
    for (let j = 0; j <= sides; j++) {
      const a = (j / sides) * Math.PI * 2;
      const y =
        0.112 * Math.sqrt(Math.max(0, 1 - t * t)) -
        0.009 * Math.pow(t, 8) +
        Math.sin(a * 16) * 0.0025 * Math.pow(t, 9);
      positions.push(radius * Math.cos(a), y, radius * Math.sin(a));
      if (r < rings && j < sides) {
        const p = r * (sides + 1) + j,
          q = p + sides + 1;
        indices.push(p, q, p + 1, p + 1, q, q + 1);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const bell = mesh(bellGroup, geometry, bellMaterial);
  bell.name = 'jelly-bell';
  const rimPoints = Array.from({ length: 97 }, (_, i) => {
    const a = (i / 96) * Math.PI * 2;
    return [0.289 * Math.cos(a), -0.008 + Math.sin(a * 16) * 0.0025, 0.289 * Math.sin(a)];
  });
  curvedLine(bellGroup, rimPoints, filaments, 0.002, true);
  for (let i = 0; i < 4; i++) {
    const theta = (i * Math.PI) / 2,
      points = [];
    for (let j = 0; j <= 24; j++) {
      const a = (j / 24) * Math.PI * 1.65;
      const u = 0.06 + Math.cos(a) * 0.038,
        v = Math.sin(a) * 0.034;
      points.push([
        Math.cos(theta) * u - Math.sin(theta) * v,
        0.073,
        Math.sin(theta) * u + Math.cos(theta) * v,
      ]);
    }
    const organ = curvedLine(bellGroup, points, tissue, 0.004);
    organ.name = 'gonad';
    const arm = ribbonArm(bellGroup, tissue, theta);
    arm.position.y = -0.13;
    animation.tentacles.push({
      mesh: arm,
      original: arm.geometry.attributes.position.array.slice(),
      phase: theta,
      amplitude: 0.025,
    });
  }
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2,
      length = 0.035 + (i % 5) * 0.009;
    const points = Array.from({ length: 5 }, (_, j) => {
      const t = j / 4,
        r = 0.288 + Math.sin(t * 2) * 0.006;
      return [Math.cos(a) * r, -0.009 - length * t, Math.sin(a) * r];
    });
    const thread = curvedLine(bellGroup, points, filaments, 0.00075);
    animation.tentacles.push({
      mesh: thread,
      original: thread.geometry.attributes.position.array.slice(),
      phase: a,
      amplitude: 0.009,
    });
    if (i % 2) details.push(thread);
  }
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2,
      points = [];
    for (let j = 0; j <= 12; j++) {
      const t = 0.3 + (j / 12) * 0.68;
      points.push([
        0.29 * t * Math.cos(a),
        0.112 * Math.sqrt(1 - t * t) - 0.001,
        0.29 * t * Math.sin(a),
      ]);
    }
    details.push(curvedLine(bellGroup, points, filaments, 0.00065));
  }
  animation.bell = bellGroup;
}

function manta(root, animation, details) {
  const surface = material(0x243943),
    pale = material(0xd7ded5),
    dark = material(0x121f27, false);
  const profile = [
    [-0.255, 0.01, 0.009],
    [-0.15, 0.07, 0.024],
    [-0.02, 0.148, 0.044],
    [0.12, 0.165, 0.055],
    [0.23, 0.118, 0.039],
    [0.274, 0.088, 0.024],
    [0.282, 0.001, 0.001],
  ];
  const body = torso(root, profile, 0x263943, 0xd9ded3);
  // 肩の白斑を体表の頂点色に含め、動きから剥がれないようにする。
  const pos = body.geometry.attributes.position,
    color = body.geometry.attributes.color;
  for (let i = 0; i < pos.count; i++) {
    const z = pos.getZ(i),
      x = Math.abs(pos.getX(i));
    const shoulder =
      THREE.MathUtils.smoothstep(z, 0.025, 0.085) *
      (1 - THREE.MathUtils.smoothstep(z, 0.13, 0.205));
    const strength =
      shoulder *
      THREE.MathUtils.smoothstep(pos.getY(i), 0.005, 0.035) *
      THREE.MathUtils.smoothstep(x, 0.065 + (z - 0.12) ** 2 * 2, 0.145) *
      0.55;
    const c = new THREE.Color()
      .fromBufferAttribute(color, i)
      .lerp(new THREE.Color('#c0c9bf'), strength);
    color.setXYZ(i, c.r, c.g, c.b);
  }
  for (const side of [-1, 1]) {
    const wing = fin(
      root,
      [
        [side * 0.105, 0.012, 0.2],
        [side * 0.28, 0.014, 0.12],
        [side * 0.59, 0.004, -0.025],
        [side * 0.7, 0, -0.12],
        [side * 0.57, -0.005, -0.12],
        [side * 0.34, -0.008, -0.18],
        [side * 0.12, -0.005, -0.19],
        [side * 0.07, 0, -0.05],
      ],
      surface,
      'y',
      0.017,
    );
    wing.name = 'manta-wing';
    animation.wings.push({
      mesh: wing,
      original: wing.geometry.attributes.position.array.slice(),
      side,
    });
    fin(
      root,
      [
        [side * 0.105, 0.014, 0.2],
        [side * 0.152, 0.023, 0.25],
        [side * 0.17, 0.042, 0.34],
        [side * 0.143, 0.04, 0.355],
        [side * 0.12, 0.012, 0.285],
        [side * 0.093, 0, 0.24],
      ],
      pale,
      'x',
      0.006,
    );
    for (let i = 0; i < 5; i++) {
      const z = 0.12 - i * 0.031,
        r = sampleSection(profile, z),
        points = [];
      for (let j = 0; j <= 8; j++) {
        const x = side * (0.028 + j * 0.009);
        points.push([
          x,
          -r.height * Math.sqrt(Math.max(0, 1 - (x / r.width) ** 2)) - 0.001,
          z - 0.006 * Math.sin((j / 8) * Math.PI),
        ]);
      }
      const gill = curvedLine(root, points, dark, 0.0013);
      gill.name = 'gill-slit';
    }
    // 腹側の個体模様。裏面の白地に埋め込み、極小の球による突起は作らない。
    details.push(
      curvedLine(
        root,
        [
          [side * 0.07, -0.041, -0.06],
          [side * 0.082, -0.037, -0.08],
        ],
        dark,
        0.003,
      ),
    );
  }
  eyes(
    root,
    [
      [-0.157, 0.019, 0.14],
      [0.157, 0.019, 0.14],
    ],
    0.0065,
  );
  const mouth = ellipsoid(root, dark, [0, -0.003, 0.268], [0.073, 0.012, 0.004], 24);
  mouth.name = 'manta-mouth';
  const tail = curvedLine(
    root,
    [
      [0, 0, -0.23],
      [0, -0.004, -0.43],
      [0.008, -0.012, -0.73],
    ],
    surface,
    0.0034,
  );
  animation.tentacles.push({
    mesh: tail,
    original: tail.geometry.attributes.position.array.slice(),
    phase: 0,
    amplitude: 0.009,
  });
  fin(
    root,
    [
      [0, 0.02, -0.19],
      [0, 0.063, -0.23],
      [0, 0.008, -0.28],
    ],
    surface,
    'x',
    0.003,
  );
}

/**
 * Create one owned creature. Call dispose() to release its geometry/materials.
 * Shape is measured and scaled to `length`; whales/sharks use nose-to-tail length,
 * jellyfish use bell-to-arm height, and manta uses wing span.
 */
export function createCreature(id) {
  const info = EXTRA_SPECIES.find((item) => item.id === id);
  if (!info) throw new RangeError(`Unknown procedural creature: ${id}`);
  const object = new THREE.Group(),
    body = new THREE.Group();
  object.add(body);
  const animation = {
    bodies: [],
    fins: [],
    tails: [],
    tentacles: [],
    spots: [],
    wings: [],
    bell: null,
  };
  const details = [];
  if (id === 'great_white') buildGreatWhite(body, animation, details);
  else if (info.kind === 'shark') shark(body, id, animation, details);
  else if (id === 'humpback') humpback(body, animation, details);
  else if (id === 'jellyfish') jellyfish(body, animation, details);
  else manta(body, animation, details);
  object.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(body),
    size = bounds.getSize(new THREE.Vector3());
  const span = info.kind === 'jellyfish' ? size.y : info.kind === 'ray' ? size.x : size.z;
  const length = info.typicalCm / 100;
  object.scale.setScalar(length / span);
  object.userData.creatureId = id;
  object.userData.modelOrigin = 'original-procedural';
  let phase = 0,
    elapsed = 0,
    motion = 'swim',
    disposed = false;
  const bend = (z) => Math.max(0, (-z - 0.06) / 0.5);
  const actor = {
    object,
    body,
    length,
    info,
    setMotion(next) {
      motion = VALID_MOTIONS.has(next) ? next : 'swim';
    },
    setDetail(detail) {
      details.forEach((item, i) => {
        item.visible = detail !== 'low' || i % 2 === 0;
      });
    },
    update(seconds) {
      if (disposed || !Number.isFinite(seconds) || seconds <= 0) return;
      const dt = Math.min(seconds, FRAME_LIMIT_SECONDS);
      elapsed += dt;
      const frequency =
        motion === 'power'
          ? 3.5
          : motion === 'hover'
            ? 0.6
            : motion === 'air' || motion === 'landed'
              ? 4
              : 1.5;
      const speciesCadence = {
        whale_shark: 0.72,
        humpback: 0.65,
        jellyfish: 0.65,
        manta: 0.66,
        zebra_shark: 0.8,
      };
      phase += dt * frequency * (speciesCadence[id] || 1);
      const tired = motion === 'tired';
      body.rotation.z = THREE.MathUtils.damp(body.rotation.z, tired ? -1.25 : 0, 3, dt);
      body.rotation.y =
        motion === 'turn'
          ? Math.sin(elapsed * 0.65) * 0.2
          : motion === 'hooked'
            ? Math.sin(phase * 8) * 0.15
            : 0;
      body.rotation.x =
        motion === 'air'
          ? Math.sin(phase) * 0.35
          : motion === 'range'
            ? Math.sin(elapsed * 0.7) * 0.07
            : 0;
      body.position.y =
        motion === 'landed' ? Math.abs(Math.sin(phase * 2)) * 0.025 : Math.sin(phase * 0.7) * 0.006;
      // 接触・探索の反応は本体内の小さな移動に留め、旅の座標は呼び出し側が管理する。
      body.position.z =
        motion === 'bite'
          ? Math.max(0, Math.sin(phase * 2)) ** 4 * 0.065
          : motion === 'range'
            ? Math.sin(elapsed * 0.7) * 0.04
            : 0;
      const muscle = tired ? 0.35 : motion === 'power' ? 1.3 : 1;
      for (const entry of animation.bodies) {
        const attribute = entry.mesh.geometry.attributes.position;
        for (let i = 0; i < attribute.count; i++) {
          const x = entry.original[i * 3],
            y = entry.original[i * 3 + 1],
            z = entry.original[i * 3 + 2];
          const offset = Math.sin(phase * 2 - z * 4) * bend(z) ** 2 * 0.025 * muscle;
          attribute.setXYZ(
            i,
            x + (entry.vertical ? 0 : offset),
            y + (entry.vertical ? offset : 0),
            z,
          );
        }
        attribute.needsUpdate = true;
      }
      for (const tail of animation.tails) {
        tail.group.rotation[tail.axis] = Math.sin(phase * 2 + 1.4) * tail.strength * muscle;
        if (tail.followBody) {
          const z = tail.group.position.z;
          const offset = Math.sin(phase * 2 - z * 4) * bend(z) ** 2 * 0.025 * muscle;
          if (tail.axis === 'x') tail.group.position.y = offset;
          else tail.group.position.x = offset;
        }
      }
      for (const entry of animation.fins)
        entry.group.rotation.z =
          Math.sin(phase + entry.side * 0.15) * entry.strength * entry.side * muscle;
      for (const wing of animation.wings) {
        const position = wing.mesh.geometry.attributes.position;
        for (let i = 0; i < position.count; i++) {
          const x = wing.original[i * 3],
            y = wing.original[i * 3 + 1],
            z = wing.original[i * 3 + 2];
          const span = Math.max(0, (Math.abs(x) - 0.11) / 0.59);
          position.setXYZ(
            i,
            x,
            y + Math.sin(phase * 1.6 - span * 1.1) * span * span * 0.11 * muscle,
            z,
          );
        }
        position.needsUpdate = true;
        wing.mesh.geometry.computeVertexNormals();
      }
      for (const spot of animation.spots) {
        spot.position.copy(spot.userData.restPosition);
        spot.position.x +=
          Math.sin(phase * 2 - spot.position.z * 4) * bend(spot.position.z) ** 2 * 0.025 * muscle;
      }
      for (const entry of animation.tentacles) {
        const position = entry.mesh.geometry.attributes.position;
        for (let i = 0; i < position.count; i++) {
          const x = entry.original[i * 3],
            y = entry.original[i * 3 + 1],
            z = entry.original[i * 3 + 2];
          const weight = id === 'manta' ? Math.max(0, -z) : Math.max(0, 0.14 - y);
          position.setXYZ(
            i,
            x + Math.sin(phase * 1.5 + y * 8 + entry.phase) * entry.amplitude * weight,
            y,
            z + Math.cos(phase + y * 7 + entry.phase) * entry.amplitude * weight,
          );
        }
        position.needsUpdate = true;
      }
      if (animation.bell) {
        const pulse = Math.sin(phase * 1.7);
        animation.bell.scale.set(1 + pulse * 0.055, 1 - pulse * 0.1, 1 + pulse * 0.055);
        body.position.y = Math.sin(phase * 1.7) * 0.015;
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      object.removeFromParent();
      const geometries = new Set(),
        materials = new Set();
      object.traverse((item) => {
        if (item.isMesh) {
          geometries.add(item.geometry);
          for (const surface of Array.isArray(item.material) ? item.material : [item.material])
            materials.add(surface);
        }
      });
      for (const geometry of geometries) geometry.dispose();
      for (const surface of materials) surface.dispose();
      object.clear();
    },
  };
  // Hold a reference to the tintable body's unmodified colors for appearance adapters.
  object.traverse((item) => {
    if (item.isMesh) {
      const materials = Array.isArray(item.material) ? item.material : [item.material];
      for (const surface of materials) surface.userData.originalColor = surface.color?.getHex();
    }
  });
  return actor;
}
