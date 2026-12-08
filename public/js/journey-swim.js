// 観賞用の圧縮された海で使う速度。実海域の水深・移動速度とは別。
const VERTICAL_SPEED = 0.38;
const VERTICAL_ACCELERATION = 0.18;
const DEPTH_CYCLE_SECONDS = 110;
export class JourneySwim {
  constructor() {
    this.mode = 'auto';
    this.reset(0.12);
  }
  reset(height) {
    this.height = height;
    this.velocity = 0;
    this.seconds = 0;
  }
  setMode(mode) {
    if (!['auto', 'surface', 'underwater'].includes(mode)) throw new Error('Unknown swim depth');
    this.mode = mode;
  }
  update(dt, surfaceHeight, clearance, allowSurface = true, reducedMotion = false) {
    dt = Math.max(0, Math.min(0.05, dt));
    this.seconds += dt;
    const low = 0.12;
    const high = Math.max(low, surfaceHeight - clearance);
    const cycle = (1 - Math.cos((this.seconds * Math.PI * 2) / DEPTH_CYCLE_SECONDS)) / 2;
    const fraction =
      !allowSurface || this.mode === 'underwater' ? 0 : this.mode === 'surface' ? 1 : cycle;
    const target = low + (high - low) * fraction;
    const error = target - this.height;
    const verticalLimit = VERTICAL_SPEED * (reducedMotion ? 0.35 / 1.6 : 1);
    const desired = Math.sign(error) * Math.min(verticalLimit, Math.abs(error) * 0.6);
    this.velocity += Math.max(
      -VERTICAL_ACCELERATION * dt,
      Math.min(VERTICAL_ACCELERATION * dt, desired - this.velocity),
    );
    this.height += this.velocity * dt;
    const speed = (reducedMotion ? 0.35 : 1.6) * (0.92 + Math.sin(this.seconds * 0.45) * 0.08);
    // 頭の傾きは上下の実速度から算出。横滑りせず緩い勾配で進む。
    return {
      height: this.height,
      verticalSpeed: this.velocity,
      speed,
      pitch: Math.atan2(this.velocity, speed),
    };
  }
}
