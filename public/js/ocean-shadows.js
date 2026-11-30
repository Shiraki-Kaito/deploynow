import * as THREE from 'three';

/** 魚の泳動シェーダーを深度描画にも適用し、影の尾びれを本体に追従させる。 */
export function attachFishShadows(actor) {
  const depths = [];
  actor.object.traverse((mesh) => {
    if (!mesh.isMesh || !mesh.material.isMeshStandardMaterial || mesh.material.transparent) return;
    const source = mesh.material;
    const depth = new THREE.MeshDepthMaterial({
      depthPacking: THREE.RGBADepthPacking,
      map: source.map,
      alphaTest: source.alphaTest,
      side: source.side,
    });
    depth.onBeforeCompile = (shader, renderer) => {
      const fragment = shader.fragmentShader;
      // 元キットの通常版はbeginnormal、軽量版はbegin_vertexで泳動を適用する。
      shader.vertexShader = shader.vertexShader.replace(
        /#ifdef USE_DISPLACEMENTMAP\s*#include <beginnormal_vertex>\s*#include <morphnormal_vertex>\s*#include <skinnormal_vertex>\s*#endif/,
        '#include <beginnormal_vertex>\n#include <morphnormal_vertex>\n#include <skinnormal_vertex>',
      );
      source.onBeforeCompile(shader, renderer);
      shader.fragmentShader = fragment;
    };
    depth.customProgramCacheKey = () => 'swimming-depth-' + source.customProgramCacheKey();
    mesh.customDepthMaterial = depth;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    depths.push(depth);
  });
  const dispose = actor.dispose.bind(actor);
  actor.dispose = () => {
    for (const depth of depths) depth.dispose();
    dispose();
  };
  return actor;
}

/** 不透明な自然物だけが実影を落とす。接地影・水・粒子は対象外。 */
export function enableSceneryShadows(root) {
  root.traverse((mesh) => {
    if (!mesh.isMesh || !mesh.material.isMeshStandardMaterial || mesh.material.transparent) return;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
  });
}
