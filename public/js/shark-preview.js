import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { SPECIES, loadActor, applyAppearance } from './actors.js';
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.setClearColor('#102b38');
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.35;
document.querySelector('#stage').append(renderer.domElement);
const scene = new THREE.Scene(),
  camera = new THREE.PerspectiveCamera(36, innerWidth / innerHeight, 0.01, 50);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.target.set(0, 0.08, 0);
const ambient = new THREE.HemisphereLight('#c9e4f2', '#536168', 2.1);
scene.add(ambient);
for (const [color, intensity, position] of [
  ['#fff2dc', 3, [2, 5, 3]],
  ['#9acddc', 2, [-4, 1, -3]],
  ['#e6ece7', 0.7, [0, -3, 3]],
]) {
  const light = new THREE.DirectionalLight(color, intensity);
  light.position.set(...position);
  scene.add(light);
}
let actor, referenceActor;
let referenceVersion = 0;
const referenceScene = new THREE.Scene();
for (const child of scene.children) if (child.isLight) referenceScene.add(child.clone());
const referenceHolder = new THREE.Group();
referenceScene.add(referenceHolder);
const referenceSelect = document.querySelector('#reference-species');
for (const species of SPECIES.slice(8)) {
  const option = document.createElement('option');
  option.value = species.id;
  option.textContent = species.ja;
  referenceSelect.append(option);
}
function fitActor(next, group) {
  group.clear();
  group.scale.setScalar(1);
  group.updateMatrixWorld(true);
  group.add(next.object);
  const bounds = new THREE.Box3().setFromObject(next.object);
  next.object.position.sub(bounds.getCenter(new THREE.Vector3()));
  const size = bounds.getSize(new THREE.Vector3());
  group.scale.setScalar(4 / Math.max(size.x, size.y, size.z));
}
async function selectReference(id) {
  const version = ++referenceVersion;
  referenceActor?.dispose();
  referenceActor = null;
  referenceHolder.clear();
  document.querySelector('#reference-label').textContent = id
    ? '比較：' + SPECIES.find((item) => item.id === id).ja
    : '';
  if (!id) {
    resize();
    return;
  }
  try {
    const next = await loadActor(id);
    if (version !== referenceVersion) {
      next.dispose();
      return;
    }
    referenceActor = next;
    fitActor(next, referenceHolder);
    next.setMotion(document.querySelector('#motion').value);
    next.setDetail(
      document.querySelector('#detail').getAttribute('aria-pressed') === 'true' ? 'low' : 'high',
    );
    resize();
  } catch (error) {
    document.querySelector('#status').textContent = '比較魚の読み込みに失敗：' + error.message;
  }
}
referenceSelect.onchange = () => selectReference(referenceSelect.value);
let requestVersion = 0;
const holder = new THREE.Group();
scene.add(holder);
const speciesSelect = document.querySelector('#preview-species');
for (const species of SPECIES) {
  const option = document.createElement('option');
  option.value = species.id;
  option.textContent = species.ja;
  speciesSelect.append(option);
}
const appearance = {
  color: '#ffffff',
  tint: 0,
  pattern: 'natural',
  patternColor: '#79b8ba',
  patternStrength: 0.6,
};
async function selectSpecies(id) {
  const version = ++requestVersion;
  document.querySelector('#status').textContent = '読み込み中';
  try {
    const next = await loadActor(id);
    if (version !== requestVersion) {
      next.dispose();
      return;
    }
    actor?.dispose();
    actor = next;
    fitActor(actor, holder);
    applyAppearance(actor, appearance);
    actor.setMotion(document.querySelector('#motion').value);
    actor.setDetail(
      document.querySelector('#detail').getAttribute('aria-pressed') === 'true' ? 'low' : 'high',
    );
    document.querySelector('h1').textContent = SPECIES.find((item) => item.id === id).ja;
    document.querySelector('#status').textContent =
      '同じ照明・表示全長で比較（実寸比ではありません）';
    speciesSelect.value = id;
  } catch (error) {
    document.querySelector('#status').textContent = '読み込みに失敗しました：' + error.message;
  }
}
speciesSelect.onchange = () => selectSpecies(speciesSelect.value);
const views = {
  side: [6, 1.1, 2.2],
  front: [0.2, 0.6, 7],
  below: [4, -3, 3.8],
  top: [0.01, 7, 0.5],
};
function view(name) {
  camera.position.set(...views[name]);
  controls.update();
}
view('side');
for (const button of document.querySelectorAll('[data-view]'))
  button.onclick = () => view(button.dataset.view);
let paused = false;
document.querySelector('#pause').onclick = (event) => {
  paused = !paused;
  event.currentTarget.setAttribute('aria-pressed', String(paused));
  event.currentTarget.textContent = paused ? '泳がせる' : '動きを止める';
};
document.querySelector('#motion').onchange = (event) => {
  actor?.setMotion(event.target.value);
  referenceActor?.setMotion(event.target.value);
};
document.querySelector('#detail').onclick = (event) => {
  const low = event.currentTarget.getAttribute('aria-pressed') !== 'true';
  event.currentTarget.setAttribute('aria-pressed', String(low));
  actor?.setDetail(low ? 'low' : 'high');
  referenceActor?.setDetail(low ? 'low' : 'high');
};
const timer = new THREE.Timer();
let frame;
// 縦画面は上部の選択欄と下部の操作欄を避けて二段に並べる。
const MOBILE_HEADER_HEIGHT = 215;
const MOBILE_CONTROLS_HEIGHT = 135;
function previewLayout() {
  const stacked = Boolean(referenceActor) && innerWidth < 600;
  return {
    stacked,
    width: referenceActor && !stacked ? Math.floor(innerWidth / 2) : innerWidth,
    height: stacked
      ? Math.max(80, Math.floor((innerHeight - MOBILE_HEADER_HEIGHT - MOBILE_CONTROLS_HEIGHT) / 2))
      : innerHeight,
    bottom: stacked ? MOBILE_CONTROLS_HEIGHT : 0,
  };
}
function render() {
  timer.update();
  const dt = timer.getDelta();
  if (!paused) {
    actor?.update(dt);
    referenceActor?.update(dt);
  }
  controls.update();
  renderer.setScissorTest(false);
  renderer.clear();
  renderer.setScissorTest(true);
  const { stacked, width, height, bottom } = previewLayout();
  renderer.setViewport(0, bottom, width, height);
  renderer.setScissor(0, bottom, width, height);
  renderer.render(scene, camera);
  if (referenceActor) {
    renderer.setViewport(stacked ? 0 : width, stacked ? bottom + height : 0, width, height);
    renderer.setScissor(stacked ? 0 : width, stacked ? bottom + height : 0, width, height);
    renderer.render(referenceScene, camera);
  }
  renderer.setScissorTest(false);
  frame = requestAnimationFrame(render);
}
function resize() {
  const { width, height } = previewLayout();
  camera.aspect = width / height;
  camera.zoom = Math.min(1, camera.aspect / 1.5);
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
}
addEventListener('resize', resize);
addEventListener('pagehide', (event) => {
  // 戻る操作で復元されるページでは、表示中のWebGL資源を破棄しない。
  if (event.persisted) return;
  cancelAnimationFrame(frame);
  removeEventListener('resize', resize);
  controls.dispose();
  timer.dispose();
  requestVersion++;
  actor?.dispose();
  referenceVersion++;
  referenceActor?.dispose();
  renderer.dispose();
});
const initial = new URLSearchParams(location.search).get('species');
selectSpecies(SPECIES.some((item) => item.id === initial) ? initial : 'great_white');
referenceSelect.value = 'kihada';
selectReference('kihada');
resize();
render();
