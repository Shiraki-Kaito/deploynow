import { renderQuality } from './render-quality.js';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { globeFitDistance } from './voyage.js';
import { paintFishMarker } from './fish-marker.js';
import {
  SEA_PLACES,
  CURRENT_PATHS,
  interpolatePoint,
  positionOnJourney,
  seaDescription,
  nearestWaterCell,
  gridPoint,
  distanceKm,
} from './world.js';
const toVector = (point, radius = 1) => {
  const lon = (point[0] * Math.PI) / 180,
    lat = (point[1] * Math.PI) / 180;
  return new THREE.Vector3(
    Math.cos(lat) * Math.cos(lon) * radius,
    Math.sin(lat) * radius,
    -Math.cos(lat) * Math.sin(lon) * radius,
  );
};
function line(points, color, radius = 1.012) {
  const vertices = [];
  for (let i = 1; i < points.length; i++) {
    const count = Math.max(
      2,
      Math.ceil(Math.abs(points[i][1] - points[i - 1][1]) / 2) +
        Math.ceil(Math.abs(((points[i][0] - points[i - 1][0] + 540) % 360) - 180) / 2),
    );
    for (let j = 0; j < count; j++)
      vertices.push(toVector(interpolatePoint(points[i - 1], points[i], j / count), radius));
  }
  vertices.push(toVector(points.at(-1), radius));
  return new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(vertices),
    new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.75 }),
  );
}
async function landTexture() {
  const response = await fetch('/land.json');
  if (!response.ok) throw new Error('地球の地形を読み込めませんでした。');
  const land = await response.json();
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#063c5c';
  ctx.fillRect(0, 0, 2048, 1024);
  ctx.strokeStyle = '#1a5670';
  ctx.lineWidth = 1;
  for (let x = 0; x < 2048; x += 2048 / 24) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 1024);
    ctx.stroke();
  }
  for (let y = 0; y < 1024; y += 1024 / 12) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(2048, y);
    ctx.stroke();
  }
  ctx.fillStyle = '#6e9b99';
  ctx.strokeStyle = '#8ab4ac';
  ctx.lineWidth = 0.7;
  const features = land.type === 'FeatureCollection' ? land.features : [land];
  for (const feature of features) {
    const polygons =
      feature.geometry.type === 'Polygon'
        ? [feature.geometry.coordinates]
        : feature.geometry.coordinates;
    for (const polygon of polygons) {
      ctx.beginPath();
      for (const ring of polygon) {
        ring.forEach(([lon, lat], i) => {
          const x = ((lon + 180) / 360) * 2048,
            y = ((90 - lat) / 180) * 1024;
          i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        });
        ctx.closePath();
      }
      ctx.fill('evenodd');
      ctx.stroke();
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}
function makeLabel(text, color = '#d7f4ee') {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#07364ce6';
  ctx.beginPath();
  ctx.roundRect(2, 8, 508, 80, 30);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.font = '48px "Meiryo", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 48, 470);
  const texture = new THREE.CanvasTexture(canvas);
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: texture, depthTest: false, transparent: true }),
  );
  sprite.scale.set(0.66, 0.124, 1);
  return sprite;
}
export async function createGlobe(container, onSelect) {
  const waterResponse = await fetch('/ocean-grid.json');
  if (!waterResponse.ok) throw new Error('海の地図を読み込めませんでした。');
  const waterMask = await waterResponse.json();
  const CLOSE_GLOBE_DISTANCE = 1.35;
  let fitDistance = globeFitDistance(36, 1);
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.8));
  container.append(renderer.domElement);
  const scene = new THREE.Scene(),
    camera = new THREE.PerspectiveCamera(36, 1, 0.01, 20);
  camera.position.copy(toVector([132, 24], 3.5));
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.enablePan = false;
  controls.minDistance = CLOSE_GLOBE_DISTANCE;
  controls.maxDistance = fitDistance * 1.65;
  controls.rotateSpeed = 0.55;
  scene.add(new THREE.HemisphereLight(0xcffaff, 0x1c4866, 2.4));
  const sun = new THREE.DirectionalLight(0xffffff, 2);
  sun.position.set(2, 3, 4);
  scene.add(sun);
  const sphere = new THREE.Mesh(
    new THREE.SphereGeometry(1, 96, 64),
    new THREE.MeshStandardMaterial({ map: await landTexture(), roughness: 0.95 }),
  );
  scene.add(sphere);
  const glow = new THREE.Mesh(
    new THREE.SphereGeometry(1.025, 64, 48),
    new THREE.ShaderMaterial({
      transparent: true,
      side: THREE.BackSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader:
        'varying vec3 n; varying vec3 v; void main(){vec4 p=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);v=normalize(-p.xyz);gl_Position=projectionMatrix*p;}',
      fragmentShader:
        'varying vec3 n; varying vec3 v; void main(){float a=pow(1.-abs(dot(n,v)),3.)*.6;gl_FragColor=vec4(.1,.7,.9,a);}',
    }),
  );
  scene.add(glow);
  const markers = [];
  const labels = [];
  for (const place of SEA_PLACES) {
    const marker = new THREE.Mesh(
      new THREE.SphereGeometry(0.012, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xaee8d8 }),
    );
    marker.position.copy(toVector(place.point, 1.018));
    marker.userData.place = place;
    scene.add(marker);
    markers.push(marker);
    const label = makeLabel(place.name);
    label.userData.place = place;
    const button = document.createElement('button');
    button.className = 'globe-sea-tag';
    button.textContent = place.name;
    button.setAttribute('aria-label', place.name + 'の写真と解説を開く');
    button.hidden = true;
    button.onclick = () => {
      pin(place.point);
      onSelect({ place: place.id, label: place.name });
    };
    container.append(button);
    label.userData.button = button;
    label.position.copy(toVector(place.point, 1.06));
    label.center.set(0.5, -0.25);
    scene.add(label);
    labels.push(label);
  }
  const markerCanvas = document.createElement('canvas');
  const markerTexture = new THREE.CanvasTexture(markerCanvas);
  markerTexture.magFilter = THREE.NearestFilter;
  markerTexture.minFilter = THREE.NearestFilter;
  markerTexture.colorSpace = THREE.SRGBColorSpace;
  const petMarker = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: markerTexture, transparent: true, depthTest: false }),
  );
  petMarker.scale.set(0.19, 0.1425, 1);
  petMarker.renderOrder = 2;
  let markerPet = null,
    markerFrame = -1;
  scene.add(petMarker);
  const neighborMarkers = new Map();
  const homeMarker = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.03),
    new THREE.MeshBasicMaterial({ color: 0x9de8d5 }),
  );
  const destinationMarker = new THREE.Mesh(
    new THREE.SphereGeometry(0.02, 12, 8),
    new THREE.MeshBasicMaterial({ color: 0xffaba1 }),
  );
  const petLabel = makeLabel('うちの子', '#ffdf9b');
  const homeLabel = makeLabel('⌂ 自分の水槽', '#b3f0dd');
  scene.add(homeMarker, destinationMarker, petLabel, homeLabel);
  labels.push(petLabel, homeLabel);
  petLabel.center.set(0.5, 1.3);
  homeLabel.center.set(0.5, -0.35);
  const halo = new THREE.Mesh(
    new THREE.RingGeometry(0.095, 0.1, 40),
    new THREE.MeshBasicMaterial({
      color: 0xffdc96,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.7,
    }),
  );
  scene.add(halo);
  const currents = new THREE.Group();
  scene.add(currents);
  const drifters = [];
  for (const flow of CURRENT_PATHS) {
    currents.add(line(flow.points, flow.warm ? 0xf5a79b : 0x70cce7, 1.014));
    for (let i = 0; i < 5; i++) {
      const particle = new THREE.Mesh(
        new THREE.SphereGeometry(0.006, 6, 5),
        new THREE.MeshBasicMaterial({ color: flow.warm ? 0xffc1aa : 0x9befff }),
      );
      currents.add(particle);
      drifters.push({ particle, points: flow.points, offset: i / 5 });
    }
  }
  let journey = null,
    routeLine = null,
    clockOffset = 0,
    active = false;
  const timer = new THREE.Timer();
  renderer.setAnimationLoop((timestamp) => {
    timer.update(timestamp);
    if (!active || document.hidden) return;
    const seconds = timestamp / 1000;
    if (journey) {
      const position = toVector(positionOnJourney(journey, Date.now() + clockOffset), 1.03);
      petMarker.position.copy(position);
      petLabel.position.copy(position);
      halo.position.copy(position);
      halo.lookAt(position.clone().multiplyScalar(2));
      halo.scale.setScalar(1 + Math.sin(seconds * 2) * 0.12);
      const frame = Math.floor(seconds * 3) % 2;
      if (markerPet && markerFrame !== frame) {
        paintFishMarker(markerCanvas, markerPet, frame);
        markerTexture.needsUpdate = true;
        markerFrame = frame;
      }
      const ahead = toVector(
        positionOnJourney(journey, Date.now() + clockOffset + 2000),
        1.03,
      ).project(camera);
      const here = position.clone().project(camera);
      if (ahead.distanceTo(here) > 0.00001)
        petMarker.material.rotation = Math.atan2(
          ahead.y - here.y,
          (ahead.x - here.x) * camera.aspect,
        );
      petMarker.visible =
        position.clone().normalize().dot(camera.position.clone().normalize()) > 0.2;
    }
    for (const item of drifters) {
      const progress = ((seconds * 0.035 + item.offset) % 1) * (item.points.length - 1),
        index = Math.min(item.points.length - 2, Math.floor(progress));
      item.particle.position.copy(
        toVector(
          interpolatePoint(item.points[index], item.points[index + 1], progress - index),
          1.021,
        ),
      );
    }
    controls.update();
    const markerScale = Math.min(
      1,
      Math.max(0.04, (camera.position.length() - 1) / (fitDistance - 1)),
    );
    petMarker.scale.set(0.19 * markerScale, 0.1425 * markerScale, 1);
    halo.scale.multiplyScalar(markerScale);
    selectionPin.scale.setScalar(markerScale);
    homeMarker.scale.setScalar(markerScale);
    destinationMarker.scale.setScalar(markerScale);
    for (const marker of markers) marker.scale.setScalar(markerScale);
    for (const label of labels) label.scale.set(0.66 * markerScale, 0.124 * markerScale, 1);
    for (const item of neighborMarkers.values()) {
      item.marker.position.lerp(item.target, Math.min(1, timer.getDelta() * 2));
      item.marker.position.setLength(1.035);
      item.label.position.copy(item.marker.position);
      const visible =
        item.marker.position.clone().normalize().dot(camera.position.clone().normalize()) > 0.35;
      item.marker.visible = visible;
      // うちの子のラベルを最優先。同地点の仲間の名前は海中でも読める。
      item.label.visible = visible && item.marker.position.distanceTo(petMarker.position) > 0.1;
    }
    for (const label of labels) {
      // 水槽・うちの子の表示を優先し、同地点の海域名との重なりを避ける。
      const important = label === homeLabel || label === petLabel;
      label.visible =
        label.position.clone().normalize().dot(camera.position.clone().normalize()) > 0.35 &&
        (important ||
          (label.position.distanceTo(homeMarker.position) > 0.18 &&
            label.position.distanceTo(petMarker.position) > 0.18));
    }
    // 球面上の距離だけでは横長の名札が重なるため、実際の表示矩形で間引く。
    const occupied = [];
    const ordered = [
      petLabel,
      homeLabel,
      ...[...neighborMarkers.values()].map((item) => item.label),
      ...labels.filter((label) => label !== petLabel && label !== homeLabel),
    ];
    for (const label of ordered) {
      if (!label.visible) {
        if (label.userData.button) label.userData.button.hidden = true;
        continue;
      }
      const point = label.position.clone().project(camera);
      const depth = -label.position.clone().applyMatrix4(camera.matrixWorldInverse).z;
      const projectedHeight =
        label.scale.y / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * depth);
      const height = projectedHeight * container.clientHeight;
      const width = (height * label.scale.x) / label.scale.y;
      const left = ((point.x + 1) * container.clientWidth) / 2 - label.center.x * width;
      const top = ((1 - point.y) * container.clientHeight) / 2 - (1 - label.center.y) * height;
      const box = { left, top, right: left + width, bottom: top + height };
      const overlaps = occupied.some(
        (other) =>
          box.left < other.right + 4 &&
          box.right + 4 > other.left &&
          box.top < other.bottom + 4 &&
          box.bottom + 4 > other.top,
      );
      label.visible =
        !overlaps &&
        box.left >= 0 &&
        box.right <= container.clientWidth &&
        box.top >= 0 &&
        box.bottom <= container.clientHeight;
      if (label.userData.button) label.userData.button.hidden = !label.visible;
      if (label.visible) {
        occupied.push(box);
        if (label.userData.button) {
          const button = label.userData.button;
          button.hidden = false;
          Object.assign(button.style, {
            left: `${left}px`,
            top: `${top}px`,
            width: `${width}px`,
            height: `${height}px`,
          });
        }
      }
    }
    renderer.render(scene, camera);
  });
  function resize() {
    const rect = container.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    renderer.setPixelRatio(
      renderQuality(
        innerWidth,
        innerHeight,
        devicePixelRatio,
        matchMedia('(pointer: coarse)').matches,
      ).pixelRatio,
    );
    renderer.setSize(rect.width, rect.height);
    camera.aspect = rect.width / rect.height;
    fitDistance = globeFitDistance(camera.fov, camera.aspect);
    controls.minDistance = CLOSE_GLOBE_DISTANCE;
    controls.maxDistance = fitDistance * 1.65;
    camera.far = Math.max(20, controls.maxDistance + 2);
    camera.position.setLength(
      Math.max(controls.minDistance, Math.min(controls.maxDistance, camera.position.length())),
    );
    camera.updateProjectionMatrix();
    controls.update();
  }
  new ResizeObserver(resize).observe(container);
  const selectionPin = new THREE.Group();
  const pinMaterial = new THREE.MeshBasicMaterial({ color: 0xffc881 });
  const pinHead = new THREE.Mesh(new THREE.SphereGeometry(0.026, 12, 8), pinMaterial);
  pinHead.position.z = 0.095;
  const pinStem = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.004, 0.09, 8), pinMaterial);
  pinStem.rotation.x = Math.PI / 2;
  pinStem.position.z = 0.045;
  selectionPin.add(pinHead, pinStem);
  selectionPin.visible = false;
  scene.add(selectionPin);
  function pin(point) {
    selectionPin.position.copy(toVector(point, 1.015));
    selectionPin.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 0, 1),
      toVector(point).normalize(),
    );
    selectionPin.visible = true;
  }
  let pointerStart;
  const pointers = new Set();
  let multiTouch = false;
  renderer.domElement.addEventListener('pointercancel', () => {
    pointers.clear();
    pointerStart = null;
  });
  renderer.domElement.addEventListener('pointerdown', (event) => {
    pointers.add(event.pointerId);
    if (pointers.size === 1) multiTouch = false;
    else multiTouch = true;
    pointerStart = [event.clientX, event.clientY];
  });
  renderer.domElement.addEventListener('pointerup', (event) => {
    pointers.delete(event.pointerId);
    if (multiTouch) return;
    if (
      !pointerStart ||
      Math.hypot(event.clientX - pointerStart[0], event.clientY - pointerStart[1]) > 6
    )
      return;
    const rect = renderer.domElement.getBoundingClientRect(),
      ray = new THREE.Raycaster();
    ray.setFromCamera(
      new THREE.Vector2(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        1 - ((event.clientY - rect.top) / rect.height) * 2,
      ),
      camera,
    );
    // 表示中の名札を優先。裏側・間引かれた名札には反応しない。
    const tagHits = ray.intersectObjects(
      labels.filter((label) => label.visible && label.userData.place),
    );
    const hits = tagHits.length ? tagHits : ray.intersectObjects([sphere, ...markers]);
    if (!hits.length) return;
    const hit = hits[0];
    if (hit.object.userData.place) {
      const place = hit.object.userData.place;
      pin(place.point);
      onSelect({ place: place.id, label: place.name });
      return;
    }
    const normal = hit.point.normalize(),
      point = [
        (Math.atan2(-normal.z, normal.x) * 180) / Math.PI,
        (Math.asin(normal.y) * 180) / Math.PI,
      ];
    const cell = nearestWaterCell(waterMask, point);
    if (cell < 0) return;
    const seaPoint = gridPoint(waterMask, cell);
    if (Math.abs(point[1]) > 82.5 || distanceKm(point, seaPoint) > 220) return;
    pin(seaPoint);
    onSelect({ point: seaPoint, label: seaDescription(seaPoint).name });
  });
  return {
    zoom(factor) {
      camera.position.setLength(
        THREE.MathUtils.clamp(
          camera.position.length() * factor,
          controls.minDistance,
          controls.maxDistance,
        ),
      );
      controls.update();
    },
    selectPlace(place) {
      pin(place.point);
      camera.position.copy(
        toVector(place.point, Math.max(camera.position.length(), CLOSE_GLOBE_DISTANCE)),
      );
      controls.update();
      destinationMarker.position.copy(toVector(place.point, 1.04));
      destinationMarker.visible = true;
    },
    show(value) {
      active = value;
      if (value) resize();
    },
    setCurrents(value) {
      currents.visible = value;
    },
    focus() {
      if (journey) {
        camera.position.copy(
          toVector(positionOnJourney(journey, Date.now() + clockOffset), fitDistance),
        );
        controls.update();
      }
    },
    update(pet, serverTime, neighbors = []) {
      markerPet = pet;
      markerFrame = -1;
      journey = pet.journey;
      homeMarker.position.copy(toVector(pet.home.point, 1.04));
      homeLabel.position.copy(homeMarker.position);
      destinationMarker.position.copy(toVector(journey.points.at(-1), 1.045));
      destinationMarker.visible = pet.phase !== 'home';
      clockOffset = serverTime - Date.now();
      if (routeLine) {
        scene.remove(routeLine);
        routeLine.geometry.dispose();
        routeLine.material.dispose();
      }
      routeLine = line(journey.points, 0xffdc96, 1.026);
      scene.add(routeLine);
      routeLine.visible = pet.phase !== 'home';
      const travelers = neighbors.filter((other) => other.phase !== 'home');
      const ids = new Set(travelers.map((other) => other.id));
      for (const [id, item] of neighborMarkers) {
        if (ids.has(id)) continue;
        scene.remove(item.marker, item.label);
        item.marker.material.map.dispose();
        item.marker.material.dispose();
        item.label.material.map.dispose();
        item.label.material.dispose();
        neighborMarkers.delete(id);
      }
      for (const other of travelers) {
        const target = toVector(other.position, 1.035);
        const previous = neighborMarkers.get(other.id);
        if (previous) {
          previous.target.copy(target);
          paintFishMarker(previous.canvas, other);
          previous.marker.material.map.needsUpdate = true;
          if (previous.name !== other.name) {
            scene.remove(previous.label);
            previous.label.material.map.dispose();
            previous.label.material.dispose();
            previous.label = makeLabel(other.name, '#c3f4df');
            previous.label.center.set(0.5, 1.2);
            previous.label.scale.set(0.44, 0.083, 1);
            scene.add(previous.label);
            previous.name = other.name;
          }
          continue;
        }
        const canvas = document.createElement('canvas');
        paintFishMarker(canvas, other);
        const texture = new THREE.CanvasTexture(canvas);
        texture.magFilter = THREE.NearestFilter;
        texture.colorSpace = THREE.SRGBColorSpace;
        const marker = new THREE.Sprite(
          new THREE.SpriteMaterial({ map: texture, transparent: true }),
        );
        marker.scale.set(0.12, 0.09, 1);
        marker.position.copy(target);
        const label = makeLabel(other.name, '#c3f4df');
        label.center.set(0.5, 1.2);
        label.scale.set(0.44, 0.083, 1);
        scene.add(marker, label);
        neighborMarkers.set(other.id, { marker, label, canvas, target, name: other.name });
      }
    },
  };
}
