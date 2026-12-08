import * as THREE from 'three';
import { naturalSurface } from './natural-surfaces.js';
import { oceanObjectGeometry } from './ocean-object-geometry.js';
import {
  objectsForSea,
  OBJECTS_PER_TILE,
  COMPACT_OBJECTS_PER_TILE,
  OBJECT_CORRIDOR_HALF_WIDTH,
  OBJECT_TILE_LENGTH,
} from './ocean-object-catalog.js';
import { TANK_FLOOR } from './tank-layout.js';
import { seabedHeight, seabedHeightShader } from './seabed-height.js';

const MAX_INSTANCES_PER_KIND = 3;
const GROUND_EMBED_DEPTH = 0.025;
const MAX_DUNE_HEIGHT = 0.3;

// 接地陰影を添える。大きな構造物は既存の影マップも使用する。
function contactShadows() {
  const geometry = new THREE.PlaneGeometry(1, 1, 4, 4);
  geometry.rotateX(-Math.PI / 2);
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    vertexShader: `${seabedHeightShader}
      varying vec2 contactUv; varying float contactDepth;
      void main(){contactUv=uv;vec4 world=modelMatrix*instanceMatrix*vec4(position,1.);
      world.y=modelMatrix[3].y+seabedHeight(world.xz)+.035;
      vec4 point=viewMatrix*world;
      contactDepth=-point.z;gl_Position=projectionMatrix*point;}`,
    fragmentShader: `varying vec2 contactUv; varying float contactDepth;
      void main(){float edge=1.-smoothstep(.12,.5,length(contactUv-vec2(.5)));
      gl_FragColor=vec4(.02,.07,.075,edge*.22*exp(-max(0.,contactDepth)*.035));}`,
  });
  const mesh = new THREE.InstancedMesh(
    geometry,
    material,
    OBJECTS_PER_TILE * MAX_INSTANCES_PER_KIND,
  );
  mesh.name = 'seabed-contact';
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  return mesh;
}

function applySway(shader, time, amount) {
  shader.uniforms.objectTime = time;
  shader.vertexShader =
    'uniform float objectTime;\n' +
    shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
    float rootedHeight=max(0.,position.y);
    float objectPhase=0.;
    #ifdef USE_INSTANCING
      objectPhase=instanceMatrix[3].x*.7+instanceMatrix[3].z*.4;
    #endif
    transformed.x+=sin(objectTime*.65+objectPhase+position.y*2.)*rootedHeight*${amount.toFixed(4)};
    transformed.z+=cos(objectTime*.48+objectPhase)*rootedHeight*${(amount * 0.6).toFixed(4)};
  `,
    );
}

/** 3枚の景観タイルで形状・材質を共有し、必要になった種類だけ生成する。 */
export function createOceanObjectLibrary(caustics = { value: 1 }) {
  const entries = new Map(),
    time = { value: 0 };
  return {
    get(definition) {
      if (entries.has(definition.id)) return entries.get(definition.id);
      const geometry = oceanObjectGeometry(definition.id);
      const material = naturalSurface(
        new THREE.MeshStandardMaterial({
          color: definition.color,
          vertexColors: true,
          roughness: definition.kind === 'soft' ? 0.72 : 0.94,
          metalness: definition.kind === 'rust' ? 0.12 : 0,
          side: THREE.DoubleSide,
        }),
        definition.kind,
      );
      const compile = material.onBeforeCompile,
        key = material.customProgramCacheKey();
      material.onBeforeCompile = (shader, renderer) => {
        compile(shader, renderer);
        applySway(shader, time, definition.sway || 0);
        shader.uniforms.objectCaustics = caustics;
        shader.vertexShader =
          'varying vec3 objectWorld;\n' +
          shader.vertexShader.replace(
            '#include <project_vertex>',
            `
          vec4 objectWorldPoint=vec4(transformed,1.);
          #ifdef USE_INSTANCING
            objectWorldPoint=instanceMatrix*objectWorldPoint;
          #endif
          objectWorld=(modelMatrix*objectWorldPoint).xyz;
          #include <project_vertex>
        `,
          );
        shader.fragmentShader =
          'uniform float objectTime; uniform float objectCaustics; varying vec3 objectWorld;\n' +
          shader.fragmentShader.replace(
            '#include <color_fragment>',
            `#include <color_fragment>
          float causticA=sin(objectWorld.x*3.8+sin(objectWorld.z*2.2+objectTime*.34));
          float causticB=sin(objectWorld.z*4.3+sin(objectWorld.x*2.5-objectTime*.28));
          float bands=pow(max(0.,1.-abs(causticA+causticB)*.7),15.);
          diffuseColor.rgb*=1.+bands*.12*objectCaustics;
        `,
          );
      };
      material.customProgramCacheKey = () => `${key}-object-${definition.id}`;
      const depth = new THREE.MeshDepthMaterial({
        depthPacking: THREE.RGBADepthPacking,
        side: THREE.DoubleSide,
      });
      depth.onBeforeCompile = (shader) => applySway(shader, time, definition.sway || 0);
      depth.customProgramCacheKey = () => `object-depth-${definition.sway || 0}`;
      const entry = { geometry, material, depth };
      entries.set(definition.id, entry);
      return entry;
    },
    update(seconds) {
      time.value = seconds;
    },
    dispose() {
      for (const { geometry, material, depth } of entries.values()) {
        geometry.dispose();
        material.dispose();
        depth.dispose();
      }
      entries.clear();
    },
  };
}

/** 新しい群落の配置。魚の航路から実際の外接範囲を離し、同じタイル内の重なりも避ける。 */
export function createOceanObjectField(parent, tileIndex, library) {
  const root = new THREE.Group();
  root.name = 'ocean-discoveries';
  parent.add(root);
  const meshes = new Map();
  const shadows = contactShadows();
  root.add(shadows);
  const groundMatrix = new THREE.Matrix4(),
    worldPoint = new THREE.Vector3();
  let compact = false,
    currentSea;
  function set(sea) {
    currentSea = sea;
    for (const mesh of meshes.values()) mesh.visible = false;
    const selected = objectsForSea(sea, tileIndex);
    const occupied = [];
    shadows.count = 0;
    for (const [slot, definition] of selected.entries()) {
      if (compact && slot >= COMPACT_OBJECTS_PER_TILE) continue;
      const resource = library.get(definition);
      let mesh = meshes.get(definition.id);
      if (!mesh) {
        mesh = new THREE.InstancedMesh(
          resource.geometry,
          resource.material,
          MAX_INSTANCES_PER_KIND,
        );
        mesh.name = definition.id;
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        mesh.customDepthMaterial = resource.depth;
        mesh.castShadow = !!definition.landmark;
        mesh.receiveShadow = true;
        root.add(mesh);
        meshes.set(definition.id, mesh);
      }

      const count = definition.landmark ? 1 : compact ? 2 : MAX_INSTANCES_PER_KIND;
      const bounds = resource.geometry.boundingBox;
      const radius =
        Math.hypot(
          Math.max(Math.abs(bounds.min.x), Math.abs(bounds.max.x)),
          Math.max(Math.abs(bounds.min.z), Math.abs(bounds.max.z)),
        ) * definition.scale;
      const transform = new THREE.Object3D();
      let placed = 0;
      for (let i = 0; i < count; i++) {
        const side = (slot + tileIndex + i) % 2 ? 1 : -1;
        let point;
        for (let attempt = 0; attempt < 14; attempt++) {
          const z =
            -2 -
            ((slot * 3.1 + i * 7.7 + attempt * 2.3 + tileIndex * 1.7) % (OBJECT_TILE_LENGTH - 4));
          const x = side * (OBJECT_CORRIDOR_HALF_WIDTH + radius + 0.2 + (attempt % 3) * 1.1);
          if (
            occupied.every(
              (other) => Math.hypot(other.x - x, other.z - z) > radius + other.radius + 0.2,
            )
          ) {
            point = { x, z, radius };
            break;
          }
        }
        if (!point) continue;
        occupied.push(point);
        transform.position.set(point.x, TANK_FLOOR - GROUND_EMBED_DEPTH, point.z);
        transform.rotation.set(0, (slot * 2.4 + i * 0.7 + tileIndex) % (Math.PI * 2), 0);
        transform.scale.setScalar(definition.scale * (1 - i * 0.09));
        transform.updateMatrix();
        mesh.setMatrixAt(placed, transform.matrix);
        if (definition.id !== 'rock-arch') {
          const shadow = new THREE.Object3D();
          shadow.position
            .copy(bounds.getCenter(new THREE.Vector3()))
            .multiplyScalar(transform.scale.x)
            .applyQuaternion(transform.quaternion)
            .add(transform.position);
          shadow.rotation.y = transform.rotation.y;
          shadow.scale.set(
            Math.max(0.3, bounds.max.x - bounds.min.x) * transform.scale.x * 1.05,
            1,
            Math.max(0.3, bounds.max.z - bounds.min.z) * transform.scale.z * 1.05,
          );
          shadow.updateMatrix();
          shadows.setMatrixAt(shadows.count++, shadow.matrix);
        }
        mesh.setColorAt(
          placed,
          new THREE.Color().setRGB(1 - i * 0.07, 1 - i * 0.055, 1 - i * 0.06),
        );
        placed++;
      }
      mesh.count = placed;
      mesh.visible = placed > 0;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
      // 地面に沿う上下補正は砂丘の最大振幅以内。毎フレームの全頂点走査を避ける。
      mesh.boundingSphere.radius += MAX_DUNE_HEIGHT;
    }
    shadows.instanceMatrix.needsUpdate = true;
    updateGround();
  }
  function updateGround() {
    // 景観の親は水平回転と平行移動のみ。海底と同じ深度オフセットを継承している。
    root.updateWorldMatrix(true, false);
    for (const mesh of root.children) {
      if (!mesh.visible) continue;
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, groundMatrix);
        worldPoint.setFromMatrixPosition(groundMatrix).applyMatrix4(root.matrixWorld);
        groundMatrix.elements[13] =
          seabedHeight(worldPoint.x, worldPoint.z) +
          (mesh === shadows ? 0.018 : -GROUND_EMBED_DEPTH);
        mesh.setMatrixAt(i, groundMatrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    }
  }
  return {
    set,
    updateGround,
    setCompact(value) {
      if (compact !== value) {
        compact = value;
        if (currentSea) set(currentSea);
      }
    },
    dispose() {
      root.removeFromParent();
      for (const mesh of meshes.values()) mesh.dispose();
      shadows.dispose();
      shadows.geometry.dispose();
      shadows.material.dispose();
      meshes.clear();
    },
  };
}
