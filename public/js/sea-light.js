const HOUR_MS = 60 * 60 * 1000;
/** 経度による平均太陽時で昼夜を演出する。季節・緯度による日長は扱わない。 */
export function seaLightAt(timeMs, longitude) {
  const hour = (((timeMs / HOUR_MS + longitude / 15) % 24) + 24) % 24;
  if (hour >= 8 && hour < 17) return 'day';
  if (hour >= 6 && hour < 19) return 'sunset';
  return 'moon';
}
