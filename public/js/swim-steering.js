import { MAX_VERTICAL_SPEED } from './tank-navigation.js';

const SPEED_RESPONSE = 2.4;
const ARRIVAL_RADIUS = 0.18;
const BRAKING_DISTANCE = 0.75;

/** 反応中も頭の向きへ進み、到着時は減速する。衝突時に横へ押し出さない。 */
export class SwimSteering {
  speed = 0;
  updateSpeed(dt, targetSpeed) {
    this.speed += (targetSpeed - this.speed) * (1 - Math.exp(-SPEED_RESPONSE * dt));
    return this.speed;
  }
  advance(position, forward, waypoint, remaining, dt, cruiseSpeed, navigation) {
    const dx = waypoint.x - position.x,
      dz = waypoint.z - position.z;
    const horizontal = Math.hypot(dx, dz);
    const forwardLength = Math.hypot(forward.x, forward.z);
    const alignment =
      horizontal > 1e-5 && forwardLength > 1e-5
        ? Math.max(0, (dx * forward.x + dz * forward.z) / (horizontal * forwardLength))
        : 0;
    const braking = Math.min(1, Math.max(0, (remaining - ARRIVAL_RADIUS) / BRAKING_DISTANCE));
    const speed = this.updateSpeed(dt, cruiseSpeed * braking);
    if (remaining <= ARRIVAL_RADIUS) return { ...position };
    const distance = Math.min(horizontal, speed * dt * alignment * alignment);
    const rise = Math.max(
      -MAX_VERTICAL_SPEED * dt,
      Math.min(MAX_VERTICAL_SPEED * dt, waypoint.y - position.y, speed * dt),
    );
    const step = {
      x: forwardLength > 1e-5 ? (forward.x / forwardLength) * distance : 0,
      y: Math.max(-speed * dt, rise),
      z: forwardLength > 1e-5 ? (forward.z / forwardLength) * distance : 0,
    };
    // 円弧の途中が障害物へ近づいたら減速し、その場で安全な向きへ旋回する。
    for (let fraction = 1; fraction >= 1 / 16; fraction /= 2) {
      const next = {
        x: position.x + step.x * fraction,
        y: position.y + step.y * fraction,
        z: position.z + step.z * fraction,
      };
      if (navigation.segmentSafe(position, next)) return next;
    }
    return { ...position };
  }
}
