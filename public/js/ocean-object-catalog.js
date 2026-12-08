// 実在する分類群や海の構造物に着想を得た観賞用モデル。厳密な生息分布・実測寸法ではない。
export const OCEAN_OBJECTS = Object.freeze([
  {
    id: 'brain-coral',
    name: '脳サンゴ',
    kind: 'brain',
    color: 0x9e9571,
    biomes: ['reef'],
    scale: 1.1,
  },
  {
    id: 'mushroom-coral',
    name: 'クサビライシ',
    kind: 'coral',
    color: 0xb5a68b,
    biomes: ['reef'],
    scale: 1,
  },
  {
    id: 'lettuce-coral',
    name: '葉状サンゴ',
    kind: 'coral',
    color: 0xa49179,
    biomes: ['reef'],
    scale: 1.2,
  },
  {
    id: 'organ-pipe-coral',
    name: 'クダサンゴ',
    kind: 'coral',
    color: 0x985e51,
    biomes: ['reef'],
    scale: 1.1,
  },
  {
    id: 'anemone',
    name: 'イソギンチャク',
    kind: 'soft',
    color: 0xaa9c83,
    biomes: ['reef', 'kelp', 'cold'],
    scale: 1.1,
    sway: 0.035,
  },
  {
    id: 'feather-star',
    name: 'ウミシダ',
    kind: 'soft',
    color: 0x9e6d43,
    biomes: ['reef', 'blue'],
    scale: 1.2,
    sway: 0.025,
  },
  {
    id: 'starfish',
    name: 'ヒトデ',
    kind: 'coral',
    color: 0xb8876c,
    biomes: ['reef', 'kelp', 'cold', 'polar'],
    scale: 1,
  },
  {
    id: 'urchin',
    name: 'ウニ',
    kind: 'shell',
    color: 0x52454d,
    biomes: ['reef', 'kelp', 'cold'],
    scale: 1,
  },
  {
    id: 'sand-dollar',
    name: 'カシパン',
    kind: 'shell',
    color: 0xb3aea0,
    biomes: ['blue', 'cold', 'kelp'],
    scale: 1,
  },
  {
    id: 'giant-clam',
    name: 'シャコガイ',
    kind: 'shell',
    color: 0xb4ac98,
    biomes: ['reef'],
    scale: 1.3,
  },
  {
    id: 'mussel-bed',
    name: 'ムール貝の群落',
    kind: 'shell',
    color: 0x5a6063,
    biomes: ['cold', 'kelp'],
    scale: 1.2,
  },
  {
    id: 'barnacles',
    name: 'フジツボの群落',
    kind: 'shell',
    color: 0xb6b09c,
    biomes: ['blue', 'kelp', 'cold'],
    scale: 1.2,
  },
  {
    id: 'sea-cucumber',
    name: 'ナマコ',
    kind: 'soft',
    color: 0x66594d,
    biomes: ['reef', 'blue', 'cold', 'polar'],
    scale: 1.1,
  },
  {
    id: 'red-algae',
    name: '紅藻の茂み',
    kind: 'kelp',
    color: 0x875459,
    biomes: ['reef', 'kelp', 'cold'],
    scale: 1.5,
    sway: 0.055,
  },
  {
    id: 'halimeda',
    name: 'サボテングサ',
    kind: 'kelp',
    color: 0x849468,
    biomes: ['reef'],
    scale: 1.4,
    sway: 0.025,
  },
  {
    id: 'driftwood',
    name: '沈んだ流木',
    kind: 'wood',
    color: 0x80705d,
    biomes: ['kelp', 'cold'],
    scale: 1.2,
    landmark: true,
  },
  {
    id: 'anchor',
    name: '錨と鎖',
    kind: 'rust',
    color: 0x6c6155,
    biomes: ['blue', 'kelp', 'cold'],
    scale: 1.4,
    landmark: true,
  },
  {
    id: 'amphora',
    name: '海底の陶器壺',
    kind: 'ceramic',
    color: 0xac8870,
    biomes: ['reef', 'blue'],
    scale: 1.1,
    landmark: true,
  },
  {
    id: 'mooring-block',
    name: '古い係留ブロック',
    kind: 'concrete',
    color: 0x919990,
    biomes: ['reef', 'kelp', 'cold'],
    scale: 1.2,
    landmark: true,
  },
  {
    id: 'rock-arch',
    name: '浸食された岩のアーチ',
    kind: 'rock',
    color: 0x82877a,
    biomes: ['reef', 'blue', 'cold'],
    scale: 1.4,
    landmark: true,
  },
]);

export const OBJECTS_PER_TILE = 8;
export const COMPACT_OBJECTS_PER_TILE = 5;
export const OBJECT_CORRIDOR_HALF_WIDTH = 4.4;
export const OBJECT_TILE_LENGTH = 24;

/** 一度に全種類を詰めず、海域とタイルで選ぶ種類をずらす。端末幅で種類そのものは失わない。 */
export function objectsForSea(sea, tileIndex) {
  const eligible = OCEAN_OBJECTS.filter((item) => item.biomes.includes(sea.biome));
  const seed = [...sea.id].reduce((value, letter) => value + letter.charCodeAt(0), 0);
  return eligible
    .map((_, i) => eligible[(i + seed + tileIndex * 5) % eligible.length])
    .slice(0, OBJECTS_PER_TILE);
}
