import * as THREE from 'three';
import { SPECIES, loadActor, applyAppearance } from './actors.js';

const motions = [
  'swim',
  'power',
  'turn',
  'hover',
  'range',
  'bite',
  'hooked',
  'tired',
  'air',
  'landed',
];
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(256, 256);
renderer.setClearColor('#102b38');
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.35;
document.querySelector('#stage').append(renderer.domElement);
const scene = new THREE.Scene();
scene.add(new THREE.HemisphereLight('#c9e4f2', '#536168', 2.1));
const light = new THREE.DirectionalLight('#fff2dc', 3);
light.position.set(2, 5, 3);
scene.add(light);
const camera = new THREE.PerspectiveCamera(36, 1, 0.01, 100);
camera.position.set(7, 2.3, 6);
camera.lookAt(0, 0, 0);
const holder = new THREE.Group();
scene.add(holder);
const failures = [];
renderer.debug.onShaderError = () => failures.push('WebGLシェーダーのコンパイル失敗');
window.addEventListener('error', (event) => failures.push(event.message));
window.addEventListener('unhandledrejection', (event) => failures.push(String(event.reason)));
const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));
function pixels() {
  const gl = renderer.getContext();
  const values = new Uint8Array(256 * 256 * 4);
  gl.readPixels(0, 0, 256, 256, gl.RGBA, gl.UNSIGNED_BYTE, values);
  return values;
}
function change(a, b) {
  let changed = 0;
  for (let i = 0; i < a.length; i += 4)
    if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 12)
      changed++;
  return changed;
}
function finite(actor) {
  let valid = true;
  actor.object.updateMatrixWorld(true);
  actor.object.traverse((node) => {
    valid &&= node.matrixWorld.elements.every(Number.isFinite);
  });
  for (const uniform of Object.values(actor.mesh.uniforms ?? {})) {
    const value = uniform.value;
    if (typeof value === 'number') valid &&= Number.isFinite(value);
    else if (value?.isVector2 || value?.isVector3 || value?.isVector4)
      valid &&= value.toArray().every(Number.isFinite);
  }
  return valid;
}
document.querySelector('#run').onclick = async () => {
  document.querySelector('#run').disabled = true;
  failures.length = 0;
  const records = [];
  document.querySelector('#shots').replaceChildren();
  for (const [index, species] of SPECIES.entries()) {
    let actor;
    try {
      actor = await loadActor(species.id);
      if (index < 8 && !['manta', 'jellyfish'].includes(species.id)) {
        if (!(actor.mesh.mouthMax > 0)) throw new Error('開口リグがありません');
        let hasJawWeights = false;
        actor.object.traverse((node) => {
          const jaw = node.geometry?.getAttribute('jaw');
          if (jaw) for (let i = 0; i < jaw.count; i++) hasJawWeights ||= jaw.getX(i) > 0;
        });
        if (!hasJawWeights) throw new Error('口を動かす頂点ウェイトがありません');
      }
      applyAppearance(actor, {
        color: '#ffffff',
        tint: 0,
        pattern: 'natural',
        patternColor: '#79b8ba',
        patternStrength: 0,
      });
      holder.clear();
      holder.scale.setScalar(1);
      holder.updateMatrixWorld(true);
      holder.add(actor.object);
      const box = new THREE.Box3().setFromObject(actor.object);
      actor.object.position.sub(box.getCenter(new THREE.Vector3()));
      holder.scale.setScalar(4 / Math.max(...box.getSize(new THREE.Vector3()).toArray()));
      for (const detail of ['high', 'low']) {
        actor.setDetail(detail);
        for (const motion of motions) {
          actor.setMotion(motion);
          for (let frame = 0; frame < 90; frame++) actor.update(1 / 60);
          renderer.render(scene, camera);
          const before = pixels();
          for (let frame = 0; frame < 37; frame++) actor.update(1 / 60);
          renderer.render(scene, camera);
          const after = pixels();
          const changed = change(before, after);
          let mouthMin = null,
            mouthMax = null,
            mouthValid = true;
          if (actor.photoMotion?.feeding) {
            mouthMin = Infinity;
            mouthMax = 0;
            // 目標値だけでなく、補間後にシェーダーへ渡る角度を2周期以上検査する。
            for (let sample = 0; sample < 360; sample++) {
              actor.update(1 / 60);
              const angle = actor.mesh.uniforms.uMouth.value;
              mouthMin = Math.min(mouthMin, angle);
              mouthMax = Math.max(mouthMax, angle);
            }
            mouthValid =
              Number.isFinite(mouthMin) &&
              mouthMin >= 0 &&
              mouthMax <= actor.photoMotion.feeding + 1e-6;
            if (motion === 'swim' || motion === 'hover') mouthValid &&= mouthMax < 0.06;
            if (motion === 'bite') mouthValid &&= mouthMax > 0.12 && mouthMin < 0.06;
          }
          const valid = finite(actor) && changed > 2 && mouthValid;
          records.push({ id: species.id, detail, motion, changed, mouthMin, mouthMax, valid });
          if (!valid)
            failures.push(
              `${species.id}/${detail}/${motion}: 描画変化=${changed}, 開口検査=${mouthValid}`,
            );
          if (index < 8 && detail === 'high' && motion === 'swim') {
            const figure = document.createElement('figure');
            const image = new Image();
            image.src = renderer.domElement.toDataURL();
            image.alt = species.ja;
            const caption = document.createElement('figcaption');
            caption.textContent = species.ja;
            figure.append(image, caption);
            document.querySelector('#shots').append(figure);
          }
          document.querySelector('#status').textContent =
            `確認中 ${records.length}/560：${species.ja} / ${detail} / ${motion}`;
          // 背景タブのフレーム制限でも全組み合わせを確認できるよう、詳細段階ごとに譲る。
          if (motion === 'landed') await nextFrame();
        }
      }
    } catch (error) {
      failures.push(`${species.id}: ${error.stack ?? error}`);
    } finally {
      holder.clear();
      actor?.dispose();
    }
  }
  const report = {
    cases: records.length,
    passed: records.filter((r) => r.valid).length,
    failures,
    records,
  };
  document.querySelector('#report').textContent = JSON.stringify(report, null, 2);
  document.querySelector('#status').textContent =
    `完了：${report.passed}/${report.cases}、エラー${failures.length}件`;
  document.querySelector('#run').disabled = false;
};
