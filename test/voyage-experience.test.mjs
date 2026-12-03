import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { backwardFlow } from '../public/js/travel-motion.js';
import { createSeaHabitat } from '../public/js/sea-habitat.js';
import { createShipwreck } from '../public/js/sea-landmarks.js';
import { historyOverview } from '../public/js/travel-journal.js';

test('背景の移動は四方向・斜めの魚の進行方向と正確に逆向き', () => {
  for (const heading of [0, Math.PI / 2, Math.PI, -Math.PI / 2, -0.9]) {
    const flow = backwardFlow(heading, 2);
    assert.ok(Math.abs(flow.x * Math.sin(heading) + flow.z * Math.cos(heading) + 2) < 1e-12);
    assert.ok(Math.abs(Math.hypot(flow.x, flow.z) - 2) < 1e-12);
  }
});
test('水槽から初めて旅へ入っても背景を生成し、海域変更は遠方のタイルから行う', () => {
  const scene = new THREE.Scene();
  const habitat = createSeaHabitat(scene);
  const reef = { id: 'okinawa', biome: 'reef' },
    polar = { id: 'arctic', biome: 'polar' };
  habitat.set(reef, false);
  habitat.update(0, 0);
  habitat.set(reef, true);
  const decorations = [];
  scene.traverse((part) => {
    if (part.userData.decorationId) decorations.push(part);
  });
  assert.ok(decorations.length > 0);
  const shapes = decorations.map((part) => part.uuid);
  habitat.set(polar, true);
  const after = [];
  scene.traverse((part) => {
    if (part.userData.decorationId) after.push(part.uuid);
  });
  assert.deepEqual(after, shapes, '現在の景色をその場で作り直さない');
  for (let distance = 1; distance <= 80; distance++) habitat.update(distance, distance);
  const visibleIce = [];
  scene.traverse((part) => {
    if (part.isMesh && part.geometry.type === 'IcosahedronGeometry' && part.parent.visible)
      visibleIce.push(part);
  });
  assert.ok(visibleIce.length >= 12);
  habitat.set(polar, false);
  assert.ok(scene.children.every((part) => !part.visible));
  const buffers = [];
  scene.traverse((part) => {
    if (part.instanceMatrix) buffers.push(part.instanceMatrix);
    if (part.geometry?.attributes.position) buffers.push(part.geometry.attributes.position);
  });
  const versions = buffers.map((buffer) => buffer.version);
  const positions = scene.children.map((part) => part.position.clone());
  habitat.update(200, 200);
  assert.deepEqual(
    buffers.map((buffer) => buffer.version),
    versions,
    '非表示の景観をGPUへ再送しない',
  );
  assert.deepEqual(
    scene.children.map((part) => part.position),
    positions,
    '非表示の景観を動かさない',
  );
  habitat.set(polar, true);
  habitat.update(201, 201);
  assert.notDeepEqual(
    scene.children.map((part) => part.position),
    positions,
    '再表示で旅を再開する',
  );
});
test('沈没船は有限の形状で、航路脇へ置くと中央を塞がない', () => {
  const wreck = createShipwreck();
  wreck.position.set(8.8, -1.6, -12);
  const box = new THREE.Box3().setFromObject(wreck);
  assert.ok(box.min.x > 3 && Number.isFinite(box.max.y));
  let meshes = 0,
    vertices = 0;
  wreck.traverse((part) => {
    if (!part.isMesh) return;
    meshes++;
    vertices += part.geometry.attributes.position.count;
    for (const attribute of ['position', 'normal'])
      assert.ok(part.geometry.attributes[attribute].array.every(Number.isFinite));
  });
  assert.ok(meshes <= 5, '細部を材質ごとにまとめ、描画呼び出しを抑える');
  assert.ok(vertices > 10000, '船体の曲面と細部の形状を保持する');
});
test('訪れた海のスタンプを重複させず、出航と出会いを区別する', () => {
  const events = [
    { type: 'arrival', text: '沖縄の海へ到着' },
    { type: 'arrival', text: '沖縄の海へ到着' },
    { type: 'departure', text: 'ハワイの海へ' },
    { type: 'encounter', text: '海で出会った' },
  ];
  const overview = historyOverview(events);
  assert.deepEqual(
    overview.visited.map((sea) => sea.id),
    ['okinawa'],
  );
  assert.equal(overview.encounters, 1);
  assert.equal(overview.arrivals, 2);
  assert.deepEqual(historyOverview([]).visited, []);
});
