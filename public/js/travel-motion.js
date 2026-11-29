/** 奥行き方向の景色を、遠方からカメラ後方まで連続して循環させる。単位はm。 */
export function wrapTravelDepth(depth, far, behind) {
  const span = behind - far;
  return far + ((((depth - far) % span) + span) % span);
}
