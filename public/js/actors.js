import * as THREE from 'three';
import { FISH, loadFish, createFish } from '../fish-kit.js';
import { EXTRA_SPECIES, createCreature } from './creatures.js';
const originalIds = [
  'aji',
  'seabass',
  'mebaru',
  'kasago',
  'saba',
  'tachiuo',
  'sawara',
  'kamasu',
  'buri',
  'hiramasa',
  'kihada',
  'magochi',
  'kurodai',
  'madai',
  'katakuchi',
  'isaki',
  'isaki_young',
  'onagagure',
  'kuchibuto',
  'shibudai',
];
export const SPECIES = [
  ...EXTRA_SPECIES,
  ...originalIds.map((id) => FISH.find((fish) => fish.id === id)),
];
const loading = new Map();
export async function loadActor(id) {
  // 元ZIPの画像由来モデル。追加種の表示名・保存IDは維持する。
  if (id === 'great_white') {
    if (!loading.has(id))
      loading.set(
        id,
        loadFish('/fish/', [id]).catch((error) => {
          loading.delete(id);
          throw error;
        }),
      );
    await loading.get(id);
    return createFish(id, 400);
  }
  if (EXTRA_SPECIES.some((item) => item.id === id)) return createCreature(id);
  if (!originalIds.includes(id)) throw new Error('未知の生きものです。');
  if (!loading.has(id))
    loading.set(
      id,
      loadFish('/fish/', [id]).catch((error) => {
        loading.delete(id);
        throw error;
      }),
    );
  await loading.get(id);
  return createFish(id);
}
// 元キットの泳動・写真シェーダーを維持し、その後に色と追加模様を重ねる。
export function applyAppearance(actor, pet) {
  actor.object.traverse((mesh) => {
    for (const material of mesh.material
      ? Array.isArray(mesh.material)
        ? mesh.material
        : [mesh.material]
      : []) {
      if (material.userData.petTint === false || !material.isMeshStandardMaterial) continue;
      if (!material.userData.appearance) {
        const uniforms = {
          petColor: { value: new THREE.Color() },
          petTint: { value: 0 },
          petPattern: { value: 0 },
          petPatternColor: { value: new THREE.Color() },
          petStrength: { value: 0 },
          petLength: { value: actor.length },
        };
        material.userData.appearance = uniforms;
        const compile = material.onBeforeCompile.bind(material),
          cacheKey = material.customProgramCacheKey.bind(material),
          key = cacheKey();
        material.onBeforeCompile = (shader) => {
          compile(shader);
          Object.assign(shader.uniforms, uniforms);
          shader.vertexShader =
            'varying vec3 petPosition;\n' +
            shader.vertexShader.replace(
              '#include <project_vertex>',
              'petPosition=position;\n#include <project_vertex>',
            );
          const bodyOnly = shader.fragmentShader.includes('varying float vPart')
            ? 'if(vPart < 0.5 || (vPart > 0.5 && vPart < 5.5))'
            : '';
          shader.fragmentShader =
            'varying vec3 petPosition; uniform vec3 petColor,petPatternColor; uniform float petTint,petPattern,petStrength,petLength;\n' +
            shader.fragmentShader.replace(
              '#include <roughnessmap_fragment>',
              `${bodyOnly}{
      vec3 p=petPosition/max(petLength,0.01);float mark=0.0;
      if(petPattern>0.5&&petPattern<1.5){vec3 cell=fract(p*22.0)-0.5;mark=1.0-smoothstep(0.15,0.25,length(cell.xy));}
      if(petPattern>1.5&&petPattern<2.5)mark=smoothstep(0.3,0.55,sin((p.x+p.z)*36.0));
      if(petPattern>2.5)mark=smoothstep(-0.15,0.15,p.y);
      diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*petColor*1.6,petTint);
      diffuseColor.rgb=mix(diffuseColor.rgb,petPatternColor,mark*petStrength*0.8);
     }\n#include <roughnessmap_fragment>`,
            );
        };
        material.customProgramCacheKey = () => key + '-pet-appearance-v1';
        material.needsUpdate = true;
      }
      const u = material.userData.appearance;
      u.petColor.value.set(pet.color);
      u.petTint.value = pet.tint;
      u.petPattern.value = ['natural', 'spots', 'stripes', 'gradient'].indexOf(pet.pattern);
      u.petPatternColor.value.set(pet.patternColor);
      u.petStrength.value = pet.patternStrength;
    }
  });
}
