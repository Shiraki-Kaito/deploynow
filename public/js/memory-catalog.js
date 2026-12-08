// 発見は旅先のゲーム内景観を記念するもの。実際の採集や写真撮影ではない。
export const DISCOVERIES = {
  reef: { name: 'サンゴ庭園のかけら', type: 'coral', color: '#e5ab91' },
  blue: { name: '青い外洋の石', type: 'rock', color: '#75a8bf' },
  kelp: { name: '海の森の苗', type: 'kelp', color: '#b4b568' },
  cold: { name: '北の岩礁の石', type: 'rock', color: '#a2bac4' },
  polar: { name: '氷の海の白い石', type: 'rock', color: '#d4e6eb' },
};
export const DESTINATION_STAY_MS = 10 * 60000;
export function companionTraits(id, points = 0) {
  const seed = [...String(id)].reduce((sum, char) => sum + char.charCodeAt(0), 0);
  const trust = Math.min(1, Math.max(0, points) / 60);
  return {
    personality: seed % 2 ? '好奇心いっぱい' : 'おっとり',
    speed: seed % 2 ? 1.06 : 0.94,
    favoriteX: seed % 2 ? 0.45 : -0.45,
    approachZ: 0.25 + trust * 0.6,
    greetingSeconds: 3.8 + trust * 4,
  };
}

export function souvenirDecorationId(seaId) {
  const hash = [...String(seaId)].reduce(
    (value, char) => Math.imul(value ^ char.charCodeAt(0), 16777619) >>> 0,
    2166136261,
  );
  return `memory-${hash.toString(16)}`;
}
