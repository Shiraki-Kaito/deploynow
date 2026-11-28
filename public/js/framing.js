import * as THREE from 'three';

/** 直前の表示位置・大きさに左右されない、プレビュー姿勢でのモデル寸法。 */
export function previewBounds(object, frame, rotation) {
  frame.updateWorldMatrix(true, true);
  const inverseFrame = frame.matrixWorld.clone().invert();
  const viewRotation = new THREE.Matrix4().makeRotationFromQuaternion(rotation);
  const bounds = new THREE.Box3();
  object.traverse((part) => {
    if (!part.isMesh) return;
    if (!part.geometry.boundingBox) part.geometry.computeBoundingBox();
    const transform = viewRotation.clone().multiply(inverseFrame).multiply(part.matrixWorld);
    bounds.union(part.geometry.boundingBox.clone().applyMatrix4(transform));
  });
  return bounds;
}

/** 中心を合わせたモデルの実頂点から、旋回時の水平半径を測る。 */
export function swimmingBounds(object, frame) {
  frame.updateWorldMatrix(true, true);
  const inverse = frame.matrixWorld.clone().invert();
  const bounds = new THREE.Box3(),
    point = new THREE.Vector3();
  let radial = 0;
  object.traverse((part) => {
    if (!part.isMesh) return;
    const transform = inverse.clone().multiply(part.matrixWorld);
    const positions = part.geometry.attributes.position;
    for (let i = 0; i < positions.count; i++) {
      point.fromBufferAttribute(positions, i).applyMatrix4(transform);
      bounds.expandByPoint(point);
      radial = Math.max(radial, Math.hypot(point.x, point.z));
    }
  });
  bounds.radial = radial;
  return bounds;
}
