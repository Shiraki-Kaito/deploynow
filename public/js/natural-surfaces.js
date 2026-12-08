import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

export const surfaceNoise = `
float marineHash(vec3 p) { p=fract(p*.1031); p+=dot(p,p.yzx+33.33); return fract((p.x+p.y)*p.z); }
float marineNoise(vec3 p) {
  vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(marineHash(i),marineHash(i+vec3(1,0,0)),f.x),mix(marineHash(i+vec3(0,1,0)),marineHash(i+vec3(1,1,0)),f.x),f.y),mix(mix(marineHash(i+vec3(0,0,1)),marineHash(i+vec3(1,0,1)),f.x),mix(marineHash(i+vec3(0,1,1)),marineHash(i+vec3(1,1,1)),f.x),f.y),f.z);
}
float marineGrain(vec3 p) { return .57*marineNoise(p)+.28*marineNoise(p*2.03)+.15*marineNoise(p*4.07); }
`;
const patterns = {
  rock: 'marineGrain(p*7.)*.55 + marineNoise(vec3(p.x*4., p.y*28.+marineNoise(p*3.)*4., p.z*4.))*.25 + .2*marineFilteredNoise(p*85.)',
  wood: 'marineGrain(vec3(p.x*28.,p.y*28.,p.z*1.8))*.7 + .3*pow(abs(sin(p.x*72.+marineNoise(p*2.)*5.)),8.)',
  brain: '.5+.38*sin(p.x*32.+sin(p.z*21.+sin(p.y*16.))*2.6+p.y*20.)+.12*marineFilteredNoise(p*90.)',
  coral: 'marineGrain(p*18.)*.45 + .55*smoothstep(.3,.65,marineFilteredNoise(p*85.))',
  kelp: '.45+.12*sin(p.x*120.+p.y*4.)+.43*marineGrain(p*15.)',
  shell: '.45+.25*sin(p.z*85.+sin(p.x*12.))+.3*marineGrain(p*35.)',
  soft: 'marineGrain(p*38.)*.7+.3*marineFilteredNoise(p*85.)',
  rust: '.65*marineGrain(p*18.)+.35*pow(marineNoise(p*55.),2.)',
  ceramic: '.94*marineGrain(p*23.)+.06*sin(p.y*95.)',
  concrete: '.6*marineGrain(p*16.)+.4*marineNoise(p*100.)',
};
/** UVの継ぎ目に依存しない地層・木目・ポリプ・葉脈の色と微細な凹凸。画像資源を持たない。 */
export function naturalSurface(material, kind) {
  const pattern = patterns[kind] ?? patterns.rock;
  const bump = kind === 'brain' ? 0.012 : kind === 'rock' ? 0.018 : kind === 'wood' ? 0.018 : 0.004;
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec3 marinePosition;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nmarinePosition=position;',
      );
    shader.fragmentShader =
      'varying vec3 marinePosition;\n' +
      surfaceNoise +
      `float marineFilteredNoise(vec3 p) {
        float footprint=max(length(dFdx(p)),length(dFdy(p)));
        // 画素より細かい凹凸は平均色へ戻し、遠景や小画面でちらつかせない。
        return mix(marineNoise(p),.5,smoothstep(.35,1.5,footprint));
      }\n` +
      `\nfloat marineRelief(vec3 p) { return ${pattern}; }\n` +
      shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
      float relief=marineRelief(marinePosition);
      diffuseColor.rgb *= mix(vec3(.66,.68,.62),vec3(1.07,1.04,.98),relief);
      ${
        kind === 'rock'
          ? `
      float deposit=marineGrain(marinePosition*2.8);
      float fissure=1.-smoothstep(.025,.085,abs(marineNoise(marinePosition*5.)-.48));
      diffuseColor.rgb *= 1.-fissure*.16;
      diffuseColor.rgb = mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.65,.81,.54),smoothstep(.52,.72,deposit)*.65);
      `
          : ''
      }
    `,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor*(.84+.2*relief),.45,1.);',
      )
      .replace(
        '#include <normal_fragment_begin>',
        `#include <normal_fragment_begin>
      vec3 sx=dFdx(-vViewPosition), sy=dFdy(-vViewPosition);
      vec3 rx=cross(sy,normal), ry=cross(normal,sx);
      float determinant=dot(sx,rx);
      vec3 gradient=dFdx(relief)*rx+dFdy(relief)*ry;
      normal=normalize(abs(determinant)*normal-sign(determinant)*gradient*${bump.toFixed(3)});
    `,
      );
  };
  material.customProgramCacheKey = () => `marine-surface-${kind}-3`;
  return material;
}

/** 浸食された不規則な岩。共通頂点を共有して三角面の陰影を消す。 */
export function erodedRockGeometry(detail = 10, variation = 0) {
  const source = new THREE.IcosahedronGeometry(1, detail);
  const positions = source.attributes.position;
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i),
      y = positions.getY(i),
      z = positions.getZ(i);
    const erosion =
      0.86 +
      0.14 *
        Math.sin(x * 4.3 + z * 2.8 + variation) *
        Math.cos(y * 5.1 - z * 1.9 + variation * 0.7) +
      0.045 * Math.sin(x * 13 + y * 9) * Math.cos(z * 11) -
      0.055 * Math.exp(-Math.pow((y + 0.22 * Math.sin(x * 3 + z)) * 22, 2));
    positions.setXYZ(i, x * erosion, Math.max(-0.66, y * erosion), z * erosion);
  }
  source.deleteAttribute('normal');
  source.deleteAttribute('uv');
  const result = mergeVertices(source);
  source.dispose();
  result.computeVertexNormals();
  return result;
}
