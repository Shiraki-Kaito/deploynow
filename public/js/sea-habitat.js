import { createSeaGeology } from './sea-geology.js';
import { seaProfile } from './sea-profiles.js';
import { createSeaRelief } from './sea-relief.js';
import { createSeafloorDetails } from './seafloor-details.js';
import * as THREE from 'three';
import { createTank } from './tank.js';
import { createShipwreck } from './sea-landmarks.js';
import { wrapTravelDepth } from './travel-motion.js';
import { createOceanObjectField, createOceanObjectLibrary } from './ocean-objects.js';

/** 水槽と同じサンゴ・海藻を沖の景色として配置し、遊泳域の外に保つ。 */
export function createSeaHabitat(scene, options = {}) {
  const library = createOceanObjectLibrary(options.caustics);
  const tiles = Array.from({ length: 3 }, (_, index) => {
    const root = new THREE.Group();
    scene.add(root);
    return { root, habitat: createHabitatTile(root, index === 0, index, library), index };
  });
  let nextSea = null;
  return {
    setCompact(value) {
      for (const tile of tiles) {
        tile.habitat.setCompact(value);
        options.onMaterials?.(tile.root);
      }
    },
    nearby() {
      let nearest = null;
      for (const tile of tiles) {
        if (!tile.root.visible) continue;
        const feature = tile.habitat.feature();
        if (!feature) continue;
        const point = tile.root.localToWorld(new THREE.Vector3(feature.x, 0, feature.z));
        if (!nearest || point.lengthSq() < nearest.distance)
          nearest = { x: point.x, z: point.z, kind: feature.kind, distance: point.lengthSq() };
      }
      return nearest;
    },
    set(sea, visible) {
      if (visible) nextSea = sea;
      for (const tile of tiles) {
        tile.root.visible = visible;
        if (!visible) continue;
        if (!tile.sea) {
          tile.habitat.set(sea, true);
          tile.sea = sea;
          options.onMaterials?.(tile.root);
        }
        tile.habitat.show();
      }
    },
    update(seconds, distance = 0) {
      library.update(seconds);
      for (const tile of tiles) {
        // 24mの景色を連結。画面の後ろに抜けてから遠方の霧へ戻す。
        if (!tile.root.visible) continue;
        const depth = wrapTravelDepth(distance + tile.index * 24, -24, 48);
        if (tile.depth !== undefined && depth < tile.depth && nextSea) {
          tile.habitat.set(nextSea, true);
          tile.sea = nextSea;
          options.onMaterials?.(tile.root);
        }
        tile.depth = depth;
        tile.root.position.z = depth;
        tile.habitat.update(seconds);
      }
    },
  };
}
function createHabitatTile(scene, hasWreck, index, library) {
  const discoveries = createOceanObjectField(scene, index, library);
  const details = createSeafloorDetails(scene, index * 317);
  const relief = createSeaRelief(scene, index);
  const geology = createSeaGeology(scene, index);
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
  const wreck = createShipwreck();
  wreck.position.set(8.8, -1.6, -12);
  scene.add(wreck);
  let currentSea;
  let key = '';
  return {
    setCompact(value) {
      discoveries.setCompact(value);
      details.setCompact(value);
      relief.setCompact(value);
    },
    feature() {
      if (wreck.visible) return { x: wreck.position.x, z: wreck.position.z, kind: 'wreck' };
      if (currentSea?.biome === 'kelp') return { x: -7.5, z: -8, kind: 'kelp' };
      return null;
    },
    show() {
      ice.visible = currentSea?.biome === 'polar';
      ornaments.show(currentSea?.biome !== 'polar');
      wreck.visible = hasWreck && currentSea?.biome !== 'polar';
    },
    set(sea, visible) {
      currentSea = sea;
      details.set(sea);
      wreck.visible = hasWreck && visible && sea.biome !== 'polar';
      ice.visible = visible && sea.biome === 'polar';
      ornaments.show(visible && sea.biome !== 'polar');
      if (!visible || key === `${sea.id}:${sea.biome}`) return;
      key = `${sea.id}:${sea.biome}`;
      const profile = seaProfile(sea);
      discoveries.set(sea);
      relief.set(sea);
      geology.set(sea);
      ice.scale.y = sea.id === 'southern' ? 1.45 : 1;
      ice.position.y = sea.id === 'southern' ? -1.6 : 0;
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
          type:
            index % 3 === 0 && profile.vegetation !== 'floating'
              ? 'kelp'
              : type === 'kelp'
                ? 'rock'
                : type,
          x: (index % 2 ? 1 : -1) * (7.5 + (index % 4) * 1.1),
          z: -3 - Math.floor(index / 2) * 2.2,
          scale: 0.8 + ((seed + index * 7) % 11) / 10,
          rotation: (seed + index * 47) % 360,
          color:
            '#' +
            (index % 3 === 0 && profile.vegetation !== 'floating'
              ? profile.plant
              : type === 'coral'
                ? profile.coral
                : profile.rock
            )
              .toString(16)
              .padStart(6, '0'),
        })),
      });
    },
    update(seconds) {
      discoveries.updateGround();
      ornaments.update(seconds);
      details.update(seconds);
      relief.update(seconds);
      geology.update(seconds);
    },
  };
}
