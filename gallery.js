import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { designs } from './designs.js';
import { addEmbossedLetters } from './emboss.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { applyFrontArtwork, boxMaterials } from './gallery-materials.js';
import { addGlassPrint, blankGlassArtwork, frostedCube } from './frosted-cube.js';

const gallery = document.querySelector('#gallery');
const canvas = gallery.querySelector('canvas');
const label = document.querySelector('#design-name');
const previous = document.querySelector('#previous-design');
const next = document.querySelector('#next-design');
const layout = document.querySelector('#gallery-layout');
const hint = document.querySelector('#gallery-hint');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

function startGallery() {
  const renderer = new T.WebGLRenderer({canvas,antialias:true});
  renderer.shadowMap.enabled = true;
  renderer.transmissionResolutionScale = .72;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  const scene = new T.Scene();
  scene.background = new T.Color('#d9d0ce');
  const room = new RoomEnvironment();
  const reflections = new T.PMREMGenerator(renderer);
  scene.environment = reflections.fromScene(room,.055).texture;
  scene.environmentIntensity = .82;
  room.dispose();
  reflections.dispose();
  scene.fog = new T.Fog('#d9d0ce',20,55);
  const camera = new T.PerspectiveCamera(36,1,.1,70);
  camera.position.set(2,4.1,12.4);
  let dirty = true;
  const orbit = new OrbitControls(camera,canvas);
  orbit.target.set(0,.9,0);
  orbit.enablePan = false;
  orbit.enableDamping = true;
  orbit.minDistance = 3;
  orbit.maxDistance = 23;
  orbit.maxPolarAngle = Math.PI*.48;
  orbit.update();
  orbit.addEventListener('change',() => { dirty = true; });

  const fillLight = new T.HemisphereLight('#fff6ed','#a89aa3',2);
  scene.add(fillLight);
  const key = new T.DirectionalLight('#fff8f0',2.9);
  key.position.set(-4,8,5);
  key.castShadow = true;
  key.shadow.mapSize.set(1024,1024);
  Object.assign(key.shadow.camera,{left:-6,right:6,top:5,bottom:-5});
  key.shadow.normalBias = .028;
  scene.add(key,key.target);
  fillLight.intensity *= .72;
  key.intensity *= .72;
  scene.environmentIntensity = .59;
  renderer.toneMappingExposure = .91;
  const floor = new T.Mesh(new T.PlaneGeometry(140,140),new T.MeshStandardMaterial({color:'#bcb1af',roughness:.96}));
  floor.position.y = -.012;
  floor.rotation.x = -Math.PI/2;
  floor.receiveShadow = true;
  scene.add(floor);

  const spacing = 3.05;
  const cubeSize = 2.16;
  const gridRows = 4;
  const rowHeight = cubeSize+.26;
  const gridCenter = (cubeSize+(gridRows-1)*rowHeight)/2;
  const packageGeometry = new RoundedBoxGeometry(1,1,1,2,.015);
  const loader = new T.TextureLoader();
  let blank;
  const stand = new T.Group();
  scene.add(stand);
  const boxes = designs.map((design,index) => {
    const wrapper = new T.Group();
    wrapper.position.x = index*spacing;
    const frosted = design.finish === 'frosted';
    const materials = frosted ? null : boxMaterials(design);
    const body = frosted
      ? frostedCube(packageGeometry)
      : new T.Mesh(packageGeometry,materials.faces);
    body.scale.setScalar(cubeSize);
    body.position.y = cubeSize/2;
    if (!frosted) {
      body.castShadow = body.receiveShadow = true;
    }
    body.userData.index = index;
    wrapper.add(body);
    stand.add(wrapper);

    let artworkPending = false;
    function loadArtwork() {
      if (artworkPending || design.frame === 87) return;
      artworkPending = true;
      loader.loadAsync(design.front).then(async texture => {
        try {
          const image = texture.image;
          const anisotropy = Math.min(8,renderer.capabilities.getMaxAnisotropy());
          if (frosted) {
            blank ??= blankGlassArtwork(loader,designs.find(item => item.frame === 87).front);
            addGlassPrint(body,image,await blank,design.frame,anisotropy);
          } else {
            applyFrontArtwork(materials.front,image,design,anisotropy);
            if (design.embossed) addEmbossedLetters(body,image.width/image.height);
          }
          dirty = true;
        } finally {
          texture.dispose();
        }
      }).catch(error => console.warn('Vorderseite konnte nicht geladen werden:',design.front,error));
    }
    return {wrapper,body,loadArtwork};
  });

  let active = 0;
  let stacked = false;
  let offset = 0;
  let layoutZoom = 1;
  const cameraOffset = new T.Vector3();
  const raised = [];
  const typePicker = document.querySelector('#box-type');
  const column = index => stacked ? Math.floor(index/gridRows) : index;

  function loadNearby() {
    const center = column(active);
    for (let index=0;index<boxes.length;index++) {
      if (Math.abs(column(index)-center) <= (stacked ? 3 : 4) || raised.includes(index)) {
        boxes[index].loadArtwork();
      }
    }
  }

  function select(index) {
    active = T.MathUtils.clamp(index,0,boxes.length-1);
    label.textContent = designs[active].name;
    typePicker.value = String(designs[active].type);
    previous.disabled = active === 0;
    next.disabled = active === boxes.length-1;
    loadNearby();
  }
  function toggleComparison(index) {
    const existing = raised.indexOf(index);
    if (existing >= 0) {
      raised.splice(existing,1);
    } else {
      if (raised.length === 2) raised.shift();
      raised.push(index);
    }
    select(index);
    hint.textContent = raised.length === 0
      ? 'Boxen antippen zum Vergleichen · Ziehen zum Drehen'
      : raised.length === 1
        ? designs[raised[0]].name + ' angehoben · Zweite Box antippen'
        : raised.map(item => designs[item].name).join(' und ') + ' im Vergleich · Antippen zum Absetzen';
  }
  select(active);
  layout.addEventListener('click',() => {
    stacked = !stacked;
    offset = column(active)*spacing;
    layout.setAttribute('aria-pressed',String(stacked));
    loadNearby();
  });
  typePicker.addEventListener('change',() => {
    const first = designs.findIndex(design => design.type === Number(typePicker.value));
    if (first < 0) return;
    select(first);
    offset = column(active)*spacing;
  });
  previous.addEventListener('click',() => select(active-1));
  next.addEventListener('click',() => select(active+1));
  canvas.addEventListener('keydown',event => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      select(active+(event.key === 'ArrowLeft' ? -1 : 1));
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      toggleComparison(active);
    }
  });

  const pointer = new T.Vector2();
  const ray = new T.Raycaster();
  const targets = boxes.map(({body}) => body);
  const contacts = new Set();
  let press;
  canvas.addEventListener('pointerdown',event => {
    if (event.button !== 0) return;
    contacts.add(event.pointerId);
    if (contacts.size > 1) {
      if (press) press.moved = true;
      return;
    }
    press = {id:event.pointerId,x:event.clientX,y:event.clientY,moved:false};
  });
  function moved(event) {
    return Math.hypot(event.clientX-press.x,event.clientY-press.y) > 8;
  }
  canvas.addEventListener('pointermove',event => {
    if (press?.id === event.pointerId && moved(event)) press.moved = true;
  });
  function cancel(event) {
    contacts.delete(event.pointerId);
    if (press?.id === event.pointerId) press = null;
  }
  canvas.addEventListener('lostpointercapture',cancel);
  canvas.addEventListener('pointercancel',cancel);
  canvas.addEventListener('pointerup',event => {
    contacts.delete(event.pointerId);
    if (press?.id !== event.pointerId) return;
    const isTap = !press.moved && !moved(event);
    press = null;
    if (!isTap) return;
    const bounds = canvas.getBoundingClientRect();
    pointer.set((event.clientX-bounds.left)/bounds.width*2-1,1-(event.clientY-bounds.top)/bounds.height*2);
    ray.setFromCamera(pointer,camera);
    const hit = ray.intersectObjects(targets,false)[0];
    if (hit) toggleComparison(hit.object.userData.index);
  });

  const resize = () => {
    const {clientWidth:width,clientHeight:height} = canvas;
    if (!width || !height) return;
    camera.aspect = width/height;
    camera.fov = camera.aspect < 1 ? Math.max(43,T.MathUtils.radToDeg(2*Math.atan(.25/camera.aspect))) : 36;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));
    renderer.setSize(width,height,false);
    dirty = true;
  };
  new ResizeObserver(resize).observe(canvas);
  resize();
  let previousFrame;
  renderer.setAnimationLoop(ms => {
    if (gallery.hidden) {
      previousFrame = undefined;
      dirty = true;
      return;
    }
    const dt = Math.min(.05,(ms-(previousFrame ?? ms))/1000);
    previousFrame = ms;
    const move = (from,to,speed=8) => reduced.matches ? to : T.MathUtils.damp(from,to,speed,dt);
    offset = move(offset,column(active)*spacing);
    const nextZoom = move(layoutZoom,stacked ? (raised.length ? 1.38 : camera.aspect >= 1 ? 1.75 : 1.63) : 1);
    if (Math.abs(nextZoom-layoutZoom) > .0001) dirty = true;
    cameraOffset.copy(camera.position).sub(orbit.target).multiplyScalar(nextZoom/layoutZoom);
    camera.position.copy(orbit.target).add(cameraOffset);
    orbit.maxDistance = 23*nextZoom;
    layoutZoom = nextZoom;
    const targetHeight = stacked ? gridCenter-(camera.aspect >= 1 ? .45 : 0) : raised.length ? 1.55 : .9;
    const cameraLift = move(orbit.target.y,targetHeight)-orbit.target.y;
    if (Math.abs(cameraLift) > .0001) dirty = true;
    camera.position.y += cameraLift;
    orbit.target.y += cameraLift;
    for (let index=0;index<boxes.length;index++) {
      const {position} = boxes[index].wrapper;
      const pick = raised.indexOf(index);
      const x = pick >= 0 ? (pick-(raised.length-1)/2)*2.48 : column(index)*spacing-offset;
      const y = pick >= 0 ? (stacked ? gridCenter-cubeSize/2 : 1.25) : stacked ? (index%gridRows)*rowHeight : 0;
      const z = pick >= 0 ? (camera.aspect < .75 ? .65 : 1.45) : raised.length ? -1.65 : 0;
      const nextX = move(position.x,x), nextY = move(position.y,y), nextZ = move(position.z,z);
      if (Math.abs(nextX-position.x)+Math.abs(nextY-position.y)+Math.abs(nextZ-position.z) > .0002) dirty = true;
      position.set(nextX,nextY,nextZ);
    }
    if (orbit.update()) dirty = true;
    if (dirty) {
      renderer.render(scene,camera);
      dirty = false;
    }
  });
}

startGallery();











