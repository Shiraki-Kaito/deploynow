// 観賞用の圧縮された海の動き。速度・周期は実測値ではなく演出用。
const BASE_HEIGHT = 0.12;
const MAX_VERTICAL_SPEED = 0.32;
const VERTICAL_ACCELERATION = 0.14;
const BASE_HEADING = -0.9;
const BEHAVIORS = ['cruise', 'curve', 'rise', 'dive', 'surge', 'glide'];
/** 操作に依存せず、個体ごとの泳ぎ・深さ・旋回・速度を連続的に生成する。 */
export class JourneySwim {
  constructor(seed = 'ocean') {
    this.randomState = Array.from(String(seed)).reduce(
      (hash, char) => Math.imul(hash ^ char.charCodeAt(0), 16777619) >>> 0,
      2166136261,
    );
    this.reset(BASE_HEIGHT);
  }
  random() {
    this.randomState = (Math.imul(this.randomState, 1664525) + 1013904223) >>> 0;
    return this.randomState / 4294967296;
  }
  reset(height) {
    this.height = height;
    this.velocity = 0;
    this.seconds = 0;
    this.remaining = 7 + this.random() * 5;
    this.behavior = 'cruise';
    this.heading = BASE_HEADING;
    this.turnRate = 0;
    this.headingTarget = BASE_HEADING;
    this.depthFraction = 0.25;
    this.speedFactor = 0.85;
    this.speed = null;
    this.bag = [];
  }
  chooseBehavior() {
    // 加速の直後は必ず滑泳へ。他は袋から選び、同じ動きばかり続けない。
    if (this.behavior === 'surge') this.behavior = 'glide';
    else {
      if (!this.bag.length) this.bag = [...BEHAVIORS];
      const options = this.bag.filter((kind) => kind !== this.behavior);
      const next = options[Math.floor(this.random() * options.length)] ?? 'cruise';
      this.bag = this.bag.filter((kind) => kind !== next);
      this.behavior = next;
    }
    this.remaining = this.behavior === 'surge' ? 4 + this.random() * 3 : 10 + this.random() * 12;
    this.headingTarget =
      BASE_HEADING + (this.random() - 0.5) * (this.behavior === 'curve' ? 1.3 : 0.6);
    if (this.behavior === 'rise') this.depthFraction = 0.85 + this.random() * 0.15;
    else if (this.behavior === 'dive') this.depthFraction = this.random() * 0.15;
    else if (this.behavior === 'cruise') this.depthFraction = 0.2 + this.random() * 0.45;
    this.speedFactor = { cruise: 0.9, curve: 0.78, rise: 0.9, dive: 0.95, surge: 1.35, glide: 0.6 }[
      this.behavior
    ];
  }
  update(
    dt,
    surfaceHeight,
    clearance,
    allowSurface = true,
    reducedMotion = false,
    kind = 'fish',
    surroundings = {},
  ) {
    dt = Math.max(0, Math.min(0.05, dt));
    this.seconds += dt;
    this.remaining -= dt;
    if (this.remaining <= 0) this.chooseBehavior();
    const drifting = kind === 'jellyfish';
    const broadTurns = kind === 'whale' || kind === 'ray' || kind === 'manta';
    const baseSpeed = drifting ? 0.55 : broadTurns ? 1.15 : 1.6;
    const motionScale = reducedMotion ? 0.35 / 1.6 : 1;
    // クラゲは急加速させず脈動、その他は推進と滑泳の速度を滑らかにつなぐ。
    // 見えている物の位置だけを使う。船の下では深さを取り、景物には弧を描いて沿う。
    const shipNear = surroundings.ship && Math.hypot(surroundings.ship.x, surroundings.ship.z) < 12;
    const landmark = surroundings.landmark;
    const inspecting = landmark && Math.hypot(landmark.x, landmark.z) < 18;
    const friend = surroundings.friend;
    let observedHeading = this.headingTarget;
    let observedDepth = this.depthFraction;
    let observedSpeed = this.speedFactor;
    let activity = this.behavior;
    if (inspecting) {
      const angle = Math.atan2(landmark.x, landmark.z);
      const difference = Math.atan2(Math.sin(angle - this.heading), Math.cos(angle - this.heading));
      observedHeading = this.heading + Math.max(-0.4, Math.min(0.4, difference)) * 0.65;
      observedSpeed = 0.72;
      activity = landmark.kind === 'wreck' ? 'inspect-wreck' : 'forest-edge';
    }
    if (surroundings.school && !inspecting && !drifting) {
      const delta = surroundings.school.heading - this.heading;
      observedHeading =
        this.heading + Math.max(-0.3, Math.min(0.3, Math.atan2(Math.sin(delta), Math.cos(delta))));
      observedSpeed = 0.9;
      activity = 'follow-school';
    }
    if (friend) {
      observedHeading = friend.heading;
      observedSpeed = 0.85;
      activity = 'parallel';
    }
    if (shipNear) {
      observedDepth = Math.min(observedDepth, 0.2);
      activity = 'under-ship';
    }
    const factor = drifting ? 0.8 + Math.sin(this.seconds * 1.5) * 0.12 : observedSpeed;
    const targetSpeed = baseSpeed * motionScale * factor;
    if (this.speed === null) this.speed = baseSpeed * motionScale * 0.85;
    this.speed += (targetSpeed - this.speed) * (1 - Math.exp(-dt * 0.65));
    const high = Math.max(BASE_HEIGHT, surfaceHeight - clearance);
    const targetHeight = BASE_HEIGHT + (high - BASE_HEIGHT) * (allowSurface ? observedDepth : 0);
    const verticalLimit = Math.min(
      MAX_VERTICAL_SPEED * motionScale,
      this.speed * (drifting ? 0.2 : 0.25),
    );
    const desired =
      Math.sign(targetHeight - this.height) *
      Math.min(verticalLimit, Math.abs(targetHeight - this.height) * 0.5);
    this.velocity += Math.max(
      -VERTICAL_ACCELERATION * dt,
      Math.min(VERTICAL_ACCELERATION * dt, desired - this.velocity),
    );
    this.height += this.velocity * dt;
    const previousHeading = this.heading;
    const turnLimit = drifting ? 0.035 : broadTurns ? 0.055 : 0.09;
    const desiredTurn =
      Math.max(
        -turnLimit,
        Math.min(
          turnLimit,
          Math.atan2(
            Math.sin(observedHeading - this.heading),
            Math.cos(observedHeading - this.heading),
          ) * 0.4,
        ),
      ) * motionScale;
    this.turnRate += (desiredTurn - this.turnRate) * (1 - Math.exp(-dt * 1.4));
    this.heading += this.turnRate * dt;
    return {
      height: this.height,
      verticalSpeed: this.velocity,
      speed: this.speed,
      heading: this.heading,
      turnRate: dt > 0 ? (this.heading - previousHeading) / dt : 0,
      pitch: Math.atan2(this.velocity, this.speed),
      bank: drifting ? 0 : -this.turnRate * (broadTurns ? 2.1 : 1.4),
      behavior: activity,
    };
  }
}
