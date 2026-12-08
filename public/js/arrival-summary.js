export const RETURN_INTERVAL_MS = 30 * 60 * 1000;

/** 前回見た時刻より新しい保存済みの出来事だけを便りにする。 */
export function arrivalSummary(pet, previous, now) {
  if (!pet.onboardingComplete) return null;
  if (previous && now - previous.at < RETURN_INTERVAL_MS) return null;
  const since = previous?.at ?? pet.memories?.readAt ?? 0;
  const letters = (pet.memories?.letters || []).filter((item) => item.at > since);
  const seas = Object.entries(pet.memories?.seas || {})
    .filter(([, sea]) => sea.lastAt > since || sea.discoveredAt > since)
    .sort((a, b) => (b[1].lastAt || 0) - (a[1].lastAt || 0));
  const growth =
    previous && pet.growth?.progress > previous.progress
      ? `成長が${Math.round(previous.progress * 100)}%から${Math.round(pet.growth.progress * 100)}%に。いまは${pet.growth.stage}です。`
      : null;
  if (!letters.length && !seas.length && !growth) return null;
  return {
    seaId: letters.find((item) => item.seaId)?.seaId || seas[0]?.[0],
    lines: [
      seas.length
        ? `${seas
            .slice(0, 3)
            .map(([, sea]) => sea.name)
            .join('、')}へ遊びに行きました。`
        : null,
      ...letters.slice(0, 2).map((item) => item.text),
      growth,
    ].filter(Boolean),
  };
}
