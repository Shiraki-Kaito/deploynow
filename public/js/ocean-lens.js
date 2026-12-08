import * as THREE from 'three';

const COMPACT_BUFFER_WIDTH = 1000;
const COMPACT_BLUR_PIXELS = 2.5;
const FULL_BLUR_PIXELS = 4;

/** 魚の厚みをピント内に残し、離れた景色だけを柔らかくする描画の最終段。 */
export function createOceanLens(renderer) {
  const supported = renderer.extensions.has('EXT_color_buffer_float');
  if (!supported)
    return { render: (scene, camera) => renderer.render(scene, camera), dispose() {} };
  const target = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType,
    depthBuffer: true,
    samples: 2,
  });
  target.depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);
  const uniforms = {
    sceneColor: { value: target.texture },
    sceneDepth: { value: target.depthTexture },
    pixel: { value: new THREE.Vector2(1, 1) },
    cameraNear: { value: 0.05 },
    cameraFar: { value: 65 },
    focusDepth: { value: 5 },
    focusRange: { value: 1.5 },
    blurLimit: { value: 4 },
    tapCount: { value: 8 },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    depthTest: false,
    depthWrite: false,
    vertexShader:
      'varying vec2 lensUv; void main(){lensUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `
      uniform sampler2D sceneColor,sceneDepth;
      uniform vec2 pixel;
      uniform float cameraNear,cameraFar,focusDepth,focusRange,blurLimit,tapCount;
      varying vec2 lensUv;
      #include <packing>
      float distanceAt(vec2 uv){return -perspectiveDepthToViewZ(texture2D(sceneDepth,uv).x,cameraNear,cameraFar);}
      void main(){
        float depth=distanceAt(lensUv);
        float blur=min(blurLimit,max(0.,abs(depth-focusDepth)-focusRange)*.65);
        vec3 original=texture2D(sceneColor,lensUv).rgb;
        vec3 color=original*2.; float weight=2.;
        if(blur>.05) for(int i=0;i<8;i++){
          if(float(i)>=tapCount) break;
          float angle=float(i)*6.283185/tapCount;
          vec2 uv=clamp(lensUv+vec2(cos(angle),sin(angle))*pixel*blur,vec2(0.),vec2(1.));
          // 遠景のぼけへ手前の魚の色がにじみ出ないよう、深度差を判定する。
          float tapWeight=distanceAt(uv)<depth-1. ? 0. : 1.;
          color+=texture2D(sceneColor,uv).rgb*tapWeight;weight+=tapWeight;
        }
        color/=weight;
        vec2 edge=(lensUv-.5)*2.;
        color*=1.-.085*smoothstep(.3,1.5,dot(edge,edge));
        gl_FragColor=vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const screen = new THREE.Scene(),
    camera2D = new THREE.Camera();
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  screen.add(quad);
  const size = new THREE.Vector2(),
    point = new THREE.Vector3();
  return {
    render(scene, camera, focus, range = 1.5) {
      renderer.getDrawingBufferSize(size);
      if (target.width !== size.x || target.height !== size.y) {
        target.setSize(size.x, size.y);
        uniforms.pixel.value.set(1 / size.x, 1 / size.y);
      }
      camera.updateMatrixWorld();
      uniforms.focusDepth.value = -point.copy(focus).applyMatrix4(camera.matrixWorldInverse).z;
      uniforms.focusRange.value = range;
      uniforms.cameraNear.value = camera.near;
      uniforms.cameraFar.value = camera.far;
      uniforms.blurLimit.value =
        size.x < COMPACT_BUFFER_WIDTH ? COMPACT_BLUR_PIXELS : FULL_BLUR_PIXELS;
      uniforms.tapCount.value = size.x < COMPACT_BUFFER_WIDTH ? 4 : 8;
      const previous = renderer.getRenderTarget();
      try {
        renderer.setRenderTarget(target);
        renderer.render(scene, camera);
        renderer.setRenderTarget(previous);
        renderer.render(screen, camera2D);
      } finally {
        renderer.setRenderTarget(previous);
      }
    },
    dispose() {
      target.dispose();
      material.dispose();
      quad.geometry.dispose();
    },
  };
}
