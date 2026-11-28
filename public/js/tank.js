import * as THREE from 'three';

/** 水槽の枠と飾りを所有する。魚や旅の状態は持たない。 */
export function createTank(scene) {
  const root = new THREE.Group();
  scene.add(root);
  const frame = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(6.8, 4.3, 5.8)),
    new THREE.LineBasicMaterial({ color: 0xa2e5e3, transparent: true, opacity: 0.3 }),
  );
  frame.position.set(0, 0.35, -1.7);
  root.add(frame);
  const ornaments = new THREE.Group();
  root.add(ornaments);
  let previousDecor;
  function clear() {
    ornaments.traverse((item) => {
      item.geometry?.dispose();
      item.material?.dispose();
    });
    ornaments.clear();
  }
  function set(config) {
    if (config.decor === previousDecor) return;
    previousDecor = config.decor;
    clear();
    if (!['coral', 'rocks'].includes(config.decor)) return;
    for (let i = 0; i < 7; i++) {
      const coral = config.decor === 'coral';
      const mesh = new THREE.Mesh(
        coral
          ? new THREE.CylinderGeometry(0.07, 0.13, 0.5 + (i % 3) * 0.22, 7)
          : new THREE.IcosahedronGeometry(0.3 + (i % 3) * 0.12, 1),
        new THREE.MeshStandardMaterial({
          color: coral ? [0xed9e95, 0xd9c4a3, 0xd8acbc][i % 3] : 0x7b9298,
          roughness: 0.9,
        }),
      );
      mesh.position.set((i % 2 ? -1 : 1) * (2.1 + (i % 3) * 0.23), -1.35, -0.5 - (i % 4) * 0.55);
      mesh.rotation.z = coral ? (i % 2 ? -0.25 : 0.3) : i;
      ornaments.add(mesh);
    }
  }
  return {
    set,
    show(value) {
      root.visible = value;
    },
  };
}
