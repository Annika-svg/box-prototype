import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { makeBunnyModels } from './bunny.js';
import { applyFrontArtwork, boxMaterials, makeFoilMaterial } from './gallery-materials.js';
import { designs } from './designs.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';


const REQUIRED_TAPS = 5;
const WINDUP = .32;
const SETTLE = 2.8;
const CLOSE_DURATION = .88;
const canvas = document.querySelector('#studio canvas');
const homeLink = document.querySelector('#studio .home-link');
const status = document.querySelector('#status');
const tapButton = document.querySelector('#tap');
const back = document.querySelector('#back');
const detail = document.querySelector('#detail');
const choices = document.querySelector('#choices');
const flash = document.querySelector('#flash');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const flapTitles = ['Text 1','Text 2','Text 3','Text 4'];

let studioView;
export function setStudioReview(card,assets,returnHash) {studioView?.(card,assets,returnHash);}

try {
  studioView=start();
} catch (error) {
  status.textContent = 'Das 3D-Studio konnte nicht gestartet werden. Prüfe, ob WebGL 2 verfügbar ist.';
  console.error(error);
}

function start() {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  const scene = new T.Scene();
  scene.background = new T.Color('#eee7e4');
  scene.fog = new T.FogExp2('#eee7e4', .02);
  const camera = new T.PerspectiveCamera(36, 1, .1, 100);
  let dirty = true;
  let shadowDirty = true;
  const orbit = new OrbitControls(camera, canvas);
  orbit.addEventListener('change',() => { dirty = true; });
  orbit.enabled = false;
  orbit.enablePan = false;
  orbit.enableDamping = true;
  orbit.minDistance = 2;
  orbit.maxDistance = 28;
  orbit.maxPolarAngle = Math.PI * .47;
  orbit.rotateSpeed = .7;
  scene.add(new T.HemisphereLight('#fff5ee', '#a78d9a', 2.2));
  const key = new T.DirectionalLight('#fff3ec', 3.2);
  key.position.set(-3, 7, 4);
  key.castShadow = true;
  key.shadow.mapSize.set(1536, 1536);
  Object.assign(key.shadow.camera, {left:-6, right:6, top:6, bottom:-6});
  key.shadow.normalBias = .025;
  key.shadow.radius = 4;
  scene.add(key);
  const rim = new T.DirectionalLight('#fff5fb', 1.15);
  rim.position.set(4, 4, -4);
  scene.add(rim);

  const matte = color => new T.MeshStandardMaterial({ color, roughness: .76 });
  const dark = matte('#1a191c');
  const inset = matte('#19181b');
  renderer.transmissionResolutionScale = .65;
  const { bunny, liquidMotion, reflections } = makeBunnyModels(renderer);
  const foil = makeFoilMaterial(reflections);
  const foilSides = [foil,foil,dark,dark,foil,foil];
  function mesh(parent, geometry, material, x, y, z, shadows = true) {
    const result = new T.Mesh(geometry, material);
    result.position.set(x, y, z);
    result.castShadow = result.receiveShadow = shadows;
    parent.add(result);
    return result;
  }
  function block(parent, material, w,h,d, x,y,z) {
    return mesh(parent, new T.BoxGeometry(w,h,d), material, x,y,z);
  }
  const floor = mesh(scene, new T.PlaneGeometry(180,180), matte('#e8ddda'), 0,-.018,0);
  floor.rotation.x = -Math.PI/2;
  floor.castShadow = false;
  const box = new T.Group();
  scene.add(box);
  block(box, foilSides, 2.5,.16,2.5, 0,.09,0);
  const tray = new T.Group();
  box.add(tray);
  block(tray,foilSides,2.28,.19,2.28,0,.21,0);
  block(tray,inset,2.08,.06,2.08,0,.34,0);
  for (const side of [-1,1]) {
    const frontWall = Array(6).fill(dark);
    frontWall[side > 0 ? 4 : 5] = foil;
    block(tray,frontWall,2.29,.31,.11,0,.36,side*1.09);
    const sideWall = Array(6).fill(dark);
    sideWall[side > 0 ? 0 : 1] = foil;
    block(tray,sideWall,.11,.31,2.07,side*1.09,.36,0);
  }
  const hero = bunny();
  const heroBase = .22;
  hero.position.set(0,heroBase,0);
  hero.rotation.y = .24;
  tray.add(hero);

  function label(title) {
    const surface = document.createElement('canvas');
    surface.width = 1024;
    surface.height = 768;
    const pen = surface.getContext('2d');
    pen.fillStyle = '#28242a';
    pen.fillRect(0,0,1024,768);
    pen.strokeStyle = '#806470';
    pen.lineWidth = 3;
    pen.strokeRect(58,54,908,660);
    pen.fillStyle = '#fff2e9';
    pen.textAlign = 'center';
    pen.textBaseline = 'middle';
    pen.font = '122px Georgia';
    pen.fillText(title,512,384);
    const texture = new T.CanvasTexture(surface);
    texture.colorSpace = T.SRGBColorSpace;
    texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    return new T.MeshBasicMaterial({map:texture});
  }
  const flaps = flapTitles.map((title, index) => {
    const arm = new T.Group();
    arm.rotation.y = index * Math.PI/2;
    box.add(arm);
    const hinge = new T.Group();
    hinge.position.set(0,.085,1.23);
    arm.add(hinge);
    const panel = block(hinge, dark, 2.36,.13,1.87, 0,0,.935);
    const print = mesh(hinge, new T.PlaneGeometry(2.24,1.73), label(title), 0,.068,.935,false);
    print.rotation.x = -Math.PI/2;
    panel.userData.flap = index;
    print.userData.flap = index;
    return { arm, hinge, targets:[panel,print], raised:false };
  });

  const cubeEdge = 2.69;
  const bottom = .01;
  const wall = .085;
  const half = cubeEdge/2;
  const centerY = bottom+half;
  const frontDesign = designs.find(design => design.frame === 62);
  const {front:coverFront} = boxMaterials(frontDesign);
  coverFront.envMap = reflections;
  const coverBlack = coverFront.clone();
  coverBlack.roughness = .62;
  const planes = [];
  const shellMaterials = [];
  function shellFace(width,height,x,y,z,rx,ry,material=coverBlack) {
    const face = new T.PlaneGeometry(width,height);
    face.rotateX(rx).rotateY(ry).translate(x,y,z);
    planes.push(face);
    shellMaterials.push(material);
  }

  // Build a hollow, five-sided shell with one uninterrupted exterior front.
  shellFace(cubeEdge,cubeEdge,0,centerY,half,0,0,coverFront);
  shellFace(cubeEdge,cubeEdge,0,centerY,-half,0,Math.PI);
  shellFace(cubeEdge,cubeEdge,0,bottom+cubeEdge,0,-Math.PI/2,0);
  const inner = cubeEdge-2*wall;
  for (const side of [-1,1]) {
    shellFace(cubeEdge,cubeEdge,side*half,centerY,0,0,side*Math.PI/2);
    shellFace(inner,cubeEdge-wall,side*(half-wall),centerY-wall/2,0,0,-side*Math.PI/2);
    shellFace(inner,cubeEdge-wall,0,centerY-wall/2,side*(half-wall),0,side > 0 ? Math.PI : 0);
    shellFace(cubeEdge,wall,0,bottom,side*(half-wall/2),Math.PI/2,0);
    shellFace(wall,inner,side*(half-wall/2),bottom,0,Math.PI/2,0);
  }
  shellFace(inner,inner,0,bottom+cubeEdge-wall,0,Math.PI/2,0);
  const shell = mergeGeometries(planes,true);
  planes.forEach(face => face.dispose());
  const cover = mesh(box,shell,shellMaterials,0,0,0);

  new T.TextureLoader().loadAsync(frontDesign.front).then(texture => {
    try {
      applyFrontArtwork(coverFront,texture.image,frontDesign,
        Math.min(8,renderer.capabilities.getMaxAnisotropy()));
      dirty = true;
    } finally {
      texture.dispose();
    }
  }).catch(error => console.warn('Frame 62 konnte nicht geladen werden:',error));

  const burst = new T.PointLight('#ffd590', 0, 8);
  burst.position.set(0,.8,0);
  scene.add(burst);
  const rays = new T.Group();
  rays.position.y = .75;
  scene.add(rays);
  for (let i = 0; i < 12; i++) {
    const angle = i * Math.PI / 6;
    const material = new T.MeshBasicMaterial({
      color: i%2 ? '#ffdd9d' : '#fff4d6', transparent:true, opacity:0,
      blending:T.AdditiveBlending, depthWrite:false, side:T.DoubleSide
    });
    const ray = mesh(rays, new T.ConeGeometry(.14, 4.7 + (i%3)*.6, 3, 1, true), material,0,0,0,false);
    const direction = new T.Vector3(Math.cos(angle)*.65, 1, Math.sin(angle)*.65).normalize();
    ray.quaternion.setFromUnitVectors(new T.Vector3(0,1,0), direction).multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),Math.PI));
    ray.position.copy(direction.multiplyScalar(2.1));
  }
  const shower = Array.from({length:42}, () => {
    const model = new T.Object3D();
    model.scale.setScalar(.11 + Math.random()*.12);
    model.visible = false;
    return {model, delay:Math.random()*1.02, x:(Math.random()-.5)*9, z:(Math.random()-.38)*8,
      drift:(Math.random()-.5)*2, speed:4.3+Math.random()*2.6, spin:2+Math.random()*5};
  });


  // Render the near shower at real perspective depth, independently of the orbit angle.
  const foreground = new T.Scene();
  const foregroundCamera = new T.PerspectiveCamera();
  foreground.add(new T.HemisphereLight('#fff2e9', '#a34a65', 2.5));
  const foregroundKey = new T.DirectionalLight('#fff4e3', 2.7);
  foregroundKey.position.set(-3,4,0);
  foreground.add(foregroundKey);
  const nearShower = Array.from({length:80}, (_, i) => {
    const model = new T.Object3D();
    model.visible = false;
    return {
      model, depth:2 + Math.random()*2.8,
      size:.19 + Math.random()*.19,
      lane:((i%10 + .5 + (Math.random()-.5)*.75)/10)*2.24-1.12,
      delay:.24+Math.floor(i/10)*.14+Math.random()*.13,
      duration:.8+Math.random()*.44,
      drift:(Math.random()-.5)*.54,
      spin:3+Math.random()*6
    };
  });

  // Each shared model part is drawn once per depth layer, regardless of shower size.
  const instanceMatrix = new T.Matrix4();
  function makeShowerBatch(parent,particles,prototype) {
    const group = new T.Group();
    prototype.children.forEach(part=>{
      part.updateMatrix();
      const mesh = new T.InstancedMesh(part.geometry,part.material,particles.length);
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.count = 0;
      group.add(mesh);
    });
    let count = 0;
    function update() {
      count = 0;
      for (const {model} of particles) {
        if (!model.visible) continue;
        model.updateMatrix();
        group.children.forEach((mesh,index)=>{
          instanceMatrix.multiplyMatrices(model.matrix,prototype.children[index].matrix);
          mesh.setMatrixAt(count,instanceMatrix);
        });
        count++;
      }
      group.visible = count>0;
      group.children.forEach(mesh=>{
        mesh.count = count;
        if (count) mesh.instanceMatrix.needsUpdate = true;
      });
    }
    group.visible = false;
    return {
      update,
      show(){parent.add(group);},
      hide(){group.removeFromParent();},

      clear(){group.visible=false;}
    };
  }
  const defaultParticles = bunny(true);
  function batches(prototype) {
    return [makeShowerBatch(scene,shower,prototype),makeShowerBatch(foreground,nearShower,prototype)];
  }
  const defaultBatches = batches(defaultParticles);
  let activeBatches=defaultBatches;
  activeBatches.forEach(batch=>batch.show());
  const originalParts=[...hero.children];
  const reviewBatches=new WeakMap();
  let reviewCard;

  const picker = new T.Raycaster();
  const pointer = new T.Vector2();
  const target = new T.Vector3();
  const closedPosition = new T.Vector3(5.65,4.66,7.7);
  const openPosition = new T.Vector3(4.05,6.05,6.95);
  const closedTarget = new T.Vector3(0,1.34,0);
  const openTarget = new T.Vector3(0,-.13,0);
  let state, taps, lastTap, opening, flight, view, heroZoom, overviewPose, floating, previousFrame;
  let pokeAt = -Infinity;
  let pokeLean = 0;
  const liquidImpulses = [];
  let dragLowering = 0;
  let flapDrag = null;
  let closingAt = Infinity;

  function setCamera(position, point, duration = .65, fit = true) {
    orbit.enabled = false;
    const adjusted = position.clone();
    if (fit && camera.aspect < 1) adjusted.sub(point).multiplyScalar(Math.min(view === null ? 2.65 : 1.65, 1.06/camera.aspect)).add(point);
    flight = {from:camera.position.clone(), fromTarget:target.clone(), to:adjusted, point:point.clone(),
      start:performance.now()/1000, duration:reduced.matches ? 0 : duration};
  }
  function updateUI(message) {
    status.textContent = message;
    tapButton.hidden = state !== 'closed';
    status.classList.toggle('sr-only', state === 'detail');
    const heroDetail = state === 'detail' && view === 'hero';
    back.hidden = !heroDetail;
    homeLink.hidden = state === 'detail' && !heroDetail;
    choices.hidden = state !== 'open';
    detail.hidden = !heroDetail;


  }
  function restart() {
    state = 'closed';
    shadowDirty = true;
    activeBatches.forEach(batch=>batch.clear());
    view = null;
    taps = 0;
    lastTap = -Infinity;
    opening = Infinity;
    closingAt = Infinity;
    flapDrag = null;
    heroZoom = false;
    floating = false;
    pokeAt = -Infinity;
    dragLowering = 0;
    hero.position.y = heroBase;
    liquidImpulses.length = 0;
    box.scale.setScalar(1);
    box.rotation.set(0,0,0);
    cover.visible = true;
    cover.position.set(0,0,0);
    cover.rotation.set(0,0,0);
    flaps.forEach(flap => {
      flap.raised = false;
      flap.foldButton.textContent = flap.title + ' hochklappen';
      flap.hinge.rotation.x = -Math.PI/2;
    });
    tray.visible = false;
    [...shower,...nearShower].forEach(({model}) => { model.visible = false; });
    rays.visible = false;
    flash.style.opacity = 0;
    burst.intensity = 0;
    overviewPose = null;
    setCamera(closedPosition, closedTarget, 0);
    updateUI(reviewCard?reviewCard.measure+' · Tippe auf die Box':'Tippe auf die Box · Ziehen zum Drehen');
  }
  function tap() {
    if(canvas.inert) return;
    if (state !== 'closed') return;
    taps++;
    lastTap = performance.now()/1000;
    if (taps === REQUIRED_TAPS) {
      state = 'opening';
      opening = lastTap;
      orbit.enabled = false;
      updateUI('Die Box öffnet sich …');
    } else {
      updateUI('Tippe erneut · ' + taps + '/' + REQUIRED_TAPS);
    }
  }
  function overview(useDefaultPose = false) {
    const fromHero = view === 'hero';
    floating = false;
    pokeAt = -Infinity;
    dragLowering = 0;
    state = 'open';
    view = null;
    if (fromHero || useDefaultPose) setCamera(openPosition, openTarget);
    else setCamera(overviewPose.position, overviewPose.target, .65, false);
    showFoldHint();
  }
  function showFoldHint() {
    const remaining = flaps.filter(flap => !flap.raised).length;
    updateUI(remaining === flaps.length
      ? 'Zum Schließen die Klappen zur Box ziehen'
      : remaining === 1 ? 'Noch eine Klappe · Stehende Klappe antippen zum Senken' : 'Noch ' + remaining + ' Klappen · Stehende Klappe antippen zum Senken');
  }

  function toggleFlap(index) {
    if (state !== 'open') return;
    const flap = flaps[index];
    flap.raised = !flap.raised;
    flap.foldButton.textContent = flap.title + (flap.raised ? ' herunterklappen' : ' hochklappen');
    if (flaps.every(side => side.raised)) {
      state = 'closing';
      closingAt = performance.now()/1000;
      setCamera(closedPosition,closedTarget,CLOSE_DURATION);
      updateUI('Die Box schließt sich …');
    } else {
      showFoldHint();
    }
  }

  function inspect(index) {
    if (index !== 'hero' && flaps[index].raised) return;
    if (state === 'open') {
      overviewPose = {position:camera.position.clone(), target:orbit.target.clone()};
    } else if (state !== 'detail' || view !== 'hero' || index === 'hero') {
      return;
    }
    floating = false;
    pokeAt = -Infinity;
    dragLowering = 0;
    state = 'detail';
    view = index;
    const isHero = index === 'hero';
    const title = isHero ? (reviewCard?.measure ?? 'Der Hase') : flapTitles[index];
    if (isHero) {
      detail.querySelector('h2').textContent = title;
      detail.querySelector('p').textContent = reviewCard?reviewCard.value+' kg CO₂e':'Tippe den Hasen an, um ihn anzustupsen.';
      setCamera(new T.Vector3(2.35,1.95,3.65), new T.Vector3(0,1.17,0));
    } else {
      const axis = new T.Vector3(0,0,1).applyAxisAngle(new T.Vector3(0,1,0), flaps[index].arm.rotation.y);
      const point = axis.clone().multiplyScalar(2.10);
      setCamera(point.clone().addScaledVector(axis,.62).add(new T.Vector3(0,2.8,0)), point);
    }
    updateUI(title);
    if (!isHero) canvas.focus({preventScroll:true});
  }
  function pokeHero(point) {
    if (!floating) {
      floating = true;
      detail.querySelector('p').textContent = 'Antippen zum Anstupsen. Zum Zurücksetzen in die Schale ziehen oder daneben tippen.';
    }
    pokeAt = performance.now()/1000;
    const contact = point ? hero.worldToLocal(point.clone()) : null;
    pokeLean = contact ? T.MathUtils.clamp(contact.x*2,-1,1) : 0;
    const direction = contact ? new T.Vector2(-contact.x,-contact.z) : new T.Vector2(0,-1);
    if (direction.lengthSq() < .005) direction.set(0,-1);
    liquidImpulses.push({age:0,direction:direction.normalize()});
    if (liquidImpulses.length > 8) liquidImpulses.shift();
  }

  function choice(title, action) {
    const button = document.createElement('button');
    button.textContent = title;
    button.addEventListener('click', action);
    choices.append(button);
    return button;
  }
  flapTitles.forEach((title, i) => {
    choice(title, () => inspect(i));
    flaps[i].title = title;
    flaps[i].foldButton = choice(title + ' hochklappen', () => toggleFlap(i));
  });
  const heroChoice=choice('Hase', () => inspect('hero'));
  tapButton.addEventListener('click',tap);
  back.addEventListener('click',() => overview());

  const flapTargets = flaps.flatMap(flap => flap.targets);
  const detailTargets = () => [...hero.children,...flapTargets];
  function aimAt(event) {
    const rect = canvas.getBoundingClientRect();
    pointer.set((event.clientX-rect.left)/rect.width*2-1, 1-(event.clientY-rect.top)/rect.height*2);
    picker.setFromCamera(pointer,camera);
  }

  function foldAxis(index) {
    const flap = flaps[index];
    const hinge = flap.hinge.getWorldPosition(new T.Vector3()).project(camera);
    const edge = flap.arm.localToWorld(new T.Vector3(0,.085,3.10)).project(camera);
    const sign = flap.raised ? -1 : 1;
    return new T.Vector2((hinge.x-edge.x)*canvas.clientWidth*sign,
      (edge.y-hinge.y)*canvas.clientHeight*sign).normalize();
  }

  function foldTravel(gesture,event) {
    const dx = event.clientX-gesture.x;
    const dy = event.clientY-gesture.y;
    const vertical = flaps[gesture.flap].raised ? dy : -dy;
    return Math.max(vertical,gesture.foldAxis.x*dx+gesture.foldAxis.y*dy);
  }

  const foldDistance = () => T.MathUtils.clamp(canvas.clientHeight*.085,42,64);

  let press;
  const activePointers = new Set();
  const returnDistance = () => T.MathUtils.clamp(canvas.clientHeight*.12, 52, 96);
  canvas.addEventListener('pointerdown', event => {
    if (event.button !== 0) return;
    activePointers.add(event.pointerId);
    if (activePointers.size !== 1) {
      if (press) {
        press.moved = true;
        press.canLower = false;
        press.flap = null;
        if (flapDrag) {
          flapDrag = null;
          orbit.enabled = true;
        }
        if (press.lowering) {
          press.lowering = false;
          dragLowering = 0;
          orbit.enabled = true;
        }
      }
      return;
    }
    aimAt(event);
    const hit = !flight && (state === 'open' || (view === 'hero' && floating))
      ? picker.intersectObjects(detailTargets())[0]
      : null;
    const flap = state === 'open' ? hit?.object.userData.flap ?? null : null;
    press = {id:event.pointerId,x:event.clientX,y:event.clientY,moved:false,
      canLower: view === 'hero' && hit?.object.parent === hero,lowering:false,
      flap,foldAxis:flap === null ? null : foldAxis(flap)};
    if (!orbit.enabled) canvas.setPointerCapture(event.pointerId);
  }, {capture:true});
  const moved = event => press && Math.hypot(event.clientX-press.x,event.clientY-press.y) > 8;
  canvas.addEventListener('pointermove', event => {
    if (press?.id !== event.pointerId || !moved(event)) return;
    const dx = event.clientX-press.x;
    const dy = event.clientY-press.y;
    const distance = press.flap === null ? 0 : foldTravel(press,event);
    if (!press.moved && distance > Math.hypot(dx,dy)*.61) {
      flapDrag = {index:press.flap,amount:0};
      orbit.enabled = false;
    }
    if (flapDrag) flapDrag.amount = T.MathUtils.clamp(distance/foldDistance(),0,1);
    if (!press.moved && press.canLower && dy > Math.abs(dx)*1.25) {
      press.lowering = true;
      orbit.enabled = false;
    }
    press.moved = true;
    if (press.lowering) dragLowering = T.MathUtils.clamp(dy/returnDistance(),0,1);
  }, {capture:true});
  const cancelPress = event => {
    activePointers.delete(event.pointerId);
    if (press?.id !== event.pointerId) return;
    if (flapDrag) {
      flapDrag = null;
      orbit.enabled = true;
    }
    if (press.lowering) {
      dragLowering = 0;
      orbit.enabled = true;
    }
    press = null;
  };
  canvas.addEventListener('pointercancel', cancelPress);
  canvas.addEventListener('lostpointercapture', cancelPress);
  canvas.addEventListener('pointerup', event => {
    activePointers.delete(event.pointerId);
    if (press?.id !== event.pointerId) return;
    const completedFlap = flapDrag && foldTravel(press,event) >= foldDistance()*.68 ? flapDrag.index : null;
    if (flapDrag) {
      flapDrag = null;
      orbit.enabled = true;
    }
    const completedLowering = press.lowering && event.clientY-press.y >= returnDistance();
    const valid = !press.moved && !moved(event);
    if (press.lowering) {
      dragLowering = 0;
      orbit.enabled = true;
    }
    press = null;
    if (completedFlap !== null) {
      toggleFlap(completedFlap);
      return;
    }
    if (completedLowering) {
      overview(true);
      return;
    }
    if (!valid || state === 'opening' || state === 'closing') return;
    aimAt(event);
    if (state === 'closed') {
      if (picker.intersectObject(cover,true).length) tap();
      return;
    }
    const hit = picker.intersectObjects(detailTargets())[0];
    const picked = hit ? hit.object.userData.flap ?? 'hero' : null;
    if (state === 'open') {
      if (typeof picked === 'number' && flaps[picked].raised) toggleFlap(picked);
      else if (picked !== null) inspect(picked);
    } else if (view === 'hero') {
      if (picked === 'hero') pokeHero(hit.point);
      else if (picked !== null) inspect(picked);
      else overview(true);
    } else if (picked !== view) {
      overview(true);
    }
  });
  canvas.addEventListener('keydown', event => {
    if (state === 'closed' && ['Enter',' '].includes(event.key)) {
      event.preventDefault();
      tap();
    }
    if (state === 'detail' && event.key === 'Escape') overview();
    if (state === 'detail' && view === 'hero' && ['Enter',' '].includes(event.key)) {
      event.preventDefault();
      pokeHero();
    }
    if (orbit.enabled && event.key.startsWith('Arrow')) {
      event.preventDefault();
      const offset = camera.position.clone().sub(orbit.target);
      const angles = new T.Spherical().setFromVector3(offset);
      angles.theta += event.key === 'ArrowLeft' ? -.15 : event.key === 'ArrowRight' ? .15 : 0;
      angles.phi = T.MathUtils.clamp(angles.phi + (event.key === 'ArrowUp' ? -.12 : event.key === 'ArrowDown' ? .12 : 0), .01, orbit.maxPolarAngle);
      camera.position.copy(orbit.target).add(offset.setFromSpherical(angles));
      orbit.update();
    }
    if (orbit.enabled && ['+','-'].includes(event.key)) {
      event.preventDefault();
      const offset = camera.position.clone().sub(orbit.target);
      offset.setLength(T.MathUtils.clamp(offset.length()*(event.key === '+' ? .87 : 1.15), orbit.minDistance,orbit.maxDistance));
      camera.position.copy(orbit.target).add(offset);
    }
  });

  const resize = () => {
    const {clientWidth:w,clientHeight:h} = canvas;
    if (!w || !h) return;
    camera.aspect = w/h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    renderer.setSize(w,h,false);
    dirty = true;
    foregroundCamera.projectionMatrix.copy(camera.projectionMatrix);
    foregroundCamera.projectionMatrixInverse.copy(camera.projectionMatrixInverse);


  };
  new ResizeObserver(resize).observe(canvas);
  resize();
  restart();

  const clamp = value => T.MathUtils.clamp(value,0,1);
  const ease = value => 1-Math.pow(1-clamp(value),3);
  function drawFrame(ms) {
    const now = ms/1000;
    const dtFrame = Math.min(.05, now-(previousFrame ?? now));
    previousFrame = now;
    if (liquidImpulses.length || flight || state === 'opening' || state === 'closing') dirty = true;
    while (liquidImpulses.length && liquidImpulses[0].age > 2.1) liquidImpulses.shift();
    const slope = liquidMotion.liquidSlope.value.set(0,0);
    let ripple = 0;
    for (const impulse of liquidImpulses) {
      impulse.age += dtFrame;
      const age = impulse.age;
      slope.addScaledVector(impulse.direction,.43*Math.sin(age*11)*Math.exp(-age*3.15));
      ripple += .035*Math.sin(age*15)*Math.exp(-age*3.9);
    }
    const intensity = reduced.matches ? .4 : 1;
    slope.clampLength(0,.26).multiplyScalar(intensity);
    liquidMotion.liquidRipple.value = T.MathUtils.clamp(ripple,-.019,.019)*intensity;
    liquidMotion.liquidPhase.value = (now%5)*Math.PI*4;
    const lift = floating ? (.68 + (reduced.matches ? 0 : .05*Math.sin(now*3.2)))*(1-dragLowering) : 0;
    if (state === 'open' || state === 'detail') {
      const age = Math.max(0,now-pokeAt);
      const pressSpring = age < .64 ? Math.sin(age*21)*Math.exp(-age*7) : 0;
      const squash = pressSpring*(reduced.matches ? .1 : .31);
      if (hero.scale.y !== 1-squash) dirty = shadowDirty = true;
      hero.scale.set(1+squash*.55,1-squash,1+squash*.55);
      hero.rotation.z = -pokeLean*squash*.48;
    }
    const previousHeight = hero.position.y;
    hero.position.y = reduced.matches ? heroBase+lift : T.MathUtils.damp(previousHeight,heroBase+lift,7,dtFrame);
    if (Math.abs(hero.position.y-previousHeight) > .00005) dirty = shadowDirty = true;
    if (view === 'hero' && !flight && !press?.lowering) {
      const follow = (hero.position.y-previousHeight)*.85;
      camera.position.y += follow;
      orbit.target.y += follow;
    }
    const elapsed = now-opening;
    if (state === 'closed' || state === 'opening') {
      const dt = now-lastTap;
      const strength = (.04+taps*.017)*(reduced.matches ? .42 : 1);
      const bounce = dt < .60 ? Math.cos(dt*19)*Math.exp(-dt*9)*strength : 0;
      const charge = elapsed >= 0 && elapsed < WINDUP ? Math.sin(elapsed/WINDUP*Math.PI)*.12 : 0;
      if (box.scale.y !== 1-bounce-charge) dirty = shadowDirty = true;
      box.scale.set(1+bounce*.55,1-bounce-charge,1+bounce*.55);
      box.rotation.z = dt < .60 ? Math.sin(dt*32)*bounce*.55 : 0;
    }
    if (state === 'opening' && elapsed >= WINDUP) {
      shadowDirty = true;
      const t = elapsed-WINDUP;
      const unfolding = ease(t/.58);
      tray.visible = true;
      hero.scale.setScalar(.82+ease((t-.3)/.95)*.18);
      flaps.forEach(({hinge},i) => { hinge.rotation.x = -(1-ease((t-i*.034)/.63))*Math.PI/2; });
      cover.visible = t < 1.28;
      cover.position.set(-2.15*ease((t-.16)/.9), 5.7*ease(t/1.2), -1.5*unfolding);
      cover.rotation.set(-.45*unfolding,.52*unfolding,.36*unfolding);
      flash.style.opacity = reduced.matches ? 0 : Math.max(0,.85*(1-t/.22));
      rays.visible = !reduced.matches && t < 1.35;
      rays.rotation.y = t*.36;
      rays.children.forEach(ray => { ray.material.opacity = .44*clamp(1-t/1.26); });
      burst.intensity = 60*clamp(1-t/.85);
      for (const item of shower) {
        const age = t-item.delay;
        const y = 7.5-age*item.speed-age*age*.65;
        item.model.visible = !reduced.matches && age > 0 && y > -.35;
        if (item.model.visible) {
          item.model.position.set(item.x+age*item.drift,y,item.z+age*.28);
          item.model.rotation.set(age*item.spin,age*2+item.x,age*item.spin*.63);
        }
      }
      const visibleHalfHeight = Math.tan(T.MathUtils.degToRad(camera.fov/2));
      for (const item of nearShower) {
        const drop = (t-item.delay)/item.duration;
        item.model.visible = !reduced.matches && drop > 0 && drop < 1;
        if (!item.model.visible) continue;
        const halfHeight = visibleHalfHeight*item.depth;
        item.model.scale.setScalar(item.size * Math.max(.55, Math.min(1, camera.aspect*1.15)));
        item.model.position.set(
          (item.lane+drop*item.drift)*halfHeight*camera.aspect,
          (1.6-3.3*drop)*halfHeight,
          -item.depth
        );
        item.model.rotation.set(drop*item.spin,item.lane*7+drop*4,drop*item.spin*.67);
      }
      activeBatches.forEach(batch=>batch.update());
      if (!heroZoom && t > 1.02) {
        heroZoom = true;
        setCamera(openPosition,openTarget,1.22);
      }
      if (t >= SETTLE) {
        activeBatches.forEach(batch=>batch.clear());
        state = 'open';
        orbit.enabled = !flight;
        showFoldHint();
      }
    }
    if (state === 'open' || state === 'detail' || state === 'closing') {
      flaps.forEach((flap,index) => {
        const amount = flapDrag?.index === index
          ? flap.raised ? 1-flapDrag.amount : flapDrag.amount
          : Number(flap.raised);
        const goal = -amount*Math.PI/2;
        const angle = reduced.matches ? goal : T.MathUtils.damp(flap.hinge.rotation.x,goal,22,dtFrame);
        if (Math.abs(angle-flap.hinge.rotation.x) > .00005) dirty = shadowDirty = true;
        flap.hinge.rotation.x = angle;
      });
    }
    if (state === 'closing') {
      shadowDirty = true;
      const closingProgress = clamp((now-closingAt)/CLOSE_DURATION);
      const descent = clamp((closingProgress-.20)/.80);
      cover.visible = descent > 0;
      cover.position.set(0,4.8*(1-descent*descent),0);
      cover.rotation.set(0,-.17*(1-descent),0);
      if (closingProgress === 1 || reduced.matches) restart();
    }
    if (flight) {
      const fraction = flight.duration ? clamp((now-flight.start)/flight.duration) : 1;
      const blend = fraction*fraction*(3-2*fraction);
      camera.position.lerpVectors(flight.from,flight.to,blend);
      target.lerpVectors(flight.fromTarget,flight.point,blend);
      camera.lookAt(target);
      if (fraction === 1) {
        flight = null;
        orbit.target.copy(target);
        orbit.minDistance = view === 'hero' ? 1.65 : view !== null ? 1.5 : state === 'closed' ? 3.25 : 3.8;
        orbit.enabled = state !== 'opening' && state !== 'closing';
        orbit.update();
      }
    } else if (orbit.enabled) {
      orbit.update();
    }
    if (!dirty) return;
    dirty = false;
    if (shadowDirty) {
      renderer.shadowMap.needsUpdate = true;
      shadowDirty = false;
    }
    renderer.render(scene,camera);
    if (state === 'opening' && !reduced.matches && elapsed > WINDUP+.24 && elapsed < WINDUP+2.65) {
      renderer.autoClear = false;
      renderer.clearDepth();
      renderer.render(foreground,foregroundCamera);
      renderer.autoClear = true;
    }
  }
  const screen = canvas.closest('#studio');
  function updateVisibility() {
    previousFrame = undefined;
    dirty = true;
    renderer.setAnimationLoop(screen.hidden ? null : drawFrame);
  }
  new MutationObserver(updateVisibility).observe(screen,{attributes:true,attributeFilter:['hidden']});
  updateVisibility();
  return (card,assets,returnHash)=>{
    if(!card&&!reviewCard) return;
    reviewCard=card;
    homeLink.href=returnHash??'#';
    homeLink.textContent=card?'Zum Ergebnis':'Start';
    cover.material[0]=assets?.cover??coverFront;
    heroChoice.textContent=card?.name??'Hase';
    hero.clear();
    hero.add(...(assets?assets.parts.children.map(part=>part.clone()):originalParts));
    activeBatches.forEach(batch=>batch.hide());
    if(assets&&!reviewBatches.has(assets)) reviewBatches.set(assets,batches(assets.parts));
    activeBatches=assets?reviewBatches.get(assets):defaultBatches;
    activeBatches.forEach(batch=>batch.show());
    restart();
  };
}
