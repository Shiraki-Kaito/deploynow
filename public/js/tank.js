import { enableSceneryShadows } from './ocean-shadows.js';
import { naturalSurface } from './natural-surfaces.js';
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { decorationsFor, TANK_FLOOR, DECOR_TYPES } from './tank-layout.js';

/** 同じ材質の静止部品を、外見を変えず一度の描画にまとめる。 */
function mergeStaticParts(group, material) {
  const geometries = group.children.map((part) => {
    part.updateMatrix();
    const geometry = part.geometry.index ? part.geometry.toNonIndexed() : part.geometry.clone();
    return geometry.applyMatrix4(part.matrix);
  });
  const merged = mergeGeometries(geometries);
  for (const geometry of geometries) geometry.dispose();
  if (!merged) throw new Error('水槽の飾りの形状をまとめられませんでした。');
  for (const part of group.children) part.geometry.dispose();
  group.clear();
  group.add(new THREE.Mesh(merged, material));
}

function ornament(type) {
  const group = new THREE.Group();
  const material = new THREE.MeshStandardMaterial({
    color: DECOR_TYPES[type].materialColor,
    roughness: 0.95,
    vertexColors: true,
    side: THREE.DoubleSide,
  });
  naturalSurface(material, type);
  const add = (geometry, position, scale, rotation = 0) => {
    // 素材内の穏やかな明暗を頂点色で付け、均一なプラスチック感を抑える。
    const positions = geometry.attributes.position,
      colors = [];
    for (let i = 0; i < positions.count; i++) {
      const x = positions.getX(i),
        y = positions.getY(i),
        z = positions.getZ(i);
      const grain = Math.sin(x * 19 + y * 11 + z * 23) * Math.sin(x * 31 - z * 17);
      const shade =
        type === 'rock'
          ? 0.7 + grain * 0.12 + Math.max(-0.1, Math.min(0.12, y * 0.1))
          : type === 'coral'
            ? 0.8 + Math.sin(y * 4) * 0.12
            : 0.78 + Math.cos(x * 25) * 0.12;
      colors.push(shade, shade, type === 'kelp' ? shade * 0.85 : shade);
    }
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(...position);
    mesh.scale.set(...scale);
    mesh.rotation.z = rotation;
    group.add(mesh);
    return mesh;
  };
  if (type === 'rock') {
    const rock = new THREE.IcosahedronGeometry(1, 7),
      positions = rock.attributes.position;
    for (let i = 0; i < positions.count; i++) {
      const x = positions.getX(i),
        y = positions.getY(i),
        z = positions.getZ(i);
      const uneven = 0.94 + 0.04 * Math.sin(x * 5 + z * 4) * Math.cos(y * 5 - z * 3);
      // 底を広い面にして、球が砂の上に浮いて見える輪郭を避ける。
      positions.setXYZ(i, x * uneven, Math.max(-0.65, y * uneven), z * uneven);
    }
    // 非共有頂点のまま法線を計算すると、変形後に三角形の面が目立ってしまう。
    // この岩は画像UVを使わないため、同じ位置を共有して陰影だけをなめらかにする。
    rock.deleteAttribute('normal');
    rock.deleteAttribute('uv');
    const smoothRock = mergeVertices(rock);
    rock.dispose();
    smoothRock.computeVertexNormals();
    add(smoothRock, [0, 0.27, 0], [0.47, 0.42, 0.36]);
    add(
      new THREE.IcosahedronGeometry(1, 7).deleteAttribute('uv'),
      [0.24, 0.14, 0.12],
      [0.19, 0.2, 0.22],
    );
  } else if (type === 'coral') {
    const branch = (from, to, radius) => {
      const start = new THREE.Vector3(...from),
        end = new THREE.Vector3(...to);
      const delta = end.clone().sub(start);
      const mesh = add(
        new THREE.CylinderGeometry(radius * 0.65, radius, delta.length(), 12, 3),
        start.clone().add(end).multiplyScalar(0.5).toArray(),
        [1, 1, 1],
      );
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize());
      add(new THREE.SphereGeometry(radius * 0.7, 12, 8), to, [1, 1, 1]);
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
      for (let j = 0; j < 3; j++) {
        const side = angle + (j - 1) * 0.7;
        const origin = [
          joint[0] * 0.5 + tip[0] * 0.5,
          joint[1] * 0.5 + tip[1] * 0.5,
          joint[2] * 0.5 + tip[2] * 0.5,
        ];
        branch(
          origin,
          [Math.cos(side) * 0.28, origin[1] + 0.16 + j * 0.035, Math.sin(side) * 0.28],
          0.015,
        );
      }
    }
  } else {
    for (let i = 0; i < 5; i++) {
      const height = 1.1 + (i % 3) * 0.2;
      const geometry = new THREE.PlaneGeometry(0.2, height, 8, 24);
      const vertices = geometry.attributes.position;
      for (let vertex = 0; vertex < vertices.count; vertex++) {
        const t = THREE.MathUtils.clamp((vertices.getY(vertex) + height / 2) / height, 0, 1);
        if (t < 1e-6) {
          vertices.setXYZ(vertex, 0, -height / 2, 0);
          continue;
        }
        vertices.setX(
          vertex,
          vertices.getX(vertex) * Math.pow(Math.sin(Math.PI * t), 0.6) +
            Math.sin(t * 5 + i) * 0.06 * t,
        );
        vertices.setZ(vertex, (Math.sin(t * 4 + i) * 0.06 + Math.sin(t * 23 + i) * 0.012) * t);
      }
      geometry.computeVertexNormals();
      // 揺れの支点を葉の中心ではなく、砂に付いた根元へ移す。
      geometry.translate(0, height / 2, 0);
      const blade = add(geometry, [(i - 2) * 0.09, 0, Math.sin(i) * 0.1], [1, 1, 1], (i - 2) * 0.1);
      blade.userData.sway = i * 1.7;
      blade.userData.baseAngle = blade.rotation.z;
    }
  }
  if (type !== 'kelp') mergeStaticParts(group, material);
  // 接地部分に柔らかな影を置く。光源シャドウマップを増やさず、浮いて見えるのを防ぐ。
  const shadowSize = 32,
    pixels = new Uint8Array(shadowSize * shadowSize * 4);
  // 岩は面積の広い底に影が隠れやすい。輪郭の外へ柔らかな接地影を残す。
  const shadowDiameter = DECOR_TYPES[type].radius * (type === 'rock' ? 2.2 : 1.4);
  const shadowOpacity = type === 'rock' ? 140 : 90;
  for (let y = 0; y < shadowSize; y++)
    for (let x = 0; x < shadowSize; x++) {
      const radius = Math.hypot(((x + 0.5) / shadowSize) * 2 - 1, ((y + 0.5) / shadowSize) * 2 - 1),
        offset = (y * shadowSize + x) * 4;
      pixels[offset + 3] = Math.round(Math.pow(Math.max(0, 1 - radius), 2) * shadowOpacity);
    }
  const texture = new THREE.DataTexture(pixels, shadowSize, shadowSize);
  texture.needsUpdate = true;
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(shadowDiameter, shadowDiameter),
    new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.015;
  shadow.userData.contactShadow = true;
  group.add(shadow);
  enableSceneryShadows(group);
  return group;
}
/** 飾りの描画と資源を所有し、配置変更は同じオブジェクトへ反映する。 */
export function createTank(scene, options = {}) {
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
  frame.visible = options.frame !== false;
  const objects = new Map();
  let selectedId = null;
  const ringPoints = Array.from(
    { length: 64 },
    (_, i) =>
      new THREE.Vector3(Math.cos((i / 64) * Math.PI * 2), 0, Math.sin((i / 64) * Math.PI * 2)),
  );
  const selectionRing = new THREE.LineLoop(
    new THREE.BufferGeometry().setFromPoints(ringPoints),
    new THREE.LineBasicMaterial({
      color: 0xffe7a3,
      transparent: true,
      opacity: 0.95,
      depthTest: false,
    }),
  );
  selectionRing.renderOrder = 3;
  selectionRing.visible = false;
  root.add(selectionRing);
  function updateSelection() {
    const object = objects.get(selectedId);
    selectionRing.visible = !!object;
    if (object) {
      selectionRing.position.copy(object.position);
      selectionRing.position.y += 0.035;
      selectionRing.scale.setScalar(
        DECOR_TYPES[object.userData.type].radius * object.scale.x * 1.12,
      );
    }
  }
  function remove(object) {
    const materials = new Set();
    object.traverse((part) => {
      part.geometry?.dispose();
      if (part.material) materials.add(part.material);
    });
    for (const material of materials) {
      material.map?.dispose();
      material.dispose();
    }
    root.remove(object);
  }
  return {
    pick(raycaster) {
      if (!root.visible) return null;
      root.updateWorldMatrix(true, true);
      const hit = raycaster
        .intersectObjects([...objects.values()], true)
        .find((entry) => !entry.object.userData.contactShadow);
      if (!hit) return null;
      let object = hit.object;
      while (object.parent && object.parent !== root) object = object.parent;
      return object.userData.decorationId ?? null;
    },
    highlight(id) {
      selectedId = id;
      updateSelection();
    },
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
          object.userData.decorationId = item.id;
          objects.set(item.id, object);
          root.add(object);
        }
        object.position.set(item.x, TANK_FLOOR, item.z);
        object.scale.setScalar(item.scale);
        object.rotation.y = THREE.MathUtils.degToRad(item.rotation);
        object.traverse((part) => {
          if (part.isMesh && !part.userData.contactShadow)
            part.material.color.set(item.color ?? DECOR_TYPES[item.type].materialColor);
        });
      }
      updateSelection();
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
