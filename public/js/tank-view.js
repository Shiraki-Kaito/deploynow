import * as THREE from 'three';

/** 見えている領域に水槽全体を収める、確認用カメラの位置を計算する。 */
export function tankViewPose(water, view, fov, aspect, widthFraction = 1, heightFraction = 1) {
  const direction = new THREE.Vector3(
    ...(view === 'top' ? [0, 1, 0.04] : [0.65, 0.5, 1]),
  ).normalize();
  const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), direction).normalize();
  const up = new THREE.Vector3().crossVectors(direction, right);
  const target = new THREE.Vector3(
    (water.minX + water.maxX) / 2,
    (water.minY + water.maxY) / 2,
    (water.minZ + water.maxZ) / 2,
  );
  const margin = 0.9;
  const vertical = Math.tan(THREE.MathUtils.degToRad(fov / 2));
  const tanX = vertical * aspect * widthFraction * margin;
  const tanY = vertical * heightFraction * margin;
  let distance = 2.6;
  for (const x of [water.minX, water.maxX])
    for (const y of [water.minY, water.maxY])
      for (const z of [water.minZ, water.maxZ]) {
        const corner = new THREE.Vector3(x, y, z).sub(target);
        distance = Math.max(
          distance,
          corner.dot(direction) + Math.abs(corner.dot(right)) / tanX,
          corner.dot(direction) + Math.abs(corner.dot(up)) / tanY,
        );
      }
  return { target, position: target.clone().addScaledVector(direction, distance), distance };
}
