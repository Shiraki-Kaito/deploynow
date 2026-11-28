import * as THREE from 'three';
import { decorationsFor, TANK_FLOOR } from './tank-layout.js';

function ornament(type) {
  const group = new THREE.Group();
  const material = new THREE.MeshStandardMaterial({
    color: type === 'rock' ? 0x7b9298 : type === 'coral' ? 0xeaa297 : 0x448c78,
    roughness: 0.85,
    side: THREE.DoubleSide,
  });
  const add = (geometry, position, scale, rotation = 0) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(...position);
    mesh.scale.set(...scale);
    mesh.rotation.z = rotation;
    group.add(mesh);
    return mesh;
  };
  if (type === 'rock') {
    add(new THREE.IcosahedronGeometry(1, 1), [0, 0.38, 0], [0.47, 0.42, 0.36], 0.15);
    add(new THREE.IcosahedronGeometry(1, 1), [0.24, 0.14, 0.12], [0.19, 0.2, 0.22]);
  } else if (type === 'coral') {
    const branch = (from, to, radius) => {
      const start = new THREE.Vector3(...from),
        end = new THREE.Vector3(...to);
      const delta = end.clone().sub(start);
      const mesh = add(
        new THREE.CylinderGeometry(radius * 0.65, radius, delta.length(), 8),
        start.clone().add(end).multiplyScalar(0.5).toArray(),
        [1, 1, 1],
      );
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize());
      add(new THREE.SphereGeometry(radius * 0.7, 8, 6), to, [1, 1, 1]);
    };
    // 一本の根元から、太さを変えながら連続して分岐させる。
    for (let i = 0; i < 5; i++) {
      const angle = (i * Math.PI * 2) / 5;
      const root = [0, 0, 0],
        joint = [Math.cos(angle) * 0.12, 0.5 + 0.04 * i, Math.sin(angle) * 0.12];
      const tip = [Math.cos(angle) * 0.24, 0.95 + 0.05 * (i % 3), Math.sin(angle) * 0.24];
      branch(root, joint, 0.045);
      branch(joint, tip, 0.035);
      branch(joint, [Math.cos(angle + 0.6) * 0.32, 0.85, Math.sin(angle + 0.6) * 0.32], 0.027);
      branch(tip, [tip[0] * 0.8, tip[1] + 0.15, tip[2] * 0.8], 0.022);
    }
  } else {
    for (let i = 0; i < 5; i++) {
      const height = 1.1 + (i % 3) * 0.2;
      const geometry = new THREE.PlaneGeometry(0.2, height, 1, 12);
      const vertices = geometry.attributes.position;
      for (let vertex = 0; vertex < vertices.count; vertex++) {
        const t = THREE.MathUtils.clamp((vertices.getY(vertex) + height / 2) / height, 0, 1);
        vertices.setX(
          vertex,
          vertices.getX(vertex) * Math.pow(Math.sin(Math.PI * t), 0.6) +
            Math.sin(t * 5 + i) * 0.06 * t,
        );
        vertices.setZ(vertex, Math.sin(t * 4 + i) * 0.06 * t);
      }
      geometry.computeVertexNormals();
      const blade = add(
        geometry,
        [(i - 2) * 0.09, height / 2, Math.sin(i) * 0.1],
        [1, 1, 1],
        (i - 2) * 0.12,
      );
      blade.userData.sway = i * 1.7;
      blade.userData.baseAngle = blade.rotation.z;
    }
  }
  return group;
}
/** 飾りの描画と資源を所有し、配置変更は同じオブジェクトへ反映する。 */
export function createTank(scene) {
  const root = new THREE.Group();
  scene.add(root);
  const box = new THREE.BoxGeometry(6.8, 4.3, 5.8);
  const frame = new THREE.LineSegments(
    new THREE.EdgesGeometry(box),
    new THREE.LineBasicMaterial({ color: 0xa2e5e3, transparent: true, opacity: 0.3 }),
  );
  box.dispose();
  frame.position.set(0, 0.35, -1.7);
  root.add(frame);
  const objects = new Map();
  function remove(object) {
    const materials = new Set();
    object.traverse((part) => {
      part.geometry?.dispose();
      if (part.material) materials.add(part.material);
    });
    for (const material of materials) material.dispose();
    root.remove(object);
  }
  return {
    setBounds(water) {
      frame.scale.set(
        (water.maxX - water.minX) / 6.8,
        (water.maxY - TANK_FLOOR) / 4.3,
        (water.maxZ - water.minZ) / 5.8,
      );
      frame.position.set(
        (water.maxX + water.minX) / 2,
        (water.maxY + TANK_FLOOR) / 2,
        (water.maxZ + water.minZ) / 2,
      );
    },
    set(home) {
      const items = decorationsFor(home),
        ids = new Set(items.map((item) => item.id));
      for (const [id, object] of objects)
        if (!ids.has(id)) {
          remove(object);
          objects.delete(id);
        }
      for (const item of items) {
        let object = objects.get(item.id);
        if (object && object.userData.type !== item.type) {
          remove(object);
          objects.delete(item.id);
          object = null;
        }
        if (!object) {
          object = ornament(item.type);
          object.userData.type = item.type;
          objects.set(item.id, object);
          root.add(object);
        }
        object.position.set(item.x, TANK_FLOOR, item.z);
        object.scale.setScalar(item.scale);
        object.rotation.y = THREE.MathUtils.degToRad(item.rotation);
      }
    },
    update(seconds) {
      for (const object of objects.values())
        object.traverse((part) => {
          if (part.userData.sway !== undefined)
            part.rotation.z =
              part.userData.baseAngle + Math.sin(seconds * 0.9 + part.userData.sway) * 0.07;
        });
    },
    show(value) {
      root.visible = value;
    },
  };
}
