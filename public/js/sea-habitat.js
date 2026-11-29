import * as THREE from 'three';
import { createTank } from './tank.js';
import { wrapTravelDepth } from './travel-motion.js';

/** 水槽と同じサンゴ・海藻を沖の景色として配置し、遊泳域の外に保つ。 */
export function createSeaHabitat(scene) {
  const tiles = Array.from({ length: 3 }, (_, index) => {
    const root = new THREE.Group();
    scene.add(root);
    return { root, habitat: createHabitatTile(root), index };
  });
  return {
    set(sea, visible) {
      for (const tile of tiles) {
        tile.root.visible = visible;
        tile.habitat.set(sea, visible);
      }
    },
    update(seconds, distance = 0) {
      for (const tile of tiles) {
        // 24mの景色を連結。画面の後ろに抜けてから遠方の霧へ戻す。
        tile.root.position.z = wrapTravelDepth(distance + tile.index * 24, -24, 48);
        tile.habitat.update(seconds);
      }
    },
  };
}
function createHabitatTile(scene) {
  const ornaments = createTank(scene, { frame: false });
  const ice = new THREE.Group();
  const geometry = new THREE.IcosahedronGeometry(1, 1);
  const material = new THREE.MeshStandardMaterial({
    color: 0xc1e5ec,
    roughness: 0.7,
    flatShading: true,
  });
  for (let i = 0; i < 12; i++) {
    const piece = new THREE.Mesh(geometry, material);
    piece.position.set(((i % 4) - 1.5) * 5, 5.5 + Math.sin(i) * 0.5, -3 - Math.floor(i / 4) * 6);
    piece.scale.set(3.2, 0.65, 3);
    piece.rotation.y = i * 0.8;
    ice.add(piece);
  }
  scene.add(ice);
  ice.visible = false;
  ornaments.show(false);
  let key = '';
  return {
    set(sea, visible) {
      ice.visible = visible && sea.biome === 'polar';
      ornaments.show(visible && sea.biome !== 'polar');
      if (!visible || key === `${sea.id}:${sea.biome}`) return;
      key = `${sea.id}:${sea.biome}`;
      const seed = [...sea.id].reduce((n, c) => n + c.charCodeAt(0), 0);
      const type =
        sea.biome === 'reef'
          ? 'coral'
          : sea.biome === 'kelp' || sea.id === 'sargasso'
            ? 'kelp'
            : 'rock';
      ornaments.set({
        decorations: Array.from({ length: 16 }, (_, index) => ({
          id: `habitat-${index}`,
          type,
          x: (index % 2 ? 1 : -1) * (7.5 + (index % 4) * 1.1),
          z: -3 - Math.floor(index / 2) * 2.2,
          scale: 0.8 + ((seed + index * 7) % 11) / 10,
          rotation: (seed + index * 47) % 360,
          color:
            type === 'coral'
              ? ['#db9d8b', '#d3b16f', '#b78eae'][(index + seed) % 3]
              : type === 'kelp'
                ? sea.id === 'sargasso'
                  ? '#b4a260'
                  : '#558f68'
                : '#607d88',
        })),
      });
    },
    update(seconds) {
      ornaments.update(seconds);
    },
  };
}
