import * as THREE from 'three';

const NEAR_COLOR_DISTANCE = 3;
const WATER_BLEND_PER_SECOND = 0.45;
const HOME_WATER = { density: 0.065, absorption: [0.008, 0.003, 0.002], particles: 0.18 };

// 圧縮した描画距離のための調整値。実測の吸収係数・透明度ではない。
const profiles = {
  reef: { density: 0.054, absorption: [0.022, 0.008, 0.004], particles: 0.25 },
  blue: { density: 0.05, absorption: [0.026, 0.009, 0.003], particles: 0.21 },
  kelp: { density: 0.068, absorption: [0.024, 0.004, 0.014], particles: 0.38 },
  cold: { density: 0.062, absorption: [0.021, 0.008, 0.007], particles: 0.32 },
  polar: { density: 0.052, absorption: [0.018, 0.007, 0.004], particles: 0.23 },
};
export function waterOpticsFor(sea, home = false) {
  if (home) return HOME_WATER;
  return profiles[sea.biome] || profiles.blue;
}
/** 海域の色の吸収と見通しを連続変化させる。元の魚・影・自然物のシェーダーを保持する。 */
export function createWaterMedium(scene, particleMaterial) {
  const absorption = { value: new THREE.Vector3(...HOME_WATER.absorption) };
  let target = HOME_WATER,
    density = HOME_WATER.density;
  const targetAbsorption = new THREE.Vector3(...target.absorption);
  const applied = new WeakSet();
  function apply(root) {
    root.traverse((object) => {
      for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
        if (!material?.isMeshStandardMaterial || applied.has(material)) continue;
        const compile = material.onBeforeCompile,
          cacheKey = material.customProgramCacheKey();
        material.onBeforeCompile = (shader, renderer) => {
          compile.call(material, shader, renderer);
          shader.uniforms.waterAbsorption = absorption;
          shader.fragmentShader =
            'uniform vec3 waterAbsorption;\n' +
            shader.fragmentShader.replace(
              '#include <fog_fragment>',
              `
            #ifdef USE_FOG
              #ifdef FOG_EXP2
                float waterFog=1.-exp(-fogDensity*fogDensity*vFogDepth*vFogDepth);
              #else
                float waterFog=smoothstep(fogNear,fogFar,vFogDepth);
              #endif
              vec3 waterTransmission=exp(-waterAbsorption*max(0.,vFogDepth-${NEAR_COLOR_DISTANCE.toFixed(1)}));
              gl_FragColor.rgb=mix(fogColor,gl_FragColor.rgb,waterTransmission*(1.-waterFog));
            #endif
          `,
            );
        };
        material.customProgramCacheKey = () => `${cacheKey}-water-optics-v1`;
        material.needsUpdate = true;
        applied.add(material);
      }
    });
  }
  return {
    apply,
    set(sea, home = false) {
      target = waterOpticsFor(sea, home);
      targetAbsorption.fromArray(target.absorption);
    },
    update(dt, viewFactor = 1) {
      const blend = 1 - Math.exp(-Math.max(0, dt) * WATER_BLEND_PER_SECOND);
      absorption.value.lerp(targetAbsorption, blend);
      density += (target.density - density) * blend;
      scene.fog.density = density * viewFactor;
      particleMaterial.opacity += (target.particles - particleMaterial.opacity) * blend;
    },
  };
}

/** 一枚の板に見える四角い粒子を、中心が明るく縁が消える微粒子へ変える。 */
export function softenMarineParticles(material) {
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      float particleRadius=length(gl_PointCoord-vec2(.5));
      diffuseColor.a*=(1.-smoothstep(.12,.5,particleRadius));
      #include <opaque_fragment>
    `,
    );
  };
  material.customProgramCacheKey = () => 'soft-marine-particles-v1';
  return material;
}
