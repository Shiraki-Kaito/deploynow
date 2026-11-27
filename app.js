import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { FISH, loadFish, createFish } from './fish-kit.js';

const $ = (id) => document.getElementById(id);
const SEA_IDS = ['aji','seabass','mebaru','kasago','saba','tachiuo','sawara','kamasu','buri','hiramasa','kihada','magochi','kurodai','madai','katakuchi','isaki','isaki_young','onagagure','kuchibuto','shibudai'];
const MAX_FRAME_SECONDS = .05;
const PET_STORAGE_KEY = 'ocean-pet-prototype-v1';
const DEFAULT_PET = { name: 'しおまる', species: 'madai', size: 1 };
function readPet() {
  try {
    const stored = JSON.parse(localStorage.getItem(PET_STORAGE_KEY) || 'null');
    if (!stored || !SEA_IDS.includes(stored.species)) return { ...DEFAULT_PET };
    return { species: stored.species, name: typeof stored.name === 'string' ? stored.name.slice(0,20) || DEFAULT_PET.name : DEFAULT_PET.name, size: Number.isFinite(stored.size) ? THREE.MathUtils.clamp(stored.size,.75,1.45) : 1 };
  } catch (error) { console.warn('保存されたペット設定を読めませんでした。', error); return { ...DEFAULT_PET }; }
}
let pet = readPet();
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.8));
renderer.setClearColor(0x167e98);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
$('ocean').append(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x167e98);
scene.fog = new THREE.FogExp2(0x16839c, .075);
const camera = new THREE.PerspectiveCamera(43,1,.05,65);
const controls = new OrbitControls(camera,renderer.domElement);
controls.enableDamping = true;controls.enablePan = false;
controls.minDistance = 2.6;controls.maxDistance = 8;
controls.minPolarAngle = Math.PI*.34;controls.maxPolarAngle = Math.PI*.55;
function resetView() { camera.position.set(0,.5,5.1); controls.target.set(0,-.05,0);controls.update(); }
resetView();
scene.add(new THREE.HemisphereLight(0xc3f6ff,0x20535e,2.3));
const sun = new THREE.DirectionalLight(0xffe1b5,3.5);sun.position.set(-3,7,4);scene.add(sun);
const rim = new THREE.DirectionalLight(0x43d5e6,2);rim.position.set(3,2,-4);scene.add(rim);

// 地形・植生は軽いプリミティブで構成し、魚のモデルを主役にする。
const floorGeometry = new THREE.PlaneGeometry(55,55,65,65);
floorGeometry.rotateX(-Math.PI/2);
const vertices = floorGeometry.attributes.position;
for(let i=0;i<vertices.count;i++) {
  const x=vertices.getX(i),z=vertices.getZ(i);
  vertices.setY(i,-1.75+Math.sin(x*.7+z*.3)*.12+Math.sin(z*.65)*.17);
}
floorGeometry.computeVertexNormals();
const causticUniform = { value: 0 };
const floorMaterial = new THREE.MeshStandardMaterial({color:0x719e91,roughness:1});
floorMaterial.onBeforeCompile = (shader) => {
  shader.uniforms.oceanTime=causticUniform;
  shader.vertexShader='varying vec3 seaPosition;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nseaPosition=position;');
  shader.fragmentShader='uniform float oceanTime; varying vec3 seaPosition;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
    float a=sin(seaPosition.x*3.8+sin(seaPosition.z*2.2+oceanTime*.34));
    float b=sin(seaPosition.z*4.3+sin(seaPosition.x*2.5-oceanTime*.28));
    float lightBand=pow(max(0.0,1.0-abs(a+b)*.7),15.0);
    diffuseColor.rgb*=0.82+0.38*lightBand;
  `);
};
scene.add(new THREE.Mesh(floorGeometry,floorMaterial));
const rockMaterial = new THREE.MeshStandardMaterial({color:0x386f78,roughness:.95,flatShading:true});
const rockGeometry = new THREE.IcosahedronGeometry(1,1);
function rock(x,z,size){const mesh=new THREE.Mesh(rockGeometry,rockMaterial);mesh.position.set(x,-1.7,z);mesh.scale.set(size,size*.72,size*.85);mesh.rotation.set(.2,Math.random()*6,.15);scene.add(mesh);}
for(const [x,z,size] of [[-3,-.5,1.4],[3.7,-1,1.6],[-5,-4,2.2],[5,-7,2.5],[-2,-9,1.3],[2,-12,2],[6,2,2],[-5,3,1.7],[-1.9,1.4,.7],[1.8,.8,.65]])rock(x,z,size);
const weeds=[];
const weedMaterials=[0x377e74,0x3a9a87,0x589c83].map(color=>new THREE.MeshStandardMaterial({color,side:THREE.DoubleSide,roughness:.9}));
for(let i=0;i<55;i++){
  const side=i%2===0?-1:1;
  const x=side*(2.8+Math.random()*8),z=-Math.random()*18+2;
  const group=new THREE.Group();group.position.set(x,-1.65,z);
  const height=.6+Math.random()*2.6;
  const stalk=new THREE.Mesh(new THREE.CylinderGeometry(.018,.03,height,5),weedMaterials[i%3]);stalk.position.y=height/2;group.add(stalk);
  for(let j=1;j<6;j++){
    const leaf=new THREE.Mesh(new THREE.SphereGeometry(1,6,4),weedMaterials[i%3]);
    leaf.scale.set(.11,height*.14,.022);leaf.position.set(j%2?.1:-.1,height*j/6,0);leaf.rotation.z=j%2?-.6:.6;group.add(leaf);
  }
  group.rotation.y=Math.random()*Math.PI;scene.add(group);weeds.push({group,phase:Math.random()*6});
}
// 透明な光の柱と水中の粒子で、ゲームらしい奥行きを作る。
const rayMaterial = new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,
  vertexShader:'varying vec2 rayUv; void main(){rayUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
  fragmentShader:'varying vec2 rayUv; void main(){float a=pow(sin(rayUv.x*3.14159),3.0)*sin(rayUv.y*3.14159)*0.055;gl_FragColor=vec4(0.64,0.93,0.87,a);}'
});
for(let i=0;i<7;i++){const ray=new THREE.Mesh(new THREE.PlaneGeometry(1.4,12),rayMaterial);ray.position.set(-5+i*1.8,3,-4-i*.7);ray.rotation.z=-.25;scene.add(ray);}
const particlePositions=new Float32Array(260*3);
for(let i=0;i<particlePositions.length;i+=3){particlePositions[i]=(Math.random()-.5)*22;particlePositions[i+1]=Math.random()*9-1.5;particlePositions[i+2]=-Math.random()*24+4;}
const particleGeometry=new THREE.BufferGeometry();particleGeometry.setAttribute('position',new THREE.BufferAttribute(particlePositions,3));
const particles=new THREE.Points(particleGeometry,new THREE.PointsMaterial({color:0xb0dce2,size:.018,transparent:true,opacity:.35,depthWrite:false}));scene.add(particles);

const holder=new THREE.Group();scene.add(holder);
let actor=null,loadToken=0,elapsed=0,mode='greeting',modeUntil=0,greetingUntil=0;
const greetingTarget=new THREE.Vector3();
const travelTarget=new THREE.Vector3();
const desiredRotation=new THREE.Quaternion();
const yAxis=new THREE.Vector3(0,1,0);
const loadedSpecies=new Set();
function tell(text,seconds=5){$('greeting').textContent=text;$('greeting').classList.remove('quiet');greetingUntil=elapsed+seconds;}
function greet(){mode='greeting';modeUntil=elapsed+6+Math.random()*2;greetingTarget.set((Math.random()-.5)*.65,.02+Math.random()*.12,.9+Math.random()*.4);$('activity').textContent='会いにきています';tell(['気づいて、近寄ってきたみたい。','ゆっくり、こちらへ泳いできます。','今日は少し近くで、ごあいさつ。'][Math.floor(Math.random()*3)]);}
async function changeFish(id){
  const token=++loadToken;$('loading').classList.remove('hidden');$('loading').querySelector('span').textContent='海につながっています';
  try{
    if(!loadedSpecies.has(id)){await loadFish('./fish/',[id]);loadedSpecies.add(id);}
    if(token!==loadToken)return;
    const next=createFish(id);next.setMotion('swim');next.setDetail('high');
    clearFood();actor?.dispose();actor=next;holder.add(actor.object);holder.scale.setScalar(1.65/actor.length*pet.size);holder.position.set(innerWidth<650?-.35:-1.2,.1,-1.5);holder.rotation.y=.6;
    $('pet-name').textContent=pet.name;$('loading').classList.add('hidden');greet();
  }catch(error){console.error(error);$('loading').querySelector('span').textContent='魚を読み込めませんでした。ページを再読み込みしてください。';}
}

const foodGeometry=new THREE.SphereGeometry(.025,6,5);
const foodMaterial=new THREE.MeshStandardMaterial({color:0xeac78d,roughness:1});
let food=[];
function clearFood(){for(const item of food)scene.remove(item.mesh);food=[];}
function feed(){
  if(!actor)return;clearFood();mode='feeding';modeUntil=elapsed+6;
  greetingTarget.set((Math.random()-.5)*1.2,.3,.7);
  for(let i=0;i<8;i++){const mesh=new THREE.Mesh(foodGeometry,foodMaterial);mesh.position.copy(greetingTarget).add(new THREE.Vector3((Math.random()-.5)*.22,.5+Math.random()*.35,(Math.random()-.5)*.2));scene.add(mesh);food.push({mesh,born:elapsed});}
  $('activity').textContent='ごはんを見つけました';tell('ごはんに気づいたみたい。');
}
function updatePet(dt){
  if(!actor)return;
  if(mode!=='swimming'&&elapsed>modeUntil){mode='swimming';actor.setMotion('swim');$('activity').textContent='のんびり遊泳中';clearFood();}
  let angle;
  if(mode==='swimming'){
    const swimWidth=innerWidth<650?.4:1.2;
    travelTarget.set(Math.sin(elapsed*.19)*swimWidth,.05+Math.sin(elapsed*.7)*.1,Math.cos(elapsed*.19)*.5-.4);
    angle=Math.atan2(travelTarget.x-holder.position.x,travelTarget.z-holder.position.z);
  }else{
    travelTarget.copy(greetingTarget);angle=-.75+Math.sin(elapsed*.5)*.16;
  }
  holder.position.lerp(travelTarget,1-Math.exp(-dt*(mode==='swimming'?.65:.9)));
  desiredRotation.setFromAxisAngle(yAxis,angle);holder.quaternion.slerp(desiredRotation,1-Math.exp(-dt*1.5));
  actor.update(dt);
  for(const item of food){item.mesh.position.y-=dt*.085;item.mesh.scale.setScalar(Math.max(0,1-Math.max(0,elapsed-item.born-3)/2));}
}
const timer=new THREE.Timer();
renderer.setAnimationLoop(timestamp=>{
  timer.update(timestamp);const dt=Math.min(MAX_FRAME_SECONDS,timer.getDelta());elapsed+=dt;
  updatePet(dt);causticUniform.value=elapsed;
  for(const weed of weeds)weed.group.rotation.z=Math.sin(elapsed*.65+weed.phase)*.085;
  particles.rotation.y=Math.sin(elapsed*.025)*.03;
  if(elapsed>greetingUntil)$('greeting').classList.add('quiet');
  controls.update();renderer.render(scene,camera);
});
function resize(){camera.aspect=innerWidth/innerHeight;camera.fov=innerWidth<650?52:43;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);}
addEventListener('resize',resize);resize();
$('call').onclick=()=>{if(actor){actor.setMotion('swim');clearFood();greet();}};
$('feed').onclick=feed;$('reset').onclick=resetView;
let pointerStart=null;
renderer.domElement.addEventListener('pointerdown',e=>{pointerStart={x:e.clientX,y:e.clientY};});
renderer.domElement.addEventListener('pointerup',e=>{
  if(!actor||!pointerStart||Math.hypot(e.clientX-pointerStart.x,e.clientY-pointerStart.y)>8)return;
  const pointer=new THREE.Vector2(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2),ray=new THREE.Raycaster();ray.setFromCamera(pointer,camera);
  if(ray.intersectObject(holder,true).length)greet();
});
for(const id of SEA_IDS){const fish=FISH.find(f=>f.id===id);$('species').add(new Option(fish.ja,id));}
function openPreferences(){$('preferences').returnValue='';$('name-input').value=pet.name;$('species').value=pet.species;$('size').value=pet.size;$('preferences').showModal();}
$('settings').onclick=openPreferences;$('profile').onclick=openPreferences;
$('preferences').addEventListener('close',()=>{
  if($('preferences').returnValue!=='save')return;
  const nextSpecies=$('species').value;if(!SEA_IDS.includes(nextSpecies))return;
  const previousSpecies=pet.species;pet={name:$('name-input').value.trim()||DEFAULT_PET.name,species:nextSpecies,size:Number($('size').value)};
  try{localStorage.setItem(PET_STORAGE_KEY,JSON.stringify(pet));}catch(error){console.warn('ペット設定を保存できませんでした。',error);tell('この端末に設定を保存できませんでした。');}
  $('pet-name').textContent=pet.name;
  if(previousSpecies!==pet.species)changeFish(pet.species);else if(actor)holder.scale.setScalar(1.65/actor.length*pet.size);
});
$('photo').onclick=()=>{
  renderer.render(scene,camera);
  const canvas=document.createElement('canvas');canvas.width=renderer.domElement.width;canvas.height=renderer.domElement.height;
  const ctx=canvas.getContext('2d');ctx.drawImage(renderer.domElement,0,0);const fontSize=Math.max(20,canvas.width*.025);ctx.font=`${fontSize}px sans-serif`;ctx.fillStyle='#ecfffa';ctx.shadowColor='#07394e';ctx.shadowBlur=8;ctx.fillText(`${pet.name}  ·  沖縄の海`,fontSize,fontSize*2);
  const url=canvas.toDataURL('image/png');$('photo-preview').src=url;$('download-photo').href=url;$('photo-dialog').showModal();
};
$('close-photo').onclick=()=>$('photo-dialog').close();
changeFish(pet.species);
