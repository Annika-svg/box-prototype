import './comparison-games.css';
import { finishGame } from './game-result.js';
import * as T from 'three';
import { makeSceneControls } from './scene-controls.js';
import { reducedMotion,revealScreen } from './screen-motion.js';
import { cards,loadScaleAssets,makeScaleScene } from './higher-scene.js';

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
const handSize=.74;
const launchBeat=25;
const gravity=19;
const returnLane=4.10;
const hiddenY=-6.7;
const savings=box=>box.card.value+' kg CO₂e';
const labels={home:'Start',reset:'Restart',unwrap:'Unwrap',higher:'Higher',lower:'Lower',next:'Next round'};
const settle=[[0,0],[2,.10],[5,.48],[8,.57],[12,.39],[17,.54],[24,.46],[35,.50],[45,.49]];

function sample(keys,frame) {
  const end=keys.findIndex(([when])=>when>=frame);
  if(end<0) return keys.at(-1)[1];
  if(end===0) return keys[0][1];
  const [a,start]=keys[end-1], [b,finish]=keys[end];
  return lerp(start,finish,ease((frame-a)/(b-a)));
}

function makeGame(assets) {
  const world=makeScaleScene(canvas,assets);
  const {renderer,scene,camera,gifts,standby,figures,contacts}=world;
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
    unwrap:105-markers['Pull the ribbon'],
    known:markers['Move into the matchup']-markers['Starter revealed'],
    enter:markers['Higher or Lower']-markers['Move into the matchup']+7,
    open:markers['Simultaneous throw']-markers['Lower selected'],
    toss:markers['Both land together']-markers['Simultaneous throw'],
    weigh:launchBeat+markers['Reveal 10 kg']-markers['Strawberry launches'],
    return:markers['New mystery box slides in']-markers['Strawberry box returns'],
    advance:markers['Next Higher or Lower round']-markers['New mystery box slides in']
  };
  const continuations={select:'wrapped',unwrap:'known',known:'enter',enter:'guess',open:'toss',
    toss:'place',weigh:'result',return:'advance',advance:'guess'};
  const allBoxes=[...gifts,...standby];
  let phase='pick';
  let rounds=0,score=0;
  let left,right,arriving;
  let correct,heavy,relativeSize,launchFrom,returnFrom,launchSpeed;
  let pieces=[], physicsAt;
  let beamAngle=0,beamSpeed=0,weighStart=0;
  let beamMoving=false;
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
    into.push({text:'‹',action:'home',x:32,y:34,minWidth:44,fontSize:23});
    if(!['open','toss','place','weigh','result','return'].includes(phase)) into.push({text:'Higher or Lower',x:width/2,y:35,fontSize:small?21:32,maxWidth:width-94,color:'#fff5e8',weight:750});
    if(description[phase]) into.push({text:description[phase],x:width/2,y:small?82:91,
      fontSize:small?15:19,color:'#fff5e8'});
    if(phase==='wrapped') into.push({text:'Unwrap',action:'unwrap',primary:true,x:width/2,y:atBottom,minWidth:134});
    if(phase==='guess') {
      const anchor=screenPoint(right.root.position.clone().add(target.set(0,3.10,0)));
      const lowerY=Math.max(104,anchor.y-38);
      into.push({text:'Higher ↑',action:'higher',primary:true,x:anchor.x,y:lowerY-47,minWidth:112});
      into.push({text:'Lower ↓',action:'lower',primary:true,x:anchor.x,y:lowerY,minWidth:112});
    }
    if(phase==='place') into.push({text:'Drag each figure onto its pan',x:width/2,y:35,fontSize:small?16:21,maxWidth:width-94,color:'#fff5e8'});
    if(phase==='result') {
      into.push({text:correct?'Correct!':'Not quite',x:width/2,y:31,fontSize:small?20:25,color:'#fff5e8'});
      into.push({text:rounds>=3?'Zum Ergebnis':'Next round',action:'next',primary:true,x:width/2,y:atBottom,minWidth:130});
    }
    if(phase==='guess'||phase==='result') into.push({text:'↻',action:'reset',x:width-32,y:atBottom,minWidth:44,fontSize:20});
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
      const at=entry.below?clamp(y+entry.below,0,height-48):clamp(y,small?112:129,height-132);
      items.push({text:entry.text,x,y:at,fontSize:small?16:21,weight:730,color:at>height*.51?'#40281b':'#fff4e8',
        maxWidth:width*.46});
    }
    controls.place(items.map(item=>({...item,focused:item.action===focused})));
  }

  function tasks() {
    const result=[['home',labels.home]];
    if(phase==='pick') gifts.forEach((_,i)=>result.push(['gift'+i,['Coral gift','Teal gift','Amber gift'][i]]));
    const actions={wrapped:['unwrap'],guess:['higher','lower','reset'],result:['next','reset']};
    for(const action of actions[phase]??[]) result.push([action,action==='next'&&rounds>=3?'Zum Ergebnis':labels[action]]);
    if(phase==='place') pieces.forEach((piece,i)=>{
      if(!piece.landed) result.push(['place'+i,'Place '+[left,right][i].card.name+' on the '+(i===0?'left':'right')+' pan']);
    });
    return result;
  }

  function enter(next,focus) {
    phase=next;
    started=undefined;
    uiDirty=true;
    const buttons=tasks().map(([action,name])=>{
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
      wrapped:'Starter selected. Press Unwrap.',
      known:left?savings(left)+' · '+left.card.name:'',
      guess:left&&right?savings(left)+' · '+left.card.name+'. Does '+right.card.name+' save more CO₂? '+left.card.measure+' · '+right.card.measure:'' ,
      open:'Comparing the boxes.',
      place:'Drag each figure onto its pan, or use the Place buttons with the keyboard.',
      result:left&&right?(correct?'Correct! ':'Not quite. ')+left.card.name+' '+savings(left)+'. '+right.card.name+' '+savings(right)+'.':''
    };
    if(messages[next]) status.textContent=messages[next];
    schedule();
  }

  function setBox(box,x,{z=0,y=0,lid=0,wrapped=false,scale=1}={}) {
    box.root.visible=true;
    box.root.position.set(x,y,z);
    box.root.scale.setScalar(scale);
    box.root.rotation.y=x<=0 ? .12 : -.12;
    if(phase!=='guess') box.pivot.rotation.set(0,0,0,'YXZ');
    box.lid.rotation.x=-lid;
    if(box.paper) box.paper.visible=box.ribbon.visible=wrapped;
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
    lines.forEach((text,i)=>projected.push({text,position,below:22+i*18}));
    projected.push({text:value,position:box.root.position.clone().add(target.set(0,3.10,0))});

  }
  function figureLabel(figure,text,offset=0) {
    projected.push({text,position:figure.position.clone().add(target.set(offset,2.08*figure.scale.x+.28,0))});
  }
  function setFigure(box,position,scale,roll=0) {
    const figure=figures[cards.indexOf(box.card)];
    figure.visible=true;
    figure.position.copy(position);
    figure.scale.setScalar(scale);
    figure.rotation.set(0,0,roll);
    return figure;
  }
  const pos=(x,y,z=0)=>new T.Vector3(x,y,z);
  const feet=()=>contacts.map(node=>node.getWorldPosition(new T.Vector3()));
  const tiltAt=f=>sample(settle,f)*(heavy===0?1:-1);
  function indices(frame) {
    const index=clamp(frame-1,0,motion.camera.length-1);
    const i=Math.floor(index);
    return [i,Math.min(i+1,motion.camera.length-1),index-i];
  }
  function trackAt(key,frame) {
    const [a,b,t]=indices(frame);
    return motion[key][a].map((value,index)=>lerp(value,motion[key][b][index],t));
  }
  function cameraAt(frame,side=1) {
    const [a,b,t]=indices(frame);
    world.configureCamera(width,height,motion.camera[a],motion.camera[b],t,side);
  }
  function scaleLabels() {
    const a=figures[cards.indexOf(left.card)],b=figures[cards.indexOf(right.card)];
    if(phase==='result') {
      figureLabel(a,savings(left),-.11);
      figureLabel(b,savings(right),.11);
    } else {
      if(a.visible) figureLabel(a,savings(left),-.12);
      else boxLabel(left);
    }
  }

  function pose(p,f) {
    projected=[];
    for(const box of allBoxes) {
      box.root.visible=false;
      box.shadow.visible=false;
    }
    figures.forEach(figure=>{figure.visible=false;});
    let cameraFrame=1;
    let cameraSide=1;
    if(phase==='pick'||phase==='select') {
      gifts.forEach((box,i)=>{
        const x=(i-1)*2.78;
        const chosen=left===box;
        const slide=phase==='select'?ease(p):0;
        setBox(box,chosen?lerp(x,0,slide):x+(i<gifts.indexOf(left)?-1:1)*slide*7.9,{wrapped:true,y:chosen?lift(slide,.19):0});
      });
      cameraFrame=phase==='pick'?1:markers['Pick Bunny']+f;
      world.positionBalance(hiddenY,0);
    } else if(phase==='wrapped'||phase==='unwrap'||phase==='known') {
      const wrapped=phase!=='known';
      cameraFrame=phase==='wrapped'?48:Math.min(91,63+f);
      setBox(left,0,{wrapped});
      const time=phase==='unwrap'?f/fps:0;
      left.playRibbon(time);
      left.playPaper(time);
      if(phase==='known') {cameraFrame=91;boxLabel(left);}
      world.positionBalance(hiddenY,0);
    } else if(phase==='enter'||phase==='guess') {
      const slide=phase==='guess'?1:ease(p);
      setBox(left,lerp(0,-lane,slide));
      setBox(right,lerp(8,lane,slide));
      cameraFrame=phase==='guess'?113:lerp(91,113,slide);
      comparisonLabel(left,savings(left));
      if(slide>.6) comparisonLabel(right,'? kg CO₂e');
      world.positionBalance(hiddenY,0);
    } else if(phase==='open'||phase==='toss') {
      const toss=phase==='toss';
      const sourceFrame=toss?markers['Simultaneous throw']+f:markers['Lower selected']+f;
      cameraFrame=sourceFrame;
      const scaleLift=ease((sourceFrame-198)/23);
      world.positionBalance(lerp(hiddenY,0,scaleLift),0);
      [left,right].forEach((box,i)=>{
        const id=cards[i].id;
        const [boxX,boxY,boxZ]=trackAt(id+'Box',sourceFrame);
        const [before,after,blend]=indices(sourceFrame);
        const lidPose=-lerp(motion.lid[before],motion.lid[after],blend);
        setBox(box,boxX,{z:boxZ,y:boxY,lid:lidPose});
        if(sourceFrame<167) return;
        const [x,y,z,roll,yaw]=trackAt(id,sourceFrame);
        const sourceLanding=motion[id][markers['Both land together']-1];
        const point=pos(x,y,z);
        const landingBlend=toss?ease(p):0;
        point.addScaledVector(waitingSpot(i).sub(pos(...sourceLanding)),landingBlend);
        const model=setFigure(box,point,handSize,roll);
        model.rotation.y=yaw;
      });
      scaleLabels();
    } else if(phase==='place') {
      cameraFrame=250;
      world.positionBalance(0,beamAngle);
      pieces.forEach((piece,i)=>setFigure([left,right][i],piece.position,handSize,piece.roll));
    } else if(phase==='weigh'||phase==='result') {
      const elapsed=phase==='result'?durations.weigh:f;
      const flightFrames=Math.max(0,elapsed-launchBeat);
      const sourceFrame=elapsed<launchBeat?lerp(250,254,ease(elapsed/launchBeat)):254+flightFrames;
      cameraFrame=sourceFrame;
      cameraSide=heavy===0?1:1-2*ease((sourceFrame-250)/12);
      const response=elapsed<launchBeat?lerp(weighStart,tiltAt(4),ease(elapsed/launchBeat)):tiltAt(4+flightFrames);
      world.positionBalance(0,response);
      const landings=feet();
      [left,right].forEach((box,i)=>{
        const size=lerp(handSize,relativeSize[i],ease(elapsed/13));
        if(i!==heavy&&elapsed>=launchBeat) {
          const time=flightFrames/fps;
          const side=i===0?-1:1;
          const floor=.025;
          const duration=(launchSpeed+Math.sqrt(launchSpeed**2+2*gravity*(launchFrom.y-floor)))/gravity;
          const airTime=Math.min(duration,time);
          const progress=airTime/duration;
          const y=Math.max(floor,launchFrom.y+launchSpeed*airTime-.5*gravity*airTime**2);
          const recoil=time>duration?Math.max(0,1.9*(time-duration)-.5*gravity*(time-duration)**2):0;
          const distance=lerp(1.25,2.4,(launchSpeed-5.3)/6.7);
          const point=pos(launchFrom.x+side*distance*progress,y+recoil,launchFrom.z+.36*progress);
          setFigure(box,point,size,-side*progress*2*Math.PI);
        } else {
          const hopTime=clamp((elapsed-13)/fps,0,(launchBeat-13)/fps);
          const hop=Math.max(0,4.75*hopTime-.5*gravity*hopTime**2);
          landings[i].y+=hop;
          setFigure(box,landings[i],size);
        }
      });
      scaleLabels();
    } else if(phase==='return') {
      const hopStart=markers['Strawberry hops back in']-markers['Strawberry box returns'];
      const hopEnd=markers['Strawberry inside the box']-markers['Strawberry box returns'];
      const slide=ease(f/hopStart);
      const jump=clamp((f-hopStart)/(hopEnd-hopStart),0,1);
      const close=ease((f-hopEnd)/7);
      const sink=ease(f/35);
      world.positionBalance(hiddenY*sink,tiltAt(durations.weigh));
      const old=feet()[0];
      if(f<18) setFigure(left,old,relativeSize[0]);
      setBox(right,lerp(7,returnLane,slide),{lid:(1-close)*1.32});
      if(jump<1) {
        const a=returnFrom.clone().lerp(pos(returnLane,.18,0),ease(jump));
        a.y+=lift(jump,3.0);
        const figure=setFigure(right,a,lerp(relativeSize[1],.46,jump),Math.sin(jump*Math.PI)*.26);
        figureLabel(figure,savings(right));
      } else {
        boxLabel(right);
      }
      cameraFrame=markers['Strawberry box returns']+f;
      cameraSide=heavy===0?1:lerp(-1,1,ease(f/18));
    } else if(phase==='advance') {
      const slide=ease(p);
      setBox(right,lerp(returnLane,-lane,slide),{z:Math.sin(Math.PI*slide)*.48});
      comparisonLabel(right,savings(right));
      const newSlide=ease((slide-.36)/.64);
      setBox(arriving,lerp(9,lane,newSlide));
      cameraFrame=markers['New mystery box slides in']+f;
      if(newSlide>.6) comparisonLabel(arriving,'? kg CO₂e');
      world.positionBalance(hiddenY,0);
    }
    cameraAt(cameraFrame,cameraSide);
  }

  function waitingSpot(i) {return pos(i===0?-3.92:3.92,.025,.40);}

  function releasePiece(i,keyboard=false) {
    const piece=pieces[i];
    if(!piece||piece.landed||piece.falling) return;
    const contact=feet()[i];
    piece.overPan=keyboard||(
      Math.abs(piece.position.x-contact.x)<.98 && piece.position.y>=contact.y-.52
    );
    if(piece.overPan) {
      piece.position.x=contact.x;
      piece.position.z=contact.z;
      piece.position.y=Math.max(piece.position.y,contact.y+.38);
    }
    piece.falling=true;
    piece.velocity=0;
    schedule();
  }

  function tickPieces(now) {
    const dt=Math.min(.025,Math.max(0,(now-(physicsAt??now))/1000));
    physicsAt=now;
    const loads=pieces.map((piece,i)=>piece.loaded?[left,right][i].card.value:0);
    const goal=.49*(loads[0]-loads[1])/Math.max(left.card.value,right.card.value);
    beamSpeed+=(46*(goal-beamAngle)-7.2*beamSpeed)*dt;
    beamAngle=clamp(beamAngle+beamSpeed*dt,-.60,.60);
    beamMoving=Math.abs(goal-beamAngle)>.001||Math.abs(beamSpeed)>.006;
    if(!beamMoving) {beamAngle=goal;beamSpeed=0;}
    world.positionBalance(0,beamAngle);
    const points=feet();
    pieces.forEach((piece,i)=>{
      if(piece.landed) piece.position.copy(points[i]);
      if(!piece.falling) return;
      const floor=piece.overPan?points[i].y:.025;
      piece.velocity-=17*dt;
      piece.position.y+=piece.velocity*dt;
      piece.roll=Math.min(.20,Math.abs(piece.velocity)*.025)*(i===0?-1:1);
      if(piece.position.y>floor) return;
      piece.position.y=floor;
      if(piece.overPan&&!piece.loaded) {
        piece.loaded=true;
        const weight=[left,right][i].card.value/Math.max(left.card.value,right.card.value);
        beamSpeed+=(i===0?1:-1)*Math.min(1.05,Math.abs(piece.velocity)*.23)*weight;
      }
      if(Math.abs(piece.velocity)>1.65) {
        piece.velocity*=-.34;
        return;
      }
      piece.falling=false;
      piece.roll=0;
      piece.landed=piece.overPan;
      piece.position.copy(piece.landed?points[i]:waitingSpot(i));
    });
    if(!pieces.every(piece=>piece.landed)) return false;
    weighStart=beamAngle;
    world.positionBalance(0,tiltAt(4));
    launchFrom=feet()[1-heavy];
    enter('weigh');
    return true;
  }

  function nextBox(box) {return standby[(cards.indexOf(box.card)+1)%cards.length];}

  function complete() {
    const next=continuations[phase];
    if(phase==='toss') {
      pieces=[0,1].map(i=>({position:waitingSpot(i),roll:0,velocity:0,landed:false,falling:false}));
      physicsAt=undefined;
      beamAngle=beamSpeed=weighStart=0;
      beamMoving=false;
    } else if(phase==='return') {
      arriving=nextBox(right);
    } else if(phase==='advance') {
      left=right;
      right=arriving;
    }
    if(phase==='known') right=nextBox(left);
    if(next==='result') {rounds++;if(correct) score++;}
    const focus={wrapped:'unwrap',guess:'higher',place:'place0',result:'next'}[next];
    enter(next,focus);
  }

  function draw(now) {
    frame=undefined;
    if(section.hidden||!width||!height) return;
    if(phase==='place'&&tickPieces(now)) return;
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
    } else if(phase==='place'&&(beamMoving||pieces.some(piece=>piece.falling))) schedule();
  }

  function activate(action) {
    if(section.hidden) return;
    if(action==='home') location.hash='';
    else if(action==='reset') reset();
    else if(phase==='place'&&/^place[01]$/.test(action)) releasePiece(Number(action.at(-1)),true);
    else if(phase==='pick'&&/^gift[0-2]$/.test(action)) {
      left=gifts[Number(action.at(-1))];
      enter('select');
    } else if(phase==='wrapped'&&action==='unwrap') {
      enter('unwrap');
    } else if(phase==='guess'&&(action==='higher'||action==='lower')) {
      const values=[left.card.value,right.card.value];
      correct=(action==='higher')===(values[1]>values[0]);
      heavy=values[1]>values[0]?1:0;
      const multiplier=1.18/Math.cbrt(Math.max(...values));
      relativeSize=values.map(value=>Math.cbrt(value)*multiplier);
      const ratio=Math.max(...values)/Math.min(...values);
      launchSpeed=lerp(5.3,12,ease(Math.log2(ratio)/Math.log2(87)));
      enter('open');
    } else if(phase==='result'&&action==='next') {
      if(rounds>=3) {const finalScore=score;reset();finishGame('higher',finalScore);return;}
      returnFrom=figures[cards.indexOf(right.card)].position.clone();
      enter('return');
    }
  }
  function reset() {
    rounds=score=0;
    left=right=arriving=null;
    for(const gift of gifts) {
      gift.playRibbon(0);
      gift.playPaper(0);
    }
    enter('pick');
  }

  function hit(event) {
    const action=controls.hit(event);
    if(action) return action;
    if(phase!=='pick'&&phase!=='guess'&&phase!=='place'&&phase!=='wrapped') return;
    const rect=canvas.getBoundingClientRect();
    ray.setFromCamera({x:(event.clientX-rect.left)/rect.width*2-1,y:1-(event.clientY-rect.top)/rect.height*2},camera);
    if(phase==='place') {
      const i=pieces.findIndex((piece,index)=>!piece.landed&&!piece.falling&&
        ray.intersectObject(figures[cards.indexOf([left,right][index].card)],true).length>0);
      if(i!==-1) return 'drag'+i;
      return;
    }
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
      piece:action.startsWith('drag')?Number(action.at(-1)):null,
      yaw:box?.pivot.rotation.y,pitch:box?.pivot.rotation.x};
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointerup',event=>{
    if(press?.id!==event.pointerId) return;
    const start=press;
    press=null;
    if(start.piece!==null) {releasePiece(start.piece);canvas.style.cursor='default';return;}
    if(start.box) {canvas.style.cursor='grab';return;}
    if(Math.hypot(event.clientX-start.x,event.clientY-start.y)<12&&hit(event)===start.action) activate(start.action);
  });
  for(const name of ['pointercancel','lostpointercapture']) {
    canvas.addEventListener(name,event=>{if(press?.id===event.pointerId) {
      if(press.piece!==null&&phase==='place') releasePiece(press.piece);
      press=null;
    }});
  }
  canvas.addEventListener('pointermove',event=>{
    if(press?.id===event.pointerId&&press.piece!==null&&phase==='place') {
      const rect=canvas.getBoundingClientRect();
      ray.setFromCamera({x:(event.clientX-rect.left)/rect.width*2-1,y:1-(event.clientY-rect.top)/rect.height*2},camera);
      const point=ray.ray.at((.22-ray.ray.origin.z)/ray.ray.direction.z,new T.Vector3());
      const piece=pieces[press.piece];
      piece.position.set(clamp(point.x,-5.15,5.15),clamp(point.y-.45,.025,5.8),.22);
      piece.roll=0;
      canvas.style.cursor='grabbing';
      schedule();
      return;
    }
    if(press?.id===event.pointerId&&press.box&&phase==='guess') {
      const rotation=press.box.pivot.rotation;
      rotation.y=press.yaw+(event.clientX-press.x)*.012;
      rotation.x=clamp(press.pitch+(event.clientY-press.y)*.009,-.72,.72);
      canvas.style.cursor='grabbing';
      schedule();
      return;
    }
    const action=hit(event);
    canvas.style.cursor=(action?.startsWith('rotate-')||action?.startsWith('drag'))?'grab':action?'pointer':'default';
  });
  board.addEventListener('click',event=>{if(event.target.dataset.action) activate(event.target.dataset.action);});
  board.addEventListener('focusin',event=>{focused=event.target.dataset.action;uiDirty=true;schedule();});
  board.addEventListener('focusout',()=>{focused=null;uiDirty=true;schedule();});
  new ResizeObserver(resize).observe(canvas);
  reset();
  return {show(){started=undefined;resize();heading.focus({preventScroll:true});}};
}

let pending,game;
export async function showComparison() {
  heading.textContent='Higher or Lower';
  try {
    pending??=loadScaleAssets();
    const assets=await pending;
    if(location.hash!==route) return;
    game??=makeGame(assets);
    fallback.hidden=true;
    game.show();
    revealScreen(section);
  } catch(error) {
    pending=null;
    if(location.hash===route) fallback.hidden=false;
    console.error(error);
  }
}
