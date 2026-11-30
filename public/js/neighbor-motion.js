/** 周囲の魚はプレイヤーを追わず、奥の独立した遊泳帯を巡る。単位はm・秒。 */
export function neighborPose(seconds, lane) {
  const angularSpeed = 0.045 + (lane % 3) * 0.006;
  const angle = seconds * angularSpeed - Math.PI / 2 - lane * 0.48;
  const width = 17 + lane * 1.1;
  const depth = 5;
  const dx = width * Math.cos(angle) * angularSpeed;
  const dz = -depth * Math.sin(angle) * angularSpeed;
  return {
    x: width * Math.sin(angle),
    y: 0.25 + Math.sin(seconds * 0.27 + lane) * 0.15,
    z: -17 - lane * 1.3 + depth * Math.cos(angle),
    heading: Math.atan2(dx, dz),
    speed: Math.hypot(dx, dz),
  };
}
