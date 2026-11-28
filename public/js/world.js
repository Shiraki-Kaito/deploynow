// 座標は [経度, 緯度]。実測海況ではなく、体験用の表層海流・旅行モデル。
import { MIN_TRIP_MS } from './life.js';
export const SEA_PLACES = [
  { id: 'okinawa', name: '沖縄の海', point: [129, 25], biome: 'reef' },
  { id: 'palau', name: 'パラオの海', point: [135, 8], biome: 'reef' },
  { id: 'coral', name: 'サンゴ海', point: [156, -20], biome: 'reef' },
  { id: 'hawaii', name: 'ハワイの海', point: [-157, 22], biome: 'blue' },
  { id: 'galapagos', name: 'ガラパゴスの海', point: [-93, -1], biome: 'blue' },
  { id: 'patagonia', name: 'パタゴニアの海', point: [-78, -51], biome: 'cold' },
  { id: 'cape', name: '喜望峰の海', point: [15, -36], biome: 'kelp' },
  { id: 'maldives', name: 'モルディブの海', point: [72, 3], biome: 'reef' },
  { id: 'caribbean', name: 'カリブ海', point: [-76, 16], biome: 'reef' },
  { id: 'azores', name: 'アゾレスの海', point: [-30, 37], biome: 'blue' },
  { id: 'norway', name: 'ノルウェー海', point: [0, 68], biome: 'cold' },
  { id: 'arctic', name: '北極海', point: [0, 81], biome: 'polar' },
  { id: 'southern', name: '南極海', point: [80, -62], biome: 'polar' },
  { id: 'tasman', name: 'タスマン海', point: [165, -39], biome: 'kelp' },
  { id: 'bering', name: 'ベーリング海', point: [-175, 56], biome: 'cold' },
  { id: 'sargasso', name: 'サルガッソ海', point: [-55, 28], biome: 'blue' },
];
export const CURRENT_PATHS = [
  {
    name: '黒潮',
    points: [
      [125, 22],
      [130, 29],
      [140, 35],
      [155, 37],
    ],
    warm: true,
  },
  {
    name: '北太平洋海流',
    points: [
      [155, 37],
      [178, 40],
      [-160, 42],
      [-135, 42],
    ],
    warm: true,
  },
  {
    name: 'カリフォルニア海流',
    points: [
      [-130, 44],
      [-127, 32],
      [-120, 22],
    ],
    warm: false,
  },
  {
    name: '北赤道海流',
    points: [
      [-120, 13],
      [-150, 12],
      [-178, 12],
      [155, 12],
      [135, 12],
    ],
    warm: true,
  },
  {
    name: '東オーストラリア海流',
    points: [
      [157, -12],
      [155, -24],
      [154, -34],
      [165, -40],
    ],
    warm: true,
  },
  {
    name: 'ペルー海流',
    points: [
      [-80, -45],
      [-81, -30],
      [-85, -13],
      [-95, -5],
    ],
    warm: false,
  },
  {
    name: 'メキシコ湾流',
    points: [
      [-77, 28],
      [-72, 35],
      [-50, 43],
      [-25, 48],
      [-12, 55],
    ],
    warm: true,
  },
  {
    name: 'カナリア海流',
    points: [
      [-18, 40],
      [-20, 27],
      [-25, 17],
    ],
    warm: false,
  },
  {
    name: 'ブラジル海流',
    points: [
      [-33, -9],
      [-40, -22],
      [-50, -35],
    ],
    warm: true,
  },
  {
    name: 'ベンゲラ海流',
    points: [
      [12, -35],
      [8, -25],
      [5, -15],
    ],
    warm: false,
  },
  {
    name: '南赤道海流',
    points: [
      [95, -15],
      [75, -15],
      [55, -16],
    ],
    warm: true,
  },
  {
    name: 'アガラス海流',
    points: [
      [40, -20],
      [34, -30],
      [24, -37],
      [35, -40],
    ],
    warm: true,
  },
  {
    name: '南極周極流',
    points: [
      [-175, -56],
      [-120, -56],
      [-65, -59],
      [0, -55],
      [60, -53],
      [120, -55],
      [175, -56],
    ],
    warm: false,
  },
];
export const wrapLongitude = (value) => ((((value + 180) % 360) + 360) % 360) - 180;
const radians = (value) => (value * Math.PI) / 180;
export function distanceKm(a, b) {
  const lat = radians(b[1] - a[1]),
    lon = radians(wrapLongitude(b[0] - a[0]));
  const h =
    Math.sin(lat / 2) ** 2 +
    Math.cos(radians(a[1])) * Math.cos(radians(b[1])) * Math.sin(lon / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(Math.min(1, h)));
}
export function interpolatePoint(a, b, t) {
  return [wrapLongitude(a[0] + wrapLongitude(b[0] - a[0]) * t), a[1] + (b[1] - a[1]) * t];
}
export function nearestSea(point) {
  return SEA_PLACES.reduce((best, p) =>
    distanceKm(point, p.point) < distanceKm(point, best.point) ? p : best,
  );
}
export function seaDescription(point) {
  const closest = nearestSea(point);
  if (distanceKm(point, closest.point) < 1100) return { ...closest };
  const latitude = Math.abs(point[1]);
  const ocean =
    point[1] < -50
      ? '南極海'
      : point[1] > 70
        ? '北極海'
        : point[0] > 20 && point[0] < 120
          ? 'インド洋'
          : point[0] >= 120 || point[0] < -70
            ? '太平洋'
            : '大西洋';
  return {
    id: ocean,
    name: `${point[1] >= 0 ? '北' : '南'}緯${latitude.toFixed(1)}° · ${ocean}`,
    biome: latitude > 60 ? 'polar' : latitude > 45 ? 'cold' : latitude < 25 ? 'reef' : 'blue',
  };
}
export function currentAt(point) {
  let nearest = null,
    best = Infinity;
  for (const current of CURRENT_PATHS)
    for (let i = 1; i < current.points.length; i++) {
      const a = current.points[i - 1],
        b = current.points[i];
      for (let t = 0; t <= 1; t += 0.2) {
        const d = distanceKm(point, interpolatePoint(a, b, t));
        if (d < best) {
          best = d;
          nearest = {
            name: current.name,
            east: wrapLongitude(b[0] - a[0]) * Math.cos(radians(point[1])),
            north: b[1] - a[1],
            warm: current.warm,
          };
        }
      }
    }
  if (best > 1000) return { name: '穏やかな海', east: 0, north: 0, warm: false, strength: 0 };
  const length = Math.hypot(nearest.east, nearest.north) || 1;
  return {
    ...nearest,
    east: nearest.east / length,
    north: nearest.north / length,
    strength: Math.max(0, 1 - best / 1000),
  };
}
export function routeMetrics(points) {
  const cumulative = [0];
  let distance = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i],
      current = currentAt(interpolatePoint(a, b, 0.5));
    const dx = wrapLongitude(b[0] - a[0]) * Math.cos(radians(a[1])),
      dy = b[1] - a[1],
      length = Math.hypot(dx, dy) || 1;
    const flow = ((dx / length) * current.east + (dy / length) * current.north) * current.strength;
    const segment = distanceKm(a, b);
    distance += segment;
    // 旅を楽しめる速さの暫定値。現実の遊泳速度ではない。
    cumulative.push(cumulative.at(-1) + (segment / (1200 * (1 + 0.25 * flow))) * 3600000);
  }
  return { distanceKm: distance, cumulative, durationMs: Math.max(MIN_TRIP_MS, cumulative.at(-1)) };
}
export function positionOnJourney(journey, now) {
  const elapsed = Math.max(0, now - journey.startedAt);
  if (elapsed >= journey.durationMs) return [...journey.points.at(-1)];
  const distanceTime = (elapsed / journey.durationMs) * journey.cumulative.at(-1);
  const index = journey.cumulative.findIndex((value, i) => i > 0 && value >= distanceTime);
  if (index < 1) return [...journey.points[0]];
  const before = journey.cumulative[index - 1],
    after = journey.cumulative[index];
  return interpolatePoint(
    journey.points[index - 1],
    journey.points[index],
    (distanceTime - before) / (after - before || 1),
  );
}
export const NEIGHBOR_OFFSETS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [-1, 1],
  [1, -1],
  [-1, -1],
];
export function gridPoint(mask, index) {
  return [
    mask.lonStart + (index % mask.cols) * mask.step,
    mask.latStart + Math.floor(index / mask.cols) * mask.step,
  ];
}
export function nearestWaterCell(mask, point) {
  let best = -1,
    distance = Infinity;
  const row = Math.round((point[1] - mask.latStart) / mask.step),
    col = Math.round((wrapLongitude(point[0]) - mask.lonStart) / mask.step);
  for (let dy = -2; dy <= 2; dy++)
    for (let dx = -2; dx <= 2; dx++) {
      const y = row + dy,
        x = (((col + dx) % mask.cols) + mask.cols) % mask.cols;
      if (y < 0 || y >= mask.rows) continue;
      const index = y * mask.cols + x;
      if (mask.edges[index] === 0) continue;
      const d = distanceKm(point, gridPoint(mask, index));
      if (d < distance) {
        distance = d;
        best = index;
      }
    }
  return best;
}
export function oceanRoute(mask, from, to) {
  const start = nearestWaterCell(mask, from),
    goal = nearestWaterCell(mask, to);
  if (start < 0 || goal < 0)
    throw new Error('この場所の海上経路を見つけられません。別の海を選んでください。');
  if (start === goal) return [[...from], [...to]];
  const open = new Set([start]),
    parent = new Map(),
    cost = new Map([[start, 0]]),
    score = new Map([[start, distanceKm(from, to)]]);
  while (open.size) {
    let node = -1,
      min = Infinity;
    for (const index of open) {
      const value = score.get(index);
      if (value < min) {
        min = value;
        node = index;
      }
    }
    if (node === goal) {
      const route = [];
      while (node !== undefined) {
        route.unshift(gridPoint(mask, node));
        node = parent.get(node);
      }
      // 格子は海上の通り道。出発点と到着点を丸めて位置を飛ばさない。
      if (distanceKm(from, route[0]) > 0.001) route.unshift([...from]);
      if (distanceKm(to, route.at(-1)) > 0.001) route.push([...to]);
      return route;
    }
    open.delete(node);
    const y = Math.floor(node / mask.cols),
      x = node % mask.cols;
    for (let direction = 0; direction < 8; direction++) {
      if (!(mask.edges[node] & (1 << direction))) continue;
      const [dx, dy] = NEIGHBOR_OFFSETS[direction],
        next = (y + dy) * mask.cols + ((x + dx + mask.cols) % mask.cols);
      const candidate = cost.get(node) + distanceKm(gridPoint(mask, node), gridPoint(mask, next));
      if (candidate >= (cost.get(next) ?? Infinity)) continue;
      parent.set(next, node);
      cost.set(next, candidate);
      score.set(next, candidate + distanceKm(gridPoint(mask, next), gridPoint(mask, goal)));
      open.add(next);
    }
  }
  throw new Error('この海へつながる経路がありません。外洋の場所を選んでください。');
}
