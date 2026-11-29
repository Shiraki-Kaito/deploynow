import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  SEA_GUIDES,
  globeFitDistance,
  voyageEnvironment,
  voyageNeighbors,
} from '../public/js/voyage.js';
import { SEA_PLACES, positionOnJourney } from '../public/js/world.js';
import { markerPixels } from '../public/js/fish-marker.js';
import { createSeaHabitat } from '../public/js/sea-habitat.js';

test('縦長・横長の最大ズームでも大気まで画角内に収まる', () => {
  for (const aspect of [0.3, 0.5, 1, 1.5, 3, 5]) {
    const distance = globeFitDistance(36, aspect);
    const radiusAngle = Math.asin(1.025 / distance);
    assert.ok(radiusAngle < (18 * Math.PI) / 180);
    assert.ok(radiusAngle < Math.atan(Math.tan((18 * Math.PI) / 180) * aspect));
  }
});
test('地図と海中の現在地は同じ旅の時計に追従し、終端で止まる', () => {
  const pet = {
    journey: {
      points: [
        [129, 25],
        [0, 81],
      ],
      cumulative: [0, 1000],
      startedAt: 100,
      durationMs: 1000,
    },
  };
  for (const now of [0, 100, 500, 1100, 3000]) {
    const environment = voyageEnvironment(pet, now);
    assert.deepEqual(environment.point, positionOnJourney(pet.journey, now));
    assert.ok(environment.sea.biome);
    assert.equal(environment.home, undefined);
  }
  assert.equal(voyageEnvironment(pet, 1100).sea.id, 'arctic');
});
test('共有ペットだけに名前があり、水槽にいる他人の子は海中に出ない', () => {
  const shared = [
    { id: 'one', name: 'なみ', phase: 'outbound', species: 'manta' },
    { id: 'two', name: 'しお', phase: 'home', species: 'aji' },
  ];
  const result = voyageNeighbors(shared, 'reef');
  assert.equal(result.filter((pet) => !pet.wild).length, 1);
  assert.equal(result[0].name, 'なみ');
  assert.ok(result.filter((pet) => pet.wild).every((pet) => pet.name === undefined));
  assert.deepEqual(shared[0], { id: 'one', name: 'なみ', phase: 'outbound', species: 'manta' });
  assert.equal(
    voyageNeighbors(
      Array.from({ length: 10 }, (_, id) => ({ id, phase: 'outbound' })),
      'blue',
    ).length,
    6,
  );
});
test('魚・サメ・マンタ・クジラ・クラゲのドット絵が区別でき、色と泳動を反映する', () => {
  const species = [
    'aji',
    'great_white',
    'hammerhead',
    'whale_shark',
    'zebra_shark',
    'manta',
    'humpback',
    'jellyfish',
  ];
  const images = species.map((species) => markerPixels({ species }));
  assert.equal(new Set(images.map(JSON.stringify)).size, species.length);
  for (const pixels of images) {
    assert.ok(pixels.length > 30);
    assert.ok(pixels.every(({ x, y }) => x >= 0 && x < 32 && y >= 0 && y < 24));
  }
  assert.notDeepEqual(markerPixels({ species: 'aji' }, 0), markerPixels({ species: 'aji' }, 1));
  assert.ok(
    markerPixels({ species: 'aji', color: '#f08080', tint: 1 }).some(
      (pixel) => pixel.color === '#f08080',
    ),
  );
});
test('全16海域に写真と解説があり、海中配置は切替・非表示・再表示できる', () => {
  assert.deepEqual(
    SEA_GUIDES.map((g) => g.id),
    SEA_PLACES.map((p) => p.id),
  );
  const scene = new THREE.Scene();
  const habitat = createSeaHabitat(scene);
  for (const guide of SEA_GUIDES) {
    assert.ok(guide.description.length > 15 && guide.photo.src && guide.photo.url);
    habitat.set(guide, true);
    habitat.update(10);
    scene.updateMatrixWorld(true);
    assert.ok(scene.children.some((child) => child.visible));
    // 大きな魚も泳ぐ中央の通路を、背景の飾りで塞がない。
    scene.traverse((part) => {
      if (part.userData.decorationId) {
        const bounds = new THREE.Box3().setFromObject(part);
        assert.ok(bounds.min.x > 3 || bounds.max.x < -3);
      }
    });
    habitat.set(guide, false);
    assert.ok(scene.children.every((child) => !child.visible));
    habitat.set(guide, true);
    assert.ok(scene.children.some((child) => child.visible));
  }
});
