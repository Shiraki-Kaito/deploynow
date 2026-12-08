import * as THREE from 'three';
import { loadActor, applyAppearance } from './actors.js';

/** 同じモデル・姿勢・画角で成長の大きさだけを比較し、描画資源を直後に解放する。 */
export async function renderGrowthPortraits(container, pet) {
  const actor = await loadActor(pet.species);
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(360, 240);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(35, 1.5, 0.1, 50);
    camera.position.set(0, 0.2, 5.5);
    camera.lookAt(0, 0, 0);
    scene.add(new THREE.HemisphereLight(0xd5f9ff, 0x154a5c, 3));
    const light = new THREE.DirectionalLight(0xffffff, 3);
    light.position.set(3, 4, 5);
    scene.add(light);
    applyAppearance(actor, pet);
    actor.setMotion('swim');
    actor.update(0);
    scene.add(actor.object);
    actor.object.rotation.y = -1.15;
    actor.object.updateMatrixWorld(true);
    const dimensions = new THREE.Box3().setFromObject(actor.object).getSize(new THREE.Vector3());
    const originalScale = actor.object.scale.clone();
    const fitScale = Math.min(3.8 / dimensions.x, 2.7 / dimensions.y);
    const figures = [];
    for (const [label, scale] of [
      ['こどもの大きさ', 0.55],
      ['今の大きさ', pet.growth.scale],
    ]) {
      actor.object.position.set(0, 0, 0);
      actor.object.scale.copy(originalScale).multiplyScalar(fitScale * scale);
      actor.object.updateMatrixWorld(true);
      const center = new THREE.Box3().setFromObject(actor.object).getCenter(new THREE.Vector3());
      actor.object.position.sub(center);
      renderer.render(scene, camera);
      const figure = document.createElement('figure');
      const image = document.createElement('img');
      image.src = renderer.domElement.toDataURL('image/png');
      image.alt = `${pet.name}：${label}`;
      const caption = document.createElement('figcaption');
      caption.textContent = label;
      figure.append(image, caption);
      figures.push(figure);
    }
    container.replaceChildren(...figures);
  } finally {
    actor.dispose();
    renderer?.dispose();
    renderer?.forceContextLoss();
  }
}
