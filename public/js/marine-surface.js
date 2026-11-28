import * as THREE from 'three';

const BODY_RINGS = 80;
const BODY_SIDES = 40;
const FIN_EDGE_SAMPLES = 48;
const FIN_SUBDIVISIONS = 3;

/** 制作座標の断面を補間する。z方向の順序を維持し、細い尾でも負の半径を作らない。 */
export function sampleSection(profile, z) {
  let i = 0;
  while (i < profile.length - 2 && z > profile[i + 1][0]) i++;
  const t = THREE.MathUtils.clamp((z - profile[i][0]) / (profile[i + 1][0] - profile[i][0]), 0, 1);
  const values = [];
  for (let c = 1; c <= 3; c++) {
    const a = profile[Math.max(0, i - 1)][c] || 0,
      b = profile[i][c] || 0;
    const d = profile[i + 1][c] || 0,
      e = profile[Math.min(profile.length - 1, i + 2)][c] || 0;
    values.push(
      0.5 *
        (2 * b +
          (-a + d) * t +
          (2 * a - 5 * b + 4 * d - e) * t * t +
          (-a + 3 * b - 3 * d + e) * t * t * t),
    );
  }
  return {
    width: Math.max(0.0003, values[0]),
    height: Math.max(0.0003, values[1]),
    center: values[2],
  };
}

export function bodyGeometry(profile, top, belly) {
  const positions = [],
    colors = [],
    uv = [],
    indices = [];
  const dorsal = new THREE.Color(top),
    ventral = new THREE.Color(belly);
  for (let ring = 0; ring <= BODY_RINGS; ring++) {
    const z = THREE.MathUtils.lerp(profile[0][0], profile.at(-1)[0], ring / BODY_RINGS);
    const r = sampleSection(profile, z);
    for (let j = 0; j <= BODY_SIDES; j++) {
      const a = (j / BODY_SIDES) * Math.PI * 2,
        y = Math.sin(a);
      positions.push(Math.cos(a) * r.width, y * r.height + r.center, z);
      uv.push(ring / BODY_RINGS, j / BODY_SIDES);
      const edge = -0.15 + 0.025 * Math.sin(z * 32) + 0.02 * Math.sin(z * 71);
      const pale = 1 - THREE.MathUtils.smoothstep(y, edge - 0.2, edge + 0.04);
      const color = dorsal
        .clone()
        .multiplyScalar(0.83 + 0.24 * (1 - Math.max(0, y)))
        .lerp(ventral, pale);
      colors.push(color.r, color.g, color.b);
      if (ring < BODY_RINGS && j < BODY_SIDES) {
        const k = ring * (BODY_SIDES + 1) + j,
          l = k + BODY_SIDES + 1;
        indices.push(k, k + 1, l, k + 1, l + 1, l);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const normal = geometry.attributes.normal;
  for (let ring = 0; ring <= BODY_RINGS; ring++) {
    const a = ring * (BODY_SIDES + 1),
      b = a + BODY_SIDES;
    const n = new THREE.Vector3()
      .fromBufferAttribute(normal, a)
      .add(new THREE.Vector3().fromBufferAttribute(normal, b))
      .normalize();
    normal.setXYZ(a, n.x, n.y, n.z);
    normal.setXYZ(b, n.x, n.y, n.z);
  }
  return geometry;
}

/** 凹形状を含む輪郭を三角形分割し、縁からの距離で厚みを付ける。尾の切れ込みを埋めない。 */
export function finGeometry(outline, axis, thickness, color, tipColor = null) {
  const perpendicular = { x: ['z', 'y'], y: ['x', 'z'], z: ['x', 'y'] }[axis];
  const curve = new THREE.CatmullRomCurve3(
    outline.map((p) => new THREE.Vector3(...p)),
    true,
    'centripetal',
  );
  const edge = curve.getPoints(FIN_EDGE_SAMPLES).slice(0, -1);
  const project = (p) => new THREE.Vector2(p[perpendicular[0]], p[perpendicular[1]]);
  const contour = edge.map(project);
  const vertices = edge.map((p) => p.clone());
  let faces = THREE.ShapeUtils.triangulateShape(contour, []);
  for (let pass = 0; pass < FIN_SUBDIVISIONS; pass++) {
    const midpoints = new Map(),
      next = [];
    const midpoint = (a, b) => {
      const key = [Math.min(a, b), Math.max(a, b)].join(':');
      if (!midpoints.has(key)) {
        midpoints.set(key, vertices.length);
        vertices.push(vertices[a].clone().lerp(vertices[b], 0.5));
      }
      return midpoints.get(key);
    };
    for (const [a, b, c] of faces) {
      const ab = midpoint(a, b),
        bc = midpoint(b, c),
        ca = midpoint(c, a);
      next.push([a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]);
    }
    faces = next;
  }
  const distances = vertices.map((v) => {
    const p = project(v);
    let nearest = Infinity;
    for (let i = 0; i < contour.length; i++) {
      const a = contour[i],
        b = contour[(i + 1) % contour.length],
        d = b.clone().sub(a);
      const t = THREE.MathUtils.clamp(p.clone().sub(a).dot(d) / d.lengthSq(), 0, 1);
      nearest = Math.min(nearest, p.distanceTo(a.clone().addScaledVector(d, t)));
    }
    return nearest;
  });
  const maxDistance = Math.max(...distances, 0.0001),
    farthest = Math.max(...edge.map((p) => p.distanceTo(edge[0])));
  const positions = [],
    colors = [],
    uv = [],
    indices = [],
    base = new THREE.Color(color),
    tip = new THREE.Color(tipColor || color);
  for (const side of [1, -1])
    for (let i = 0; i < vertices.length; i++) {
      const p = vertices[i].clone();
      p[axis] +=
        side * thickness * Math.sin((Math.min(1, distances[i] / maxDistance) * Math.PI) / 2);
      positions.push(...p.toArray());
      uv.push(...project(p).toArray());
      let c = base.clone();
      if (axis === 'y' && side < 0) c.lerp(new THREE.Color('#d7ddd6'), 0.48);
      if (tipColor)
        c.lerp(tip, THREE.MathUtils.smoothstep(p.distanceTo(edge[0]) / farthest, 0.73, 0.93));
      colors.push(c.r, c.g, c.b);
    }
  const count = vertices.length;
  for (const [a, b, c] of faces) indices.push(a, b, c, a + count, c + count, b + count);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

const NOISE_GLSL = `
float marineHash(vec3 p){p=fract(p*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
float marineNoise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
return mix(mix(mix(marineHash(i),marineHash(i+vec3(1,0,0)),f.x),mix(marineHash(i+vec3(0,1,0)),marineHash(i+vec3(1,1,0)),f.x),f.y),mix(mix(marineHash(i+vec3(0,0,1)),marineHash(i+vec3(1,0,1)),f.x),mix(marineHash(i+vec3(0,1,1)),marineHash(i+vec3(1,1,1)),f.x),f.y),f.z);}
`;
/** 高周波の粒、低周波の色むら、種固有の斑点。既存の編集シェーダーより先に適用する。 */
export function addMarineSkin(material, pattern = 'plain') {
  const patternId = { plain: 0, whale: 1, zebra: 2, cetacean: 3 }[pattern];
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec3 marinePosition; varying vec3 marineModelNormal;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nmarinePosition=position;marineModelNormal=normal;',
      );
    shader.fragmentShader =
      'varying vec3 marinePosition; varying vec3 marineModelNormal;\n' +
      NOISE_GLSL +
      shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <roughnessmap_fragment>',
      `
      vec3 mp=marinePosition;
      float grain=marineNoise(mp*185.0),mottle=marineNoise(mp*21.0)*.65+marineNoise(mp*49.0)*.35;
      float pores=marineNoise(mp*vec3(470.,390.,430.));
      diffuseColor.rgb*=.88+mottle*.22+(pores-.5)*.055;
      ${
        patternId === 1
          ? `vec3 mn=abs(marineModelNormal);
      vec2 plane=mn.y>mn.x?mp.zx:mp.zy;
      vec2 cell=plane*vec2(31.,47.); cell+=vec2(marineNoise(mp*18.),marineNoise(mp*22.+3.))*.42;vec2 ci=floor(cell);vec2 offset=vec2(marineHash(vec3(ci,2.)),marineHash(vec3(ci,7.)))*.32;
      float spot=1.-smoothstep(.08,.18,length(fract(cell)-.5-offset+.16));
      float stripe=(1.-smoothstep(.02,.06,abs(fract(mp.z*15.5+marineNoise(mp*14.)*.16)-.5)))*.065;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.77,.83,.76),max(spot,stripe)*smoothstep(-.014,.025,mp.y)*.85);`
          : ''
      }
      ${
        patternId === 2
          ? `vec3 cell=mp*67.;vec3 ci=floor(cell);vec3 offset=vec3(marineHash(ci),marineHash(ci+4.),marineHash(ci+9.))*.3;
      float spot=1.-smoothstep(.19,.27,length(fract(cell)-.5-offset+.15));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.105,.078,.045),spot*smoothstep(-.045,.015,mp.y)*.85);`
          : ''
      }
      ${patternId === 3 ? `float scar=smoothstep(.84,.92,marineNoise(mp*vec3(155.,38.,9.)))*.03;diffuseColor.rgb+=scar;` : ''}
      #include <roughnessmap_fragment>
      roughnessFactor=clamp(roughnessFactor+(grain-.5)*.12,.32,.7);`,
    );
    // 水中の柔らかな反射に残る、ごく浅い皮膚の凹凸。画面微分でモデルの拡大縮小に追従する。
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_maps>',
      `#include <normal_fragment_maps>
      float skinHeight=marineNoise(marinePosition*185.)*.00016;
      vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition);
      vec3 rx=cross(sy,normal),ry=cross(normal,sx);float det=dot(sx,rx);
      if(abs(det)>1.e-10) normal=normalize(abs(det)*normal-sign(det)*(dFdx(skinHeight)*rx+dFdy(skinHeight)*ry));`,
    );
  };
  material.customProgramCacheKey = () => `marine-skin-v3-${pattern}`;
  material.userData.skinPattern = pattern;
  return material;
}
