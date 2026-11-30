import * as THREE from 'three';

/** 航路の脇に置く、肋骨・折れた甲板・傾いたマストの沈没船。 */
export function createShipwreck() {
  const root = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0x42605a, roughness: 1 });
  const rust = new THREE.MeshStandardMaterial({ color: 0x74614a, roughness: 0.95 });
  function beam(x, y, z, width, height, depth, material = wood) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
    mesh.position.set(x, y, z);
    root.add(mesh);
    return mesh;
  }
  // 船底を砂へ半分沈め、開いた船体の中を見通せるようにする。
  beam(0, 0.15, 0, 1.8, 0.24, 6.8);
  for (let i = 0; i < 9; i++) {
    const z = -3.2 + i * 0.8;
    const width = 1.1 * Math.sin(((i + 1) / 10) * Math.PI);
    for (const side of [-1, 1]) {
      beam(side * width, 0.75, z, 0.16, 1.4, 0.18).rotation.z = side * -0.22;
      if (i < 5) beam(side * width, 1.22, z, 0.16, 0.3, 0.85);
    }
    if (i % 3 !== 0) beam(0, 0.65, z, width * 2, 0.12, 0.45);
  }
  beam(0.1, 2.15, -0.7, 0.18, 3.9, 0.18, rust).rotation.z = -0.2;
  beam(0.45, 3.1, -0.7, 2.6, 0.12, 0.12, rust).rotation.z = 0.12;
  for (let i = 0; i < 5; i++) {
    const growth = new THREE.Mesh(
      new THREE.SphereGeometry(0.25, 7, 5),
      new THREE.MeshStandardMaterial({ color: i % 2 ? 0x8a9b74 : 0xb98c80, roughness: 1 }),
    );
    growth.position.set(-0.8, 0.55, -2.5 + i);
    growth.scale.y = 0.6;
    root.add(growth);
  }
  root.rotation.set(0.04, 0.25, 0.13);
  return root;
}
