import { createOceanLens } from './ocean-lens.js';
import { seabedHeight } from './seabed-height.js';
import { createWaterMedium, softenMarineParticles } from './water-optics.js';
import { companionTraits } from './memory-catalog.js';
import { createSurfaceShips } from './surface-ships.js';
import { JourneySwim } from './journey-swim.js';
import { createAffection } from './affection.js';
import { renderQuality } from './render-quality.js';
import { seaGeography, seabedOffset } from './sea-geography.js';
import { seaProfile } from './sea-profiles.js';
import { neighborPose } from './neighbor-motion.js';
import { naturalSurface, erodedRockGeometry, surfaceNoise } from './natural-surfaces.js';
import { wrapTravelDepth, backwardFlow } from './travel-motion.js';
import { createTapGesture } from './tap-gesture.js';
import { tankViewPose } from './tank-view.js';
import { createAquariumLighting } from './aquarium-lighting.js';
import { createTank } from './tank.js';
import { createSeaHabitat } from './sea-habitat.js';
import { decorationsFor, TANK_FLOOR } from './tank-layout.js';
import { TankNavigation, bodyEnvelope, obstacleKey } from './tank-navigation.js';
import { TankRouteFollower } from './tank-route-follower.js';
import { SwimSteering } from './swim-steering.js';
import { previewBounds, swimmingBounds, followingDistance } from './framing.js';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { loadActor, applyAppearance, SPECIES } from './actors.js';
import { PetReaction, reactionProfile, headingTo } from './pet-reaction.js';
const $ = (id) => document.getElementById(id);
const MAX_FRAME_SECONDS = 0.05;
const NEIGHBOR_TRANSITION_SECONDS = 4;
const WATER_FOG_DENSITY = 0.075;
const DEFAULT_VIEW_DISTANCE = 5.1;
// 停止半径0.18の直前で挨拶の向きへ。反応の到着判定0.2より内側に保つ。
const REACTION_FACING_DISTANCE = 0.19;
const MIN_FIN_SPEED = 0.12;
// ゲーム内の移動感に合わせた景色の速度(m/s)。実際の地球上の移動速度とは別。
const TRAVEL_SCENERY_SPEED = 1.6;
const FOREGROUND_PARTICLE_SPEED_RATIO = 1.35;
export function createOcean(container, initialPet, onCare = () => {}) {
  const affection = createAffection();
  const affectionPoint = new THREE.Vector3();
  function expressCare(kind) {
    if (editing || browsing) return;
    affection.show();
    onCare(kind);
  }
  let pet = initialPet;
  let traveling = false;
  let viewingSurface = false;
  let travelDistance = 0;
  const journeySwim = new JourneySwim(initialPet.id);
  let journeySpeed = TRAVEL_SCENERY_SPEED;
  const travelOffset = new THREE.Vector2();
  const travelForward = new THREE.Vector3();
  const scenery = new THREE.Group();
  const journeyBankAxis = new THREE.Vector3(0, 0, 1);
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  // 撮影時だけ直前に描画して転写するため、毎フレームのバッファ保持は不要。
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.8));
  renderer.setClearColor(0x167e98);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  container.append(renderer.domElement);
  const lens = createOceanLens(renderer);
  const lensFocus = new THREE.Vector3();
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x167e98);
  scene.fog = new THREE.FogExp2(0x16839c, WATER_FOG_DENSITY);
  const camera = new THREE.PerspectiveCamera(43, 1, 0.05, 65);
  let visibleViewWidth = innerWidth,
    visibleViewHeight = innerHeight;
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.enablePan = false;
  controls.minDistance = 2.6;
  controls.maxDistance = 8;
  controls.minPolarAngle = Math.PI * 0.34;
  controls.maxPolarAngle = Math.PI * 0.55;
  let waterViewFactor = 1;
  let waterMedium = null;
  let followPet = false;
  let preferredFollow = true;
  let tankView = 'front';
  let homeViewDistance = DEFAULT_VIEW_DISTANCE,
    homeViewHeight = -0.05;
  function clearViewInertia() {
    // 公開 API で残った回転・移動量を消化してから、新しい視点を設定する。
    const damping = controls.enableDamping;
    controls.enableDamping = false;
    controls.update();
    controls.enableDamping = damping;
  }
  function resetView() {
    viewingSurface = false;
    clearViewInertia();
    controls.minDistance = 2.6;
    waterViewFactor = 1;
    controls.maxDistance = Math.max(8, homeViewDistance + 2);
    controls.minPolarAngle = Math.PI * 0.34;
    controls.maxPolarAngle = Math.PI * 0.55;
    tankView = 'front';
    for (const button of document.querySelectorAll('[data-tank-view]'))
      button.setAttribute('aria-pressed', String(button.dataset.tankView === 'front'));
    followPet = false;
    document.body.classList.remove('following-pet');
    $('follow-pet')?.setAttribute('aria-pressed', 'false');
    if ($('follow-pet')) $('follow-pet').textContent = 'うちの子に寄る';
    $('tank-focus-pet')?.setAttribute('aria-pressed', 'false');
    $('tank-focus-home')?.setAttribute('aria-pressed', 'true');
    camera.position.set(0, homeViewHeight + 0.55, homeViewDistance);
    controls.target.set(0, homeViewHeight, 0);
    controls.update();
  }
  resetView();
  const ambient = new THREE.HemisphereLight(0xd3dde2, 0x555044, 1.25);
  scene.add(ambient);
  const sun = new THREE.DirectionalLight(0xffe1b5, 3.5);
  sun.position.set(-3, 7, 4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, {
    left: -16,
    right: 16,
    top: 16,
    bottom: -16,
    near: 0.5,
    far: 55,
  });
  sun.shadow.bias = -0.0003;
  sun.shadow.normalBias = 0.035;
  sun.shadow.intensity = 0.6;
  scene.add(sun);
  const rim = new THREE.DirectionalLight(0x43d5e6, 2);
  rim.position.set(3, 2, -4);
  scene.add(rim);
  // 水の青さを残しつつ、暗い皮膚や腹面の細部を読める弱い正面光。
  const fill = new THREE.DirectionalLight(0xe6f1f4, 0.85);
  fill.position.set(1, 1.5, 5);
  scene.add(fill);

  // 地形・植生は軽いプリミティブで構成し、魚のモデルを主役にする。
  const floorGeometry = new THREE.PlaneGeometry(55, 55, 65, 65);
  floorGeometry.rotateX(-Math.PI / 2);
  const vertices = floorGeometry.attributes.position;
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i),
      z = vertices.getZ(i);
    vertices.setY(i, seabedHeight(x, z));
  }
  floorGeometry.computeVertexNormals();
  const causticUniform = { value: 0 },
    causticStrength = { value: 1 },
    seabedTravel = { value: new THREE.Vector2() };
  const floorMaterial = new THREE.MeshStandardMaterial({ color: 0x719e91, roughness: 1 });
  const floorTargetColor = floorMaterial.color.clone();
  floorMaterial.onBeforeCompile = (shader) => {
    shader.uniforms.oceanTime = causticUniform;
    shader.uniforms.seabedTravel = seabedTravel;
    shader.uniforms.causticStrength = causticStrength;
    shader.vertexShader =
      'varying vec3 seaPosition;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nseaPosition=position;',
      );
    shader.fragmentShader =
      surfaceNoise +
      '\nuniform float oceanTime; uniform vec2 seabedTravel; uniform float causticStrength; varying vec3 seaPosition;\n' +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
    float sandZ = seaPosition.z - seabedTravel.y;
    float sandX = seaPosition.x - seabedTravel.x;
    float a=sin(sandX*3.8+sin(sandZ*2.2+oceanTime*.34));
    float b=sin(sandZ*4.3+sin(sandX*2.5-oceanTime*.28));
    float lightBand=pow(max(0.0,1.0-abs(a+b)*.7),15.0);
    // 砂粒と潮の砂紋は海底に固定し、光だけをゆっくり動かす。
    float sandGrain=marineNoise(vec3(sandX*55.,0.,sandZ*55.));
    float ripple=pow(.5+.5*sin(sandZ*12.+sin(sandX*1.4)*2.2+marineNoise(vec3(sandX*.9,0.,sandZ*.9))*6.),3.);
    float silt=marineGrain(vec3(sandX*.6,0.,sandZ*.6));
    float mineral=marineNoise(vec3(sandX*110.,0.,sandZ*110.));
    float sediment=marineGrain(vec3(sandX*2.1,0.,sandZ*2.1));
    float shellGrain=smoothstep(.74,.83,mineral)*(1.-smoothstep(18.,30.,length(vViewPosition)));
    diffuseColor.rgb *= mix(vec3(.78,.80,.72),vec3(1.08,1.04,.96),sediment);
    diffuseColor.rgb += vec3(.09,.08,.06)*shellGrain;
    diffuseColor.rgb *= mix(vec3(.48,.46,.41),vec3(1.06,1.03,.94),silt);
    diffuseColor.rgb *= .84+.11*sandGrain+.10*ripple+.06*mineral;
    diffuseColor.rgb *= 1.+.15*lightBand*causticStrength;
  `,
        )
        .replace(
          '#include <normal_fragment_begin>',
          `#include <normal_fragment_begin>
        float sandHeight=.032*ripple+.006*sandGrain;
        vec3 surfaceX=dFdx(-vViewPosition), surfaceY=dFdy(-vViewPosition);
        vec3 slopeX=cross(surfaceY,normal), slopeY=cross(normal,surfaceX);
        float area=dot(surfaceX,slopeX);
        normal=normalize(abs(area)*normal-sign(area)*(dFdx(sandHeight)*slopeX+dFdy(sandHeight)*slopeY));
      `,
        );
  };
  const seabed = new THREE.Mesh(floorGeometry, floorMaterial);
  seabed.receiveShadow = true;
  scene.add(seabed);
  const rockMaterial = naturalSurface(
    new THREE.MeshStandardMaterial({
      color: 0x747a71,
      roughness: 0.95,
      flatShading: false,
    }),
    'rock',
  );
  const rocks = [];
  const tank = createTank(scene);
  const habitat = createSeaHabitat(scenery, {
    caustics: causticStrength,
    onMaterials: (root) => waterMedium?.apply(root),
  });
  scene.add(scenery);
  const surfaceShips = createSurfaceShips(scene);
  let targetSeabedOffset = 0;
  const neighborLabels = document.createElement('div');
  neighborLabels.className = 'ocean-names';
  neighborLabels.setAttribute('aria-label', '同じ海を泳ぐ仲間');
  container.append(neighborLabels);
  const labelRay = new THREE.Raycaster();
  const rockGeometry = erodedRockGeometry();
  function rock(x, z, size) {
    const mesh = new THREE.Mesh(rockGeometry, rockMaterial);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.position.set(x, -1.7, z);
    mesh.scale.set(size, size * 0.72, size * 0.85);
    mesh.rotation.set(0.2, Math.random() * 6, 0.15);
    scene.add(mesh);
    rocks.push(mesh);
  }
  for (const [x, z, size] of [
    [-3, -0.5, 1.4],
    [3.7, -1, 1.6],
    [-5, -4, 2.2],
    [5, -7, 2.5],
    [-2, -9, 1.3],
    [2, -12, 2],
    [6, 2, 2],
    [-5, 3, 1.7],
    [-1.9, 1.4, 0.7],
    [1.8, 0.8, 0.65],
  ])
    rock(x, z, size);
  const weeds = [];
  const weedMaterials = [0x377e74, 0x3a9a87, 0x589c83].map(
    (color) => new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide, roughness: 0.9 }),
  );
  for (let i = 0; i < 55; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const x = side * (2.8 + Math.random() * 8),
      z = -Math.random() * 18 + 2;
    const group = new THREE.Group();
    group.position.set(x, -1.65, z);
    const height = 0.6 + Math.random() * 2.6;
    const stalk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.03, height, 5),
      weedMaterials[i % 3],
    );
    stalk.position.y = height / 2;
    group.add(stalk);
    for (let j = 1; j < 6; j++) {
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(1, 6, 4), weedMaterials[i % 3]);
      leaf.scale.set(0.11, height * 0.14, 0.022);
      leaf.position.set(j % 2 ? 0.1 : -0.1, (height * j) / 6, 0);
      leaf.rotation.z = j % 2 ? -0.6 : 0.6;
      group.add(leaf);
    }
    group.rotation.y = Math.random() * Math.PI;
    scene.add(group);
    weeds.push({ group, phase: Math.random() * 6 });
  }
  // 水面の揺れで明暗がほどける光芒と微粒子で、水柱の奥行きを出す。
  const rayStrength = { value: 1 };
  const rayTime = { value: 0 };
  const driftingScenery = [...rocks, ...weeds.map((weed) => weed.group)];
  for (const mesh of driftingScenery) {
    mesh.userData.travelOriginZ = mesh.position.z;
    scenery.add(mesh);
  }
  const rayMaterial = new THREE.ShaderMaterial({
    uniforms: { lightStrength: rayStrength, lightTime: rayTime, lightColor: { value: sun.color } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader:
      'varying vec2 rayUv; void main(){rayUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader: `uniform float lightStrength; uniform float lightTime; uniform vec3 lightColor; varying vec2 rayUv;
      void main(){
        float center=.5+.06*sin(rayUv.y*4.+lightTime*.18);
        float edge=max(0.,1.-abs(rayUv.x-center)*2.);
        float surfaceFlicker=.62+.18*sin(rayUv.y*8.-lightTime*.31)+.2*sin(rayUv.x*16.+lightTime*.22);
        float a=pow(edge,3.)*sin(rayUv.y*3.14159)*surfaceFlicker*.032;
        gl_FragColor=vec4(mix(vec3(.50,.80,.90),lightColor,.35),a*lightStrength);
      }`,
  });
  for (let i = 0; i < 7; i++) {
    const ray = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 12), rayMaterial);
    ray.position.set(-5 + i * 1.8, 3, -4 - i * 0.7);
    ray.rotation.z = -0.25;
    scene.add(ray);
  }
  const particlePositions = new Float32Array(260 * 3);
  for (let i = 0; i < particlePositions.length; i += 3) {
    particlePositions[i] = (Math.random() - 0.5) * 22;
    particlePositions[i + 1] = Math.random() * 9 - 1.5;
    particlePositions[i + 2] = -Math.random() * 24 + 4;
  }
  const particleOrigins = particlePositions.slice();
  const particleGeometry = new THREE.BufferGeometry();
  particleGeometry.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3));
  const particles = new THREE.Points(
    particleGeometry,
    new THREE.PointsMaterial({
      color: 0xb0dce2,
      size: 0.028,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
    }),
  );
  softenMarineParticles(particles.material);
  scene.add(particles);
  waterMedium = createWaterMedium(scene, particles.material);
  waterMedium.apply(scene);
  let seaClockOffsetMs = 0;
  const lighting = createAquariumLighting({
    scene,
    sun,
    ambient,
    fill,
    rim,
    rays: rayStrength,
    caustics: causticStrength,
    renderer,
  });

  const holder = new THREE.Group();
  const petStage = new THREE.Group();
  petStage.add(holder);
  scene.add(petStage);
  let browsing = false;
  let pickerLayout = null,
    tapUntil = 0;
  const tapTarget = new THREE.Vector3();
  const tapRipple = new THREE.Mesh(
    new THREE.RingGeometry(0.12, 0.15, 32),
    new THREE.MeshBasicMaterial({
      color: 0xcdf8e9,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  scene.add(tapRipple);
  let adultPreview = false;
  const visualSize = () => pet.size * (adultPreview ? 1 : pet.growth?.scale || 1);
  let editing = false,
    editingPanelId = 'tank-dialog',
    active = true,
    approachSpeed = 0.9;
  let actorDimensions = null;
  let actor = null,
    loadToken = 0,
    loadedSpecies = null,
    elapsed = 0,
    mode = 'swimming',
    greetingUntil = 0;
  const reaction = new PetReaction();
  const steering = new SwimSteering();
  const swimForward = new THREE.Vector3();
  let profile = reactionProfile(pet.species);
  let presentationYaw = profile.greetingYaw;
  const xAxis = new THREE.Vector3(1, 0, 0);
  const greetingRotation = new THREE.Quaternion();
  const mouthWorld = new THREE.Vector3();
  const mouthLocal = new THREE.Vector3();
  const greetingTarget = new THREE.Vector3();
  const travelTarget = new THREE.Vector3();
  const desiredRotation = new THREE.Quaternion();
  const yAxis = new THREE.Vector3(0, 1, 0);
  const nearbyActors = new Map();
  let environment = null;
  function tell(text, seconds = 5) {
    $('greeting').textContent = text;
    $('greeting').classList.remove('quiet');
    greetingUntil = elapsed + seconds;
  }
  let reactionVersion = 0;
  function beginReaction(kind) {
    reactionVersion++;
    tapUntil = 0;
    const variation = Math.random();
    profile = reactionProfile(pet.species);
    presentationYaw = profile.greetingYaw;
    greetingRotation
      .setFromAxisAngle(yAxis, presentationYaw)
      .multiply(new THREE.Quaternion().setFromAxisAngle(xAxis, profile.greetingPitch));
    const traits = companionTraits(pet.id, pet.care?.points);
    reaction.greetingSeconds = traits.greetingSeconds;
    approachSpeed = profile.speed * traits.speed * (0.88 + variation * 0.24);
    reaction.start(kind, variation);
    mode = reaction.phase;
    greetingTarget.set(
      traits.favoriteX * 0.4 + (variation - 0.5) * 0.3,
      pet.species === 'jellyfish' ? 0.42 : 0.08 + variation * 0.07,
      traits.approachZ - Math.max(0, pet.size - 1) * 0.65,
    );
    if (navigation) {
      const safe = navigation.nearest(greetingTarget);
      if (safe) greetingTarget.set(safe.x, safe.y, safe.z);
    }
    follower?.reset();
    actor?.setMotion('swim');
    $('activity').textContent = kind === 'feed' ? 'ごはんに気づきました' : 'こちらに気づきました';
    tell(
      kind === 'feed'
        ? 'ごはんに気づいたみたい。'
        : [
            '気づいて、こちらを見たみたい。',
            'ゆっくり、会いにきてくれます。',
            '少し寄り道して、ごあいさつ。',
          ][Math.floor(variation * 3)],
      6,
    );
  }
  function greet() {
    clearFood();
    if (pet.phase && pet.phase !== 'home' && !editing && !browsing) return;
    beginReaction('call');
  }
  // GLBの口の位置を使う。クラゲは傘の下の口腕へ餌を導く。
  function mouthPosition(target) {
    const uniforms = actor.mesh.uniforms;
    const length = uniforms.uLen.value;
    const snout = uniforms.uSnout.value;
    const jawY = uniforms.uMouthShape.value.y;
    mouthLocal.set(
      pet.species === 'jellyfish' ? 0 : snout - length * 0.025,
      pet.species === 'jellyfish' ? -length * 0.2 : jawY,
      0,
    );
    const model = actor.mesh.root.children[0];
    model.updateWorldMatrix(true, false);
    return target.copy(mouthLocal).applyMatrix4(model.matrixWorld);
  }
  async function changeFish(id) {
    const token = ++loadToken;
    $('retry').hidden = true;
    $('loading').classList.remove('hidden');
    $('loading').querySelector('span').textContent = '海につながっています';
    try {
      const next = await loadActor(id);
      if (token !== loadToken) {
        next.dispose();
        return;
      }
      applyAppearance(next, pet);
      next.setMotion('swim');
      next.setDetail('high');
      clearFood();
      if (actor) {
        holder.remove(actor.object);
        actor.dispose();
      }
      actor = next;
      loadedSpecies = id;
      pickerLayout = null;
      holder.add(actor.object);
      waterMedium.apply(actor.object);
      const center = previewBounds(actor.object, holder, new THREE.Quaternion()).getCenter(
        new THREE.Vector3(),
      );
      actor.object.position.sub(center);
      actorDimensions = swimmingBounds(actor.object, holder);
      holder.scale.setScalar((2.15 / actor.length) * visualSize());
      holder.position.set(innerWidth < 650 ? -0.35 : -1.2, 0.1, -1.5);
      holder.rotation.y = 0.6;
      navigationKey = '';
      configureNavigation(true);
      $('pet-name').textContent = pet.name;
      $('loading').classList.add('hidden');
      greet();
      if (!browsing && !editing && preferredFollow) focusPet();
      return true;
    } catch (error) {
      if (token !== loadToken) return;
      console.error(error);
      $('loading').querySelector('span').textContent =
        '生きものを読み込めませんでした。もう一度つないでみてください。';
      $('retry').hidden = false;
      $('retry').onclick = () => changeFish(pet.species);
      return false;
    }
  }

  const foodGeometry = new THREE.SphereGeometry(0.025, 6, 5);
  const foodMaterial = new THREE.MeshStandardMaterial({ color: 0xeac78d, roughness: 1 });
  let food = [];
  function clearFood() {
    for (const item of food) scene.remove(item.mesh);
    food = [];
  }
  function feed() {
    if (!actor || (pet.phase && pet.phase !== 'home' && !editing)) return;
    clearFood();
    beginReaction('feed');
    expressCare('feed');
    // 到着予定の頭の先に餌を置く。頭上に置いて素通りするのを防ぐ。
    mouthPosition(mouthWorld);
    const model = actor.mesh.root.children[0];
    // LOD側の回転・全長補正も含めて、到着予定の口の位置を求める。
    const foodTarget = mouthLocal
      .clone()
      .applyMatrix4(model.matrix)
      .add(actor.object.position)
      .multiplyScalar(holder.scale.x)
      .applyQuaternion(greetingRotation)
      .add(greetingTarget);
    for (let i = 0; i < 8; i++) {
      const mesh = new THREE.Mesh(foodGeometry, foodMaterial);
      mesh.scale.setScalar(profile.foodSize);
      mesh.position
        .copy(foodTarget)
        .add(
          new THREE.Vector3(
            (Math.random() - 0.5) * 0.16,
            0.09 + Math.random() * 0.12,
            (Math.random() - 0.5) * 0.12,
          ),
        );
      scene.add(mesh);
      food.push({ mesh, born: elapsed, eaten: false });
    }
  }
  let navigation = null,
    navigationKey = '',
    follower = null;
  let relocation = null;
  const originalOpacity = new WeakMap();
  function fadeActor(value) {
    actor?.object.traverse((part) => {
      if (!part.material) return;
      for (const material of Array.isArray(part.material) ? part.material : [part.material]) {
        if (!originalOpacity.has(material))
          originalOpacity.set(material, {
            opacity: material.opacity,
            transparent: material.transparent,
          });
        const original = originalOpacity.get(material);
        const transparent = value < 1 || original.transparent;
        if (material.transparent !== transparent) {
          material.transparent = transparent;
          material.needsUpdate = true;
        }
        material.opacity = original.opacity * value;
      }
    });
  }
  function configureNavigation(initial = false) {
    if (!actor || browsing) return;
    const items = environment?.home ? decorationsFor(environment.home) : [];
    const scale = (2.15 / actor.length) * visualSize();
    const key = JSON.stringify([
      loadedSpecies,
      Math.round(scale * 1000),
      innerWidth,
      innerHeight,
      obstacleKey(items),
    ]);
    if (key === navigationKey) return;
    const previousTankView = tankView;
    navigationKey = key;
    const bounds = actorDimensions;
    navigation = new TankNavigation(
      items,
      bodyEnvelope(bounds, scale, Math.max(0.12, reactionProfile(pet.species).greetingPitch)),
    );
    tank.setBounds(navigation.water);
    const previousDistance = homeViewDistance;
    homeViewHeight = Math.max(0.2, (navigation.bounds.minY + navigation.bounds.maxY) / 2);
    homeViewDistance = Math.max(
      DEFAULT_VIEW_DISTANCE,
      ((navigation.water.maxY + 1.6) / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) * 0.65,
    );
    if (innerWidth < 650) {
      const horizontalFit =
        (navigation.body.radius + 0.9) /
        (Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect);
      homeViewDistance = Math.max(homeViewDistance, horizontalFit);
    }
    controls.maxDistance = Math.max(8, homeViewDistance + 2);
    if (Math.abs(homeViewDistance - previousDistance) > 0.15 || initial) resetView();
    follower = new TankRouteFollower(navigation);
    const safe = navigation.nearest(holder.position);
    const centralLane = [-1.5, 0, 1.5].filter((x) =>
      navigation.isSafe({ x, y: 0.1, z: -0.5 }),
    ).length;
    $('tank-space-status').textContent = !safe
      ? '泳げる場所がありません。飾りを減らすか、小さくしてみてください。'
      : centralLane === 0
        ? '中央は狭いため、飾りの上や外側を泳ぎます。背の高い飾りを端へ寄せると、通り道が広がります。'
        : 'この大きさで泳げる空間があります。';
    if (initial) {
      relocation = null;
      fadeActor(1);
    }
    if (safe && !navigation.isSafe(holder.position)) {
      if (initial) holder.position.set(safe.x, safe.y, safe.z);
      else relocation = { seconds: 0, target: safe, moved: false, reactionVersion };
    } else if (relocation) {
      relocation = null;
      fadeActor(1);
    }
    if (!safe) {
      relocation = null;
      clearFood();
    }
    if (previousTankView !== 'front') setTankView(previousTankView);
  }
  function routeTarget(target, key) {
    if (!follower) return holder.position.clone();
    const point = follower.target(holder.position, target, key, elapsed);
    return new THREE.Vector3(point.x, point.y, point.z);
  }
  function moveSafely(dt, speed) {
    if (!follower) return;
    const next = follower.advance(holder.position, dt, speed);
    holder.position.set(next.x, next.y, next.z);
  }
  function swimToward(dt, waypoint, destination, speed) {
    if (!navigation) return;
    const before = swimForward.set(0, 0, 1).applyQuaternion(holder.quaternion);
    const previousHeading = Math.atan2(before.x, before.z);
    holder.quaternion.rotateTowards(desiredRotation, dt * profile.turnSpeed);
    swimForward.set(0, 0, 1).applyQuaternion(holder.quaternion);
    const next = steering.advance(
      holder.position,
      swimForward,
      waypoint,
      holder.position.distanceTo(destination),
      dt,
      speed,
      navigation,
    );
    const distance = holder.position.distanceTo(new THREE.Vector3(next.x, next.y, next.z));
    const turn = Math.atan2(swimForward.x, swimForward.z) - previousHeading;
    // 元キットの推進・旋回入力へ渡し、尾びれの推進と体の曲がりを実際の動きに合わせる。
    actor.drive = {
      speed: Math.max(MIN_FIN_SPEED, dt > 0 ? distance / dt : 0) / holder.scale.x,
      turnRate: dt > 0 ? Math.atan2(Math.sin(turn), Math.cos(turn)) / dt : 0,
    };
    holder.position.set(next.x, next.y, next.z);
  }
  function updatePet(dt) {
    if (!actor) return;
    actor.drive = null;
    configureNavigation();
    holder.visible =
      browsing ||
      ((traveling || editing || adultPreview || pet.phase === 'home' || !pet.phase) &&
        !!navigation?.nodes.length);
    if (browsing) {
      actor.setMotion('swim');
      if (!pickerLayout) {
        const rect = $('picker-swipe').getBoundingClientRect();
        desiredRotation.setFromAxisAngle(yAxis, pet.species === 'manta' ? -0.3 : -1.15);
        if (pet.species === 'manta')
          desiredRotation.multiply(new THREE.Quaternion().setFromAxisAngle(xAxis, 0.38));
        const bounds = previewBounds(actor.object, holder, desiredRotation);
        const dimensions = bounds.getSize(new THREE.Vector3());
        const ray = new THREE.Raycaster();
        ray.setFromCamera(
          new THREE.Vector2(
            ((rect.left + rect.width / 2) / innerWidth) * 2 - 1,
            1 - ((rect.top + rect.height / 2) / innerHeight) * 2,
          ),
          camera,
        );
        const target = ray.ray.intersectPlane(
          new THREE.Plane(new THREE.Vector3(0, 0, 1), -1.05),
          new THREE.Vector3(),
        );
        const worldHeight =
          2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * (camera.position.z - 1.05);
        const scale =
          Math.min(
            (worldHeight * rect.height) / innerHeight / dimensions.y,
            (worldHeight * camera.aspect * rect.width) / innerWidth / dimensions.x,
          ) * 0.78;
        const center = bounds.getCenter(new THREE.Vector3()).multiplyScalar(scale);
        pickerLayout = { target: target.sub(center), scale, rotation: desiredRotation.clone() };
      }
      holder.scale.setScalar(pickerLayout.scale);
      holder.position.copy(pickerLayout.target);
      holder.quaternion.copy(pickerLayout.rotation);
      actor.update(dt);
      return;
    }
    if (editing && editingPanelId === 'preferences') {
      // 外見の調整中は体の側面を保ち、色や模様を背面に隠さない。
      holder.rotation.set(
        pet.species === 'manta' ? 0.26 : 0,
        pet.species === 'manta' ? -0.3 : -1.15,
        0,
        'YXZ',
      );
      actor.setMotion('swim');
      actor.update(dt);
      return;
    }
    if (traveling && !editing) {
      // 追従視点では魚を中心に保ち、前進量を景色側へ渡す。
      // 船底の深さと、傾いた体・ひれの余白を確保する。
      const clearance = 1.05 + navigation.body.halfHeight + navigation.body.radius * 0.25;
      const pose = journeySwim.update(
        dt,
        surfaceShips.height(),
        clearance,
        environment ? seaGeography(environment.sea).ships : true,
        reducedMotion.matches,
        SPECIES.find((species) => species.id === pet.species)?.kind ?? 'fish',
        {
          ship: surfaceShips.nearby(),
          landmark: habitat.nearby(),
          school: (() => {
            const other = [...nearbyActors.values()].find(
              (item) =>
                item.wild &&
                !item.leaving &&
                item.group.position.length() < 18 &&
                Math.sin(elapsed * 0.04) > 0.7,
            );
            return other ? { heading: other.group.rotation.y } : null;
          })(),
          friend: [...nearbyActors.values()].some((other) => other.parallel && !other.leaving)
            ? { heading: journeySwim.headingTarget }
            : null,
        },
      );
      const activityLabels = {
        'follow-school': '小さな仲間の流れに沿っています',
        'inspect-wreck': '沈没船のそばをゆっくり巡っています',
        'forest-edge': '海の森に沿って泳いでいます',
        parallel: '顔なじみと並んで泳いでいます',
        'under-ship': '船の下で深さを取っています',
      };
      $('activity').textContent = activityLabels[pose.behavior] || '自由に海を泳いでいます';
      journeySpeed = pose.speed;
      const previousForward = travelForward.set(0, 0, 1).applyQuaternion(holder.quaternion);
      const previousHeading = Math.atan2(previousForward.x, previousForward.z);
      desiredRotation.setFromAxisAngle(yAxis, pose.heading);
      desiredRotation.multiply(new THREE.Quaternion().setFromAxisAngle(xAxis, -pose.pitch));
      desiredRotation.multiply(new THREE.Quaternion().setFromAxisAngle(journeyBankAxis, pose.bank));
      holder.quaternion.slerp(desiredRotation, 1 - Math.exp(-dt * 2));
      holder.position.x *= Math.exp(-dt * 2);
      holder.position.z *= Math.exp(-dt * 2);
      holder.position.y = pose.height;
      actor.setMotion('swim');
      travelForward.set(0, 0, 1).applyQuaternion(holder.quaternion);
      const turn = Math.atan2(travelForward.x, travelForward.z) - previousHeading;
      actor.drive = {
        speed: Math.hypot(pose.speed, pose.verticalSpeed) / holder.scale.x,
        turnRate: dt > 0 ? Math.atan2(Math.sin(turn), Math.cos(turn)) / dt : 0,
      };
      actor.update(dt);
      return;
    }
    if (relocation) {
      // 模様替えや成長プレビューで重なった時だけ、姿を薄くして安全な場所へ切り替える。
      // 通常の遊泳では座標の押し出し・瞬間的な上下補正を行わない。
      relocation.seconds += dt;
      if (relocation.seconds >= 0.25 && !relocation.moved) {
        holder.position.set(relocation.target.x, relocation.target.y, relocation.target.z);
        relocation.moved = true;
      }
      fadeActor(Math.min(1, Math.abs(relocation.seconds - 0.25) / 0.25));
      actor.update(dt);
      if (relocation.seconds >= 0.5) {
        const needsGreeting = relocation.reactionVersion === reactionVersion;
        relocation = null;
        fadeActor(1);
        if (needsGreeting) greet();
      }
      return;
    }
    if (!holder.visible) {
      if (followPet) resetView();
      clearFood();
      tapRipple.material.opacity = 0;
      tapUntil = 0;
      return;
    }
    if (elapsed < tapUntil) {
      const safeTarget = routeTarget(tapTarget, 'tap');
      const dx = safeTarget.x - holder.position.x,
        dz = safeTarget.z - holder.position.z;
      desiredRotation.setFromAxisAngle(yAxis, headingTo(dx, dz, holder.rotation.y));
      desiredRotation.multiply(
        new THREE.Quaternion().setFromAxisAngle(
          xAxis,
          -THREE.MathUtils.clamp(
            Math.atan2(safeTarget.y - holder.position.y, Math.hypot(dx, dz)),
            -0.12,
            0.12,
          ),
        ),
      );
      swimToward(dt, safeTarget, tapTarget, profile.speed);
      actor.update(dt);
      tapRipple.material.opacity = Math.min(0.7, (tapUntil - elapsed) / 3);
      tapRipple.scale.setScalar(1 + (1 - tapRipple.material.opacity) * 2);
      return;
    }
    tapRipple.material.opacity = 0;
    if (tapUntil) {
      tapUntil = 0;
      reaction.transition('swimming');
      mode = 'swimming';
      $('activity').textContent = 'のんびり遊泳中';
    }
    const previousMode = mode;
    const facing = greetingRotation;
    mode = reaction.update(
      dt,
      holder.position.distanceTo(greetingTarget),
      holder.quaternion.angleTo(facing),
    );
    if (mode !== previousMode) {
      if (mode === 'swimming') {
        actor.setMotion('swim');
        $('activity').textContent = 'のんびり遊泳中';
        clearFood();
      } else if (mode === 'approaching') {
        $('activity').textContent =
          reaction.kind === 'feed' ? 'ごはんへ近づいています' : '会いにきています';
      } else if (mode === 'greeting') {
        actor.setMotion(pet.species === 'jellyfish' ? 'hover' : 'swim');
        $('activity').textContent = 'そばでごあいさつ';
        tell(
          pet.species === 'jellyfish'
            ? 'ふわり、そばに来てくれました。'
            : 'そばで、こちらを見ています。',
          4,
        );
      } else if (mode === 'eating') {
        actor.setMotion(profile.feedMotion);
        $('activity').textContent = 'ごはんを食べています';
        tell(
          pet.species === 'jellyfish'
            ? '小さなごはんを、ふわりと包んでいます。'
            : '近くで、もぐもぐ。',
          4,
        );
      }
    }
    let angle = presentationYaw;
    if (mode === 'swimming') {
      const swimWidth = innerWidth < 650 ? 0.4 : 1.1;
      travelTarget.set(
        Math.sin(elapsed * 0.19) * swimWidth + companionTraits(pet.id).favoriteX * 0.35,
        (pet.species === 'jellyfish' ? 0.38 : 0.05) + Math.sin(elapsed * 0.7) * 0.07,
        Math.cos(elapsed * 0.19) * 0.5 - 0.4,
      );
      angle = headingTo(
        travelTarget.x - holder.position.x,
        travelTarget.z - holder.position.z,
        holder.rotation.y,
      );
    } else {
      travelTarget.copy(greetingTarget);
      const distance = holder.position.distanceTo(travelTarget);
      if (distance > REACTION_FACING_DISTANCE)
        angle = headingTo(
          travelTarget.x - holder.position.x,
          travelTarget.z - holder.position.z,
          presentationYaw,
        );
      if (mode === 'greeting') travelTarget.y += Math.sin(reaction.seconds * 1.7) * 0.025;
    }
    const safeTarget = routeTarget(travelTarget, mode === 'swimming' ? 'swimming' : reaction.kind);
    if (
      mode === 'swimming' ||
      holder.position.distanceTo(greetingTarget) > REACTION_FACING_DISTANCE
    )
      angle = headingTo(safeTarget.x - holder.position.x, safeTarget.z - holder.position.z, angle);
    desiredRotation.setFromAxisAngle(yAxis, angle);
    const rise = safeTarget.y - holder.position.y;
    const horizontal = Math.hypot(
      safeTarget.x - holder.position.x,
      safeTarget.z - holder.position.z,
    );
    desiredRotation.multiply(
      new THREE.Quaternion().setFromAxisAngle(
        xAxis,
        -THREE.MathUtils.clamp(Math.atan2(rise, horizontal), -0.12, 0.12),
      ),
    );
    if (
      mode !== 'swimming' &&
      holder.position.distanceTo(greetingTarget) < REACTION_FACING_DISTANCE
    )
      desiredRotation.copy(greetingRotation);
    if (mode === 'swimming') {
      holder.quaternion.slerp(desiredRotation, 1 - Math.exp(-dt * profile.turnSpeed));
      const alignment = Math.max(0.12, Math.cos(holder.quaternion.angleTo(desiredRotation)));
      moveSafely(dt, steering.updateSpeed(dt, 0.55) * alignment);
    } else {
      swimToward(dt, safeTarget, greetingTarget, approachSpeed);
    }
    actor.update(dt);
    if (mode === 'greeting') actor.mesh.lookAtViewer(0.45);
    mouthPosition(mouthWorld);
    for (const item of food) {
      if (item.eaten) continue;
      if (mode === 'eating') {
        item.mesh.position.lerp(mouthWorld, 1 - Math.exp(-dt * 2.4));
        const distance = item.mesh.position.distanceTo(mouthWorld);
        item.mesh.scale.setScalar(profile.foodSize * Math.min(1, distance / 0.09));
        if (distance < 0.018) {
          scene.remove(item.mesh);
          item.eaten = true;
        }
      } else item.mesh.position.y -= dt * 0.012;
    }
  }
  const timer = new THREE.Timer();
  renderer.setAnimationLoop((timestamp) => {
    timer.update(timestamp);
    if (!active || document.hidden) return;
    const dt = Math.min(MAX_FRAME_SECONDS, timer.getDelta());
    elapsed += dt;
    rayTime.value = elapsed;
    tank.update(elapsed);
    updatePet(dt);
    if (traveling && !browsing && !editing) {
      const distance = dt * journeySpeed;
      travelDistance += distance;
      travelForward.set(0, 0, 1).applyQuaternion(holder.quaternion);
      const heading = Math.atan2(travelForward.x, travelForward.z);
      scenery.rotation.y = heading + Math.PI;
      const flow = backwardFlow(heading, distance);
      travelOffset.x += flow.x;
      travelOffset.y += flow.z;
    } else if (!traveling) scenery.rotation.y = 0;
    habitat.update(elapsed, traveling ? travelDistance : 0);
    lighting.update(dt, Date.now() + seaClockOffsetMs);
    waterMedium.update(dt, waterViewFactor);
    const depthBlend = 1 - Math.exp(-dt * 0.3);
    scenery.position.y += (targetSeabedOffset - scenery.position.y) * depthBlend;
    seabed.position.y = scenery.position.y;
    surfaceShips.update(elapsed);
    floorMaterial.color.lerp(floorTargetColor, 1 - Math.exp(-dt * 0.45));
    if (followPet && holder.visible && !browsing) {
      const shift = holder.position
        .clone()
        .sub(controls.target)
        .multiplyScalar(1 - Math.exp(-dt * 3));
      controls.target.add(shift);
      camera.position.add(shift);
    }
    causticUniform.value = elapsed;
    seabedTravel.value.copy(traveling ? travelOffset : new THREE.Vector2());
    for (const [id, neighbor] of nearbyActors) {
      neighbor.presence = THREE.MathUtils.clamp(
        neighbor.presence + ((neighbor.leaving ? -1 : 1) * dt) / NEIGHBOR_TRANSITION_SECONDS,
        0,
        1,
      );
      if (neighbor.leaving && neighbor.presence === 0) {
        scene.remove(neighbor.group);
        neighbor.actor.dispose();
        neighbor.label?.remove();
        nearbyActors.delete(id);
        continue;
      }
      const pose = neighborPose(
        elapsed - neighbor.startedAt,
        neighbor.lane,
        neighbor.familiar
          ? { heading: journeySwim.heading, height: holder.position.y, speed: journeySpeed }
          : null,
      );
      neighbor.parallel = pose.parallel;
      neighbor.group.position.set(pose.x, pose.y, pose.z);
      const headingDelta = Math.atan2(
        Math.sin(pose.heading - neighbor.group.rotation.y),
        Math.cos(pose.heading - neighbor.group.rotation.y),
      );
      const turn = headingDelta * (1 - Math.exp(-dt * 2));
      neighbor.group.rotation.y += turn;
      neighbor.actor.drive = {
        speed: pose.speed / neighbor.group.scale.x,
        turnRate: dt > 0 ? turn / dt : 0,
      };
      neighbor.actor.update(dt);
      for (const { material, opacity } of neighbor.fadeMaterials)
        material.opacity = opacity * neighbor.presence;
      neighbor.group.visible = traveling && !browsing && !editing;
      if (neighbor.label) {
        const point = neighbor.group.position.clone();
        point.y += 0.25;
        const labelDirection = point.clone().sub(camera.position);
        point.project(camera);
        neighbor.label.hidden =
          !neighbor.group.visible ||
          neighbor.presence < 0.5 ||
          point.z < -1 ||
          point.z > 1 ||
          Math.abs(point.x) > 0.95 ||
          Math.abs(point.y) > 0.9;
        if (!neighbor.label.hidden && holder.visible) {
          // うちの子の向こう側の名札を、うちの子の名前と誤認させない。
          labelRay.far = labelDirection.length();
          labelRay.set(camera.position, labelDirection.normalize());
          neighbor.label.hidden = labelRay.intersectObject(holder, true).length > 0;
        }
        neighbor.label.style.left = `${((point.x + 1) * innerWidth) / 2}px`;
        neighbor.label.style.top = `${((1 - point.y) * innerHeight) / 2}px`;
      }
    }
    const flow = environment?.current;
    particles.position.x = Math.sin(elapsed * 0.1) * (flow?.east || 0.2) * 0.5;
    particles.position.y = Math.sin(elapsed * 0.08) * (flow?.north || 0) * 0.3;
    for (const weed of weeds)
      weed.group.rotation.z =
        Math.sin(elapsed * 0.65 + weed.phase) *
        (0.085 + (environment?.current?.strength || 0) * 0.07);
    for (let i = 2; i < particlePositions.length; i += 3)
      particlePositions[i] = traveling
        ? wrapTravelDepth(
            particleOrigins[i] + travelDistance * FOREGROUND_PARTICLE_SPEED_RATIO,
            -28,
            18,
          )
        : particleOrigins[i];
    particleGeometry.attributes.position.needsUpdate = true;
    for (const mesh of driftingScenery) {
      mesh.position.z = traveling
        ? wrapTravelDepth(mesh.userData.travelOriginZ + travelDistance, -35, 25)
        : mesh.userData.travelOriginZ;
    }
    particles.rotation.y = traveling ? scenery.rotation.y : Math.sin(elapsed * 0.025) * 0.03;
    if (elapsed > greetingUntil) $('greeting').classList.add('quiet');
    controls.update();
    renderOcean();
    affectionPoint.copy(holder.position).project(camera);
    affection.update(affectionPoint, active && holder.visible && !editing && !browsing);
  });
  function focusPet() {
    if (viewingSurface) controls.maxDistance = 8;
    viewingSurface = false;
    if (!actor || !navigation) return;
    tankView = 'front';
    controls.minPolarAngle = Math.PI * 0.34;
    controls.maxPolarAngle = Math.PI * 0.55;
    waterViewFactor = 1;
    for (const button of document.querySelectorAll('[data-tank-view]'))
      button.setAttribute('aria-pressed', 'false');
    if (editing && editingPanelId === 'preferences') {
      const safe = navigation.nearest({ x: 0, y: 0.25, z: 0 });
      if (safe) holder.position.set(safe.x, safe.y, safe.z);
      follower?.reset();
      relocation = null;
      fadeActor(1);
      clearFood();
      tapUntil = 0;
      tapRipple.material.opacity = 0;
      reaction.transition('swimming');
      mode = 'swimming';
      $('greeting').classList.add('quiet');
    }
    clearViewInertia();
    followPet = true;
    document.body.classList.add('following-pet');
    $('follow-pet').setAttribute('aria-pressed', 'true');
    $('follow-pet').textContent = '追いかけ中';
    $('tank-focus-pet').setAttribute('aria-pressed', 'true');
    $('tank-focus-home').setAttribute('aria-pressed', 'false');
    const fraction = (visibleViewWidth / innerWidth) * (traveling ? 0.98 : 0.9);
    const heightFraction = (visibleViewHeight / innerHeight) * 0.78;
    const distance = followingDistance(
      navigation.body,
      camera.fov,
      camera.aspect,
      fraction,
      heightFraction,
    );
    controls.minDistance = Math.min(2.6, distance);
    controls.maxDistance = Math.max(controls.maxDistance, distance + 2);
    controls.target.copy(holder.position);
    camera.position
      .copy(holder.position)
      .add(
        traveling
          ? new THREE.Vector3(distance * 0.28, distance * 0.14, distance * 0.96)
          : new THREE.Vector3(0, 0.35, distance),
      );
    controls.update();
  }
  function setTankView(view) {
    if (!navigation) return;
    resetView();
    if (view === 'front') return;
    tankView = view;
    const pose = tankViewPose(
      { ...navigation.water, minY: TANK_FLOOR },
      view,
      camera.fov,
      camera.aspect,
      visibleViewWidth / innerWidth,
      visibleViewHeight / innerHeight,
    );
    controls.minPolarAngle = 0.02;
    controls.maxDistance = Math.max(controls.maxDistance, pose.distance + 1);
    // 確認用の引いた視点では、距離に応じて霞を抑え、飾りを読み取りやすくする。
    waterViewFactor = Math.min(1, DEFAULT_VIEW_DISTANCE / pose.distance);
    controls.target.copy(pose.target);
    camera.position.copy(pose.position);
    controls.update();
    for (const button of document.querySelectorAll('[data-tank-view]'))
      button.setAttribute('aria-pressed', String(button.dataset.tankView === view));
  }
  function resize() {
    const quality = renderQuality(
      innerWidth,
      innerHeight,
      devicePixelRatio,
      matchMedia('(pointer: coarse)').matches,
    );
    renderer.setPixelRatio(quality.pixelRatio);
    habitat.setCompact(quality.shadowSize <= 1024);
    if (sun.shadow.mapSize.x !== quality.shadowSize) {
      sun.shadow.mapSize.set(quality.shadowSize, quality.shadowSize);
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
      sun.shadow.needsUpdate = true;
    }
    const restoreFollow = followPet;
    const restoreTankView = tankView;
    pickerLayout = null;
    visibleViewWidth = innerWidth;
    visibleViewHeight = innerHeight;
    if (editing) {
      const panel = $(editingPanelId).getBoundingClientRect(),
        previewGap = 16;
      // 横向きの小型端末も右パネルになるため、画面幅ではなく実際の配置で判定する。
      if (panel.width < innerWidth * 0.8) visibleViewWidth = Math.max(1, panel.left - previewGap);
      else visibleViewHeight = Math.max(1, panel.top - previewGap);
      // パネルの実寸から、残った水槽領域の中央へ魚を置く。
      camera.setViewOffset(
        innerWidth,
        innerHeight,
        (innerWidth - visibleViewWidth) / 2,
        (innerHeight - visibleViewHeight) / 2,
        innerWidth,
        innerHeight,
      );
    } else {
      camera.clearViewOffset();
      // 背の低い水槽画面は、操作パネルを除いた領域へ全身を収める。
      // 旅先・魚選択・鑑賞モードには、それぞれ既存の構図を使う。
      if (
        !traveling &&
        !browsing &&
        !document.body.classList.contains('observing') &&
        innerWidth <= 1000 &&
        innerHeight <= 650
      ) {
        const header = document.querySelector('header').getBoundingClientRect();
        const homePanel = document.querySelector('.home-panel').getBoundingClientRect();
        const actions = document.querySelector('.controls').getBoundingClientRect();
        const footer = document.querySelector('footer').getBoundingClientRect();
        const landscape = innerWidth > innerHeight && innerHeight <= 500;
        const gap = 12;
        const left = gap;
        const top = header.bottom + gap;
        const right = landscape ? Math.min(homePanel.left, actions.left) - gap : innerWidth - gap;
        const bottom = landscape ? footer.top - gap : Math.min(homePanel.top, actions.top) - gap;
        // 非表示の画面や初期読み込み中の空の矩形は採用しない。
        if (right - left > 100 && bottom - top > 80 && homePanel.width > 0) {
          visibleViewWidth = right - left;
          visibleViewHeight = bottom - top;
          camera.setViewOffset(
            innerWidth,
            innerHeight,
            innerWidth / 2 - (left + right) / 2,
            innerHeight / 2 - (top + bottom) / 2,
            innerWidth,
            innerHeight,
          );
        }
      }
    }
    document.body.style.setProperty('--tank-preview-width', `${visibleViewWidth}px`);
    document.body.style.setProperty('--tank-preview-height', `${visibleViewHeight}px`);
    camera.aspect = innerWidth / innerHeight;
    camera.fov = innerWidth < 650 ? 52 : 43;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
    configureNavigation();
    if (restoreFollow) focusPet();
    else if (restoreTankView !== 'front') setTankView(restoreTankView);
  }
  addEventListener('resize', resize);
  resize();
  $('call').onclick = () => {
    if (actor && (pet.phase === 'home' || !pet.phase)) {
      actor.setMotion('swim');
      clearFood();
      greet();
      expressCare('visit');
    }
  };
  $('feed').onclick = feed;
  $('reset').onclick = () => {
    preferredFollow = false;
    resetView();
  };
  $('follow-pet').onclick = () => {
    preferredFollow = !followPet;
    if (preferredFollow) focusPet();
    else resetView();
  };
  const tapGesture = createTapGesture();
  renderer.domElement.addEventListener('pointerdown', (event) => tapGesture.begin(event));
  renderer.domElement.addEventListener('pointermove', (event) => tapGesture.move(event));
  renderer.domElement.addEventListener('pointercancel', (event) => tapGesture.cancel(event));
  renderer.domElement.addEventListener('pointerup', (e) => {
    const tapped = tapGesture.finish(e);
    if (!actor || browsing || editing || traveling || !tapped) return;
    const pointer = new THREE.Vector2(
        (e.clientX / innerWidth) * 2 - 1,
        1 - (e.clientY / innerHeight) * 2,
      ),
      ray = new THREE.Raycaster();
    ray.setFromCamera(pointer, camera);
    if (ray.intersectObject(holder, true).length) {
      if (!traveling && pet.phase !== 'home') return;
      if (!traveling) greet();
      expressCare('play');
      tell('♥ うれしそう！ そばにいるのが好きみたい。');
      return;
    }
    if (pet.phase && pet.phase !== 'home') return;
    const point = ray.ray.intersectPlane(
      new THREE.Plane().setFromNormalAndCoplanarPoint(
        camera.getWorldDirection(new THREE.Vector3()),
        holder.position,
      ),
      new THREE.Vector3(),
    );
    if (!point) return;
    if (!navigation) return;
    const bounds = navigation.bounds;
    const requested = {
      x: THREE.MathUtils.clamp(point.x, bounds.minX, bounds.maxX),
      y: THREE.MathUtils.clamp(point.y, bounds.minY, bounds.maxY),
      z: THREE.MathUtils.clamp(point.z, bounds.minZ, bounds.maxZ),
    };
    const safe = navigation.nearest(requested);
    if (!safe) return;
    expressCare('play');
    tapTarget.set(safe.x, safe.y, safe.z);
    clearFood();
    actor.setMotion('swim');
    tapUntil = elapsed + 8;
    follower?.reset();
    tapRipple.position.copy(tapTarget);
    tapRipple.quaternion.copy(camera.quaternion);
    $('activity').textContent = '指のほうへ泳いでいます';
    tell(
      tapTarget.distanceTo(point) > 0.3
        ? '飾りをよけながら、近くまで泳いできます。'
        : 'そっち？ 気になったみたい。',
    );
  });

  let neighborsGeneration = 0;
  async function setNeighbors(neighbors) {
    const generation = ++neighborsGeneration;
    const ids = new Set(neighbors.map((item) => item.id));
    for (const [id, item] of nearbyActors)
      if (!ids.has(id)) {
        // 海域境界で急に消さず、奥の遊泳帯で姿を薄くしてから資源を解放する。
        item.leaving = true;
      }
    for (const [index, other] of neighbors.slice(0, 6).entries()) {
      const previous = nearbyActors.get(other.id);
      if (previous && previous.species === other.species) {
        previous.leaving = false;
        previous.familiar = !!other.familiar && !other.wild;
        applyAppearance(previous.actor, other);
        previous.group.scale.setScalar((0.85 / previous.actor.length) * other.size);
        if (previous.label) previous.label.textContent = other.name;
        continue;
      }
      if (previous) {
        scene.remove(previous.group);
        previous.actor.dispose();
        previous.label?.remove();
        nearbyActors.delete(other.id);
      }
      try {
        const next = await loadActor(other.species);
        if (generation !== neighborsGeneration) {
          next.dispose();
          return;
        }
        applyAppearance(next, other);
        next.setMotion('swim');
        next.setDetail('low');
        const group = new THREE.Group();
        group.add(next.object);
        group.scale.setScalar((0.85 / next.length) * other.size);
        const pose = neighborPose(0, index);
        group.position.set(pose.x, pose.y, pose.z);
        group.rotation.y = pose.heading;
        scene.add(group);
        waterMedium.apply(group);
        let label = null;
        if (!other.wild) {
          label = document.createElement('span');
          label.textContent = other.name;
          label.hidden = true;
          neighborLabels.append(label);
        }
        const fadeMaterials = [];
        next.object.traverse((mesh) => {
          if (!mesh.isMesh || !mesh.material) return;
          mesh.material.transparent = true;
          mesh.material.needsUpdate = true;
          fadeMaterials.push({ material: mesh.material, opacity: mesh.material.opacity });
        });
        nearbyActors.set(other.id, {
          actor: next,
          group,
          fadeMaterials,
          presence: 0,
          leaving: false,
          lane: index,
          familiar: !!other.familiar && !other.wild,
          wild: !!other.wild,
          startedAt: elapsed,
          label,
          species: other.species,
        });
      } catch (error) {
        console.warn('近くの生きものを表示できませんでした。', error.message);
      }
    }
  }
  function setEnvironment(value) {
    environment = value;
    configureNavigation();
    const palettes = {
      reef: [0x167e98, 0x719e91],
      blue: [0x125776, 0x416f7a],
      kelp: [0x236f79, 0x48756c],
      cold: [0x22516b, 0x627880],
      polar: [0x3b788e, 0xa1b7b5],
    };
    const profile = seaProfile(value.sea);
    const palette = value.home
      ? palettes[value.sea.biome] || palettes.blue
      : [profile.water, profile.sand];
    const config = value.home;
    const geography = seaGeography(value.sea);
    targetSeabedOffset = config ? 0 : seabedOffset(geography.depthMeters);
    // 水槽の飾りは固定床に接地するため、帰宅画面では床も即座に元の高さへ戻す。
    if (config) scenery.position.y = seabed.position.y = 0;
    lighting.setDepth(config ? 8 : geography.depthMeters);
    surfaceShips.set(value.sea, !config && !browsing);
    tank.show(!browsing && !!config);
    habitat.set(value.sea, !config && !browsing);
    if (config) tank.set(config);
    waterMedium.set(value.sea, !!config);
    waterMedium.apply(scene);
    lighting.set(
      config?.light ?? 'auto',
      new THREE.Color(palette[0]).lerp(new THREE.Color(0x263b4b), 0.7).getHex(),
      config?.point?.[0] ?? value.point?.[0] ?? 0,
      Date.now() + seaClockOffsetMs,
    );
    floorTargetColor.setHex(
      config
        ? { pearl: 0xbcb9ac, gold: 0xb9ab83, dark: 0x585d5c }[config.sand]
        : new THREE.Color(palette[1]).lerp(new THREE.Color(0xb5ae9e), 0.6).getHex(),
    );
    for (const rock of rocks) {
      rock.visible = !config;
      // 旅先の岩は背景専用。大きな魚が泳ぐ中央を空ける。
      rock.position.x = Math.sign(rock.position.x) * Math.max(7.5, Math.abs(rock.position.x));
    }
    for (const [index, weed] of weeds.entries()) {
      weed.group.visible =
        !config &&
        !traveling &&
        (value.sea.biome === 'kelp' ||
          (value.sea.biome === 'reef' && index < 12) ||
          value.sea.id === 'sargasso');
      weed.group.position.x =
        Math.sign(weed.group.position.x) * Math.max(7.5, Math.abs(weed.group.position.x));
      weed.group.scale.y = value.sea.biome === 'kelp' ? 1.5 : 0.75;
    }
  }
  async function setPet(value) {
    const changed = pet.species !== value.species;
    const arrived = pet.phase !== 'home' && value.phase === 'home';
    pet = value;
    $('pet-name').textContent = pet.name;
    if (changed || !actor || loadedSpecies !== pet.species) return changeFish(pet.species);
    else {
      applyAppearance(actor, pet);
      holder.scale.setScalar((2.15 / actor.length) * visualSize());
      configureNavigation();
      if (arrived) {
        greet();
        if (preferredFollow) focusPet();
      }
      return true;
    }
  }
  function renderOcean() {
    // 透明なクラゲは深度を書かないため、背景の深度で本体までぼかさない。
    const focusRange = pet.species === 'jellyfish' ? camera.far : Math.max(1.2, visualSize() * 1.5);
    lens.render(
      scene,
      camera,
      followPet ? holder.getWorldPosition(lensFocus) : controls.target,
      focusRange,
    );
  }
  function photo(location) {
    renderOcean();
    const canvas = document.createElement('canvas');
    canvas.width = renderer.domElement.width;
    canvas.height = renderer.domElement.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(renderer.domElement, 0, 0);
    const plainUrl = canvas.toDataURL('image/png');
    const fontSize = Math.max(20, canvas.width * 0.025);
    ctx.font = fontSize + 'px sans-serif';
    ctx.fillStyle = '#ecfffa';
    ctx.shadowColor = '#07394e';
    ctx.shadowBlur = 8;
    ctx.fillText(
      pet.name + '  ·  ' + location,
      fontSize,
      fontSize * 2,
      canvas.width - fontSize * 2,
    );
    return { captionUrl: canvas.toDataURL('image/png'), plainUrl };
  }
  changeFish(pet.species);
  return {
    showAffection() {
      affection.show();
    },
    refreshLayout: resize,
    setPet,
    setBrowsing(value) {
      browsing = value;
      resize();
      pickerLayout = null;
      tank.show(!value && !traveling);
      if (environment) habitat.set(environment.sea, !value && traveling);
      controls.enabled = !value;
      clearFood();
      resetView();
      if (!value && actor) {
        holder.scale.setScalar((2.15 / actor.length) * visualSize());
        greet();
        if (preferredFollow) focusPet();
      }
    },
    setNeighbors,
    setTraveling(value) {
      if (traveling === value) return;
      traveling = value;
      journeySwim.reset(holder.position.y);
      if (!value && viewingSurface) resetView();
      clearFood();
      tapUntil = 0;
      reaction.transition('swimming');
      mode = 'swimming';
      actor?.setMotion('swim');
      greetingUntil = 0;
      $('greeting').classList.add('quiet');
      if (value && preferredFollow) focusPet();
      resize();
    },
    isTraveling: () => traveling,
    lookAtSurface() {
      if (!traveling) return;
      viewingSurface = true;
      clearViewInertia();
      followPet = false;
      document.body.classList.remove('following-pet');
      $('follow-pet').setAttribute('aria-pressed', 'false');
      $('follow-pet').textContent = 'うちの子に寄る';
      controls.maxPolarAngle = Math.PI * 0.85;
      controls.maxDistance = 40;
      waterViewFactor = 0.5;
      controls.target.copy(surfaceShips.focusPoint());
      const distance = Math.max(
        9,
        4.1 / (Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * Math.min(1, camera.aspect)),
      );
      const direction = new THREE.Vector3(
        holder.position.x - controls.target.x,
        0,
        holder.position.z + 4 - controls.target.z,
      ).normalize();
      const horizontalDistance = Math.sqrt(
        Math.max(1, distance * distance - controls.target.y * controls.target.y),
      );
      camera.position.copy(controls.target).addScaledVector(direction, horizontalDistance);
      camera.position.y = 0.3;
      controls.update();
    },
    setEnvironment,
    setSeaTime(now, longitude) {
      seaClockOffsetMs = now - Date.now();
      lighting.setLongitude(longitude);
    },
    highlightDecoration(id) {
      tank.highlight(id);
    },
    pickDecorationAt(clientX, clientY) {
      if (!editing || editingPanelId !== 'tank-dialog') return null;
      const ray = new THREE.Raycaster();
      ray.setFromCamera(
        new THREE.Vector2((clientX / innerWidth) * 2 - 1, 1 - (clientY / innerHeight) * 2),
        camera,
      );
      return tank.pick(ray);
    },
    setAdultPreview(value) {
      const restoreFollow = followPet;
      adultPreview = value;
      if (actor) holder.scale.setScalar((2.15 / actor.length) * visualSize());
      configureNavigation();
      if (restoreFollow) focusPet();
    },
    focusPet,
    previewReaction(kind) {
      if (kind === 'feed') feed();
      else greet();
    },
    photo,
    tell,
    resetView,
    setTankView,
    setEditing(value, panelId = 'tank-dialog') {
      editing = value;
      editingPanelId = panelId;
      document.body.classList.toggle('ocean-editing', value);
      if (!value && pet.phase && pet.phase !== 'home') {
        greetingUntil = 0;
        $('greeting').classList.add('quiet');
      }
      if (!value && (followPet || tankView !== 'front')) resetView();
      resize();
      if (!value && preferredFollow && (traveling || pet.phase === 'home' || !pet.phase))
        focusPet();
    },
    setActive(value) {
      active = value;
    },
  };
}
