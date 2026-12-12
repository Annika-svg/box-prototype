import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { applyFrontArtwork, boxMaterials } from './gallery-materials.js';
import { designs } from './designs.js';
import { addEmbossedLetters } from './emboss.js';
import { GRAVITY, makePrizePhysics } from './claw-physics.js';
import { makeJawContact } from './claw-contact.js';
import { addGlassPrint, blankGlassArtwork, frostedCube } from './frosted-cube.js';

const base = {x:.258,z:.128};
const openAngle = .29;
const platterRpm = 3;
const sideHomes = [[-.20,-.145],[.025,.15],[.24,-.13],[.305,.15]];
const centerHomes = Array.from({length:4},(_, index) => {
  const angle = index*Math.PI/2+.44;
  return [Math.cos(angle)*.257, -.105+Math.sin(angle)*.257];
});
const clamp = T.MathUtils.clamp;
const mix = T.MathUtils.lerp;
const ease = t => t*t*(3-2*t);

export async function startClaw(game,center = false) {
  const canvas = game.querySelector('canvas');
  const status = game.querySelector('.claw-status');
  const score = game.querySelector('.claw-score');
  const stickControl = game.querySelector('.claw-stick');
  const trigger = game.querySelector('.claw-trigger');
  const reset = game.querySelector('.claw-reset');
  const chute = center ? {x:0,z:-.105} : {x:-.36,z:.27};
  const landingX = center ? 0 : -.308;
  const low = center ? -.264 : -.315;
  const boxSize = center ? .124 : .145;
  const floor = center ? .95 : .909;
  const minZ = center ? -.37 : -.222;
  const readyText = center
    ? 'Drehteller beobachten · Einmal drücken zum Greifen'
    : 'Joystick ziehen · Einmal drücken zum Greifen';
  const homes = center ? centerHomes : sideHomes;
  const model = await new GLTFLoader().loadAsync(import.meta.env.BASE_URL+'claw/'+(center ? 'center-drop.glb' : 'machine.glb'));
  const renderer = new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  renderer.shadowMap.enabled = true;
  renderer.transmissionResolutionScale = .72;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  const scene = new T.Scene();
  scene.background = new T.Color('#292f39');
  scene.fog = new T.Fog('#292f39',3.5,10);
  scene.add(model.scene);
  const camera = model.cameras.find(item => item.userData.sourceName === 'Play camera') ?? model.cameras[0];
  if (!camera) throw new Error('Missing Blender play camera');
  const playAspect = camera.aspect;
  const room = new RoomEnvironment();
  const generator = new T.PMREMGenerator(renderer);
  scene.environment = generator.fromScene(room,.055).texture;
  scene.environmentIntensity = .78;
  generator.dispose();
  room.dispose();
  scene.add(new T.HemisphereLight('#f5fbff','#8b949e',1.65));
  const key = new T.DirectionalLight('#f4faff',2.1);
  key.position.set(-1.35,2.75,2.05);
  key.target.position.set(0,.91,0);
  key.castShadow = true;
  key.shadow.mapSize.set(1024,1024);
  Object.assign(key.shadow.camera,{left:-1.1,right:1.1,top:1.1,bottom:-1.1,near:.2,far:5});
  key.shadow.normalBias = .013;
  scene.add(key,key.target);
  const interior = new T.PointLight('#dcecff',.30,1.15);
  interior.position.set(0,1.58,.23);
  scene.add(interior);

  const parts = new Map();
  const glazing = new T.MeshPhysicalMaterial({
    color:'#bad8ec',roughness:.20,metalness:.18,transparent:true,opacity:.13,
    side:T.DoubleSide,depthWrite:false
  });
  model.scene.traverse(part => {
    parts.set(part.userData.sourceName,part);
    if (!part.isMesh) return;
    if (part.material.name.startsWith('Clear')) {
      part.material = glazing;
      part.renderOrder = 2;
    } else {
      part.receiveShadow = true;
      part.castShadow = part.userData.sourceName !== 'Studio ground';
      if (!part.castShadow) {
        part.material = part.material.clone();
        part.material.color.set('#515967');
      }
    }
  });
  model.scene.updateMatrixWorld(true);
  const part = name => {
    if (!parts.has(name)) throw new Error('Missing Blender part: '+name);
    return parts.get(name);
  };
  function pivotAt(position,names) {
    const group = new T.Group();
    group.position.set(...position);
    scene.add(group);
    group.updateMatrixWorld(true);
    for (const name of names) group.attach(part(name));
    return group;
  }
  const gantry = pivotAt([0,0,0],['Gantry end truck','Gantry end truck.001','Transverse guide rail','Transverse guide rail.001']);
  const carriage = pivotAt([0,0,0],['Claw carriage','Hoist collar']);
  const head = pivotAt([base.x,1.454,base.z],[
    'Suspension shaft','Rounded claw housing','Gunmetal claw face','Claw status light',
    ...(center ? ['Three-jaw mounting collar','Prong hinge 1','Prong hinge 2','Prong hinge 3']
      : ['Jaw pivot','Jaw pivot.001'])
  ]);
  const jaws = center
    ? [1,2,3].map(number => pivotAt(part('Prong hinge '+number).getWorldPosition(new T.Vector3()).toArray(),['Claw prong '+number]))
    : [pivotAt([.188,1.421,.128],['Claw jaw 1']),pivotAt([.328,1.421,.128],['Claw jaw 2'])];
  for (const jaw of jaws) {
    head.attach(jaw);
    if (center) {
      // Stretch from the hinge so contact uses the same shape as the visible prong.
      const prong = jaw.children[0];
      prong.updateMatrix();
      prong.geometry = prong.geometry.clone().applyMatrix4(prong.matrix).scale(1,1.15,1);
      prong.position.set(0,0,0);
      prong.quaternion.identity();
      prong.scale.setScalar(1);
      prong.updateMatrix();
    }
  }
  const jawAxes = jaws.map(jaw => new T.Vector3(jaw.position.z,0,-jaw.position.x).normalize());
  const platter = center ? part('Turntable drive · 8 RPM') : null;
  let platterAngle = 0;
  const stick = pivotAt([-.222,.906,.477],['Joystick shaft','Black joystick ball']);
  const button = part('Drop button cap');
  const buttonY = button.position.y;
  const cable = new T.Mesh(new T.CylinderGeometry(.004,.004,1,8),new T.MeshStandardMaterial({color:'#56616c',metalness:.72,roughness:.38}));
  scene.add(cable);
  const guide = new T.Mesh(new T.RingGeometry(.085,.091,40),new T.MeshBasicMaterial({
    color:'#8fe2ff',transparent:true,opacity:.58,side:T.DoubleSide,depthWrite:false
  }));
  guide.rotation.x = -Math.PI/2;
  scene.add(guide);

  let dirty = true;
  const loader = new T.TextureLoader();
  const prizeGeometry = new RoundedBoxGeometry(1,1,1,2,.02);
  const prizes = [];
  const groups = [1,2,3].map(type => designs.filter(design => design.type === type));
  const groupOffsets = groups.map(() => 0);
  const designsInMachine = new Map();
  let nextExtraType = 0;
  let blankArtwork;

  function nextDesign(type) {
    const group = groups[type];
    return group[groupOffsets[type]++ % group.length];
  }

  function boxForDesign(design) {
    if (designsInMachine.has(design)) return designsInMachine.get(design);
    const frosted = design.finish === 'frosted';
    const materials = frosted ? null : boxMaterials(design);
    const cube = frosted ? frostedCube(prizeGeometry) : new T.Mesh(prizeGeometry,materials.faces);
    cube.scale.setScalar(boxSize);
    cube.castShadow = cube.receiveShadow = !frosted;
    designsInMachine.set(design,cube);

    if (design.frame !== 87) {
      loader.loadAsync(design.front).then(async texture => {
        try {
          if (frosted) {
            blankArtwork ??= blankGlassArtwork(loader,designs.find(item => item.frame === 87).front);
            addGlassPrint(cube,texture.image,await blankArtwork,design.frame,4);
          } else {
            applyFrontArtwork(materials.front,texture.image,design,4);
            if (design.embossed) addEmbossedLetters(cube,texture.image.width/texture.image.height);
          }
          dirty = true;
        } finally {
          texture.dispose();
        }
      }).catch(error => console.warn('Prize artwork could not be loaded.',error));
    }
    return cube;
  }

  function refillPrizes() {
    for (const {cube} of prizes) scene.remove(cube);
    prizes.length = 0;
    const roundDesigns = [...groups.map((group,type) => nextDesign(type)),nextDesign(nextExtraType)];
    nextExtraType = (nextExtraType+1)%groups.length;
    homes.forEach(([x,z],index) => {
      const cube = boxForDesign(roundDesigns[index]);
      const yaw = (index-1.5)*.22;
      cube.position.set(x,floor+boxSize/2,z);
      cube.rotation.set(0,yaw,0);
      cube.visible = true;
      scene.add(cube);
      prizes.push({cube,won:false,orbitX:x-chute.x,orbitZ:z-chute.z,orbitYaw:yaw,slid:false});
    });
  }
  const physics = makePrizePhysics(boxSize,floor,!center);
  const contact = makeJawContact(jaws,jawAxes,prizes,boxSize);
  let gripHeight = low;
  let phase = 'aim', phaseTime = 0, x = base.x, z = base.z, travelY = 0, close = 0, spread = 0;
  let origin = {x,z}, held = null, grip = null, count = 0, pressFlash = 0;
  let dropping = null, prizeInTray = null;
  const input = new T.Vector2(), keys = new Set(), movement = new T.Vector2();
  const pointer = new T.Vector3(), dropStart = new T.Vector3();
  let dropRotation = 0;
  let press = null;
  function message(text) { status.textContent = text; }
  function begin(state,text) {
    phase = state;
    phaseTime = 0;
    dirty = true;
    if (text) message(text);
    trigger.disabled = state !== 'aim';
    reset.hidden = state !== 'aim' && state !== 'done';
  }
  function action() {
    if (phase !== 'aim') return;
    if (prizeInTray) prizeInTray.visible = false;
    gripHeight = low;
    begin('descending','Greifer öffnet sich und fährt nach unten …');
    pressFlash = .16;
  }
  function resetRound() {
    count = 0;
    physics.clear();
    platterAngle = 0;
    refillPrizes();
    x = base.x;
    z = base.z;
    travelY = close = spread = 0;
    held = grip = dropping = prizeInTray = null;
    score.textContent = '0 / 4 Boxen';
    begin('aim',readyText);
  }
  reset.addEventListener('click',resetRound);
  trigger.addEventListener('click',action);
  stickControl.addEventListener('pointerdown',event => {
    if (event.button !== 0 || press) return;
    press = {id:event.pointerId,x:event.clientX,y:event.clientY};
    stickControl.setPointerCapture(event.pointerId);
  });
  stickControl.addEventListener('pointermove',event => {
    if (press?.id !== event.pointerId) return;
    input.set((event.clientX-press.x)/29,(event.clientY-press.y)/29).clampLength(0,1);
  });
  function release(event) {
    if (press?.id !== event.pointerId) return;
    press = null;
    input.set(0,0);
  }
  for (const type of ['pointerup','pointercancel','lostpointercapture']) stickControl.addEventListener(type,release);
  const arrows = ['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'];
  game.addEventListener('keydown',event => {
    if (arrows.includes(event.key)) {
      event.preventDefault();
      if (!event.repeat && phase === 'aim') {
        const dx = Number(event.key === 'ArrowRight')-Number(event.key === 'ArrowLeft');
        const dz = Number(event.key === 'ArrowDown')-Number(event.key === 'ArrowUp');
        x = clamp(x+dx*.012,-.36,.36);
        z = clamp(z+dz*.012,minZ,.265);
        dirty = true;
      }
      keys.add(event.key);
    } else if ((event.target === canvas || event.target === trigger) && event.code === 'Space') {
      event.preventDefault();
      if (!event.repeat) action();
    }
  });
  addEventListener('keyup',event => keys.delete(event.key));
  addEventListener('blur',() => {
    keys.clear();
    input.set(0,0);
    press = null;
  });

  function catchPrize() {
    let best = 1.12;
    held = grip = null;
    if (gripHeight > low+.038) return;
    for (const prize of prizes) {
      if (prize.won || physics.isMoving(prize)) continue;
      const dx = prize.cube.position.x-x;
      const dz = prize.cube.position.z-z;
      const error = Math.hypot(dx/.064,dz/.058)+.13*Math.abs(Math.sin(4*prize.cube.rotation.y));
      const height = 1.454+travelY;
      const contacts = jaws.filter((jaw,index) => contact.blocked(index,.47,x,height,z,prize)).length;
      if (error < best && contacts >= 2) {
        held = prize;
        grip = {dx,dz,error,start:prize.cube.position.clone()};
        best = error;
      }
    }
  }

  function positionHeld() {
    if (!held) return;
    const lift = (travelY-gripHeight)/-gripHeight;
    const {dx,dz,error,start} = grip;
    held.cube.position.set(x+dx*(1-lift*.35),start.y+travelY-gripHeight,z+dz*(1-lift*.35));
    held.cube.rotation.x = dz*error*lift*7;
    held.cube.rotation.z = -dx*error*lift*7;
  }

  function slipPrize() {
    positionHeld();
    physics.release(held,grip.dx,grip.dz);
    held.slid = center;
    held = grip = null;
    message('Die Box ist aus dem Greifer gerutscht');
  }

  function animateCycle(dt) {
    if (phase === 'aim') {
      movement.copy(input);
      movement.x += Number(keys.has('ArrowRight'))-Number(keys.has('ArrowLeft'));
      movement.y += Number(keys.has('ArrowDown'))-Number(keys.has('ArrowUp'));
      movement.clampLength(0,1);
      const steeringStep = Math.min(dt,.08);
      const nextX = clamp(x+movement.x*steeringStep*.38,-.36,.36);
      const nextZ = clamp(z+movement.y*steeringStep*.32,minZ,.265);
      if (nextX !== x || nextZ !== z || movement.lengthSq() || stick.rotation.x || stick.rotation.z) dirty = true;
      x = nextX;
      z = nextZ;
      return;
    }
    if (phase === 'done') return;
    phaseTime += dt;
    dirty = true;
    if (phase === 'descending') {
      const t = clamp(phaseTime/.94,0,1);
      spread = openAngle*ease(clamp(phaseTime/.24,0,1));
      const goal = low*ease(t);
      travelY = contact.limit(travelY,goal,depth =>
        jaws.some((jaw,index) => contact.blocked(index,-spread,x,1.454+depth,z)));
      if (t === 1) {
        gripHeight = travelY;
        begin('closing','Greifer schließt …');
      }
    } else if (phase === 'closing') {
      close = ease(clamp(phaseTime/.28,0,1));
      if (close === 1) {
        catchPrize();
        begin('lifting','Greifer fährt hoch …');
      }
    } else if (phase === 'lifting') {
      const t = clamp(phaseTime/.82,0,1);
      travelY = mix(gripHeight,0,ease(t));
      if (held && grip.error > (center ? .76 : .65) && t >= mix(.78,.40,clamp(grip.error,0,1))) slipPrize();
      if (t === 1) {
        origin = {x,z};
        begin('travel',center ? 'Greifer fährt zur Mitte …' : 'Greifer fährt zur Ausgabe …');
      }
    } else if (phase === 'travel') {
      const t = clamp(phaseTime/1.26,0,1);
      x = mix(origin.x,chute.x,ease(t));
      z = mix(origin.z,chute.z,ease(t));
      if (held && grip.error > (center ? .57 : .43) && t >= .25) slipPrize();
      if (t === 1) {
        if (held) {
          positionHeld();
          dropping = held.cube;
          dropStart.copy(dropping.position);
          dropRotation = dropping.rotation.x;
        } else {
          dropping = null;
        }
        begin('drop',held ? (center ? 'Box fällt in den mittigen Schacht!' : 'Box fällt in die Ausgabe!') : 'Keine Box erwischt');
      }
    } else if (phase === 'drop') {
      close = 1-ease(clamp(phaseTime/.14,0,1));
      if (!dropping) {
        if (phaseTime >= .35) {
          origin = {x,z};
          begin('returning');
        }
        return;
      }
      const landingHeight = .37;
      const fallDuration = Math.sqrt(2*(dropStart.y-landingHeight)/GRAVITY);
      const fallTime = Math.min(phaseTime,fallDuration);
      const bounceTime = Math.max(0,phaseTime-fallDuration);
      const slide = ease(clamp((phaseTime-fallDuration*.64)/.34,0,1));
      dropping.position.y = dropStart.y-GRAVITY*fallTime*fallTime/2+
        (bounceTime ? Math.max(0,.54*bounceTime-GRAVITY*bounceTime*bounceTime/2) : 0);
      dropping.position.x = mix(dropStart.x,landingX,slide);
      dropping.position.z = mix(dropStart.z,.405,slide);
      dropping.rotation.x = (dropRotation+.93*Math.sin(fallTime*4))*(1-ease(clamp(bounceTime/.24,0,1)));
      if (bounceTime >= .24) {
        if (held) {
          held.won = true;
          prizeInTray = dropping;
          score.textContent = ++count+' / 4 Boxen';
        }
        held = grip = null;
        origin = {x,z};
        begin('returning');
      }
    } else if (phase === 'returning') {
      const t = clamp(phaseTime/1.02,0,1);
      spread = openAngle*(1-ease(t));
      x = mix(origin.x,base.x,ease(t));
      z = mix(origin.z,base.z,ease(t));
      if (t === 1) {
        begin(count === prizes.length ? 'done' : 'aim',
          count === prizes.length ? 'Alle vier Boxen geholt!' : readyText);
      }
    }
  }

  function spinPlatter(dt) {
    if (!platter || phase === 'done') return;
    platterAngle = (platterAngle+dt*Math.PI*2*platterRpm/60)%(Math.PI*2);
    platter.rotation.y = platterAngle;
    const cos = Math.cos(platterAngle), sin = Math.sin(platterAngle);
    for (const prize of prizes) {
      if (prize.won || prize === held || physics.isMoving(prize)) continue;
      if (prize.slid) {
        const px = prize.cube.position.x-chute.x, pz = prize.cube.position.z-chute.z;
        const radius = Math.hypot(px,pz) || 1;
        const keepOnPlatter = clamp(radius,.211,.355)/radius;
        prize.orbitX = (px*cos-pz*sin)*keepOnPlatter;
        prize.orbitZ = (px*sin+pz*cos)*keepOnPlatter;
        prize.orbitYaw = prize.cube.rotation.y-platterAngle;
        prize.slid = false;
      }
      prize.cube.position.x = chute.x+prize.orbitX*cos+prize.orbitZ*sin;
      prize.cube.position.z = chute.z-prize.orbitX*sin+prize.orbitZ*cos;
      prize.cube.rotation.y = prize.orbitYaw+platterAngle;
    }
    dirty = true;
  }

  function drawRig(dt) {
    gantry.position.z = z-base.z;
    carriage.position.set(x-base.x,0,z-base.z);
    head.position.set(x,1.454+travelY,z);
    if (phase !== 'drop') positionHeld();
    const jawAngle = mix(-spread,.47,close);
    for (let index=0;index<jaws.length;index++) {
      const angle = close === 0 ? jawAngle :
        contact.limit(-spread,jawAngle,value => contact.blocked(index,value,x,1.454+travelY,z),4);
      jaws[index].quaternion.setFromAxisAngle(jawAxes[index],angle);
    }
    cable.scale.y = Math.max(.008,-travelY+.012);
    cable.position.set(x,1.518+travelY*.5,z);
    guide.position.set(x,floor+.004,z);
    guide.visible = phase === 'aim';
    stick.rotation.x = T.MathUtils.damp(stick.rotation.x,phase === 'aim' ? movement.y*.31 : 0,18,dt);
    stick.rotation.z = T.MathUtils.damp(stick.rotation.z,phase === 'aim' ? -movement.x*.31 : 0,18,dt);
    if (Math.abs(stick.rotation.x)<.001) stick.rotation.x=0;
    if (Math.abs(stick.rotation.z)<.001) stick.rotation.z=0;
    if (pressFlash > 0) {
      pressFlash = Math.max(0,pressFlash-dt);
      dirty = true;
    }
    button.position.y = buttonY-(pressFlash > 0 ? .008 : 0);
  }
  function placeControl(element,position) {
    pointer.set(...position).project(camera);
    element.style.left = (50+pointer.x*50)+'%';
    element.style.top = (50-pointer.y*50)+'%';
  }
  const resize = () => {
    const width = canvas.clientWidth, height = canvas.clientHeight;
    if (!width || !height) return;
    camera.aspect = width/height;
    camera.zoom = Math.min(1,camera.aspect/(playAspect*.63));
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));
    renderer.setSize(width,height,false);
    camera.updateMatrixWorld();
    placeControl(stickControl,[-.228,.957,.475]);
    placeControl(trigger,[.224,.918,.488]);
    dirty = true;
  };
  new ResizeObserver(resize).observe(canvas);
  resize();
  resetRound();
  stickControl.hidden = trigger.hidden = score.hidden = false;
  game.classList.add('is-ready');
  let previous;
  let lastShadow = -Infinity;
  renderer.setAnimationLoop(ms => {
    if (game.hidden) {
      previous = undefined;
      return;
    }
    const dt = Math.min(.25,(ms-(previous ?? ms))/1000);
    previous = ms;
    if (physics.step(dt,prizes)) dirty = true;
    spinPlatter(dt);
    animateCycle(dt);
    if (!dirty) return;
    drawRig(dt);
    if (ms-lastShadow > 82) {
      renderer.shadowMap.needsUpdate = true;
      lastShadow = ms;
    }
    renderer.render(scene,camera);
    dirty = false;
  });
}



