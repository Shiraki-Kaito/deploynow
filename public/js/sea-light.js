const HOUR_MS = 60 * 60 * 1000;
/** 経度による平均太陽時で昼夜を演出する。季節・緯度による日長は扱わない。 */
export function seaLightAt(timeMs, longitude) {
  const hour = seaHourAt(timeMs, longitude);
  if (hour >= 8 && hour < 17) return 'day';
  if (hour >= 6 && hour < 19) return 'sunset';
  return 'moon';
}

/** 経度で補正した海の時刻。行政上のタイムゾーン・夏時間とは異なる。 */
export function seaHourAt(timeMs, longitude) {
  if (!Number.isFinite(timeMs) || !Number.isFinite(longitude))
    throw new TypeError('海の時刻と経度には有限の数値が必要です。');
  return (((timeMs / HOUR_MS + longitude / 15) % 24) + 24) % 24;
}
// 演出上の日周周期。高緯度の白夜・極夜や季節ごとの日の出は再現しない。
const LIGHT_STOPS = [
  [0, 'moon'],
  [5, 'moon'],
  [6, 'dawn'],
  [8, 'day'],
  [16, 'day'],
  [18, 'sunset'],
  [20, 'moon'],
  [24, 'moon'],
];
export function seaLightBlendAt(timeMs, longitude) {
  const hour = seaHourAt(timeMs, longitude);
  const end = LIGHT_STOPS.findIndex(([time]) => time > hour);
  const [fromHour, from] = LIGHT_STOPS[end - 1],
    [toHour, to] = LIGHT_STOPS[end];
  const progress = (hour - fromHour) / (toHour - fromHour);
  return { from, to, amount: progress * progress * (3 - 2 * progress) };
}
export function seaTimeLabel(timeMs, longitude) {
  const hour = seaHourAt(timeMs, longitude);
  const period = hour < 5 || hour >= 20 ? '夜' : hour < 8 ? '朝' : hour < 16 ? '昼' : '夕暮れ';
  const minutes = Math.floor(hour * 60);
  return `${period} · 海の時刻 ${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}
