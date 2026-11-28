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
let actor;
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
    holder.clear();
    holder.scale.setScalar(1);
    holder.updateMatrixWorld(true);
    holder.add(actor.object);
    const bounds = new THREE.Box3().setFromObject(actor.object),
      size = bounds.getSize(new THREE.Vector3());
    const center = bounds.getCenter(new THREE.Vector3());
    actor.object.position.sub(center);
    holder.scale.setScalar(4 / Math.max(size.x, size.y, size.z));
    applyAppearance(actor, appearance);
    actor.setMotion(document.querySelector('#motion').value);
    actor.setDetail(
      document.querySelector('#detail').getAttribute('aria-pressed') === 'true' ? 'low' : 'high',
    );
    document.querySelector('h1').textContent = SPECIES.find((item) => item.id === id).ja;
    document.querySelector('#status').textContent =
      '海で使う実モデル · 大きさを揃えて比較しています';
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
document.querySelector('#motion').onchange = (event) => actor?.setMotion(event.target.value);
document.querySelector('#detail').onclick = (event) => {
  const low = event.currentTarget.getAttribute('aria-pressed') !== 'true';
  event.currentTarget.setAttribute('aria-pressed', String(low));
  actor?.setDetail(low ? 'low' : 'high');
};
const timer = new THREE.Timer();
let frame;
function render() {
  timer.update();
  if (!paused) actor?.update(timer.getDelta());
  controls.update();
  renderer.render(scene, camera);
  frame = requestAnimationFrame(render);
}
function resize() {
  camera.aspect = innerWidth / innerHeight;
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
  renderer.dispose();
});
const initial = new URLSearchParams(location.search).get('species');
selectSpecies(SPECIES.some((item) => item.id === initial) ? initial : 'great_white');
resize();
render();
