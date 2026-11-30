import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { attachFishShadows, enableSceneryShadows } from '../public/js/ocean-shadows.js';
import { departureState } from '../public/js/voyage.js';

test('出発表示は保存済みの目的地・帰路・通信中を区別する', () => {
  const pet = {
    phase: 'outbound',
    journey: {
      points: [
        [130, 20],
        [140, 30],
      ],
    },
  };
  assert.deepEqual(departureState(pet, [140, 30]), {
    disabled: true,
    label: '✓ この海へ向かっています',
  });
  assert.equal(departureState(pet, [141, 30]).disabled, false);
  assert.equal(departureState({ ...pet, phase: 'returning' }, [140, 30]).disabled, false);
  assert.equal(departureState({ ...pet, phase: 'home' }, [140, 30]).disabled, false);
  assert.deepEqual(departureState(pet, [141, 30], true), {
    disabled: true,
    label: '行き先を設定しています…',
  });
});
test('泳動の深度描画は同じ時間uniformを共有し、影の専用資源を解放する', () => {
  const object = new THREE.Group();
  const material = new THREE.MeshStandardMaterial({ alphaTest: 0.5 });
  const time = { value: 0 };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.swimTime = time;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      'vec3 transformed=position+vec3(swimTime);',
    );
    shader.fragmentShader = 'unused appearance fragment';
  };
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(), material);
  object.add(mesh);
  let disposed = 0;
  const actor = attachFishShadows({
    object,
    dispose() {
      disposed++;
    },
  });
  const shader = {
    uniforms: {},
    vertexShader: THREE.ShaderLib.depth.vertexShader,
    fragmentShader: THREE.ShaderLib.depth.fragmentShader,
  };
  mesh.customDepthMaterial.onBeforeCompile(shader);
  time.value = 3;
  assert.equal(shader.uniforms.swimTime.value, 3);
  assert.equal(shader.fragmentShader, THREE.ShaderLib.depth.fragmentShader);
  assert.equal(mesh.customDepthMaterial.alphaTest, 0.5);
  assert.ok(mesh.castShadow && mesh.receiveShadow);
  mesh.customDepthMaterial.addEventListener('dispose', () => disposed++);
  actor.dispose();
  assert.equal(disposed, 2);
});
test('透明な接地影やクラゲへ不透明な実影を追加しない', () => {
  const root = new THREE.Group();
  const clear = new THREE.Mesh(
    new THREE.PlaneGeometry(),
    new THREE.MeshStandardMaterial({ transparent: true }),
  );
  const rock = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
  root.add(clear, rock);
  enableSceneryShadows(root);
  assert.equal(clear.castShadow, false);
  assert.equal(rock.castShadow, true);
});
