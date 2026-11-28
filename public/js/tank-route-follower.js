import { distance3, advanceAlongRoute } from './tank-navigation.js';
const REPLAN_SECONDS = 0.35;
const REPLAN_DISTANCE = 0.08;
const MAX_GOAL_ADJUSTMENT = 0.5;
const WAYPOINT_REACHED = 0.06;
const point = (value) => ({ x: value.x, y: value.y, z: value.z });

/** 移動中の目標に経路を追従させる。安全な直線は毎フレーム更新し、探索待ちで止まらない。 */
export class TankRouteFollower {
  constructor(navigation) {
    this.navigation = navigation;
    this.reset();
  }
  reset() {
    this.route = [];
    this.requested = null;
    this.mode = null;
    this.nextPlanAt = 0;
  }
  target(position, requested, mode, seconds) {
    const nav = this.navigation;
    if (!nav.isSafe(position)) {
      this.reset();
      return point(position);
    }
    if (nav.segmentSafe(position, requested)) {
      this.route = [point(requested)];
      this.requested = point(requested);
      this.mode = mode;
    } else {
      let adjusted = false;
      if (
        this.mode === mode &&
        this.requested &&
        this.route.length &&
        distance3(requested, this.requested) < MAX_GOAL_ADJUSTMENT
      ) {
        const last = this.route.at(-1),
          candidate = {
            x: last.x + requested.x - this.requested.x,
            y: last.y + requested.y - this.requested.y,
            z: last.z + requested.z - this.requested.z,
          };
        const previous = this.route.length > 1 ? this.route.at(-2) : position;
        if (nav.segmentSafe(previous, candidate)) {
          this.route[this.route.length - 1] = candidate;
          this.requested = point(requested);
          adjusted = true;
        }
      }
      if (
        !adjusted &&
        (this.mode !== mode ||
          !this.requested ||
          (seconds >= this.nextPlanAt && distance3(requested, this.requested) > REPLAN_DISTANCE))
      ) {
        this.route = nav.route(position, requested);
        this.requested = point(requested);
        this.mode = mode;
        this.nextPlanAt = seconds + REPLAN_SECONDS;
      }
    }
    while (
      this.route.length > 1 &&
      distance3(position, this.route[0]) < WAYPOINT_REACHED &&
      nav.segmentSafe(position, this.route[1])
    )
      this.route.shift();
    return point(this.route[0] ?? position);
  }
  advance(position, dt, speed) {
    return advanceAlongRoute(position, this.route, dt, speed, this.navigation);
  }
}
