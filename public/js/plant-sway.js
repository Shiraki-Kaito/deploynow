import * as THREE from 'three';

/** 根元を固定し、流れのうねりと遅れて動く葉先を同じ変形で描く。 */
export function applyPlantSway(shader, time, height, amplitude) {
  shader.uniforms.plantTime = time;
  shader.vertexShader =
    `
    uniform float plantTime;
    vec2 plantBend(float y, vec2 anchor) {
      float h=max(0.,y)/${height.toFixed(4)};
      float phase=anchor.x*.19+anchor.y*.13;
      float surge=sin(plantTime*.43+phase)+.28*sin(plantTime*.71+phase*.7);
      float delayed=sin(plantTime*1.13+phase-h*2.8);
      return vec2(surge+.16*delayed,.32*sin(plantTime*.37+phase-h*.6))*h*h*${amplitude.toFixed(4)};
    }
  ` + shader.vertexShader;
  shader.vertexShader = shader.vertexShader
    .replace(
      '#include <beginnormal_vertex>',
      `
    #include <beginnormal_vertex>
    vec2 plantAnchor=modelMatrix[3].xz;
    #ifdef USE_INSTANCING
      plantAnchor=instanceMatrix[3].xz;
    #endif
    // 変形の高さ微分で法線も傾け、葉が曲がっても光沢が固定されないようにする。
    vec2 slope=(plantBend(position.y+.01,plantAnchor)-plantBend(position.y-.01,plantAnchor))/.02;
    objectNormal.y-=dot(slope,objectNormal.xz);
  `,
    )
    .replace(
      '#include <begin_vertex>',
      `
    #include <begin_vertex>
    vec2 bendAnchor=modelMatrix[3].xz;
    #ifdef USE_INSTANCING
      bendAnchor=instanceMatrix[3].xz;
    #endif
    transformed.xz+=plantBend(position.y,bendAnchor);
  `,
    );
}

/** 可視材質と影に同じ揺れを適用する。返した影材質の所有者は呼び出し側。 */
export function plantSwayMaterial(material, time, height, amplitude) {
  const compile = material.onBeforeCompile,
    key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    compile(shader, renderer);
    applyPlantSway(shader, time, height, amplitude);
  };
  material.customProgramCacheKey = () => `${key}-plant-${height}-${amplitude}`;
  const depth = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
    side: THREE.DoubleSide,
  });
  depth.onBeforeCompile = (shader) => applyPlantSway(shader, time, height, amplitude);
  depth.customProgramCacheKey = () => `plant-depth-${height}-${amplitude}`;
  return depth;
}
