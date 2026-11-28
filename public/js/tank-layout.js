// 水槽内のゲーム用座標。配置は底面に固定し、最大18個まで保存する。
export const TANK_FLOOR = -1.6;
export const MAX_DECORATIONS = 18;
export const DECOR_TYPES = {
  rock: { name: '岩', radius: 0.55, height: 0.8, color: '#92a9b0', materialColor: '#7b9298' },
  coral: { name: 'サンゴ', radius: 0.38, height: 1.25, color: '#efa99d', materialColor: '#eaa297' },
  kelp: { name: '海藻', radius: 0.6, height: 1.6, color: '#79bca6', materialColor: '#448c78' },
};
export const LAYOUT_BOUNDS = { minX: -2.8, maxX: 2.8, minZ: -4, maxZ: 0.6 };
/** 元の配置からの移動量を適用し、水槽の配置範囲へ収める。 */
export function translatedDecoration(item, deltaX, deltaZ) {
  const bounded = (value, min, max) => Math.round(Math.max(min, Math.min(max, value)) * 100) / 100;
  return {
    x: bounded(item.x + deltaX, LAYOUT_BOUNDS.minX, LAYOUT_BOUNDS.maxX),
    z: bounded(item.z + deltaZ, LAYOUT_BOUNDS.minZ, LAYOUT_BOUNDS.maxZ),
  };
}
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
    if (
      item.color !== undefined &&
      (typeof item.color !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(item.color))
    )
      throw new Error('飾りの色が正しくありません。');
    return {
      id: item.id,
      type: item.type,
      x,
      z,
      scale,
      rotation,
      ...(item.color === undefined ? {} : { color: item.color.toLowerCase() }),
    };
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
