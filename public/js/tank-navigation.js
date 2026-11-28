import { DECOR_TYPES, TANK_FLOOR } from './tank-layout.js';

// 体全体が旋回しても収まる水平円柱と、上下の余白で経路を検査する。
export const WATER_BOUNDS = {
  minX: -3.35,
  maxX: 3.35,
  minY: -1.5,
  maxY: 2.45,
  minZ: -4.5,
  maxZ: 1.15,
};
const GRID_STEP = 0.36;
const ROUTE_MARGIN = 0.035;
const EPSILON = 1e-7;
export const MAX_VERTICAL_SPEED = 0.3;
const MAX_ORNAMENT_HEIGHT =
  Math.max(...Object.values(DECOR_TYPES).map((shape) => shape.height)) * 1.8;
export const distance3 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
/** 円柱の回避範囲だけを識別する。表示用のIDと回転は航路を変えない。 */
export const obstacleKey = (items) =>
  JSON.stringify(items.map(({ type, x, z, scale }) => [type, x, z, scale]));
const mix = (a, b, t) => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
  z: a.z + (b.z - a.z) * t,
});

/** actorのローカル寸法から、尾・胸びれと接近姿勢を含む安全域を求める。 */
export function bodyEnvelope(bounds, scale, pitch = 0) {
  const extent = (axis) => Math.max(Math.abs(bounds.min[axis]), Math.abs(bounds.max[axis])) * scale;
  const x = extent('x'),
    y = extent('y'),
    z = extent('z');
  const motionMargin = 0.06 + Math.max(x, y, z) * 0.08;
  return {
    radius: (bounds.radial === undefined ? Math.hypot(x, z) : bounds.radial * scale) + motionMargin,
    halfHeight: y * Math.cos(pitch) + z * Math.abs(Math.sin(pitch)) + motionMargin,
  };
}

function axisSamples(min, max) {
  if (min > max) return [];
  const count = Math.max(1, Math.ceil((max - min) / GRID_STEP));
  return Array.from({ length: count + 1 }, (_, i) => min + ((max - min) * i) / count);
}

/** 配置と体形が変わった時だけ作る、水槽内の静的な航路探索。 */
export class TankNavigation {
  constructor(items, body) {
    this.body = body;
    // 大きい個体は飾りの外側にも旋回できる水域を確保する。底面の配置座標は変えない。
    const extra = Math.max(0, body.radius - 0.9) * 2;
    this.water = {
      ...WATER_BOUNDS,
      minX: WATER_BOUNDS.minX - extra,
      maxX: WATER_BOUNDS.maxX + extra,
      minZ: WATER_BOUNDS.minZ - extra,
      maxZ: WATER_BOUNDS.maxZ + extra,
      maxY: Math.max(
        WATER_BOUNDS.maxY,
        MAX_ORNAMENT_HEIGHT + TANK_FLOOR + body.halfHeight * 2 + 0.4,
      ),
    };
    const water = this.water;
    this.bounds = {
      minX: water.minX + body.radius,
      maxX: water.maxX - body.radius,
      minY: water.minY + body.halfHeight,
      maxY: water.maxY - body.halfHeight,
      minZ: water.minZ + body.radius,
      maxZ: water.maxZ - body.radius,
    };
    this.obstacles = items.map((item) => ({
      x: item.x,
      z: item.z,
      radius: DECOR_TYPES[item.type].radius * item.scale + body.radius + ROUTE_MARGIN,
      bottom: TANK_FLOOR - body.halfHeight - ROUTE_MARGIN,
      top: TANK_FLOOR + DECOR_TYPES[item.type].height * item.scale + body.halfHeight + ROUTE_MARGIN,
    }));
    const b = this.bounds;
    this.axes = [
      axisSamples(b.minX, b.maxX),
      axisSamples(b.minY, b.maxY),
      axisSamples(b.minZ, b.maxZ),
    ];
    this.nodes = [];
    this.grid = new Map();
    this.axes[0].forEach((x, i) =>
      this.axes[1].forEach((y, j) =>
        this.axes[2].forEach((z, k) => {
          const point = { x, y, z };
          if (this.isSafe(point)) {
            const node = { ...point, i, j, k, index: this.nodes.length };
            this.nodes.push(node);
            this.grid.set(`${i},${j},${k}`, node.index);
          }
        }),
      ),
    );
  }
  isSafe(point) {
    const b = this.bounds;
    if (!['x', 'y', 'z'].every((axis) => Number.isFinite(point[axis]))) return false;
    if (
      point.x < b.minX - EPSILON ||
      point.x > b.maxX + EPSILON ||
      point.y < b.minY - EPSILON ||
      point.y > b.maxY + EPSILON ||
      point.z < b.minZ - EPSILON ||
      point.z > b.maxZ + EPSILON
    )
      return false;
    return !this.obstacles.some(
      (o) =>
        point.y < o.top &&
        point.y > o.bottom &&
        Math.hypot(point.x - o.x, point.z - o.z) < o.radius,
    );
  }
  segmentSafe(from, to) {
    if (!this.isSafe(from) || !this.isSafe(to)) return false;
    return !this.obstacles.some((o) => {
      let low = 0,
        high = 1;
      const dy = to.y - from.y;
      if (Math.abs(dy) < EPSILON) {
        if (from.y <= o.bottom || from.y >= o.top) return false;
      } else {
        const a = (o.bottom - from.y) / dy,
          b = (o.top - from.y) / dy;
        low = Math.max(0, Math.min(a, b));
        high = Math.min(1, Math.max(a, b));
        if (low > high) return false;
      }
      const dx = to.x - from.x,
        dz = to.z - from.z,
        lengthSquared = dx * dx + dz * dz;
      const closest =
        lengthSquared < EPSILON
          ? low
          : Math.max(
              low,
              Math.min(high, ((o.x - from.x) * dx + (o.z - from.z) * dz) / lengthSquared),
            );
      return (
        Math.hypot(from.x + dx * closest - o.x, from.z + dz * closest - o.z) < o.radius - EPSILON
      );
    });
  }
  nearest(point, visibleFrom = null) {
    if (this.isSafe(point) && (!visibleFrom || this.segmentSafe(visibleFrom, point)))
      return { ...point };
    let best = null,
      score = Infinity;
    for (const node of this.nodes) {
      const distance = distance3(point, node);
      if (distance >= score || (visibleFrom && !this.segmentSafe(visibleFrom, node))) continue;
      score = distance;
      best = node;
    }
    return best ? { x: best.x, y: best.y, z: best.z } : null;
  }
  route(from, requested) {
    if (!this.isSafe(from)) return [];
    const goal = this.nearest(requested);
    if (!goal) return [];
    if (this.segmentSafe(from, goal)) return [goal];
    // 接続可能な始点セルから26方向へ探索。対角線も線分検査するので角を抜けない。
    let start = null,
      best = Infinity;
    for (const node of this.nodes) {
      const distance = distance3(from, node);
      if (distance < best && this.segmentSafe(from, node)) {
        start = node;
        best = distance;
      }
    }
    if (!start) return [];
    const open = new Set([start.index]),
      cost = new Map([[start.index, 0]]),
      parent = new Map();
    let end = null,
      closest = start,
      closestDistance = distance3(start, goal);
    while (open.size) {
      let current = null,
        priority = Infinity;
      for (const index of open) {
        const candidate = this.nodes[index],
          value = cost.get(index) + distance3(candidate, goal);
        if (value < priority) {
          priority = value;
          current = candidate;
        }
      }
      open.delete(current.index);
      const remaining = distance3(current, goal);
      if (remaining < closestDistance) {
        closest = current;
        closestDistance = remaining;
      }
      if (this.segmentSafe(current, goal)) {
        end = current;
        break;
      }
      for (let di = -1; di <= 1; di++)
        for (let dj = -1; dj <= 1; dj++)
          for (let dk = -1; dk <= 1; dk++) {
            if (!di && !dj && !dk) continue;
            const index = this.grid.get(`${current.i + di},${current.j + dj},${current.k + dk}`);
            if (index === undefined) continue;
            const next = this.nodes[index],
              score = cost.get(current.index) + distance3(current, next);
            if (score >= (cost.get(index) ?? Infinity) || !this.segmentSafe(current, next))
              continue;
            cost.set(index, score);
            parent.set(index, current.index);
            open.add(index);
          }
    }
    // 到達不能な空間へ誘導せず、到達できる範囲で最も近い地点に留まる。
    const points = end ? [goal] : [];
    end ??= closest;
    let index = end.index;
    while (index !== undefined) {
      const node = this.nodes[index];
      points.unshift({ x: node.x, y: node.y, z: node.z });
      index = parent.get(index);
    }
    // 見通しの通る点を結び、細かい格子に沿ったジグザグを消す。
    const simplified = [];
    let origin = from,
      cursor = 0;
    while (cursor < points.length) {
      let furthest = cursor;
      for (let i = points.length - 1; i >= cursor; i--)
        if (this.segmentSafe(origin, points[i])) {
          furthest = i;
          break;
        }
      simplified.push(points[furthest]);
      origin = points[furthest];
      cursor = furthest + 1;
    }
    return simplified;
  }
}

/** 移動量と上昇量を時間で制限する。接触時に座標を押し出さず、その場で止まる。 */
export function advanceAlongRoute(position, route, dt, speed, navigation) {
  if (!route.length || dt <= 0) return { ...position };
  while (
    route.length > 1 &&
    distance3(position, route[0]) < 0.06 &&
    navigation.segmentSafe(position, route[1])
  )
    route.shift();
  const target = route[0],
    distance = distance3(position, target);
  if (distance < EPSILON) return { ...position };
  const verticalDistance = Math.abs(target.y - position.y);
  const ratio = Math.min(
    1,
    (speed * dt) / distance,
    verticalDistance > EPSILON ? (MAX_VERTICAL_SPEED * dt) / verticalDistance : 1,
  );
  const next = mix(position, target, ratio);
  return navigation.segmentSafe(position, next) ? next : { ...position };
}
