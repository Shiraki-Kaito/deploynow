/** 周囲の魚はプレイヤーを追わず、奥の独立した遊泳帯を巡る。単位はm・秒。 */
export function neighborPose(seconds, lane, companion) {
  const angularSpeed = 0.045 + (lane % 3) * 0.006;
  const angle = seconds * angularSpeed - Math.PI / 2 - lane * 0.48;
  const width = 17 + lane * 1.1;
  const depth = 5;
  const dx = width * Math.cos(angle) * angularSpeed;
  const dz = -depth * Math.sin(angle) * angularSpeed;
  const pose = {
    x: width * Math.sin(angle),
    y: 0.25 + Math.sin(seconds * 0.27 + lane) * 0.15,
    z: -17 - lane * 1.3 + depth * Math.cos(angle),
    heading: Math.atan2(dx, dz),
    speed: Math.hypot(dx, dz),
  };
  // 再会した相手だけ、90秒のうち短い間を並泳。出入りは速度も滑らかな補間にする。
  if (companion) {
    const phase = (((seconds - 8) % 90) + 90) % 90;
    const weight = phase < 38 ? Math.sin((Math.PI * phase) / 38) ** 4 : 0;
    const weightRate =
      phase < 38
        ? (4 * Math.sin((Math.PI * phase) / 38) ** 3 * Math.cos((Math.PI * phase) / 38) * Math.PI) /
          38
        : 0;
    const side = lane % 2 ? 1 : -1;
    const separation = 4.5 + lane;
    const x = Math.cos(companion.heading) * separation * side - Math.sin(companion.heading) * 3;
    const z = -Math.sin(companion.heading) * separation * side - Math.cos(companion.heading) * 3;
    // 位置補間の接線に前進分を加え、近寄る途中も体と尾の推進を移動方向へ合わせる。
    const forwardSpeed = companion.speed ?? 1.2;
    const vx =
      dx * (1 - weight) +
      (x - pose.x) * weightRate +
      Math.sin(companion.heading) * forwardSpeed * weight;
    const vz =
      dz * (1 - weight) +
      (z - pose.z) * weightRate +
      Math.cos(companion.heading) * forwardSpeed * weight;
    pose.x += (x - pose.x) * weight;
    pose.y += (companion.height - pose.y) * weight;
    pose.z += (z - pose.z) * weight;
    pose.heading = Math.atan2(vx, vz);
    pose.speed = Math.hypot(vx, vz);
    pose.parallel = weight > 0.6;
  }
  return pose;
}
