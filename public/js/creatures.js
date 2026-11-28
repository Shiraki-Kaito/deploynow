import * as THREE from 'three';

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

/** Build an elliptical body from longitudinal radius samples; +Z is the nose. */
function torso(parent, profile, top, belly, segments = 24) {
  const points = [],
    colors = [],
    indices = [];
  const dorsalColor = new THREE.Color(top),
    ventralColor = new THREE.Color(belly);
  for (let ring = 0; ring < profile.length; ring++) {
    const [z, width, height, y = 0] = profile[ring];
    for (let spoke = 0; spoke <= segments; spoke++) {
      const angle = (spoke / segments) * Math.PI * 2;
      const vertical = Math.sin(angle);
      points.push(Math.cos(angle) * width, vertical * height + y, z);
      const color = dorsalColor
        .clone()
        .lerp(ventralColor, THREE.MathUtils.smoothstep(-vertical, -0.05, 0.65));
      colors.push(color.r, color.g, color.b);
      if (ring < profile.length - 1 && spoke < segments) {
        const a = ring * (segments + 1) + spoke,
          b = a + segments + 1;
        indices.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const result = mesh(parent, geometry, material(0xffffff, true, { vertexColors: true }));
  return result;
}

/** A thin cambered fin. The outline lies in a plane perpendicular to thicknessAxis. */
function fin(parent, outline, surface, thicknessAxis = 'y', thickness = 0.008, tipColor = null) {
  const axis = { x: 0, y: 1, z: 2 }[thicknessAxis];
  const perimeter = new THREE.CatmullRomCurve3(
    outline.map((p) => new THREE.Vector3(...p)),
    true,
    'centripetal',
  )
    .getPoints(24)
    .slice(0, -1);
  const center = perimeter
    .reduce((sum, p) => sum.add(p), new THREE.Vector3())
    .divideScalar(perimeter.length);
  const positions = [],
    indices = [],
    colors = [];
  const baseColor = new THREE.Color(0xffffff),
    darkColor = new THREE.Color(tipColor || 0xffffff);
  const farthest = Math.max(...perimeter.map((p) => p.distanceTo(perimeter[0])));
  for (const side of [1, -1]) {
    const peak = center.clone();
    peak.setComponent(axis, peak.getComponent(axis) + side * thickness);
    positions.push(...peak.toArray());
    colors.push(1, 1, 1);
    for (const p of perimeter) {
      positions.push(...p.toArray());
      const factor = tipColor
        ? THREE.MathUtils.smoothstep(p.distanceTo(perimeter[0]) / farthest, 0.79, 0.94)
        : 0;
      const color = baseColor.clone().lerp(darkColor, factor);
      colors.push(color.r, color.g, color.b);
    }
  }
  const count = perimeter.length;
  for (let i = 0; i < count; i++) {
    const next = (i + 1) % count;
    indices.push(0, i + 1, next + 1, count + 1, count + 2 + next, count + 2 + i);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const finMaterial = surface.clone();
  finMaterial.userData = { ...surface.userData };
  finMaterial.vertexColors = true;
  finMaterial.side = THREE.DoubleSide;
  return mesh(parent, geometry, finMaterial);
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
  [0.4, 0.044, 0.033],
  [0.46, 0.001, 0.002],
];

function shark(root, variant, animation, details) {
  const whale = variant === 'whale_shark',
    hammer = variant === 'hammerhead';
  const greatWhite = variant === 'great_white',
    zebra = variant === 'zebra_shark';
  const top = whale
    ? 0x326477
    : greatWhite
      ? 0x526d7a
      : zebra
        ? 0xb9a779
        : hammer
          ? 0x728e91
          : 0x819b9c;
  const belly = whale ? 0xc1d4ca : zebra ? 0xe4d7b5 : 0xe2e5d8;
  const surface = material(top),
    underside = material(belly);
  const groove = material(whale ? 0x203d48 : 0x31494b, false);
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
    : greatWhite
      ? [
          [-0.43, 0.025, 0.035],
          [-0.34, 0.053, 0.066],
          [-0.2, 0.107, 0.132],
          [-0.04, 0.149, 0.164],
          [0.13, 0.145, 0.15],
          [0.27, 0.116, 0.114],
          [0.37, 0.072, 0.07],
          [0.44, 0.028, 0.028],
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
        : SHARK_PROFILE;
  const body = torso(root, profile, top, belly);
  animation.bodies.push({ mesh: body, original: body.geometry.attributes.position.array.slice() });
  if (hammer) {
    const head = ellipsoid(root, surface, [0, 0.006, 0.355], [0.294, 0.048, 0.072], 28);
    head.rotation.x = -0.08;
    ellipsoid(root, underside, [0, -0.023, 0.355], [0.28, 0.026, 0.063], 24);
    eyes(
      root,
      [
        [-0.285, 0.009, 0.374],
        [0.285, 0.009, 0.374],
      ],
      0.0105,
    );
  } else {
    const eyeX = whale ? 0.142 : greatWhite ? 0.105 : zebra ? 0.096 : 0.076;
    const eyeZ = whale ? 0.34 : greatWhite ? 0.3 : 0.323;
    eyes(
      root,
      [
        [-eyeX, 0.016, eyeZ],
        [eyeX, 0.016, eyeZ],
      ],
      whale ? 0.0085 : 0.011,
    );
  }
  const mouthWidth = whale ? 0.104 : greatWhite ? 0.077 : 0.043;
  const mouthZ = whale ? 0.445 : 0.367;
  const mouthY = greatWhite ? -0.066 : -0.034;
  curvedLine(
    root,
    [
      [-mouthWidth, mouthY, mouthZ],
      [0, mouthY - 0.013, mouthZ + 0.018],
      [mouthWidth, mouthY, mouthZ],
    ],
    groove,
    greatWhite ? 0.005 : whale ? 0.0035 : 0.002,
  );
  if (greatWhite) {
    // 小さな歯先だけを見せる。恐怖演出の大きな開口・誇張した表情は付けない。
    const enamel = material(0xece9d6, false);
    for (let i = -3; i <= 3; i++) {
      const x = i * 0.016,
        z = mouthZ + 0.018 - Math.abs(i) * 0.004;
      details.push(
        fin(
          root,
          [
            [x - 0.004, mouthY - 0.008, z],
            [x + 0.004, mouthY - 0.008, z],
            [x, mouthY - 0.018, z + 0.001],
          ],
          enamel,
          'z',
          0.001,
        ),
      );
    }
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const z = (whale ? 0.24 : 0.21) - i * 0.024;
      const x = side * radiusAt(profile, z).width;
      details.push(
        curvedLine(
          root,
          [
            [x * 0.91, 0.055, z],
            [x, 0.006, z - 0.009],
            [x * 0.9, -0.045, z - 0.004],
          ],
          groove,
          0.0022,
        ),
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
        [side * 0.19, -0.025, -0.21],
        [side * 0.035, 0, -0.105],
      ],
      surface,
      'y',
      0.009,
      variant === 'reef_shark' ? 0x182c32 : null,
    );
    animation.fins.push({ group: pectoral, side, strength: zebra ? 0.025 : whale ? 0.055 : 0.07 });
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
        [0, greatWhite ? 0.14 : 0.077, 0.11],
        [0, hammer ? 0.34 : greatWhite ? 0.35 : 0.29, -0.065],
        [0, 0.1, -0.15],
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
        [0, 0.255, -0.23],
        [0, 0.22, -0.26],
        [0, 0.02, -0.16],
        [0, greatWhite ? -0.205 : -0.145, -0.23],
        [0, -0.12, -0.14],
        [0, -0.015, 0.005],
      ],
      surface,
      'x',
      0.007,
      variant === 'reef_shark' ? 0x243940 : null,
    );
  animation.tails.push({ group: tail, axis: 'y', strength: zebra ? 0.12 : whale ? 0.15 : 0.23 });
  if (whale || zebra) {
    const dotSurface = material(zebra ? 0x564c39 : 0xd7e6cf, false, { roughness: 0.8 });
    // Surface spots are independent small meshes; they follow the body flex in update().
    for (let row = 0; row < 7; row++) {
      const angle = 0.18 + (row / 6) * (Math.PI - 0.36);
      for (let col = 0; col < 16; col++) {
        const z = -0.25 + col * 0.04 + (row % 2) * 0.008;
        const r = radiusAt(profile, z);
        const p = [Math.cos(angle) * (r.width + 0.0015), Math.sin(angle) * (r.height + 0.0015), z];
        const dot = ellipsoid(
          root,
          dotSurface,
          p,
          [zebra ? 0.0045 : 0.005, 0.003, zebra ? 0.0045 : 0.005],
          6,
        );
        dot.userData.restPosition = dot.position.clone();
        animation.spots.push(dot);
        details.push(dot);
      }
    }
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
  for (let i = 1; i < profile.length; i++)
    if (z <= profile[i][0]) {
      const a = profile[i - 1],
        b = profile[i],
        t = (z - a[0]) / (b[0] - a[0]);
      return {
        width: THREE.MathUtils.lerp(a[1], b[1], t),
        height: THREE.MathUtils.lerp(a[2], b[2], t),
      };
    }
  return { width: 0, height: 0 };
}

function humpback(root, animation, details) {
  const surface = material(0x385867),
    pale = material(0xb9c9c6),
    groove = material(0x263f4b, false);
  const body = torso(
    root,
    [
      [-0.47, 0.028, 0.034],
      [-0.34, 0.055, 0.069],
      [-0.2, 0.102, 0.119],
      [-0.03, 0.147, 0.155],
      [0.15, 0.16, 0.15],
      [0.3, 0.13, 0.113],
      [0.42, 0.095, 0.077],
      [0.49, 0.015, 0.02],
      [0.5, 0.001, 0.001],
    ],
    0x385867,
    0xaabbb8,
  );
  animation.bodies.push({
    mesh: body,
    original: body.geometry.attributes.position.array.slice(),
    vertical: true,
  });
  eyes(
    root,
    [
      [-0.133, -0.015, 0.277],
      [0.133, -0.015, 0.277],
    ],
    0.009,
  );
  curvedLine(
    root,
    [
      [-0.12, -0.035, 0.27],
      [-0.08, -0.047, 0.41],
      [0, -0.04, 0.49],
      [0.08, -0.047, 0.41],
      [0.12, -0.035, 0.27],
    ],
    groove,
    0.003,
  );
  for (let i = -3; i <= 3; i++) {
    details.push(
      curvedLine(
        root,
        [
          [i * 0.018, -0.064, 0.43],
          [i * 0.025, -0.132, 0.24],
          [i * 0.027, -0.148, 0.04],
          [i * 0.019, -0.12, -0.16],
        ],
        pale,
        0.0023,
      ),
    );
  }
  for (const side of [-1, 1]) {
    const flipper = new THREE.Group();
    flipper.position.set(side * 0.13, -0.045, 0.12);
    root.add(flipper);
    fin(
      flipper,
      [
        [0, 0, 0.06],
        [side * 0.15, -0.025, -0.05],
        [side * 0.39, -0.06, -0.22],
        [side * 0.37, -0.055, -0.27],
        [side * 0.14, -0.015, -0.15],
        [side * 0.01, 0, -0.05],
      ],
      pale,
      'y',
      0.012,
    );
    animation.fins.push({ group: flipper, side, strength: 0.12 });
    for (let i = 0; i < 4; i++)
      details.push(
        ellipsoid(
          root,
          surface,
          [side * (0.025 + i * 0.019), 0.055 + i * 0.008, 0.42 - i * 0.023],
          [0.007, 0.008, 0.009],
          8,
        ),
      );
  }
  fin(
    root,
    [
      [0, 0.12, -0.09],
      [0, 0.195, -0.18],
      [0, 0.063, -0.3],
    ],
    surface,
    'x',
    0.017,
  );
  const tail = new THREE.Group();
  tail.position.set(0, 0, -0.44);
  root.add(tail);
  fin(
    tail,
    [
      [0, 0, 0.03],
      [-0.25, 0.014, -0.13],
      [-0.27, 0.01, -0.17],
      [-0.12, -0.003, -0.18],
      [0, 0, -0.12],
      [0.12, -0.003, -0.18],
      [0.27, 0.01, -0.17],
      [0.25, 0.014, -0.13],
    ],
    surface,
    'y',
    0.013,
  );
  animation.tails.push({ group: tail, axis: 'x', strength: 0.2 });
  ellipsoid(root, groove, [0, 0.123, 0.246], [0.017, 0.003, 0.023], 10);
}

function jellyfish(root, animation, details) {
  const bellMaterial = material(0x9de1e6, true, {
    transparent: true,
    opacity: 0.43,
    roughness: 0.22,
    metalness: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const innerMaterial = material(0xe6bfde, false, {
    transparent: true,
    opacity: 0.65,
    roughness: 0.45,
    depthWrite: false,
  });
  const tentacleMaterial = material(0xc2e3df, true, {
    transparent: true,
    opacity: 0.65,
    roughness: 0.5,
    depthWrite: false,
  });
  const bellGroup = new THREE.Group();
  bellGroup.position.y = 0.16;
  root.add(bellGroup);
  const bell = mesh(
    bellGroup,
    new THREE.SphereGeometry(0.29, 36, 20, 0, Math.PI * 2, 0, Math.PI * 0.53),
    bellMaterial,
  );
  bell.scale.y = 0.68;
  const rim = mesh(
    bellGroup,
    new THREE.TorusGeometry(0.288, 0.009, 6, 48),
    bellMaterial,
    [0, -0.017, 0],
  );
  rim.rotation.x = Math.PI / 2;
  for (let i = 0; i < 4; i++) {
    const theta = (i * Math.PI) / 2;
    const points = [];
    for (let j = 0; j < 12; j++) {
      const a = (j / 11) * Math.PI * 1.7;
      points.push([
        Math.cos(theta) * 0.072 + Math.cos(a) * 0.043,
        0.06,
        Math.sin(theta) * 0.072 + Math.sin(a) * 0.043,
      ]);
    }
    details.push(curvedLine(bellGroup, points, innerMaterial, 0.006));
  }
  for (let i = 0; i < 24; i++) {
    const theta = (i / 24) * Math.PI * 2;
    const length = 0.18 + (i % 4) * 0.035;
    const x = Math.cos(theta) * 0.272,
      z = Math.sin(theta) * 0.272;
    const points = [
      [x, 0.14, z],
      [x * 1.04, 0.05, z * 1.04],
      [x * 0.96, 0.14 - length, z * 0.96],
    ];
    const tentacle = curvedLine(root, points, tentacleMaterial, 0.0021);
    animation.tentacles.push({
      mesh: tentacle,
      original: tentacle.geometry.attributes.position.array.slice(),
      phase: theta,
      amplitude: 0.02,
    });
  }
  for (let i = 0; i < 4; i++) {
    const theta = (i / 4) * Math.PI * 2;
    const x = Math.cos(theta) * 0.055,
      z = Math.sin(theta) * 0.055;
    const arm = curvedLine(
      root,
      [
        [x, 0.16, z],
        [x + 0.025, 0.03, z - 0.02],
        [x - 0.025, -0.12, z + 0.018],
        [x + 0.025, -0.25, z - 0.02],
        [x, -0.38, z],
      ],
      innerMaterial,
      0.014,
    );
    animation.tentacles.push({
      mesh: arm,
      original: arm.geometry.attributes.position.array.slice(),
      phase: theta,
      amplitude: 0.027,
    });
  }
  animation.bell = bellGroup;
}

function manta(root, animation, details) {
  const surface = material(0x385b69),
    pale = material(0xd0d8cd),
    dark = material(0x213d48, false);
  torso(
    root,
    [
      [-0.22, 0.018, 0.012],
      [-0.1, 0.09, 0.025],
      [0.03, 0.16, 0.05],
      [0.15, 0.15, 0.057],
      [0.25, 0.1, 0.035],
      [0.28, 0.001, 0.001],
    ],
    0x385b69,
    0xd0d8cd,
  );
  for (const side of [-1, 1]) {
    const wing = new THREE.Group();
    wing.position.x = side * 0.085;
    root.add(wing);
    fin(
      wing,
      [
        [0, 0, 0.19],
        [side * 0.18, 0.005, 0.08],
        [side * 0.5, 0.012, -0.07],
        [side * 0.48, 0.005, -0.12],
        [side * 0.23, -0.01, -0.17],
        [0, -0.01, -0.14],
      ],
      surface,
      'y',
      0.014,
    );
    animation.fins.push({ group: wing, side, strength: 0.25 });
    curvedLine(
      root,
      [
        [side * 0.11, 0.015, 0.19],
        [side * 0.14, 0.035, 0.3],
        [side * 0.12, 0.025, 0.34],
      ],
      pale,
      0.017,
    );
    for (let i = 0; i < 4; i++)
      details.push(
        curvedLine(
          root,
          [
            [side * 0.04, -0.045, 0.12 - i * 0.03],
            [side * 0.1, -0.041, 0.11 - i * 0.03],
          ],
          dark,
          0.002,
        ),
      );
  }
  eyes(
    root,
    [
      [-0.143, 0.031, 0.145],
      [0.143, 0.031, 0.145],
    ],
    0.009,
  );
  curvedLine(
    root,
    [
      [-0.075, -0.018, 0.25],
      [0, -0.025, 0.272],
      [0.075, -0.018, 0.25],
    ],
    dark,
    0.003,
  );
  const tail = curvedLine(
    root,
    [
      [0, 0, -0.15],
      [0, -0.007, -0.35],
      [0.018, -0.015, -0.65],
    ],
    surface,
    0.006,
  );
  animation.tentacles.push({
    mesh: tail,
    original: tail.geometry.attributes.position.array.slice(),
    phase: 0,
    amplitude: 0.008,
  });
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
  const animation = { bodies: [], fins: [], tails: [], tentacles: [], spots: [], bell: null };
  const details = [];
  if (info.kind === 'shark') shark(body, id, animation, details);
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
      phase += dt * frequency;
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
      for (const tail of animation.tails)
        tail.group.rotation[tail.axis] = Math.sin(phase * 2 + 1.4) * tail.strength * muscle;
      for (const entry of animation.fins)
        entry.group.rotation.z =
          Math.sin(phase + entry.side * 0.15) * entry.strength * entry.side * muscle;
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
