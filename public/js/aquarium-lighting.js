import * as THREE from 'three';
import { seaLightAt } from './sea-light.js';

// 水中で魚の色が判別できる補助光を残す、演出用の照明設定。
const moods = {
  day: {
    sun: 0xffe1b5,
    sunPower: 3.5,
    ambient: 2.3,
    fill: 0xe6f1f4,
    fillPower: 0.85,
    rim: 0x43d5e6,
    rimPower: 2,
    haze: 0x167e98,
    hazeMix: 0,
    rays: 1,
    caustics: 1,
    exposure: 1.15,
  },
  sunset: {
    sun: 0xffac72,
    sunPower: 2.6,
    ambient: 1.55,
    fill: 0xffd5b8,
    fillPower: 0.85,
    rim: 0x6fc6c1,
    rimPower: 1.25,
    haze: 0x345e6e,
    hazeMix: 0.35,
    rays: 0.7,
    caustics: 0.65,
    exposure: 1.12,
  },
  moon: {
    sun: 0x92c9ff,
    sunPower: 0.6,
    ambient: 1.1,
    fill: 0xb4d8f4,
    fillPower: 1.4,
    rim: 0x80baff,
    rimPower: 1.3,
    haze: 0x071b35,
    hazeMix: 0.78,
    rays: 0.22,
    caustics: 0.25,
    exposure: 1.12,
  },
};

/** 光源・霧・水面の光を同じ時間幅で滑らかに切り替える。魚や保存状態は変更しない。 */
export function createAquariumLighting({
  scene,
  sun,
  ambient,
  fill,
  rim,
  rays,
  caustics,
  renderer,
}) {
  let target = null;
  let waterBlendSpeed = 4;
  let automatic = false,
    longitude = 0,
    seaColor = 0x167e98,
    currentMood = null;
  const background = new THREE.Color(),
    sunColor = new THREE.Color(),
    fillColor = new THREE.Color(),
    rimColor = new THREE.Color();
  function applyMood(name) {
    currentMood = name;
    target = moods[name] ?? moods.day;
    background.setHex(seaColor).lerp(new THREE.Color(target.haze), target.hazeMix);
    sunColor.setHex(target.sun);
    fillColor.setHex(target.fill);
    rimColor.setHex(target.rim);
  }
  return {
    set(name, color, seaLongitude = 0, now = Date.now()) {
      if (color !== seaColor) waterBlendSpeed = 0.45;
      else if (name !== currentMood) waterBlendSpeed = 4;
      automatic = name === 'auto';
      longitude = seaLongitude;
      seaColor = color;
      applyMood(automatic ? seaLightAt(now, longitude) : name);
    },
    update(dt, now = Date.now()) {
      if (automatic) {
        const mood = seaLightAt(now, longitude);
        if (mood !== currentMood) applyMood(mood);
      }
      if (!target) return;
      const amount = 1 - Math.exp(-dt * 4);
      const approach = (object, key, value) => {
        object[key] += (value - object[key]) * amount;
      };
      // 海域の色は数秒かけて混ざる。照明操作の応答速度とは分ける。
      scene.background.lerp(background, 1 - Math.exp(-dt * waterBlendSpeed));
      scene.fog.color.copy(scene.background);
      sun.color.lerp(sunColor, amount);
      fill.color.lerp(fillColor, amount);
      rim.color.lerp(rimColor, amount);
      approach(sun, 'intensity', target.sunPower);
      approach(ambient, 'intensity', target.ambient);
      approach(fill, 'intensity', target.fillPower);
      approach(rim, 'intensity', target.rimPower);
      approach(rays, 'value', target.rays);
      approach(caustics, 'value', target.caustics);
      approach(renderer, 'toneMappingExposure', target.exposure);
    },
  };
}
