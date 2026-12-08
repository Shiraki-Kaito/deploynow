// 実寸の速度ではなく、うちの子画面内での近寄り方を調整する値。
const defaults = Object.freeze({
  speed: 0.95,
  turnSpeed: 1.8,
  feedMotion: 'bite',
  foodSize: 1,
  greetingYaw: -0.72,
  greetingPitch: 0,
});
const profiles = {
  great_white: { speed: 0.85, turnSpeed: 1.45 },
  reef_shark: { speed: 1.05, turnSpeed: 1.9 },
  hammerhead: { speed: 0.85, turnSpeed: 1.5 },
  whale_shark: { speed: 0.7, turnSpeed: 1.25, foodSize: 0.55 },
  zebra_shark: { speed: 0.8, turnSpeed: 1.5 },
  humpback: { speed: 0.65, turnSpeed: 1.2, foodSize: 0.55 },
  manta: {
    speed: 0.8,
    turnSpeed: 1.5,
    feedMotion: 'swim',
    foodSize: 0.5,
    greetingYaw: -0.25,
    greetingPitch: 0.26,
  },
  jellyfish: { speed: 0.5, turnSpeed: 0.65, feedMotion: 'hover', foodSize: 0.3 },
};
export function reactionProfile(id) {
  return { ...defaults, ...(Object.hasOwn(profiles, id) ? profiles[id] : {}) };
}

// 元画像は+Xが頭だが、FishActorのLODで-90度回転し、画面用の前方は+Z。
export function headingTo(dx, dz, fallback = 0) {
  return Math.hypot(dx, dz) < 1e-5 ? fallback : Math.atan2(dx, dz);
}

/** 接近・滞在の時間を管理する。描画と座標の所有者はocean.js。 */
export class PetReaction {
  phase = 'swimming';
  kind = 'call';
  seconds = 0;
  noticeSeconds = 0.35;
  greetingSeconds = 3.8;
  start(kind, variation = 0.5) {
    if (
      !['call', 'feed'].includes(kind) ||
      !Number.isFinite(variation) ||
      variation < 0 ||
      variation > 1
    )
      throw new TypeError('反応の種類と0〜1の変化量が必要です');
    this.kind = kind;
    this.phase = 'noticing';
    this.seconds = 0;
    this.noticeSeconds = 0.2 + variation * 0.35;
  }
  update(dt, distance, facingError) {
    if (![dt, distance, facingError].every(Number.isFinite) || dt < 0 || distance < 0)
      throw new TypeError('反応の更新には有限な時間・距離・角度が必要です');
    this.seconds += dt;
    if (this.phase === 'noticing' && this.seconds >= this.noticeSeconds)
      this.transition('approaching');
    else if (this.phase === 'approaching') {
      if (distance < 0.2 && Math.abs(facingError) < 0.2)
        this.transition(this.kind === 'feed' ? 'eating' : 'greeting');
      else if (this.seconds > 16) this.transition('swimming');
    } else if (
      (this.phase === 'greeting' || this.phase === 'eating') &&
      this.seconds > (this.phase === 'greeting' ? this.greetingSeconds : 3.8)
    )
      this.transition('swimming');
    return this.phase;
  }
  transition(phase) {
    this.phase = phase;
    this.seconds = 0;
  }
}
