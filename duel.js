import * as T from 'three';
import { frostPumpFan } from './pump-material.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { makeArenaLighting,makeArenaScene,makeFight } from './duel-fight.js';
import { finishGame } from './game-result.js';
import { cards } from './co2-cards.js';
import { makeSceneControls } from './scene-controls.js';
import { reducedMotion,revealScreen } from './screen-motion.js';

const root = document.querySelector('#showdown');
const canvas = root.querySelector('canvas');
const access = root.querySelector('.showdown-access');
const status = root.querySelector('[role="status"]');
const fallback = root.querySelector('.showdown-error');
const directory = import.meta.env.BASE_URL+'duel/';
const matchups=[[0,1],[1,2],[2,0]];
const exportedNode = (root,name)=>root.getObjectByName(T.PropertyBinding.sanitizeNodeName(name));
const route = '#boxen-duell';
const ease = p=>p*p*(3-2*p);
const unit = p=>T.MathUtils.clamp(p,0,1);
const storyboardFrames = {hop:9,enter:8,slide:17,celebrate:27,out:11};
const celebration = [[0,0,1,0],[3,0,.93,0],[9,.34,1.035,-.07],[14,0,.93,.039],
  [17,.17,1.019,.05],[21,0,.96,-.025],[27,0,1,0]];
function celebrate(box,elapsed) {
  const index = celebration.findIndex(([frame])=>frame>=elapsed);
  if (index<=0) return;
  const [start,y0,s0,r0] = celebration[index-1];
  const [end,y1,s1,r1] = celebration[index];
  const blend=ease(unit((elapsed-start)/(end-start)));
  const squash=T.MathUtils.lerp(s0,s1,blend);
  box.position.y=T.MathUtils.lerp(y0,y1,blend);
  box.rotation.z=T.MathUtils.lerp(r0,r1,blend);
  box.scale.set(1+(1-squash)*.45,squash,1);
}
let game;

function createDuel(assets,timing,motion,fighters3d) {
  const renderer = new T.WebGLRenderer({canvas,antialias:true});
  renderer.toneMapping=T.NeutralToneMapping;
  renderer.toneMappingExposure=.92;
  const lighting=makeArenaLighting(renderer);
  const scene=makeArenaScene(lighting);
  const preview=makeArenaScene(lighting,false);
  const camera = new T.PerspectiveCamera(27,1,.1,80);
  const closeCamera = new T.PerspectiveCamera(26,1,.1,80);
  const shadows = document.createElement('canvas');
  shadows.width = shadows.height = 96;
  const ctx=shadows.getContext('2d');
  const radial=ctx.createRadialGradient(48,48,4,48,48,47);
  radial.addColorStop(0,'#1c19206b');
  radial.addColorStop(1,'#1c192000');
  ctx.fillStyle=radial;
  ctx.fillRect(0,0,96,96);
  const shadowMap = new T.CanvasTexture(shadows);
  const shadowShape = new T.PlaneGeometry(3.9,3.55);
  const pool = assets.map((box,index)=>{
    const name=cards[index].name;
    box.traverse(object=>{if (object.isMesh) object.material.fog=false;});
    const display = box.clone(true);
    const local = new T.Group();
    const pivot = new T.Group();
    const initialYaw = index===0 ? .34 : -.34;
    display.position.set(0,-1.22,0);
    display.rotation.set(0,0,0);
    pivot.position.y=1.22;
    pivot.rotation.set(0,initialYaw,0,'YXZ');
    pivot.add(display);
    const peek=fighters3d[index].clone(true);
    peek.position.set(0,0,0);
    peek.quaternion.identity();
    peek.scale.setScalar(.71);
    peek.visible=false;
    pivot.add(peek);
    local.add(pivot);
    preview.add(local);
    scene.add(box);
    const shadow = new T.Mesh(shadowShape,new T.MeshBasicMaterial({map:shadowMap,transparent:true,depthWrite:false}));
    shadow.position.set(box.position.x,-.045,.16);
    shadow.rotation.x = -Math.PI/2;
    scene.add(shadow);
    const focus = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(2.36,2.45,2.16)),
      new T.LineBasicMaterial({color:'#f9c389'}));
    focus.position.y = 1.22;
    focus.visible=false;
    box.add(focus);
    return {box,local,pivot,initialYaw,focus,shadow,peek,
      hinge:exportedNode(box,name+' lid hinge'),
      previewHinge:exportedNode(local,name+' lid hinge')};
  });
  const commands = makeSceneControls(canvas);
  const overlay = new T.Scene();
  const screenCamera = new T.OrthographicCamera(-1,1,1,-1,.1,10);
  screenCamera.position.z = 2;
  const clapScene=new T.Scene();
  const clapTile=document.createElement('canvas');
  clapTile.width=clapTile.height=180;
  const clapContext=clapTile.getContext('2d');
  clapContext.font='100px "Segoe UI Emoji", sans-serif';
  clapContext.textAlign='center';
  clapContext.textBaseline='middle';
  clapContext.fillText('👏',90,97);
  const clapMap=new T.CanvasTexture(clapTile);
  clapMap.colorSpace=T.SRGBColorSpace;
  const clapMaterial=new T.MeshBasicMaterial({map:clapMap,transparent:true,depthTest:false,depthWrite:false,toneMapped:false});
  const clapIcon=new T.Mesh(new T.PlaneGeometry(1,1),clapMaterial);
  clapScene.add(clapIcon);
  let clap;
  function showClap(ms) {
    if(!clap||phase!=='fight') return;
    clap.start??=ms;
    const age=(ms-clap.start)/740;
    if(age>=1) {clap=null;return;}
    const bounce=reducedMotion.matches?1:1+.16*Math.sin(age*Math.PI*7)*(1-age);
    const size=Math.min(118,width*.34)*bounce;
    clapIcon.position.set(clap.x,clap.y+(reducedMotion.matches?0:age*.23),0);
    clapIcon.scale.set(size*2/width,size*2/height,1);
    clapIcon.rotation.z=reducedMotion.matches?0:.19*Math.sin(age*Math.PI*6);
    clapMaterial.opacity=Math.min(1,(1-age)*3.1);
    renderer.autoClear=false;
    renderer.render(clapScene,screenCamera);
    renderer.autoClear=true;
  }
  const plane = new T.PlaneGeometry(2,2);
  const dim = new T.Mesh(plane,new T.MeshBasicMaterial({color:'#221e25',transparent:true,depthTest:false,depthWrite:false}));
  overlay.add(dim);
  const transition = new T.Scene();
  const transitionMaterial = new T.MeshBasicMaterial({transparent:true,opacity:1,depthTest:false,depthWrite:false});
  transition.add(new T.Mesh(plane,transitionMaterial));
  let transitionTarget;
  let transitionCaptured = false;
  let fight,boxes,fighters;
  let matchupIndex=0,score=0;
  const fights=new Map();
  function useMatchup(index) {
    pool.forEach(entry=>{
      entry.box.removeFromParent();
      entry.local.removeFromParent();
      entry.shadow.removeFromParent();
    });
    matchupIndex=index%matchups.length;
    const pair=matchups[matchupIndex];
    const roster=pair.map(id=>cards[id]);
    fighters=roster.map(card=>card.name);
    boxes=pair.map((id,slot)=>{
      const entry=pool[id];
      entry.box.position.set(slot===0?-1.6:1.6,0,0);
      entry.box.rotation.set(0,slot===0 ? .21 : -.21,0);
      entry.initialYaw=slot===0 ? .34 : -.34;
      entry.shadow.position.x=entry.box.position.x;
      scene.add(entry.box,entry.shadow);
      preview.add(entry.local);
      return entry;
    });
    if(!fights.has(matchupIndex)) {
      const characters=pair.map(id=>fighters3d[id].clone(true));
      fights.set(matchupIndex,makeFight(lighting,motion,timing,boxes.map(({box})=>box),characters,roster));
    }
    fight=fights.get(matchupIndex);
  }
  useMatchup(0);

  const ray = new T.Raycaster();
  let phase = 'match';
  let selected = 0;
  let previous = 0;
  let peekProgress=0,peekOpen=false,peekMotion;
  let focus;
  let frame;
  let started;
  let width,height;
  let press;
  let cue;
  let fightFrame=timing.start;
  const shortSequence=[185,243,316,496];
  function currentFightFrame(time) {
    if(reducedMotion.matches) return shortSequence[Math.min(shortSequence.length-1,Math.floor(time/825))];
    return timing.start+time*timing.fps/1000;
  }
  const switchName = ()=> 'Preview '+fighters[1-selected];
  function schedule() {
    if (frame===undefined) frame = requestAnimationFrame(draw);
  }
  function resize() {
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if (!w||!h) return;
    if (w!==width||h!==height) {
      width=w;
      height=h;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio,1.5));
      renderer.setSize(w,h,false);
      camera.aspect = closeCamera.aspect = w/h;
      const distance = Math.max(12,13/(w/h));
      camera.position.set(0,2.7+distance*.09,distance);
      camera.lookAt(0,1.35,0);
      closeCamera.position.set(0,3.8,Math.max(9.8,7.5/(w/h)));
      closeCamera.lookAt(0,1.28,0);
      camera.updateProjectionMatrix();
      closeCamera.updateProjectionMatrix();
    }
    paintControls();
    schedule();
  }
  function paintControls() {
    if (!width||!height) return;
    const items = [{text:'‹',action:'back',x:32,y:34,minWidth:44,fontSize:23}];
    const small=width<530;
    if (phase==='match'||phase==='hop') {
      items.push({text:'Who wins?',x:width/2,y:height*.15,fontSize:small?35:53,weight:750,color:'#fff5e8'});
      items.push({text:'VS',x:width/2,y:height*.51,fontSize:small?18:30,weight:800,color:'#281e17'});
      camera.updateMatrixWorld();
      boxes.forEach(({box},slot)=>{
        const anchor=new T.Vector3(box.position.x,0,1.22).project(camera);
        const card=cards[matchups[matchupIndex][slot]];
        const lines=small&&card.id==='strawberry'?['Keine Erdbeeren','im Winter kaufen']:[card.measure];
        const x=(anchor.x+1)*width/2;
        const y=Math.min((1-anchor.y)*height/2+24,height-58);
        lines.forEach((text,i)=>items.push({text,x,y:y+i*17,
          fontSize:small?14:20,maxWidth:width*.46,color:'#362418',weight:700}));
      });
    } else if (['enter','preview','slide','celebrate'].includes(phase)) {
      if (phase==='preview'||phase==='slide') {
        items.push({text:cards[matchups[matchupIndex][selected]].measure,x:width/2,y:Math.max(34,height*.065),
          fontSize:small?18:26,maxWidth:width-88,color:'#fff5e8',weight:750});
        items.push({text:selected===0?'→':'←',arrow:selected===0?1:-1,action:'switch',plain:true,
          x:width*(selected===0 ? .87 : .13),y:height*.53,minWidth:52,height:54,color:'#fff'});
        items.push({text:'Choose',action:'choose',x:width/2,y:Math.min(height-35,height*.91),minWidth:124,fontSize:17,primary:true});
      }
    } else {
      items.push(...fight.graphic(cue,selected,width,height));
      if (phase==='ended') items.push({text:matchupIndex===matchups.length-1?'Zum Ergebnis':'Nächstes Duell',action:'again',primary:true,x:width/2,y:height-39,minWidth:116});
    }
    commands.place(items.map(item=>({...item,focused:item.action===focus})));
  }
  function syncAccess(target) {
    const actions=[['back',phase==='preview'||phase==='slide'?'Back to matchup':'Start']];
    if (phase==='match') fighters.forEach((name,index)=>actions.push(['box'+index,name]));
    if (phase==='preview'||phase==='slide') actions.push(['peek','Peek inside'],['switch',switchName()],['choose','Choose']);
    if (phase==='fight') actions.push(['cheer','Clap to cheer']);
    if (phase==='ended') actions.push(['again',matchupIndex===matchups.length-1?'Zum Ergebnis':'Nächstes Duell']);
    access.replaceChildren(...actions.map(([id,text])=>{
      const button = document.createElement('button');
      button.type='button';
      button.dataset.key=id;
      button.textContent=text;
      if(/^box[01]$/.test(id)) button.setAttribute('aria-description',cards[matchups[matchupIndex][Number(id.at(-1))]].measure);
      return button;
    }));
    if (target) access.querySelector('[data-key="'+target+'"]')?.focus({preventScroll:true});
  }
  function enter(next,target) {
    phase=next;
    peekOpen=false;
    peekProgress=0;
    peekMotion=null;
    clap=null;
    if(next==='preview') status.textContent=fighters[selected]+' preview. Hold Shift and use the arrow keys to rotate.';
    if(next==='out') transitionCaptured=false;
    started=undefined;
    focus=null;
    paintControls();
    syncAccess(target);
    schedule();
  }
  function hop(box,hinge,p,height,angle) {
    const lift = p<4/9 ? ease(unit(p*9/4)) : 1-ease(unit((p-4/9)*9/5));
    box.position.y=lift*height;
    box.rotation.z=-lift*.026;
    hinge.rotation.x=-lift*angle;
  }
  function drawSelection(p,fast) {
    for(const entry of boxes) entry.shadow.material.opacity=1-entry.box.position.y*.8;
    renderer.render(scene,camera);
    if (!['match','hop'].includes(phase)) {
      const blend=phase==='enter'?ease(p):1;
      dim.material.opacity=blend*.66;
      renderer.autoClear=false;
      renderer.clearDepth();
      renderer.render(overlay,screenCamera);
      renderer.clearDepth();
      const active=boxes[selected].local;
      active.visible=true;
      active.position.x=0;
      active.position.z=-2.2*(1-blend);
      active.scale.setScalar(.78+.22*blend);
      if (phase==='slide') {
        const direction=selected>previous?1:-1;
        const before=boxes[previous].local;
        const slide=ease(p);
        before.visible=p<1;
        before.position.set(-direction*slide*5.7,0,-slide*2.7);
        before.scale.setScalar(1-slide*.27);
        active.position.set(direction*(1-slide)*5.7,0,-(1-slide)*2.7);
        active.scale.setScalar(.73+slide*.27);
      }
      if (phase==='celebrate'&&!fast) celebrate(active,p*storyboardFrames.celebrate);
      renderer.render(preview,closeCamera);
      renderer.autoClear=true;
    }
  }
  function draw(ms) {
    frame=undefined;
    if (root.hidden) return;
    started ??= ms;
    const t=ms-started;
    const fast=reducedMotion.matches;
    const anim=['hop','enter','slide','celebrate','out'].includes(phase);
    const duration=(storyboardFrames[phase]??1)*1000/timing.fps;
    const p=fast ? 1 : unit(t/duration);
    for(const entry of boxes) {
      hop(entry.box,entry.hinge,1,.23,.14);
      hop(entry.local,entry.previewHinge,1,.19,.12);
      entry.local.visible=false;
      entry.focus.visible=phase==='match'&&focus==='box'+boxes.indexOf(entry);
    }
    if (phase==='hop') hop(boxes[selected].box,boxes[selected].hinge,p,.115,.072);
    for(const entry of boxes) entry.peek.visible=false;
    if(phase==='preview') {
      if(peekMotion) {
        peekMotion.start??=ms;
        const t=fast?1:unit((ms-peekMotion.start)/310);
        peekProgress=T.MathUtils.lerp(peekMotion.from,peekOpen?1:0,ease(t));
        if(t===1) peekMotion=null;
        else schedule();
      }
      const {peek,previewHinge}=boxes[selected];
      peek.visible=peekProgress>.025;
      peek.position.y=-.53+1.12*peekProgress;
      peek.rotation.z=0;
      previewHinge.rotation.x=-1.24*peekProgress;
    }
    if (phase==='out') {
      if(!fast && p<1 && (!transitionCaptured || transitionTarget.width!==canvas.width || transitionTarget.height!==canvas.height)) {
        transitionTarget ??= new T.WebGLRenderTarget(canvas.width,canvas.height);
        transitionTarget.setSize(canvas.width,canvas.height);
        transitionMaterial.map=transitionTarget.texture;
        transitionMaterial.needsUpdate=true;
        renderer.setRenderTarget(transitionTarget);
        drawSelection(1,false);
        renderer.setRenderTarget(null);
        transitionCaptured=true;
      }
      fight.render(renderer,timing.start,width/height,selected);
      if(!fast && p<1) {
        transitionMaterial.opacity=1-ease(p);
        renderer.autoClear=false;
        renderer.render(transition,screenCamera);
        renderer.autoClear=true;
      }
    } else if (['match','hop','enter','preview','slide','celebrate'].includes(phase)) {
      drawSelection(p,fast);
    } else {
      if(phase==='fight') fightFrame=Math.min(timing.end,currentFightFrame(t));
      const next=fight.cue(fightFrame);
      if(next!==cue) {
        cue=next;
        paintControls();
        if(cue) status.textContent=fight.announce(cue,selected);
      }
      fight.render(renderer,fightFrame,width/height,selected);
    }
    showClap(ms);
    commands.render(renderer);
    if(phase==='fight') {
      const over=fast ? t>=shortSequence.length*825 : fightFrame>=timing.end;
      if(over) {
        const [left,right]=matchups[matchupIndex].map(i=>cards[i].value);
        if(selected===(left>right?0:1)) score++;
        enter('ended','again');
      }
      else schedule();
    } else if(anim&&p<1) schedule();
    if (anim&&p===1) {
      if(phase==='hop') enter('enter');
      else if(phase==='enter'||phase==='slide') enter('preview','choose');
      else if(phase==='celebrate') enter('out');
      else if(phase==='out') {
        cue=null;
        fightFrame=timing.start;
        enter('fight');
      }
    }
  }
  function reset() {
    cue=null;
    for (const entry of boxes) entry.pivot.rotation.set(0,entry.initialYaw,0,'YXZ');
    status.textContent='';
    enter('match');
  }
  function activate(action,event) {
    if (root.hidden) return;
    if (action==='back') {
      if (phase==='preview'||phase==='slide') reset();
      else location.hash='';
    } else if (phase==='match' && /^box[01]$/.test(action)) {
      selected=Number(action.at(-1));
      enter('hop');
    } else if (phase==='preview'&&action==='switch') {
      previous=selected;
      selected=1-selected;
      enter('slide');
    } else if (phase==='preview'&&action==='peek') {
      peekOpen=!peekOpen;
      peekMotion={from:peekProgress};
      schedule();
    } else if (phase==='preview'&&action==='choose') {
      enter('celebrate');
    } else if(phase==='fight'&&action==='cheer') {
      const rect=canvas.getBoundingClientRect();
      clap={x:event?T.MathUtils.clamp((event.clientX-rect.left)/rect.width*2-1,-.77,.77):0,
        y:event?T.MathUtils.clamp(1-(event.clientY-rect.top)/rect.height*2,-.77,.59):-.62};
      schedule();
    } else if (phase==='ended'&&action==='again') {
      if(matchupIndex===matchups.length-1) {finishGame('duel',score);return;}
      useMatchup(matchupIndex+1);
      reset();
    }
  }
  function hit(event) {
    const action=commands.hit(event);
    if (action) return action;
    if (phase==='fight') return 'cheer';
    if (phase!=='match' && phase!=='preview') return;
    const rect=canvas.getBoundingClientRect();
    ray.setFromCamera({x:(event.clientX-rect.left)/rect.width*2-1,y:1-(event.clientY-rect.top)/rect.height*2},phase==='preview'?closeCamera:camera);
    if (phase==='preview') {
      return ray.intersectObject(boxes[selected].local,true).some(hit=>hit.object.isMesh)?'rotate':undefined;
    }
    const hits=ray.intersectObjects(boxes.map(entry=>entry.box),true);
    let object=hits.find(entry=>entry.object.isMesh)?.object;
    while(object) {
      const i=boxes.findIndex(entry=>entry.box===object);
      if (i!==-1) return 'box'+i;
      object=object.parent;
    }
  }
  canvas.addEventListener('pointerdown',event=>{
    if(event.button!==0||press) return;
    const {pivot}=boxes[selected];
    press={id:event.pointerId,x:event.clientX,y:event.clientY,action:hit(event),yaw:pivot.rotation.y,pitch:pivot.rotation.x};
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointerup',event=>{
    if(press?.id!==event.pointerId) return;
    const {x,y,action}=press;
    press=null;
    const dx=event.clientX-x,dy=event.clientY-y;
    if(action==='rotate') {
      if(Math.hypot(dx,dy)<8&&hit(event)==='rotate') activate('peek');
      canvas.style.cursor='grab';
      return;
    }
    if (!action&&phase==='preview'&&Math.abs(dx)>42&&Math.abs(dx)>Math.abs(dy)*1.3) activate('switch');
    else if(action&&Math.hypot(dx,dy)<12&&hit(event)===action) activate(action,event);
  });
  canvas.addEventListener('pointermove',event=>{
    if(press?.id===event.pointerId&&press.action==='rotate'&&phase==='preview') {
      const {pivot}=boxes[selected];
      pivot.rotation.y=press.yaw+(event.clientX-press.x)*.012;
      pivot.rotation.x=T.MathUtils.clamp(press.pitch+(event.clientY-press.y)*.009,-1.05,1.05);
      canvas.style.cursor='grabbing';
      schedule();
      return;
    }
    const action=hit(event);
    canvas.style.cursor=action==='rotate'?'grab':action?'pointer':'default';
  });
  for (const event of ['pointercancel','lostpointercapture']) canvas.addEventListener(event,e=>{if(press?.id===e.pointerId) press=null;});
  access.addEventListener('click',event=>{const action=event.target.dataset.key;if(action) activate(action);});
  access.addEventListener('focusin',event=>{focus=event.target.dataset.key;paintControls();schedule();});
  access.addEventListener('focusout',()=>{focus=null;paintControls();schedule();});
  root.addEventListener('keydown',event=>{
    if (event.key==='Escape') activate('back');
    if (phase!=='preview' || !event.key.startsWith('Arrow')) return;
    if (event.shiftKey) {
      event.preventDefault();
      const {pivot}=boxes[selected];
      if(event.key==='ArrowLeft') pivot.rotation.y-=.16;
      if(event.key==='ArrowRight') pivot.rotation.y+=.16;
      if(event.key==='ArrowUp') pivot.rotation.x=Math.max(-1.05,pivot.rotation.x-.12);
      if(event.key==='ArrowDown') pivot.rotation.x=Math.min(1.05,pivot.rotation.x+.12);
      schedule();
    } else if (['ArrowLeft','ArrowRight'].includes(event.key)) {
      event.preventDefault();
      activate('switch');
    }
  });
  new ResizeObserver(resize).observe(canvas);
  return {show(){score=0;useMatchup(0);reset();resize();root.focus({preventScroll:true});}};
}

let pending;
async function loadFighter(loader,card) {
  const name=card.name;
  if(card.id!=='heat-pump') {
    const [box,figure]=await Promise.all([loader.loadAsync(directory+card.id+'.glb'),loader.loadAsync(directory+'fighter-'+card.id+'.glb')]);
    return [exportedNode(box.scene,name+' box'),exportedNode(figure.scene,card.figure)];
  }
  const shared=import.meta.env.BASE_URL+'higher/heat-pump-';
  const [body,lid,model]=await Promise.all(['box','lid','figure'].map(part=>loader.loadAsync(shared+part+'.glb')));
  const box=exportedNode(body.scene,name+' box');
  box.add(exportedNode(lid.scene,name+' lid hinge'));
  const mesh=exportedNode(model.scene,card.figure);
  frostPumpFan(mesh);
  mesh.position.set(0,0,0);
  const bounds=new T.Box3().setFromObject(mesh);
  mesh.position.y=-bounds.min.y;
  const figure=new T.Group();
  figure.add(mesh);
  return [box,figure];
}
async function readDuelData(file) {
  const response=await fetch(directory+file);
  if(!response.ok) throw new Error('Duel data could not load: '+file);
  return response.json();
}
export async function showDuel() {
  try {
    if(!pending) {
      const loader=new GLTFLoader();
      pending=Promise.all([
        Promise.all(cards.map(card=>loadFighter(loader,card))),
        readDuelData('timing.json'),
        readDuelData('motion.json')
      ]);
    }
    const [assets,timing,motion]=await pending;
    if(location.hash!==route) return;
    game ??= createDuel(assets.map(pair=>pair[0]),timing,motion,assets.map(pair=>pair[1]));
    fallback.hidden=true;
    game.show();
    revealScreen(root);
  } catch(error) {
    pending=null;
    if (location.hash===route) fallback.hidden=false;
    console.error(error);
  }
}
