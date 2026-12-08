import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const TAU = Math.PI * 2;
const up = new THREE.Vector3(0, 1, 0);

/** 部品の頂点色と形を焼き込み、ひとつの材質・ひとつの描画へまとめる。 */
function assembler() {
  const parts = [];
  return {
    add(geometry, position = [0, 0, 0], scale = [1, 1, 1], rotation = [0, 0, 0], tint = [1, 1, 1]) {
      const source = geometry.index ? geometry.toNonIndexed() : geometry.clone();
      geometry.dispose();
      const matrix = new THREE.Matrix4().compose(
        new THREE.Vector3(...position),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)),
        new THREE.Vector3(...scale),
      );
      source.applyMatrix4(matrix);
      source.deleteAttribute('uv');
      const colors = [];
      const points = source.attributes.position;
      for (let i = 0; i < points.count; i++) {
        const grain =
          0.88 +
          0.09 * Math.sin(points.getX(i) * 17 + points.getZ(i) * 23) +
          0.03 * Math.sin(points.getY(i) * 31);
        colors.push(tint[0] * grain, tint[1] * grain, tint[2] * grain);
      }
      source.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      parts.push(source);
    },
    finish() {
      const geometry = mergeGeometries(parts, false);
      for (const part of parts) part.dispose();
      if (!geometry) throw new Error('海中オブジェクトの形状を結合できませんでした。');
      geometry.computeBoundingBox();
      // 接地を各モデルの下端へそろえる。配置側で形ごとの浮き沈み補正を持たない。
      geometry.translate(0, -geometry.boundingBox.min.y, 0);
      geometry.computeBoundingBox();
      geometry.computeBoundingSphere();
      return geometry;
    },
  };
}
function tube(points, radius, segments = 12, sides = 7) {
  return new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))),
    segments,
    radius,
    sides,
    false,
  );
}
// 両端を閉じ、先端へ細くなる柔らかい触手・枝。円柱の切断面を残さない。
function taperedTube(points, radius, segments = 16, sides = 8, endRadius = 0.08) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const geometry = new THREE.TubeGeometry(curve, segments, radius, sides, false);
  const positions = geometry.attributes.position;
  for (let ring = 0; ring <= segments; ring++) {
    const t = ring / segments,
      center = curve.getPointAt(t);
    const taper = ring === 0 || ring === segments ? 0 : 1 - t * (1 - endRadius);
    for (let side = 0; side <= sides; side++) {
      const index = ring * (sides + 1) + side;
      const point = new THREE.Vector3()
        .fromBufferAttribute(positions, index)
        .sub(center)
        .multiplyScalar(taper)
        .add(center);
      positions.setXYZ(index, point.x, point.y, point.z);
    }
  }
  geometry.computeVertexNormals();
  return geometry;
}
function cylinderBetween(from, to, radius, tipRadius = radius, sides = 8) {
  const a = new THREE.Vector3(...from),
    b = new THREE.Vector3(...to),
    delta = b.clone().sub(a);
  const geometry = new THREE.CylinderGeometry(tipRadius, radius, delta.length(), sides);
  geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, delta.normalize()));
  geometry.translate(...a.add(b).multiplyScalar(0.5).toArray());
  return geometry;
}
function distortedSphere(radius, width, height, deform) {
  const geometry = new THREE.SphereGeometry(radius, width, height);
  const p = geometry.attributes.position;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, ...deform(p.getX(i), p.getY(i), p.getZ(i)));
  geometry.computeVertexNormals();
  return geometry;
}
function ribbon(height, width, bend, phase = 0) {
  const geometry = new THREE.PlaneGeometry(width, height, 8, 18);
  const p = geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = THREE.MathUtils.clamp((p.getY(i) + height / 2) / height, 0, 1),
      u = p.getX(i) / width;
    const edge = Math.pow(Math.max(0, Math.sin(Math.PI * t)), 0.65);
    p.setXYZ(
      i,
      u * width * edge + Math.sin(t * 2.4 + phase) * bend * t,
      t * height,
      Math.sin(t * 10 + u * 5 + phase) * width * 0.15 * edge + bend * t * t,
    );
  }
  geometry.computeVertexNormals();
  return geometry;
}

function brainCoral(a) {
  a.add(
    distortedSphere(0.65, 64, 36, (x, y, z) => {
      const maze = Math.sin(x * 28 + Math.sin(z * 14) * 2 + y * 12);
      const ridge = 1 + 0.035 * maze;
      return [x * ridge, Math.max(-0.34, y * 0.72 * ridge), z * ridge];
    }),
    [0, 0.34, 0],
  );
}
function mushroomCoral(a) {
  const section = [
    [0, 0.1],
    [0.12, 0.16],
    [0.35, 0.13],
    [0.6, 0.07],
    [0.65, 0.04],
    [0.57, 0.015],
    [0, 0],
  ];
  const geometry = new THREE.LatheGeometry(
    section.map((p) => new THREE.Vector2(...p)),
    96,
  );
  const p = geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i),
      angle = Math.atan2(z, x),
      radius = Math.hypot(x, z);
    p.setY(i, p.getY(i) + Math.pow(Math.sin(angle * 36), 2) * 0.025 * Math.min(radius * 5, 1));
  }
  geometry.computeVertexNormals();
  a.add(geometry);
}
function lettuceCoral(a) {
  for (let i = 0; i < 9; i++) {
    const theta = i * 2.4;
    a.add(
      ribbon(0.65 + (i % 3) * 0.16, 0.65, 0.23, i),
      [Math.cos(theta) * 0.24, 0, Math.sin(theta) * 0.24],
      [1, 1, 1],
      [0, theta, (i % 2 ? 1 : -1) * 0.3],
    );
  }
}
function organPipeCoral(a) {
  for (let i = 0; i < 22; i++) {
    const angle = i * 2.4,
      r = 0.12 + 0.075 * Math.sqrt(i),
      h = 0.3 + ((i * 7) % 9) * 0.055;
    const section = [
      [0.045, 0],
      [0.05, h * 0.8],
      [0.055, h],
      [0.035, h],
      [0.03, h * 0.7],
    ];
    const x = Math.cos(angle) * r,
      z = Math.sin(angle) * r;
    a.add(
      new THREE.LatheGeometry(
        section.map((p) => new THREE.Vector2(...p)),
        16,
      ),
      [x, 0, z],
    );
    for (let j = 0; j < 8; j++) {
      const theta = (j * TAU) / 8;
      a.add(
        cylinderBetween(
          [x, h, z],
          [x + Math.cos(theta) * 0.075, h + 0.045, z + Math.sin(theta) * 0.075],
          0.009,
          0.003,
          5,
        ),
        undefined,
        undefined,
        undefined,
        [1.4, 1.8, 1.6],
      );
    }
  }
}
function anemone(a) {
  a.add(
    new THREE.SphereGeometry(0.29, 32, 16),
    [0, 0.08, 0],
    [1, 0.3, 1],
    undefined,
    [0.85, 0.91, 0.76],
  );
  a.add(
    new THREE.SphereGeometry(0.27, 32, 12),
    [0, 0.14, 0],
    [1, 0.17, 1],
    undefined,
    [1.08, 0.95, 0.84],
  );
  a.add(
    new THREE.SphereGeometry(0.038, 12, 8),
    [0, 0.181, 0],
    [1, 0.15, 1],
    undefined,
    [0.55, 0.53, 0.43],
  );
  for (let i = 0; i < 56; i++) {
    const theta = i * 2.4,
      radius = 0.07 + (i % 4) * 0.06,
      height = 0.18 + ((i * 7) % 11) * 0.019;
    const c = Math.cos(theta),
      s = Math.sin(theta),
      curl = Math.sin(i * 1.7) * 0.1;
    a.add(
      taperedTube(
        [
          [c * radius, 0.14, s * radius],
          [c * (radius + 0.08), 0.14 + height * 0.7, s * (radius + 0.08)],
          [c * (radius + 0.15) - s * curl, 0.14 + height, s * (radius + 0.15) + c * curl],
          [c * (radius + 0.2) - s * curl, 0.11 + height, s * (radius + 0.2) + c * curl],
        ],
        0.025,
        12,
        7,
        0.22,
      ),
      undefined,
      undefined,
      undefined,
      [1.1, 1.14, 1.04],
    );
  }
}
function featherStar(a) {
  for (let i = 0; i < 10; i++) {
    const theta = (i * TAU) / 10,
      c = Math.cos(theta),
      s = Math.sin(theta);
    a.add(
      tube(
        [
          [0, 0.1, 0],
          [c * 0.4, 0.4, s * 0.4],
          [c * 0.7, 0.28, s * 0.7],
          [c * 0.78, 0.2, s * 0.78],
        ],
        0.016,
        16,
        5,
      ),
    );
    for (let j = 1; j < 14; j++) {
      const t = j / 14,
        r = t * 0.75,
        y = 0.1 + Math.sin(t * Math.PI) * 0.28;
      for (const side of [-1, 1])
        a.add(
          tube(
            [
              [c * r, y, s * r],
              [c * (r + 0.025) - s * side * 0.08, y + 0.02, s * (r + 0.025) + c * side * 0.08],
              [
                c * (r + 0.06) - s * side * 0.15 * (1 - t * 0.4),
                y + 0.04,
                s * (r + 0.06) + c * side * 0.15 * (1 - t * 0.4),
              ],
            ],
            0.006,
            4,
            4,
          ),
        );
    }
  }
}
function starfish(a) {
  const vertices = [],
    indices = [],
    segments = 100,
    rings = 12;
  for (let ring = 0; ring <= rings; ring++)
    for (let i = 0; i <= segments; i++) {
      const angle = (i * TAU) / segments,
        t = ring / rings;
      const radius = (0.24 + 0.48 * Math.pow(0.5 + 0.5 * Math.cos(angle * 5), 2)) * t;
      vertices.push(
        Math.cos(angle) * radius,
        0.035 + 0.13 * Math.pow(1 - t, 0.65),
        Math.sin(angle) * radius,
      );
      if (ring < rings && i < segments) {
        const n = ring * (segments + 1) + i;
        indices.push(n, n + segments + 1, n + 1, n + 1, n + segments + 1, n + segments + 2);
      }
    }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  a.add(geometry);
  for (let i = 0; i < 5; i++)
    for (let j = 1; j < 7; j++) {
      const angle = (i * TAU) / 5,
        radius = j * 0.085;
      a.add(
        new THREE.SphereGeometry(0.012, 6, 4),
        [
          Math.cos(angle) * radius,
          0.05 + 0.13 * Math.pow(1 - radius / 0.72, 0.65),
          Math.sin(angle) * radius,
        ],
        [1, 0.6, 1],
        undefined,
        [1.25, 1.13, 0.95],
      );
    }
}
function urchin(a) {
  a.add(new THREE.SphereGeometry(0.3, 28, 16), [0, 0.23, 0], [1, 0.75, 1]);
  for (let i = 0; i < 150; i++) {
    const y = 0.1 + (0.9 * i) / 150,
      theta = i * 2.39996,
      r = Math.sqrt(1 - y * y);
    const direction = new THREE.Vector3(Math.cos(theta) * r, y, Math.sin(theta) * r);
    const from = direction.clone().multiplyScalar(0.28);
    from.y = from.y * 0.75 + 0.23;
    const to = from.clone().addScaledVector(direction, 0.16 + (i % 7) * 0.025);
    a.add(cylinderBetween(from.toArray(), to.toArray(), 0.009, 0.001, 5));
  }
}
function sandDollar(a) {
  a.add(new THREE.SphereGeometry(0.43, 48, 16), [0, 0.035, 0], [1, 0.08, 0.92]);
  for (let i = 0; i < 5; i++) {
    const angle = (i * TAU) / 5,
      c = Math.cos(angle),
      s = Math.sin(angle);
    for (const side of [-1, 1])
      a.add(
        tube(
          [
            [c * 0.06, 0.071, s * 0.06],
            [c * 0.18 - s * side * 0.035, 0.065, s * 0.18 + c * side * 0.035],
            [c * 0.28, 0.057, s * 0.28],
          ],
          0.006,
          12,
          4,
        ),
        undefined,
        undefined,
        undefined,
        [0.68, 0.7, 0.66],
      );
  }
}
function giantClam(a) {
  for (const side of [-1, 1]) {
    const geometry = distortedSphere(0.6, 48, 24, (x, y, z) => {
      const folds = 1 + 0.08 * Math.cos(Math.atan2(z, y) * 14);
      return [x * 0.3, Math.max(-0.25, y * 0.65 * folds), z * 1.15 * folds];
    });
    a.add(geometry, [side * 0.19, 0.25, 0], [1, 1, 1], [0, 0, -side * 0.4]);
  }
  a.add(
    new THREE.SphereGeometry(0.52, 40, 20),
    [0, 0.4, 0],
    [0.38, 0.16, 1.05],
    undefined,
    [0.32, 0.83, 1.25],
  );
  for (let i = 0; i < 7; i++)
    a.add(
      new THREE.SphereGeometry(0.045, 12, 8),
      [0, 0.47, -0.4 + i * 0.13],
      [1, 0.3, 0.7],
      undefined,
      [0.45, 1, 1.3],
    );
}
function musselBed(a) {
  for (let i = 0; i < 32; i++) {
    const angle = i * 2.4,
      r = 0.12 * Math.sqrt(i);
    a.add(
      distortedSphere(0.17, 16, 10, (x, y, z) => [x * (0.6 + z * 1.4), y * 0.38, z * 1.35]),
      [Math.cos(angle) * r, 0.07 + (i % 3) * 0.015, Math.sin(angle) * r],
      [1, 1, 1],
      [0.1, angle, 0.15],
      [0.65, 0.78, 0.96],
    );
  }
}
function barnacles(a) {
  a.add(
    new THREE.SphereGeometry(0.6, 24, 12),
    [0, 0.05, 0],
    [1, 0.16, 0.7],
    undefined,
    [0.55, 0.61, 0.55],
  );
  for (let i = 0; i < 28; i++) {
    const angle = i * 2.4,
      r = 0.08 * Math.sqrt(i),
      h = 0.08 + (i % 4) * 0.02;
    const x = Math.cos(angle) * r,
      z = Math.sin(angle) * r;
    const geometry = new THREE.LatheGeometry(
      [
        [0.07, 0],
        [0.055, h * 0.7],
        [0.032, h],
        [0.018, h],
        [0.018, h * 0.5],
      ].map((p) => new THREE.Vector2(...p)),
      12,
    );
    a.add(geometry, [x, 0.09, z]);
    a.add(
      new THREE.CircleGeometry(0.019, 10),
      [x, 0.09 + h * 0.5, z],
      [1, 1, 1],
      [-Math.PI / 2, 0, 0],
      [0.3, 0.33, 0.3],
    );
  }
}
function seaCucumber(a) {
  a.add(
    taperedTube(
      [
        [-0.68, 0.11, 0],
        [-0.35, 0.15, 0.03],
        [0.15, 0.14, -0.06],
        [0.6, 0.1, 0],
      ],
      0.16,
      32,
      16,
      0.7,
    ),
  );
  for (let i = 0; i < 45; i++) {
    const x = -0.52 + (i % 15) * 0.073,
      theta = Math.floor(i / 15) * 0.8 - 0.8;
    const y = 0.15 + Math.cos(theta) * 0.12,
      z = Math.sin(theta) * 0.12;
    a.add(cylinderBetween([x, y, z], [x + 0.012, y + 0.045, z * 1.12], 0.018, 0.003, 5));
  }
}
function redAlgae(a) {
  for (let i = 0; i < 15; i++) {
    const angle = i * 2.4,
      h = 0.35 + (i % 5) * 0.11;
    a.add(
      ribbon(h, 0.12, 0.18, i),
      [Math.cos(angle) * 0.12, 0, Math.sin(angle) * 0.12],
      [1, 1, 1],
      [0, angle, Math.sin(i) * 0.3],
    );
    for (const side of [-1, 1])
      a.add(
        ribbon(h * 0.6, 0.08, 0.1, i),
        [Math.cos(angle) * 0.16, h * 0.25, Math.sin(angle) * 0.16],
        [1, 1, 1],
        [0, angle, side * 0.65],
      );
  }
}
function halimeda(a) {
  for (let i = 0; i < 7; i++) {
    const angle = i * 2.4;
    for (let j = 0; j < 5; j++) {
      const x = Math.cos(angle) * (j * 0.055),
        z = Math.sin(angle) * (j * 0.055),
        y = j * 0.115 + 0.07;
      a.add(
        new THREE.SphereGeometry(0.095, 16, 10),
        [x, y, z],
        [1, 0.85, 0.16],
        [0.2, angle, Math.sin(i) * 0.2],
        [1.1, 1.15, 0.9],
      );
      if (j > 1)
        a.add(
          new THREE.SphereGeometry(0.075, 14, 8),
          [x + Math.cos(angle + 0.7) * 0.12, y - 0.02, z + Math.sin(angle + 0.7) * 0.12],
          [1, 0.85, 0.16],
          [0, angle + 0.6, 0.4],
        );
    }
  }
}
function driftwood(a) {
  a.add(
    taperedTube(
      [
        [-1.2, 0.18, -0.05],
        [-0.65, 0.26, 0.06],
        [0.15, 0.19, -0.05],
        [1.1, 0.11, 0.18],
      ],
      0.23,
      32,
      18,
      0.48,
    ),
  );
  for (let i = 0; i < 5; i++) {
    const x = -0.75 + i * 0.34,
      side = i % 2 ? 1 : -1;
    const height = i % 3 === 0 ? 0.5 : 0.18;
    a.add(
      taperedTube(
        [
          [x, 0.2, 0],
          [x + 0.15, 0.26, side * 0.22],
          [x + 0.38, height, side * (0.38 + i * 0.055)],
        ],
        0.075 - i * 0.007,
        14,
        9,
        0.12,
      ),
    );
  }
  a.add(
    taperedTube(
      [
        [-0.85, 0.2, 0],
        [-1, 0.24, 0.27],
        [-1.24, 0.2, 0.36],
      ],
      0.07,
      12,
      9,
    ),
  );
}
function anchor(a) {
  const body = assembler();
  const add = body.add;
  add(cylinderBetween([0, 0.12, 0], [0, 1.6, 0], 0.055, 0.04, 12));
  add(cylinderBetween([-0.6, 1.2, 0], [0.6, 1.2, 0], 0.055, 0.055, 10));
  add(new THREE.TorusGeometry(0.13, 0.028, 8, 28), [0, 1.72, 0]);
  for (const side of [-1, 1]) {
    add(
      tube(
        [
          [0, 0.15, 0],
          [side * 0.35, 0.23, 0],
          [side * 0.6, 0.55, 0],
        ],
        0.05,
        18,
        10,
      ),
    );
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(side * 0.27, 0.3);
    shape.lineTo(-side * 0.12, 0.24);
    shape.closePath();
    add(
      new THREE.ExtrudeGeometry(shape, {
        depth: 0.045,
        bevelEnabled: true,
        bevelSize: 0.012,
        bevelThickness: 0.012,
        bevelSegments: 2,
        steps: 1,
      }),
      [side * 0.54, 0.43, -0.02],
    );
  }
  a.add(body.finish(), [0, 0.06, 0], [1, 1, 1], [-Math.PI / 2 + 0.08, 0, 0.1]);
  for (let i = 0; i < 10; i++)
    a.add(
      new THREE.TorusGeometry(0.1, 0.022, 6, 16),
      [0.06 * Math.sin(i * 0.8), 0.04, -1.8 - i * 0.14],
      [1, 1.3, 1],
      [Math.PI / 2, i % 2 ? Math.PI / 2 : 0, 0.08 * i],
      [0.82, 0.78, 0.7],
    );
}
function amphora(a) {
  const section = [
    [0, 0],
    [0.2, 0.02],
    [0.38, 0.25],
    [0.42, 0.55],
    [0.3, 0.85],
    [0.14, 1.05],
    [0.14, 1.23],
    [0.19, 1.27],
    [0.19, 1.32],
    [0.12, 1.32],
    [0.1, 1.2],
    [0.1, 1.03],
    [0.25, 0.82],
    [0.34, 0.55],
    [0.3, 0.25],
    [0, 0.1],
  ];
  const geometry = new THREE.LatheGeometry(
    section.map((p) => new THREE.Vector2(...p)),
    48,
  );
  const p = geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i),
      angle = Math.atan2(z, x);
    const uneven = 1 + 0.015 * Math.sin(angle * 7 + y * 8);
    p.setXYZ(i, x * uneven, y, z * uneven);
  }
  geometry.computeVertexNormals();
  a.add(geometry);
  for (const side of [-1, 1])
    a.add(
      tube(
        [
          [side * 0.12, 1.2, 0],
          [side * 0.34, 1.1, 0],
          [side * 0.42, 0.88, 0],
          [side * 0.32, 0.75, 0],
        ],
        0.045,
        20,
        10,
      ),
    );
}
function mooringBlock(a) {
  const shape = new THREE.Shape();
  shape.moveTo(-0.6, -0.45);
  shape.lineTo(0.6, -0.45);
  shape.lineTo(0.6, 0.45);
  shape.lineTo(-0.6, 0.45);
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: 0.45,
    bevelEnabled: true,
    bevelSize: 0.08,
    bevelThickness: 0.06,
    bevelSegments: 3,
    steps: 1,
  });
  geometry.rotateX(-Math.PI / 2);
  a.add(geometry);
  a.add(
    new THREE.TorusGeometry(0.18, 0.04, 10, 32),
    [0, 0.5, 0],
    [1, 1, 1],
    undefined,
    [0.44, 0.37, 0.28],
  );
}
function rockArch(a) {
  const geometry = new THREE.TorusGeometry(1.45, 0.43, 18, 56, Math.PI);
  const p = geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i);
    // 上部を扁平にし、左右で厚みと侵食量を変える。均一な半円の輪郭を残さない。
    const rough = 1 + 0.1 * Math.sin(x * 5 + z * 3) * Math.cos(y * 6);
    const strata = 0.055 * Math.sin(y * 17 + x * 2);
    p.setXYZ(
      i,
      x * rough + 0.13 * y,
      y * (0.76 + 0.07 * Math.sin(x * 2.3)) + strata,
      z * (1.5 + 0.28 * Math.sin(x * 2 + y)) * rough,
    );
  }
  geometry.computeVertexNormals();
  a.add(geometry, [0, 0.35, 0]);
  for (const side of [-1, 1])
    a.add(
      distortedSphere(0.55, 24, 16, (x, y, z) => [
        x * (1 + 0.09 * Math.sin(z * 12)),
        Math.max(-0.25, y),
        z,
      ]),
      [side * 1.45, 0.25, 0],
      [1, 1.2, 1.3],
    );
}
const builders = {
  'brain-coral': brainCoral,
  'mushroom-coral': mushroomCoral,
  'lettuce-coral': lettuceCoral,
  'organ-pipe-coral': organPipeCoral,
  anemone,
  'feather-star': featherStar,
  starfish,
  urchin,
  'sand-dollar': sandDollar,
  'giant-clam': giantClam,
  'mussel-bed': musselBed,
  barnacles,
  'sea-cucumber': seaCucumber,
  'red-algae': redAlgae,
  halimeda,
  driftwood,
  anchor,
  amphora,
  'mooring-block': mooringBlock,
  'rock-arch': rockArch,
};

/** オブジェクトごとの実形状を生成する。返したgeometryの所有者がdisposeする。 */
export function oceanObjectGeometry(id) {
  if (!Object.hasOwn(builders, id)) throw new TypeError(`未知の海中オブジェクト: ${id}`);
  const parts = assembler();
  builders[id](parts);
  return parts.finish();
}
