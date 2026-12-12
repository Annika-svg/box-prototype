import * as T from 'three';
import { makeSceneControls } from './scene-controls.js';
import { makeBunnyModels } from './bunny.js';
import { discoveryCover, makeDiscoveryPrize } from './discovery-prize.js';

let bunnyModels;
const maxPixelRatio = 1.5;
const artwork = new T.TextureLoader();
const edge = new T.BoxGeometry(1,1,1);
const smooth = value => {
  const x = T.MathUtils.clamp(value,0,1);
  return x*x*(3-2*x);
};

function createModel(card,draw,renderer) {
  const color = {rabbit:'#1b1b1b','heat-pump':'#734623',berry:'#a9c688',mystery:'#152e43'}[card.id];
  const plain = new T.MeshStandardMaterial({color,roughness:.65});
  let front = plain;
  if (card.id === 'rabbit') {
    const map = artwork.load(import.meta.env.BASE_URL+'designs/type-1/frame-62.png',draw);
    map.colorSpace = T.SRGBColorSpace;
    front = new T.MeshStandardMaterial({map,roughness:.65});
  } else if (card.id !== 'mystery') {
    front = discoveryCover(card);
  }
  const cover = new T.Mesh(edge,[plain,plain,plain,plain,front,plain]);
  cover.position.y = .52;
  const tray = new T.Group();
  function piece(x,y,z,w,h,d) {
    const part = new T.Mesh(edge,plain);
    part.position.set(x,y,z);
    part.scale.set(w,h,d);
    tray.add(part);
    return part;
  }
  const base = piece(0,.06,0,1,.12,1);
  base.material = new T.MeshStandardMaterial({color:'#ded5cb',roughness:.7});
  const flaps = Array.from({length:4},(_,i) => {
    const socket = new T.Group();
    socket.rotation.y = i*Math.PI/2;
    const hinge = new T.Group();
    hinge.position.set(0,.12,.49);
    const panel = piece(0,.135,0,.98,.27,.045);
    hinge.add(panel);
    socket.add(hinge);
    tray.add(socket);
    return hinge;
  });
  const prize = card.id === 'rabbit'
    ? (bunnyModels ??= makeBunnyModels(renderer,{particlesOnly:true})).bunny(true)
    : card.id === 'mystery' ? new T.Group() : makeDiscoveryPrize(card.id);
  if (card.id !== 'mystery') {
    const bounds = new T.Box3().setFromObject(prize);
    const normalization = 1.18 / (bounds.max.y-bounds.min.y);
    prize.scale.setScalar(normalization);
    prize.position.y = -bounds.min.y * normalization;
  }
  const figure = new T.Group();
  figure.add(prize);
  const root = new T.Group();
  const selection = new T.LineSegments(new T.EdgesGeometry(edge),new T.LineBasicMaterial({color:'#3c92bd'}));
  selection.scale.setScalar(1.015);
  selection.position.y = .52;
  root.add(cover,tray,figure,selection);
  return {root,cover,tray,flaps,figure,selection};
}

const OPEN_DURATION = 1150;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

export function mountStage(canvas,activate) {
  const renderer = new T.WebGLRenderer({canvas,antialias:true});
  renderer.setClearColor('#eee8e4');
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(-5,5,4,-4,.1,120);
  const key = new T.DirectionalLight('#fff1df',2.4);
  key.position.set(-3,9,4);
  const floor = new T.Mesh(new T.PlaneGeometry(150,150),new T.MeshStandardMaterial({color:'#e4dad4',roughness:1}));
  floor.rotation.x = -Math.PI/2;
  floor.position.y = -.035;

  scene.add(key,key.target,floor,new T.HemisphereLight('#f0f7ff','#b3acaa',1.35));
  const controls = makeSceneControls(canvas);
  const models = new Map();
  const shadowImage = document.createElement('canvas');
  shadowImage.width = shadowImage.height = 64;
  const ctx = shadowImage.getContext('2d');
  const gradient = ctx.createRadialGradient(32,32,8,32,32,32);
  gradient.addColorStop(0,'#2e252c68');
  gradient.addColorStop(1,'#2e252c00');
  ctx.fillStyle = gradient;
  ctx.fillRect(0,0,64,64);
  const shadowTexture = new T.CanvasTexture(shadowImage);
  shadowTexture.colorSpace = T.SRGBColorSpace;
  const shadowGeometry = new T.PlaneGeometry(1,1);
  const shadowMaterial = new T.MeshBasicMaterial({map:shadowTexture,transparent:true,depthWrite:false});
  const ray = new T.Raycaster();
  let layout = {};
  let live = [];
  let elapsed = 0;
  let previousFrame;
  let pixelRatio;
  let bufferWidth, bufferHeight;
  let frame;
  let press;
  let focused;
  let width, height, span;
  function invalidate() {
    if (frame === undefined) frame = requestAnimationFrame(draw);
  }
  function resize() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    if (!width || !height) return;
    const aspect = width/height;
    span = Math.max(8.9, 6.8*aspect);
    const vertical = span/aspect;
    camera.left = -span/2;
    camera.right = span/2;
    camera.top = vertical/2;
    camera.bottom = -vertical/2;
    camera.position.set(5.1,13.14,39);
    camera.lookAt(0,1.08,0);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    const ratio = Math.min(window.devicePixelRatio,maxPixelRatio);
    if (ratio!==pixelRatio) {
      pixelRatio = ratio;
      renderer.setPixelRatio(ratio);
    }
    if (width!==bufferWidth || height!==bufferHeight) {
      bufferWidth = width;
      bufferHeight = height;
      renderer.setSize(width,height,false);
    }
  }
  function point(vector) {
    const p = vector.project(camera);
    return {x:(p.x+1)*width/2,y:(1-p.y)*height/2};
  }
  function refreshControls() {
    const small = width<550;
    const items = [
      {text:'‹',action:'home',x:32,y:34,minWidth:44,fontSize:23},
      {text:layout.title,x:width/2,y:35,fontSize:small?18:24,maxWidth:width-94},
    ];
    if (layout.note) items.push({text:layout.note,x:width/2,y:height*.15,fontSize:small?14:16});
    for (const {box,root} of live) {
      const p = point(new T.Vector3(root.position.x,0,1.31));
      if (box.caption) items.push({text:box.caption,x:p.x,y:p.y+14,fontSize:small?13:16,
        maxWidth:width/(layout.boxes.length)-12,color:box.color});
      if (box.value) items.push({text:box.value,x:p.x,y:p.y+38,fontSize:small?13:18,
        maxWidth:width/(layout.boxes.length)-12});
    }
    if (layout.result) items.push({text:layout.result,x:width/2,y:height*.805,fontSize:small?16:21});
    if (layout.detail) {
      items.push({text:layout.detail.title,x:width/2,y:height-143,fontSize:small?16:19});
      for (const [i,text] of layout.detail.lines.entries()) {
        items.push({text,x:width/2,y:height-117+i*18,fontSize:small?13:15,weight:400});
      }
    }
    const actions = layout.actions ?? [];
    const step = Math.min(163,width/(actions.length+1));
    const buttonWidths = actions.map(action=>action.action==='reset'?44:Math.min(160,step+8));
    let offset = (width-buttonWidths.reduce((total,w)=>total+w+9,-9))/2;
    actions.forEach((action,index)=>{
      const w = buttonWidths[index];
      items.push({...action,x:offset+w/2,y:height-42,maxWidth:w,
        minWidth:w,fontSize:action.action==='reset'?19:small?14:15});
      offset += w+9;
    });
    controls.place(items.map(item=>({...item,focused:item.action===focused})));
  }
  let panelDirty = true;
  function draw(now) {
    frame = undefined;
    if (canvas.closest('[hidden]') || !width || !height) return;
    const dt = Math.min(60,now-(previousFrame ?? now));
    previousFrame = now;
    elapsed += dt;
    const time = elapsed;
    const animated = !!layout.animate && !reduced.matches;
    const spread = Math.min(2.22,span*.247);
    let movingLayout = false;
    const blend = reduced.matches ? 1 : smooth(time/345);
    for (const {root,cover,tray,figure,flaps,selection,shadow,box,from} of live) {
      const x = (box.slot ?? 0)*spread;
      root.position.set(T.MathUtils.lerp(from.x ?? x,x,blend),0,0);
      const size = box.edge ?? 1.65;
      root.scale.setScalar(T.MathUtils.lerp(from.size,size,blend));
      root.rotation.y = T.MathUtils.lerp(from.angle ?? 0,box.selected ? .15 : 0,blend);
      movingLayout ||= (blend<1 || root.scale.x!==size);
      if (shadow) {
        shadow.position.set(root.position.x,-.027,0);
        shadow.scale.set(root.scale.x*(box.open?2.16:1.55),root.scale.x*1.65,1);
      }
      const moving = animated && box.open;
      const open = moving ? smooth(time/570) : 1;
      const rise = moving ? smooth((time-230)/420) : 1;
      const growth = moving ? smooth((time-520)/580) : 1;
      cover.visible = !box.open || open<.98;
      selection.visible = !box.open && (box.selected || (!!focused && focused===box.action));
      cover.position.set(0,.52+(box.open?open*1.85:0),0);
      cover.rotation.z = box.open ? -.43*open : 0;
      cover.scale.setScalar(box.open ? 1-.55*smooth((open-.79)/.21) : 1);
      tray.visible = figure.visible = !!box.open;
      flaps.forEach(hinge=>{hinge.rotation.x = open*Math.PI/2;});
      const finalScale = box.scale ?? .77;
      figure.scale.setScalar(Math.max(.001,rise*(.58+(finalScale-.58)*growth)));
      figure.position.set(0,.12,0);
    }
    scene.updateMatrixWorld(true);
    if (panelDirty || movingLayout) {
      refreshControls();
      panelDirty = false;
    }
    renderer.render(scene,camera);
    controls.render(renderer);
    if (movingLayout || (animated && time<OPEN_DURATION)) invalidate();
    else previousFrame = undefined;
  }
  function hit(event) {
    const action = controls.hit(event);
    if (action) return action;
    const rect = canvas.getBoundingClientRect();
    ray.setFromCamera({x:(event.clientX-rect.left)/rect.width*2-1,y:1-(event.clientY-rect.top)/rect.height*2},camera);
    const targets = live.filter(item=>item.box.action).map(item=>item.cover);
    const object = ray.intersectObjects(targets)[0]?.object;
    return live.find(item=>item.cover===object)?.box.action;
  }
  canvas.addEventListener('pointerdown',event=>{
    if (event.button !== 0 || press) return;
    const action = hit(event);
    if (!action) return;
    canvas.setPointerCapture(event.pointerId);
    press = {id:event.pointerId,x:event.clientX,y:event.clientY,action};
  });
  canvas.addEventListener('pointermove',event=>{
    canvas.style.cursor = hit(event) ? 'pointer' : 'default';
  });
  canvas.addEventListener('pointerup',event=>{
    if (press?.id!==event.pointerId) return;
    const start = press;
    press = null;
    if (Math.hypot(event.clientX-start.x,event.clientY-start.y)<12 && hit(event)===start.action) activate(start.action);
  });
  for (const event of ['pointercancel','lostpointercapture']) canvas.addEventListener(event,e=>{if(press?.id===e.pointerId) press=null;});
  new ResizeObserver(()=>{resize();panelDirty=true;invalidate();}).observe(canvas);
  return {
    show(next) {
      layout = next;
      focused = null;
      const previous = new Map(live.map(model=>[model.id,model]));
      for (const {root,shadow} of live) {
        root.removeFromParent();
        shadow?.removeFromParent();
      }
      live = next.boxes.map(box=>{
        const id = box.card.id==='mystery' ? 'mystery/'+box.slot : box.card.id;
        let model = models.get(id);
        if (!model) {
          model = createModel(box.card,invalidate,renderer);
          if (model.cover) {
            model.shadow = new T.Mesh(shadowGeometry,shadowMaterial);
            model.shadow.rotation.x = -Math.PI/2;
          }
          models.set(id,model);
        }
        const retained = previous.has(id);
        const size = box.edge ?? 1.65;
        const x = (box.slot ?? 0)*Math.min(2.22,(span ?? 8.9)*.247);
        const from = retained ? {x:model.root.position.x,size:model.root.scale.x,angle:model.root.rotation.y} :
          {x:x+(box.slot ?? 0)*.20,size:size*.86,angle:0};
        model.root.scale.setScalar(from.size);
        scene.add(model.root);
        if (model.shadow) scene.add(model.shadow);
        return {...model,id,box,from};
      });
      elapsed = 0;
      previousFrame = undefined;
      panelDirty = true;
      resize();
      invalidate();
    },
    focus(action) {
      focused = action;
      panelDirty = true;
      invalidate();
    }
  };
}
