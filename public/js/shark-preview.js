import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createCreature } from './creatures.js';
import { applyAppearance } from './actors.js';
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
const actor = createCreature('great_white');
scene.add(actor.object);
applyAppearance(actor, {
  color: '#ffffff',
  tint: 0,
  pattern: 'natural',
  patternColor: '#89d5cf',
  patternStrength: 0,
});
const views = { side: [6, 1.1, 2.2], front: [0.2, 0.6, 7], below: [4, -3, 3.8] };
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
document.querySelector('#motion').onchange = (event) => actor.setMotion(event.target.value);
document.querySelector('#detail').onclick = (event) => {
  const low = event.currentTarget.getAttribute('aria-pressed') !== 'true';
  event.currentTarget.setAttribute('aria-pressed', String(low));
  actor.setDetail(low ? 'low' : 'high');
};
const timer = new THREE.Timer();
let frame;
function render() {
  timer.update();
  if (!paused) actor.update(timer.getDelta());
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
  actor.dispose();
  renderer.dispose();
});
document.querySelector('#status').textContent = '実際に海で使う3Dモデルを表示しています';
resize();
render();
