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
