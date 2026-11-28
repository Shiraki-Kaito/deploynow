import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateDecorations,
  presetDecorations,
  translatedDecoration,
} from '../public/js/tank-layout.js';
import { createPet, setHome } from '../src/server/domain.js';
const item = { id: 'one', type: 'coral', x: 0, z: 0, scale: 1.8, rotation: 45 };

test('飾りの色は任意の6桁カラーとして保存し、不正な色では設定を変えない', () => {
  const pet = createPet('color', 0);
  setHome(pet, { decorations: [{ ...item, color: '#AF7AC5' }] }, 1);
  assert.equal(pet.home.decorations[0].color, '#af7ac5');
  const before = structuredClone(pet);
  for (const color of ['red', '#fff', '#12345678', '', null, 123, {}]) {
    assert.throws(() => setHome(pet, { decorations: [{ ...item, color }] }, 2));
    assert.deepEqual(pet, before);
  }
  setHome(pet, { decorations: [item] }, 3);
  assert.deepEqual(pet.home.decorations, [item]);
});
test('配置の移動は元の位置からの差分を保ち、端では範囲外へ出ない', () => {
  const origin = { x: 1.2, z: -2.3 };
  assert.deepEqual(translatedDecoration(origin, 0, 0), origin);
  assert.deepEqual(translatedDecoration(origin, 0.2, -0.1), { x: 1.4, z: -2.4 });
  assert.deepEqual(translatedDecoration(origin, 10, -10), { x: 2.8, z: -4 });
  assert.deepEqual(translatedDecoration(origin, -10, 10), { x: -2.8, z: 0.6 });
  assert.deepEqual(origin, { x: 1.2, z: -2.3 });
});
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
