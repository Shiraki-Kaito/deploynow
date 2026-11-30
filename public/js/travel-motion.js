/** 奥行き方向の景色を、遠方からカメラ後方まで連続して循環させる。単位はm。 */
export function wrapTravelDepth(depth, far, behind) {
  const span = behind - far;
  return far + ((((depth - far) % span) + span) % span);
}

/** 魚の前方(+Z)と逆向きに流す、水平面上の背景移動量(m)。 */
export function backwardFlow(heading, distance) {
  return { x: -Math.sin(heading) * distance, z: -Math.cos(heading) * distance };
}
