import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import {
  TankNavigation,
  bodyEnvelope,
  advanceAlongRoute,
  distance3,
  obstacleKey,
} from '../public/js/tank-navigation.js';
import { presetDecorations } from '../public/js/tank-layout.js';
const ids = readdirSync(new URL('../public/fish/', import.meta.url))
  .filter((name) => name.endsWith('.glb'))
  .map((name) => name.slice(0, -4));
function envelope(id, size) {
  const bytes = readFileSync(new URL(`../public/fish/${id}.glb`, import.meta.url));
  const gltf = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)));
  const accessor = gltf.accessors[gltf.meshes[0].primitives[0].attributes.POSITION];
  const swim = gltf.nodes.find((node) => node.extras?.swim).extras.swim;
  // 元モデルは+Xが頭、画面のLODはY軸へ-90度回転する。
  const mid = accessor.min.map((v, i) => (v + accessor.max[i]) / 2);
  const low = accessor.min.map((v, i) => v - mid[i]),
    high = accessor.max.map((v, i) => v - mid[i]);
  const view = gltf.bufferViews[accessor.bufferView];
  const binaryStart = 20 + bytes.readUInt32LE(12) + 8;
  let radial = 0;
  for (let i = 0; i < accessor.count; i++) {
    const offset =
      binaryStart +
      (view.byteOffset || 0) +
      (accessor.byteOffset || 0) +
      i * (view.byteStride || 12);
    radial = Math.max(
      radial,
      Math.hypot(bytes.readFloatLE(offset) - mid[0], bytes.readFloatLE(offset + 8) - mid[2]),
    );
  }
  const bounds = {
    radial,
    min: { x: -high[2], y: low[1], z: low[0] },
    max: { x: -low[2], y: high[1], z: high[0] },
  };
  return bodyEnvelope(bounds, (2.15 / swim.length) * size, id.startsWith('manta') ? 0.26 : 0.12);
}
const center = { id: 'center', type: 'coral', x: 0, z: 0, scale: 1.8, rotation: 0 };
test('飾りの回転と識別子変更は航路を保ち、回避範囲の変更は再計算する', () => {
  const original = [center];
  const rotated = [{ ...center, id: 'renamed', rotation: 125 }];
  assert.equal(obstacleKey(original), obstacleKey(rotated));
  assert.equal(obstacleKey(original), obstacleKey([{ ...center, color: '#af7ac5' }]));
  const body = { radius: 0.5, halfHeight: 0.2 };
  assert.deepEqual(
    new TankNavigation(original, body).nodes,
    new TankNavigation(rotated, body).nodes,
  );
  for (const change of [{ x: 1 }, { z: -1 }, { scale: 0.8 }, { type: 'rock' }])
    assert.notEqual(obstacleKey(original), obstacleKey([{ ...center, ...change }]));
  assert.notEqual(obstacleKey(original), obstacleKey([]));
});
for (const id of ids)
  for (const size of [0.55, 1.6])
    test(`${id} ${size}: 成長と最大サイズでも急浮上せず、体全体の余白を保って到達`, () => {
      const nav = new TankNavigation([...presetDecorations('garden'), center], envelope(id, size));
      assert.ok(nav.nodes.length, JSON.stringify(nav.body));
      let position = nav.nearest({ x: -1.2, y: 0.1, z: -1.5 });
      const route = nav.route(position, { x: 1, y: 0.1, z: 0.85 });
      assert.ok(route.length, JSON.stringify({ body: nav.body, position }));
      const destination = route.at(-1),
        speed = 0.8,
        dt = 1 / 60;
      for (let frame = 0; frame < 3000; frame++) {
        const previous = position;
        position = advanceAlongRoute(previous, route, dt, speed, nav);
        assert.ok(nav.segmentSafe(previous, position), 'フレーム間でも飾りを横切らない');
        assert.ok(distance3(previous, position) <= speed * dt + 1e-8, '速度の上限');
        assert.ok(Math.abs(previous.y - position.y) <= 0.3 * dt + 1e-8, '高さの押し出しをしない');
      }
      assert.ok(distance3(position, destination) < 0.07, JSON.stringify({ position, destination }));
    });
test('始点・終点が安全でも間にある岩を線分検査で拒否する', () => {
  const nav = new TankNavigation([{ ...center, type: 'rock' }], { radius: 0.3, halfHeight: 0.2 });
  assert.equal(nav.segmentSafe({ x: -2, y: -0.5, z: 0 }, { x: 2, y: -0.5, z: 0 }), false);
  assert.equal(nav.segmentSafe({ x: -2, y: 1, z: 0 }, { x: 2, y: 1, z: 0 }), true);
});
test('泳げる空間がない場合は押し出さず、空の経路を返す', () => {
  const nav = new TankNavigation([{ ...center, scale: 100 }], { radius: 0.3, halfHeight: 0.2 });
  assert.equal(nav.nearest({ x: 0, y: 0, z: 0 }), null);
  assert.deepEqual(nav.route({ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }), []);
});
