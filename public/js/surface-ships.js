import * as THREE from 'three';
import { seaGeography } from './sea-geography.js';

const CROSSING_SECONDS = 100;
const ROUTE_HALF_LENGTH = 25;
/** 同じ航路の途中で向きを変えず、画面外に出た次の通過で進路を変える。 */
export function shipPose(seconds, seed) {
  const cycle = Math.floor(seconds / CROSSING_SECONDS);
  const progress =
    (((seconds % CROSSING_SECONDS) + CROSSING_SECONDS) % CROSSING_SECONDS) / CROSSING_SECONDS;
  const heading = ((Math.sin(seed * 12.9898 + cycle * 78.233) * 43758.5453) % 1) * Math.PI * 2;
  const distance = (progress - 0.5) * ROUTE_HALF_LENGTH * 2;
  return {
    x: Math.sin(heading) * distance,
    z: Math.cos(heading) * distance - 3,
    heading,
    opacity: Math.min(1, progress * 10, (1 - progress) * 10),
  };
}

/** 海面の船底・舵・スクリュー・航跡。光源のシャドウマップへ実際に投影する。 */
export function createSurfaceShips(scene, seed = Math.random() * 1000) {
  const root = new THREE.Group();
  root.name = 'surface-ships';
  scene.add(root);
  const boat = new THREE.Group();
  root.add(boat);
  const surface = new THREE.Mesh(
    new THREE.PlaneGeometry(80, 80, 40, 40),
    new THREE.MeshStandardMaterial({
      color: 0x5b9da8,
      roughness: 0.38,
      metalness: 0.15,
      transparent: true,
      opacity: 0.32,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  surface.name = 'ocean-surface';
  surface.rotation.x = -Math.PI / 2;
  root.add(surface);
  const waveTime = { value: 0 };
  surface.material.onBeforeCompile = (shader) => {
    shader.uniforms.waveTime = waveTime;
    shader.vertexShader =
      'uniform float waveTime; varying vec2 surfaceCoord;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nsurfaceCoord=position.xy; transformed.z+=sin(position.x*.7+waveTime*.6)*.08+cos(position.y*.9-waveTime*.4)*.05;',
      );
    shader.fragmentShader =
      'uniform float waveTime; varying vec2 surfaceCoord;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        '#include <color_fragment>\nfloat ripple=sin(surfaceCoord.x*2.1+sin(surfaceCoord.y*.8+waveTime*.4)+waveTime*.65)*cos(surfaceCoord.y*1.7-waveTime*.5); float glint=pow(max(0.,ripple),8.); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.7,.94,.96),glint*.65); diffuseColor.a*=.65+glint*.7;',
      );
  };
  surface.material.customProgramCacheKey = () => 'surface-undulation-v2';
  const material = new THREE.MeshStandardMaterial({ color: 0x344a51, roughness: 0.7 });
  const hullGeometry = new THREE.SphereGeometry(
    1,
    40,
    20,
    0,
    Math.PI * 2,
    Math.PI / 2,
    Math.PI / 2,
  );
  hullGeometry.scale(1.15, 0.65, 3.4);
  // 船首を細く、船尾を少し広くし、楕円の塊ではなく進行方向が分かる船底にする。
  const hullPoints = hullGeometry.attributes.position;
  for (let i = 0; i < hullPoints.count; i++) {
    const bow = Math.max(0, hullPoints.getZ(i) / 3.4);
    hullPoints.setX(i, hullPoints.getX(i) * (1 - 0.38 * bow * bow));
  }
  hullGeometry.computeVertexNormals();
  const hull = new THREE.Mesh(hullGeometry, material);
  hull.name = 'passing-hull';
  hull.castShadow = true;
  boat.add(hull);
  const deckGeometry = new THREE.CircleGeometry(1, 64);
  deckGeometry.rotateX(-Math.PI / 2);
  deckGeometry.scale(1.15, 1, 3.4);
  const deckPoints = deckGeometry.attributes.position;
  for (let i = 0; i < deckPoints.count; i++) {
    const bow = Math.max(0, deckPoints.getZ(i) / 3.4);
    deckPoints.setX(i, deckPoints.getX(i) * (1 - 0.38 * bow * bow));
  }
  const deck = new THREE.Mesh(deckGeometry, material);
  deck.castShadow = true;
  boat.add(deck);
  const keel = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.35, 3), material);
  keel.position.y = -0.55;
  keel.castShadow = true;
  boat.add(keel);
  const rudder = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.6, 0.55), material);
  rudder.position.set(0, -0.45, -2.8);
  rudder.castShadow = true;
  boat.add(rudder);
  const propeller = new THREE.Group();
  propeller.position.set(0, -0.52, -2.4);
  boat.add(propeller);
  for (let i = 0; i < 3; i++) {
    const blade = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), material);
    blade.scale.set(0.11, 0.35, 0.035);
    blade.position.set(
      Math.sin((i * Math.PI * 2) / 3) * 0.2,
      Math.cos((i * Math.PI * 2) / 3) * 0.2,
      0,
    );
    blade.rotation.z = (-i * Math.PI * 2) / 3;
    propeller.add(blade);
  }
  const wakeMaterial = new THREE.MeshBasicMaterial({
    color: 0xbce8e5,
    transparent: true,
    opacity: 0.12,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  wakeMaterial.onBeforeCompile = (shader) => {
    shader.uniforms.waveTime = waveTime;
    shader.vertexShader =
      'varying vec2 wakeUV;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nwakeUV=uv; transformed.x*=1.+uv.y*3.;',
      );
    shader.fragmentShader =
      'uniform float waveTime; varying vec2 wakeUV;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        '#include <color_fragment>\ndiffuseColor.a*=pow(max(0.,1.-abs(wakeUV.x*2.-1.)),2.)*sin(wakeUV.y*3.14159)*(.55+.45*sin(wakeUV.y*70.-waveTime*2.));',
      );
  };
  wakeMaterial.customProgramCacheKey = () => 'dispersing-wake-v1';
  const wake = new THREE.Mesh(new THREE.PlaneGeometry(1, 9, 1, 8), wakeMaterial);
  wake.rotation.x = -Math.PI / 2;
  wake.position.set(0, 0.04, -7);
  boat.add(wake);
  let visible = false,
    depth = 12,
    targetDepth = 12,
    previousSeconds = null,
    start = null;
  return {
    focusPoint: () => boat.position.clone(),
    nearby: () => (visible && boat.visible ? { x: boat.position.x, z: boat.position.z } : null),
    height: () => surface.position.y || 4.2,
    set(sea, enabled) {
      visible = enabled && seaGeography(sea).ships;
      targetDepth = seaGeography(sea).depthMeters;
      root.visible = visible;
    },
    update(seconds) {
      const dt =
        previousSeconds === null ? 0 : Math.max(0, Math.min(0.05, seconds - previousSeconds));
      previousSeconds = seconds;
      if (!visible) return;
      depth += (targetDepth - depth) * (1 - Math.exp(-dt * 0.3));
      // 初回は航路の中央に近い位置から見せ、以後は100秒ごとに往来する。
      if (start === null) start = seconds - 35;
      const pose = shipPose(seconds - start, seed);
      boat.position.set(
        pose.x,
        4.1 + Math.min(depth, 65) * 0.018 + Math.sin(seconds * 0.7) * 0.035,
        pose.z,
      );
      boat.rotation.set(
        Math.sin(seconds * 0.5) * 0.012,
        pose.heading,
        Math.cos(seconds * 0.4) * 0.018,
      );
      propeller.rotation.z = seconds * 8;
      wakeMaterial.opacity = 0.12 * pose.opacity;
      boat.visible = pose.opacity > 0.01;
      surface.position.y = 4.2 + Math.min(depth, 65) * 0.018;
      waveTime.value = seconds;
    },
  };
}
