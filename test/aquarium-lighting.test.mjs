import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createAquariumLighting } from '../public/js/aquarium-lighting.js';
test('月明かりへ滑らかに変わり、昼へ戻すと明るさと水の色も復元する', () => {
  const scene = {
      background: new THREE.Color(0x167e98),
      fog: { color: new THREE.Color(0x167e98) },
    },
    sun = new THREE.DirectionalLight(0xffe1b5, 3.5),
    ambient = new THREE.HemisphereLight(0xc3f6ff, 0x20535e, 2.3),
    fill = new THREE.DirectionalLight(0xe6f1f4, 0.85),
    rim = new THREE.DirectionalLight(0x43d5e6, 2),
    rays = { value: 1 },
    caustics = { value: 1 },
    renderer = { toneMappingExposure: 1.15 };
  const lighting = createAquariumLighting({
    scene,
    sun,
    ambient,
    fill,
    rim,
    rays,
    caustics,
    renderer,
  });
  const original = scene.background.clone();
  lighting.set('moon', 0x167e98);
  assert.equal(scene.background.getHex(), original.getHex());
  lighting.update(0.05);
  assert.ok(sun.intensity < 3.5 && sun.intensity > 1);
  assert.ok(rays.value < 1 && rays.value > 0.5);
  for (let i = 0; i < 300; i++) lighting.update(1 / 60);
  const night = scene.background.r + scene.background.g + scene.background.b;
  assert.ok(night < original.r + original.g + original.b);
  assert.ok(fill.intensity > 0.5);
  assert.ok(scene.fog.color.equals(scene.background));
  lighting.set('day', 0x167e98);
  for (let i = 0; i < 300; i++) lighting.update(1 / 60);
  assert.ok(Math.abs(sun.intensity - 3.5) < 0.001);
  assert.equal(scene.background.getHex(), original.getHex());
  assert.ok(Math.abs(rays.value - 1) < 0.001);
  lighting.set('auto', 0x167e98, 0, 12 * 3600000);
  for (let i = 0; i < 300; i++) lighting.update(1 / 60, 20 * 3600000);
  assert.ok(Math.abs(sun.intensity - 0.6) < 0.001, '開いたままでも夜へ切り替わる');
  lighting.set('auto', 0x167e98, 150, 20 * 3600000);
  for (let i = 0; i < 300; i++) lighting.update(1 / 60, 20 * 3600000);
  assert.ok(Math.abs(sun.intensity - 2) < 0.001, '移動先の経度では朝の光になる');
  lighting.setLongitude(-120);
  for (let i = 0; i < 300; i++) lighting.update(1 / 60, 20 * 3600000);
  assert.ok(
    Math.abs(sun.intensity - 3.5) < 0.001,
    '海域を再設定せず経度だけ更新しても昼夜が追従する',
  );
  lighting.set('day', 0x167e98);
  for (let i = 0; i < 300; i++) lighting.update(1 / 60, 0);
  assert.ok(Math.abs(sun.intensity - 3.5) < 0.001, '固定照明に戻すと時刻に影響されない');
  lighting.setDepth(65);
  for (let i = 0; i < 1800; i++) lighting.update(1 / 60, 0);
  assert.ok(sun.intensity < 2, '深度で直射光が弱くなる');
  assert.ok(fill.intensity >= 0.8 && ambient.intensity >= 1, '深い海でも観察用の光を残す');
  assert.ok(rays.value < 0.6 && caustics.value < 0.6);
  lighting.setDepth(8);
  for (let i = 0; i < 1800; i++) lighting.update(1 / 60, 0);
  assert.ok(Math.abs(sun.intensity - 3.5) < 0.01, '浅い水槽へ戻ると明るさが復元する');
  assert.throws(() => lighting.setDepth(NaN), TypeError);
});
