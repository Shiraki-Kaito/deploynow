// 遊ぶための成長・滞在時間。生物学的な実寸や寿命ではない。
export const GROWTH_DAYS = 30;
export const DAY_MS = 86400000;
export const HOME_STAY_MS = 30 * 60000;
// ごく近い移動も、地図上で泳ぐ様子を見られる長さを残す。
export const MIN_TRIP_MS = 60000;
export const MAX_TRIP_MS = 15 * 60000;
export const TANK_OPTIONS = Object.freeze({
  sand: ['pearl', 'gold', 'dark'],
  decor: ['garden', 'coral', 'rocks', 'minimal'],
  light: ['day', 'sunset', 'moon', 'auto'],
});
export const DEFAULT_TANK = Object.freeze({ sand: 'pearl', decor: 'garden', light: 'auto' });
export function growthAt(createdAt, now, growthDays) {
  const ageDays = Math.max(0, (now - createdAt) / DAY_MS);
  const progress = Math.min(1, Math.max(0, growthDays ?? ageDays) / GROWTH_DAYS);
  const smooth = progress * progress * (3 - 2 * progress);
  return {
    ageDays: Math.floor(ageDays),
    progress,
    scale: 0.55 + 0.45 * smooth,
    stage: progress < 0.25 ? 'こども' : progress < 1 ? '成長中' : 'おとな',
  };
}
