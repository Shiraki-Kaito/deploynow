// ラジアン・秒。写真モデルの比較で調整したゲーム用の値で、生体の計測値ではない。
const profiles = {
  great_white: { frequency: 0.62, restGap: 0.014, breath: 0.014, feeding: 0.24 },
  reef_shark: { frequency: 0.78, restGap: 0.01, breath: 0.014, feeding: 0.2 },
  hammerhead: { frequency: 0.65, restGap: 0.008, breath: 0.012, feeding: 0.17 },
  whale_shark: { frequency: 0.43, restGap: 0.032, breath: 0.02, feeding: 0.2 },
  zebra_shark: { frequency: 0.67, restGap: 0.01, breath: 0.018, feeding: 0.18 },
};
for (const profile of Object.values(profiles)) Object.freeze(profile);
Object.freeze(profiles);
const otherProfiles = Object.freeze({
  humpback: Object.freeze({ frequency: 0.45, restGap: 0.002, breath: 0.006, feeding: 0.18 }),
  manta: Object.freeze({ frequency: 0.55 }),
  jellyfish: Object.freeze({ frequency: 0.4 }),
});

export function sharkProfile(id) {
  return Object.hasOwn(profiles, id) ? profiles[id] : null;
}

export function photoMotionProfile(id) {
  return sharkProfile(id) ?? (Object.hasOwn(otherProfiles, id) ? otherProfiles[id] : null);
}

/** 動作開始からの秒数で、ゆっくり開いて滑らかに閉じる顎の目標角を返す。 */
export function photoMouthAngle(profile, motion, elapsedSeconds, breathingPhase) {
  if (
    !profile ||
    ![profile.restGap, profile.breath, profile.feeding, elapsedSeconds, breathingPhase].every(
      Number.isFinite,
    )
  )
    throw new TypeError('開口の計算には有効な設定・時間・位相が必要です');
  const breath = 0.5 - 0.5 * Math.cos(breathingPhase);
  const rest = profile.restGap + profile.breath * breath;
  if (motion === 'range')
    return profile.feeding * (0.5 - 0.5 * Math.cos(elapsedSeconds * Math.PI * 0.5));
  if (motion === 'bite') {
    const feedingCycleSeconds = 2.8;
    const phase = (Math.max(0, elapsedSeconds) % feedingCycleSeconds) / feedingCycleSeconds;
    const opening = phase < 0.55 ? Math.pow(Math.sin((phase / 0.55) * Math.PI), 2) : 0;
    return rest + (profile.feeding - rest) * opening;
  }
  if (motion === 'hooked' || motion === 'air') return rest + 0.045 * breath;
  return rest;
}
