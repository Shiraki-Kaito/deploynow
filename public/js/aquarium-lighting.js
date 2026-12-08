import * as THREE from 'three';
import { seaLightBlendAt } from './sea-light.js';

// 水中で魚の色が判別できる補助光を残す、演出用の照明設定。
const moods = {
  day: {
    sun: 0xffead0,
    lightX: -3,
    lightY: 12,
    lightZ: 4,
    sunPower: 3.5,
    ambient: 1.25,
    fill: 0xe6f1f4,
    fillPower: 0.85,
    rim: 0xd0dde0,
    rimPower: 0.65,
    haze: 0x167e98,
    hazeMix: 0,
    rays: 1,
    caustics: 1,
    exposure: 1.15,
  },
  dawn: {
    sun: 0xffd9c1,
    lightX: -8,
    lightY: 8,
    lightZ: 4,
    sunPower: 2,
    ambient: 1.15,
    fill: 0xcce4f3,
    fillPower: 1,
    rim: 0x8ecfdf,
    rimPower: 0.75,
    haze: 0x537e92,
    hazeMix: 0.3,
    rays: 0.55,
    caustics: 0.5,
    exposure: 1.12,
  },
  sunset: {
    sun: 0xffc49c,
    lightX: 8,
    lightY: 8,
    lightZ: 3,
    sunPower: 2.6,
    ambient: 1.1,
    fill: 0xc4dde6,
    fillPower: 0.85,
    rim: 0x6fc6c1,
    rimPower: 0.7,
    haze: 0x345e6e,
    hazeMix: 0.35,
    rays: 0.7,
    caustics: 0.65,
    exposure: 1.12,
  },
  moon: {
    sun: 0xb8d7ed,
    lightX: -4,
    lightY: 11,
    lightZ: -2,
    sunPower: 0.6,
    ambient: 1.0,
    fill: 0xc0d8e4,
    fillPower: 1.55,
    rim: 0xa1c6df,
    rimPower: 0.8,
    haze: 0x071b35,
    hazeMix: 0.72,
    rays: 0.12,
    caustics: 0.13,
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
  let depth = 8,
    targetDepth = 8;
  let waterBlendSpeed = 4;
  let automatic = false,
    longitude = 0,
    seaColor = 0x167e98,
    currentMood = null,
    lastAutomaticUpdate = -Infinity;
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
  function applyAutomatic(now) {
    const { from, to, amount } = seaLightBlendAt(now, longitude);
    const a = moods[from],
      b = moods[to];
    target = {};
    for (const key of [
      'lightX',
      'lightY',
      'lightZ',
      'sunPower',
      'ambient',
      'fillPower',
      'rimPower',
      'hazeMix',
      'rays',
      'caustics',
      'exposure',
    ])
      target[key] = THREE.MathUtils.lerp(a[key], b[key], amount);
    sunColor.setHex(a.sun).lerp(new THREE.Color(b.sun), amount);
    fillColor.setHex(a.fill).lerp(new THREE.Color(b.fill), amount);
    rimColor.setHex(a.rim).lerp(new THREE.Color(b.rim), amount);
    const haze = new THREE.Color(a.haze).lerp(new THREE.Color(b.haze), amount);
    background.setHex(seaColor).lerp(haze, target.hazeMix);
    lastAutomaticUpdate = now;
  }
  return {
    set(name, color, seaLongitude = 0, now = Date.now()) {
      if (color !== seaColor) waterBlendSpeed = 0.45;
      else if (name !== currentMood) waterBlendSpeed = 4;
      automatic = name === 'auto';
      longitude = seaLongitude;
      seaColor = color;
      if (automatic) applyAutomatic(now);
      else applyMood(name);
    },
    setDepth(meters) {
      if (!Number.isFinite(meters) || meters < 0)
        throw new TypeError('深度は0以上の有限値にしてください。');
      targetDepth = meters;
    },
    setLongitude(value) {
      if (longitude === value) return;
      longitude = value;
      lastAutomaticUpdate = -Infinity;
    },
    update(dt, now = Date.now()) {
      // 色の計算は毎秒で十分。実際の描画はフレームごとに補間する。
      if (automatic && Math.abs(now - lastAutomaticUpdate) >= 1000) applyAutomatic(now);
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
      depth += (targetDepth - depth) * (1 - Math.exp(-dt * 0.3));
      // 深い海では直射光だけを減衰させ、観察用の柔らかな環境光を残す。
      const transmission = Math.exp(-Math.max(0, depth - 8) * 0.013);
      approach(sun, 'intensity', target.sunPower * transmission);
      approach(sun.position, 'x', target.lightX);
      approach(sun.position, 'y', target.lightY);
      approach(sun.position, 'z', target.lightZ);
      if (sun.shadow) approach(sun.shadow, 'intensity', 0.32 + 0.28 * target.rays * transmission);
      approach(ambient, 'intensity', target.ambient);
      approach(fill, 'intensity', target.fillPower);
      approach(rim, 'intensity', target.rimPower);
      approach(rays, 'value', target.rays * transmission);
      approach(caustics, 'value', target.caustics * transmission);
      approach(renderer, 'toneMappingExposure', target.exposure);
    },
  };
}
