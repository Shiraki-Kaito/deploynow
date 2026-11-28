// 水槽内のゲーム用座標。配置は底面に固定し、最大18個まで保存する。
export const TANK_FLOOR = -1.6;
export const MAX_DECORATIONS = 18;
export const DECOR_TYPES = {
  rock: { name: '岩', radius: 0.48, height: 0.8, color: '#92a9b0' },
  coral: { name: 'サンゴ', radius: 0.38, height: 1.25, color: '#efa99d' },
  kelp: { name: '海藻', radius: 0.3, height: 1.55, color: '#79bca6' },
};
export const LAYOUT_BOUNDS = { minX: -2.8, maxX: 2.8, minZ: -4, maxZ: 0.6 };
export function validateDecorations(input) {
  if (!Array.isArray(input) || input.length > MAX_DECORATIONS)
    throw new Error(`飾りは${MAX_DECORATIONS}個まで置けます。`);
  const ids = new Set();
  return input.map((item) => {
    if (
      !item ||
      typeof item !== 'object' ||
      !Object.hasOwn(DECOR_TYPES, item.type) ||
      typeof item.id !== 'string' ||
      !/^[a-zA-Z0-9_-]{1,40}$/.test(item.id) ||
      ids.has(item.id)
    )
      throw new Error('飾りの種類または識別子が正しくありません。');
    const { x, z, scale, rotation } = item;
    if (
      ![x, z, scale, rotation].every(Number.isFinite) ||
      x < LAYOUT_BOUNDS.minX ||
      x > LAYOUT_BOUNDS.maxX ||
      z < LAYOUT_BOUNDS.minZ ||
      z > LAYOUT_BOUNDS.maxZ ||
      scale < 0.5 ||
      scale > 1.8 ||
      rotation < 0 ||
      rotation > 360
    )
      throw new Error('飾りの位置・大きさ・向きが範囲外です。');
    ids.add(item.id);
    return { id: item.id, type: item.type, x, z, scale, rotation };
  });
}
export function presetDecorations(decor) {
  if (decor === 'minimal') return [];
  const type = decor === 'coral' ? 'coral' : decor === 'rocks' ? 'rock' : 'kelp';
  return [-1, 1].flatMap((side) =>
    [0, 1, 2].map((i) => ({
      id: `preset-${side + 1}-${i}`,
      type,
      x: side * (2.1 + i * 0.2),
      z: -0.6 - i * 1.2,
      scale: 0.75 + i * 0.18,
      rotation: (i * 47 + 90 * (side + 1)) % 360,
    })),
  );
}
export function decorationsFor(home) {
  return home.decorations ?? presetDecorations(home.decor);
}
/** 飾りの外周の手前で横へ曲がり、近すぎる場合は上を通る目標を作る。 */
export function swimTarget(position, target, items, clearance) {
  const result = { ...target };
  for (const item of items) {
    const shape = DECOR_TYPES[item.type];
    const radius = shape.radius * item.scale + clearance;
    const top = TANK_FLOOR + shape.height * item.scale + clearance;
    if (position.y > top + 0.3 && result.y > top + 0.3) continue;
    const dx = result.x - position.x,
      dz = result.z - position.z;
    const length = Math.hypot(dx, dz);
    if (length < 0.001) continue;
    const along = Math.max(
      0,
      Math.min(1, ((item.x - position.x) * dx + (item.z - position.z) * dz) / (length * length)),
    );
    const near = Math.hypot(position.x + dx * along - item.x, position.z + dz * along - item.z);
    if (near >= radius + 0.25) continue;
    const side = dx * (item.z - position.z) - dz * (item.x - position.x) >= 0 ? -1 : 1;
    const distance = Math.hypot(item.x - position.x, item.z - position.z);
    const weight = Math.max(0, 1 - distance / (radius + 1.4)) * Math.min(1, length / 0.8);
    result.x += (-dz / length) * side * weight * (radius + 0.65);
    result.z += (dx / length) * side * weight * (radius + 0.65);
    const rise = Math.max(0, top + 0.2 - Math.max(0, distance - radius) * 0.8 - result.y);
    result.y += rise * Math.min(1, length / 0.8);
  }
  result.x = Math.max(-2.6, Math.min(2.6, result.x));
  result.z = Math.max(-3.8, Math.min(1, result.z));
  return result;
}
/** 最終的な安全余白。密集配置や編集直後も魚の中心が飾りに入らない。 */
export function clearDecorations(position, items, clearance) {
  const result = { ...position };
  for (const item of items) {
    const shape = DECOR_TYPES[item.type];
    if (Math.hypot(result.x - item.x, result.z - item.z) < shape.radius * item.scale + clearance)
      result.y = Math.max(result.y, TANK_FLOOR + shape.height * item.scale + clearance);
  }
  return result;
}
