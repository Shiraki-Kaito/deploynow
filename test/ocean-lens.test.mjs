import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createOceanLens } from '../public/js/ocean-lens.js';

test('高精度の描画に非対応なら通常描画を維持する', () => {
  const scene = new THREE.Scene(),
    camera = new THREE.Camera();
  let calls = 0;
  const lens = createOceanLens({
    extensions: { has: () => false },
    render(s, c) {
      assert.equal(s, scene);
      assert.equal(c, camera);
      calls++;
    },
  });
  lens.render(scene, camera);
  lens.dispose();
  assert.equal(calls, 1);
});

test('魚の距離をピントに使い、画面サイズ変更と描画先の復帰を扱う', () => {
  const scene = new THREE.Scene(),
    camera = new THREE.PerspectiveCamera(43, 1, 0.05, 65);
  camera.position.z = 5;
  const original = { name: 'previous target' };
  let target = original,
    width = 800,
    firstTarget,
    uniforms,
    shouldFail = false;
  const renderer = {
    extensions: { has: () => true },
    getDrawingBufferSize: (out) => out.set(width, 600),
    getRenderTarget: () => target,
    setRenderTarget: (value) => {
      target = value;
    },
    render(s) {
      if (s === scene) {
        firstTarget = target;
        if (shouldFail) throw new Error('描画失敗');
      } else uniforms = s.children[0].material.uniforms;
    },
  };
  const lens = createOceanLens(renderer);
  lens.render(scene, camera, new THREE.Vector3(0, 0, -2), 2);
  assert.equal(target, original);
  assert.equal(firstTarget.width, 800);
  assert.equal(uniforms.focusDepth.value, 7);
  assert.equal(uniforms.focusRange.value, 2);
  assert.equal(uniforms.tapCount.value, 4);
  const sameTarget = firstTarget;
  width = 1280;
  lens.render(scene, camera, new THREE.Vector3());
  assert.equal(firstTarget, sameTarget);
  assert.equal(firstTarget.width, 1280);
  assert.equal(uniforms.tapCount.value, 8);
  shouldFail = true;
  assert.throws(() => lens.render(scene, camera, new THREE.Vector3()), /描画失敗/);
  assert.equal(target, original);
  let disposed = 0;
  firstTarget.addEventListener('dispose', () => disposed++);
  lens.dispose();
  assert.equal(disposed, 1);
});
