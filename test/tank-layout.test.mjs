import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateDecorations,
  presetDecorations,
  swimTarget,
  clearDecorations,
  DECOR_TYPES,
  TANK_FLOOR,
} from '../public/js/tank-layout.js';
import { createPet, setHome } from '../src/server/domain.js';
const item = { id: 'one', type: 'coral', x: 0, z: 0, scale: 1.8, rotation: 45 };
test('配置の位置・倍率・回転を保存し、不正入力で元の設定を変えない', () => {
  const pet = createPet('layout', 0);
  setHome(pet, { decorations: [item] }, 1);
  assert.deepEqual(pet.home.decorations, [item]);
  const before = structuredClone(pet);
  for (const bad of [
    { ...item, x: Infinity },
    { ...item, scale: 2 },
    { ...item, rotation: -1 },
    { ...item, type: 'script' },
    { ...item, z: 2 },
  ]) {
    assert.throws(() => setHome(pet, { sand: 'dark', decorations: [bad] }, 2));
    assert.deepEqual(pet, before);
  }
  assert.throws(() => validateDecorations([item, item]));
  assert.throws(() =>
    validateDecorations(Array.from({ length: 19 }, (_, i) => ({ ...item, id: String(i) }))),
  );
  setHome(pet, { decorations: [] }, 3);
  assert.deepEqual(pet.home.decorations, []);
});
test('旧プリセットは独立した編集可能な配置へ変換できる', () => {
  for (const preset of ['garden', 'coral', 'rocks', 'minimal']) {
    const items = presetDecorations(preset);
    assert.deepEqual(validateDecorations(items), items);
    if (items.length) {
      items[0].scale = 1.8;
      assert.notEqual(presetDecorations(preset)[0].scale, 1.8);
    }
  }
});
test('障害物のない経路は変えず、進路上の飾りを避けて目的地へ到達する', () => {
  const start = { x: -2, y: 0, z: 0 },
    target = { x: 2, y: 0, z: 0 },
    clearance = 0.3;
  assert.deepEqual(swimTarget(start, target, [], clearance), target);
  let position = { ...start },
    detour = false;
  for (let i = 0; i < 1800; i++) {
    const next = swimTarget(position, target, [item], clearance);
    position = clearDecorations(
      Object.fromEntries(
        ['x', 'y', 'z'].map((key) => [key, position[key] + (next[key] - position[key]) * 0.02]),
      ),
      [item],
      clearance,
    );
    assert.ok(Object.values(position).every(Number.isFinite));
    const inside =
      Math.hypot(position.x, position.z) < DECOR_TYPES.coral.radius * item.scale + clearance;
    if (inside)
      assert.ok(position.y >= TANK_FLOOR + DECOR_TYPES.coral.height * item.scale + clearance);
    detour ||= Math.abs(position.z) > 0.1 || position.y > 0.3;
  }
  assert.ok(detour);
  assert.ok(Math.hypot(position.x - target.x, position.z - target.z) < 0.05);
});
test('最大サイズの飾りを重ねても安全余白を維持する', () => {
  const items = Object.keys(DECOR_TYPES).map((type, i) => ({ ...item, id: String(i), type }));
  const safe = clearDecorations({ x: 0, y: 0, z: 0 }, items, 0.56);
  for (const decoration of items)
    assert.ok(safe.y >= TANK_FLOOR + DECOR_TYPES[decoration.type].height * 1.8 + 0.56);
});
