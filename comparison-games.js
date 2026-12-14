import { mountScale } from './scale/index.js';
import './comparison-games.css';
import { finishGame } from './game-result.js';
import * as T from 'three';
import { makeSceneControls } from './scene-controls.js';
import { reducedMotion,revealScreen } from './screen-motion.js';
import { cards,loadBoxAssets,makeBoxScene } from './higher-scene.js';

const section=document.querySelector('#comparison-game');
const canvas=section.querySelector('canvas');
const heading=section.querySelector('h1');
const board=section.querySelector('#comparison-round');
const status=section.querySelector('[role="status"]');
const fallback=section.querySelector('.comparison-error');
const route='#higher-lower';
const clamp=T.MathUtils.clamp;
const lerp=T.MathUtils.lerp;
const ease=p=>T.MathUtils.smoothstep(p,0,1);
const lane=2.25;
const savings=box=>box.card.value+' kg CO₂e';
const labels={reset:'Restart',unwrap:'Open box',higher:'Higher',lower:'Lower'};
const scaleCanvas=section.querySelector('.scale-stage');
const outcome=section.querySelector('.scale-outcome');
const nextButton=outcome.querySelector('button');

function makeGame(assets) {
  const world=makeBoxScene(canvas);
  const {renderer,scene,camera,gifts}=world;
  const {markers,fps}=assets.timing;
  const {motion}=assets;
  const controls=makeSceneControls(canvas);
  const ray=new T.Raycaster();
  const pickBounds=new T.Box3();
  const floorPosition=new T.Vector3();
  const target=new T.Vector3();
  const lift=(p,height)=>4*p*(1-p)*height;
  const durations={
    select:markers['Isolate selected gift']-markers['Pick Bunny'],
    unwrap:Math.round(fps*3.4),
    known:markers['Move into the matchup']-markers['Starter revealed'],
    enter:markers['Higher or Lower']-markers['Move into the matchup']+7,
    open:Math.round(fps*1.65)
  };
  const continuations={select:'wrapped',unwrap:'known',known:'enter',enter:'open',open:'guess'};
  let phase='pick';
  let rounds=0,score=0;
  let left,right,correct,scale;
  const scaleActive=()=>phase==='weigh'||phase==='result';
  let width,height;
  let started;
  let frame;
  let press;
  let focused;
  let projected=[];
  let uiDirty=true;

  function schedule() {
    if(frame===undefined) frame=requestAnimationFrame(draw);
  }
  function resize() {
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h) return;
    if(w!==width||h!==height) {
      width=w;
      height=h;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio,1.5));
      renderer.setSize(w,h,false);
      uiDirty=true;
    }
    schedule();
  }
  function paintActions(into) {
    const small=width<530;
    const atBottom=height-42;
    const description={
      pick:'Pick a starter gift'
    };
    into.push({text:'Higher or Lower',x:width/2,y:35,fontSize:small?21:32,maxWidth:width-94,color:'#fff5e8',weight:750});
    if(description[phase]) into.push({text:description[phase],x:width/2,y:small?82:91,
      fontSize:small?15:19,color:'#fff5e8'});
    if(phase==='wrapped') into.push({text:'Open box',action:'unwrap',primary:true,x:width/2,y:atBottom,minWidth:134});
    if(phase==='guess') {
      into.push({text:'Higher ↑',action:'higher',primary:true,x:width/2-64,y:atBottom,minWidth:112});
      into.push({text:'Lower ↓',action:'lower',primary:true,x:width/2+64,y:atBottom,minWidth:112});
    }
    if(phase!=='pick') into.push({text:'↻',action:'reset',x:width-32,y:34,minWidth:44,fontSize:20});
  }

  function screenPoint(position) {
    floorPosition.copy(position).project(camera);
    return {x:(floorPosition.x+1)*width/2,y:(1-floorPosition.y)*height/2};
  }

  function paintUI() {
    const items=[];
    paintActions(items);
    const small=width<530;
    for(const entry of projected) {
      const {x,y}=screenPoint(entry.position);
      const at=entry.below?clamp(y+entry.below,0,height-86+entry.line*18):clamp(y,80,height-132);
      items.push({text:entry.text,x,y:at,fontSize:small?16:21,weight:730,color:'#f5f7ff',
        maxWidth:width*.46});
    }
    controls.place(items.map(item=>({...item,focused:item.action===focused})));
  }

  function tasks() {
    const result=phase==='pick'?[]:[['reset',labels.reset]];
    if(phase==='pick') gifts.forEach((_,i)=>result.push(['gift'+i,cards[i].measure]));
    const actions={wrapped:['unwrap'],guess:['higher','lower']};
    for(const action of actions[phase]??[]) result.push([action,labels[action]]);
    return result;
  }

  function enter(next,focus) {
    phase=next;
    outcome.hidden=phase!=='result';
    scaleCanvas.classList.toggle('active',scaleActive());
    canvas.inert=scaleActive();
    started=undefined;
    uiDirty=true;
    const buttons=(scaleActive()?[]:tasks()).map(([action,name])=>{
      const element=document.createElement('button');
      element.type='button';
      element.textContent=name;
      element.dataset.action=action;
      return element;
    });
    board.replaceChildren(...buttons);
    if(focus) board.querySelector('[data-action="'+focus+'"]')?.focus({preventScroll:true});
    const messages={
      pick:'Pick a starter gift.',
      wrapped:'Starter selected. Press Open box.',
      known:left?savings(left)+' · '+left.card.name:'',
      guess:left&&right?savings(left)+' · '+left.card.name+'. Does '+right.card.name+' save more CO₂? '+left.card.measure+' · '+right.card.measure:'' ,
      open:'Comparing the boxes.',
      weigh:'Comparing CO₂ savings.',
      result:left&&right?(correct?'Correct! ':'Not quite. ')+left.card.name+' '+savings(left)+'. '+right.card.name+' '+savings(right)+'.':''
    };
    if(messages[next]) status.textContent=messages[next];
    schedule();
  }

  function setBox(box,x,{z=0,y=0,lid=0,scale=1,inside=false}={}) {
    box.root.visible=true;
    box.root.position.set(x,y,z);
    box.root.scale.setScalar(scale);
    box.root.rotation.y=x<=0 ? .12 : -.12;
    if(phase!=='guess') box.pivot.rotation.set(0,0,0,'YXZ');
    box.open(lid/1.32,inside);
    box.shadow.visible=y>-.55;
    box.shadow.position.set(x+.15,-.045,z+.08);
    box.shadow.material.opacity=.62*Math.max(0,1-y/3);
  }
  function boxLabel(box,text=savings(box)) {
    projected.push({text,position:box.root.position.clone().add(target.set(0,2.88,0))});
  }
  function comparisonLabel(box,value) {
    const position=box.root.position.clone().add(target.set(0,-.04,1.3));
    const title=box.card.measure;
    const lines=width<530&&box.card.id==='strawberry'?['Keine Erdbeeren','im Winter kaufen']:[title];
    lines.forEach((text,i)=>projected.push({text,position,below:18+i*18,line:i}));
    projected.push({text:value,position:box.root.position.clone().add(target.set(0,3.10,0))});

  }
  function indices(frame) {
    const index=clamp(frame-1,0,motion.camera.length-1);
    const i=Math.floor(index);
    return [i,Math.min(i+1,motion.camera.length-1),index-i];
  }
  function cameraAt(frame) {
    const [a,b,t]=indices(frame);
    world.configureCamera(width,height,motion.camera[a],motion.camera[b],t);
  }
  function pose(p,f) {
    projected=[];
    for(const box of gifts) {
      box.root.visible=false;
      box.shadow.visible=false;
    }

    let cameraFrame=1;

    if(phase==='pick'||phase==='select') {
      gifts.forEach((box,i)=>{
        const x=(i-1)*2.78;
        const chosen=left===box;
        const slide=phase==='select'?ease(p):0;
        setBox(box,chosen?lerp(x,0,slide):x+(i<gifts.indexOf(left)?-1:1)*slide*7.9,{y:chosen?lift(slide,.19):0});
      });
      cameraFrame=phase==='pick'?1:markers['Pick Bunny']+f;

    } else if(phase==='wrapped'||phase==='unwrap'||phase==='known') {
      cameraFrame=phase==='wrapped'?48:Math.min(91,63+f);
      const progress=phase==='unwrap'?Math.sin(Math.PI*p):0;
      const reveal=T.MathUtils.smoothstep(progress,.34,.86);
      setBox(left,0,{scale:1-.44*reveal,lid:progress*1.32,inside:true});
      if(phase==='known') {cameraFrame=91;boxLabel(left);}

    } else {
      const slide=phase==='enter'?ease(p):1;
      const progress=phase==='guess'?1:phase==='open'?p:0;
      const scale=1-.42*T.MathUtils.smoothstep(progress,.34,.86);
      const options={scale,lid:progress*1.32,inside:true,y:height<450 ? .34*progress : 0};
      setBox(left,lerp(0,-lane,slide),options);
      setBox(right,lerp(8,lane,slide),options);
      cameraFrame=lerp(91,113,slide);
      comparisonLabel(left,savings(left));
      if(slide>.6) comparisonLabel(right,'? kg CO₂e');
    }
    cameraAt(cameraFrame);
  }

  function nextBox(box) {return gifts[(cards.indexOf(box.card)+1)%cards.length];}

  function complete() {
    const next=continuations[phase];
    if(phase==='known') right=nextBox(left);
    enter(next,{wrapped:'unwrap',guess:'higher'}[next]);
  }

  function weigh() {
    enter('weigh');
    scale.weigh(left.card,right.card,()=>{
      rounds++;
      if(correct) score++;
      enter('result');
      outcome.querySelector('strong').textContent=correct?'Correct!':'Not quite';
      nextButton.setAttribute('aria-description',status.textContent);
      nextButton.textContent=rounds===3?'Zum Ergebnis':'Next round';
      nextButton.focus({preventScroll:true});
    });
  }

  nextButton.addEventListener('click',()=>{
    if(phase!=='result') return;
    scale.clear();
    if(rounds===3) {
      const points=score;
      reset();
      finishGame(points);
    } else {
      left=right;
      right=nextBox(left);
      enter('enter');
    }
  });

  function draw(now) {
    frame=undefined;
    if(section.hidden||!width||!height) return;
    if(scaleActive()) return;
    started??=now;
    const duration=durations[phase];
    const f=duration ? (reducedMotion.matches?duration:Math.min(duration,(now-started)*fps/1000)) : 0;
    pose(duration?f/duration:1,f);
    if(uiDirty||duration) {
      paintUI();
      uiDirty=false;
    }
    renderer.render(scene,camera);
    controls.render(renderer);
    if(duration) {
      if(f>=duration) complete();
      else schedule();
    }
  }

  function activate(action) {
    if(section.hidden||scaleActive()) return;
    if(action==='reset') reset();
    else if(phase==='pick'&&/^gift[0-2]$/.test(action)) {
      left=gifts[Number(action.at(-1))];
      enter('select');
    } else if(phase==='wrapped'&&action==='unwrap') {
      enter('unwrap');
    } else if(phase==='guess'&&(action==='higher'||action==='lower')) {
      const values=[left.card.value,right.card.value];
      correct=(action==='higher')===(values[1]>values[0]);
      weigh();
    }
  }

  function reset() {
    rounds=score=0;
    left=right=null;
    enter('pick');
  }

  function hit(event) {
    const action=controls.hit(event);
    if(action) return action;
    if(phase!=='pick'&&phase!=='guess'&&phase!=='wrapped') return;
    const rect=canvas.getBoundingClientRect();
    ray.setFromCamera({x:(event.clientX-rect.left)/rect.width*2-1,y:1-(event.clientY-rect.top)/rect.height*2},camera);
    if(phase==='guess') {
      const box=[left,right].find(({pivot})=>ray.intersectObject(pivot,true).length>0);
      if(box) return box===left?'rotate-left':'rotate-right';
      return;
    }
    const index=gifts.findIndex(gift=>{
      if(phase==='wrapped'&&gift!==left) return false;
      const {root}=gift;
      const {x,y,z}=root.position;
      pickBounds.min.set(x-1.3,y,z-1.2);
      pickBounds.max.set(x+1.3,y+3.1,z+1.2);
      return ray.ray.intersectsBox(pickBounds);
    });
    if(index!==-1) return phase==='wrapped'?'unwrap':'gift'+index;
  }
  canvas.addEventListener('pointerdown',event=>{
    if(event.button!==0||press) return;
    const action=hit(event);
    if(!action) return;
    const box=action==='rotate-left'?left:action==='rotate-right'?right:null;
    press={id:event.pointerId,x:event.clientX,y:event.clientY,action,box,
      yaw:box?.pivot.rotation.y,pitch:box?.pivot.rotation.x};
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointerup',event=>{
    if(press?.id!==event.pointerId) return;
    const start=press;
    press=null;
    if(start.box) {canvas.style.cursor='grab';return;}
    if(Math.hypot(event.clientX-start.x,event.clientY-start.y)<12&&hit(event)===start.action) activate(start.action);
  });
  for(const name of ['pointercancel','lostpointercapture']) {
    canvas.addEventListener(name,event=>{if(press?.id===event.pointerId) {
      press=null;
    }});
  }
  canvas.addEventListener('pointermove',event=>{
    if(press?.id===event.pointerId&&press.box&&phase==='guess') {
      const rotation=press.box.pivot.rotation;
      rotation.y=press.yaw+(event.clientX-press.x)*.012;
      rotation.x=clamp(press.pitch+(event.clientY-press.y)*.009,-.72,.72);
      canvas.style.cursor='grabbing';
      schedule();
      return;
    }
    const action=hit(event);
    canvas.style.cursor=(action?.startsWith('rotate-'))?'grab':action?'pointer':'default';
  });
  board.addEventListener('click',event=>{if(event.target.dataset.action) activate(event.target.dataset.action);});
  board.addEventListener('focusin',event=>{focused=event.target.dataset.action;uiDirty=true;schedule();});
  board.addEventListener('focusout',()=>{focused=null;uiDirty=true;schedule();});
  new ResizeObserver(resize).observe(canvas);
  reset();
  return {
    async show(){
      scale??=await mountScale(scaleCanvas);
      started=undefined;
      resize();
      heading.focus({preventScroll:true});
    },
    hide(){
      scale?.dispose();
      scale=null;
      reset();
    }
  };
}

let pending,game;
export async function showComparison() {
  heading.textContent='Higher or Lower';
  try {
    pending??=loadBoxAssets();
    const assets=await pending;
    if(location.hash!==route) return;
    game??=makeGame(assets);
    fallback.hidden=true;
    await game.show();
    revealScreen(section);
  } catch(error) {
    pending=null;
    if(location.hash===route) fallback.hidden=false;
    console.error(error);
  }
}

export function hideComparison() { game?.hide(); }
