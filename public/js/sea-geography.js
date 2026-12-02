// 海域に着想を得た演出用の深度・地形。測量値や実在地点の再現ではない。
const regions = {
  okinawa: ['reef-wall', 12, 'サンゴ礁の縁'],
  palau: ['cliff', 24, '石灰岩の岸壁'],
  coral: ['reef-wall', 18, 'サンゴ礁の斜面'],
  hawaii: ['volcano', 42, '海底火山の斜面'],
  galapagos: ['volcano', 36, '溶岩の海底'],
  patagonia: ['cliff', 38, '岩壁の入り江'],
  cape: ['cliff', 22, '海藻の森と岸壁'],
  maldives: ['reef-wall', 8, '浅い礁湖'],
  caribbean: ['reef-wall', 16, 'サンゴ礁の壁'],
  azores: ['volcano', 55, '火山性の海山'],
  norway: ['cliff', 48, 'フィヨルドの岩壁'],
  arctic: ['ice', 20, '氷の下の海底'],
  southern: ['ice', 40, '氷棚と岩の斜面'],
  tasman: ['cliff', 28, '海藻の森の岩棚'],
  bering: ['cliff', 32, '冷たい海の岩棚'],
  sargasso: ['open', 65, '浮遊海藻の沖合'],
};
export function seaGeography(sea) {
  const [landform, depthMeters, label] =
    regions[sea.id] ??
    (sea.biome === 'reef' ? ['reef-wall', 18, 'サンゴ礁の斜面'] : ['open', 50, '沖合の海底']);
  return { landform, depthMeters, label, ships: landform !== 'ice' };
}
/** 見通しを保つため深度の距離を圧縮し、魚の高さは変えず海底だけ下げる。 */
export function seabedOffset(depthMeters) {
  return -Math.min(3.5, Math.max(0, depthMeters - 8) * 0.055);
}
