import * as T from 'three';
import { frostPumpFan } from './pump-material.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { makeArenaLighting,makeArenaScene } from './duel-fight.js';

const url=import.meta.env.BASE_URL+'higher/';
export {cards} from './co2-cards.js';
import {cards} from './co2-cards.js';
const names=['Bunny','Strawberry'];

function object(root,name) {
  const node=root.getObjectByName(T.PropertyBinding.sanitizeNodeName(name));
  if(!node) throw new Error('Missing Blender node: '+name);
  return node;
}

export async function loadScaleAssets() {
  const loader=new GLTFLoader();
  const ids=['balance','paper','ribbon',...cards.flatMap(({id})=>[
    id+'-box',id+'-lid',id+'-figure'
  ])];
  const models=Promise.all(ids.map(async id=>[id,(await loader.loadAsync(url+id+'.glb')).scene]));
  const timing=fetch(url+'timing.json').then(response=>{
    if(!response.ok) throw new Error('Higher or Lower timing could not load');
    return response.json();
  });
  const performance=fetch(url+'performance.json').then(response=>{
    if(!response.ok) throw new Error('Higher or Lower motion could not load');
    return response.json();
  });
  const [entries,beats,motion]=await Promise.all([models,timing,performance]);
  return {models:Object.fromEntries(entries),timing:beats,motion};
}

function actionPlayer(root,label,definition,fps) {
  const time=Array.from({length:definition.frames},(_,i)=>i/fps);
  const tracks=[];
  for(const [name,rows] of Object.entries(definition.tracks)) {
    const node=object(root,name);
    const stride=rows.length/time.length;
    const values=(start,count)=>time.flatMap((_,i)=>rows.slice(i*stride+start,i*stride+start+count));
    tracks.push(new T.VectorKeyframeTrack(node.uuid+'.position',time,values(0,3)));
    tracks.push(new T.QuaternionKeyframeTrack(node.uuid+'.quaternion',time,values(3,4)));
    tracks.push(new T.VectorKeyframeTrack(node.uuid+'.scale',time,values(7,3)));
    for(let i=10;i<stride;i++) {
      tracks.push(new T.NumberKeyframeTrack(node.uuid+'.morphTargetInfluences['+(i-10)+']',time,values(i,1)));
    }
  }
  const mixer=new T.AnimationMixer(root);
  const clip=new T.AnimationClip(label,-1,tracks);
  const action=mixer.clipAction(clip).play();
  return elapsed=>{
    action.time=T.MathUtils.clamp(elapsed,0,clip.duration);
    mixer.update(0);
  };
}

function shadowTexture() {
  const textureCanvas=document.createElement('canvas');
  textureCanvas.width=textureCanvas.height=64;
  const ctx=textureCanvas.getContext('2d');
  const gradient=ctx.createRadialGradient(32,32,5,32,32,31);
  gradient.addColorStop(0,'#2c1919a0');
  gradient.addColorStop(.52,'#2c19194a');
  gradient.addColorStop(1,'#2c191900');
  ctx.fillStyle=gradient;
  ctx.fillRect(0,0,64,64);
  return new T.CanvasTexture(textureCanvas);
}

export function makeScaleScene(canvas,{models,timing}) {
  const renderer=new T.WebGLRenderer({canvas,antialias:true});
  renderer.toneMapping=T.NeutralToneMapping;
  renderer.toneMappingExposure=.97;
  renderer.localClippingEnabled=true;
  const lighting=makeArenaLighting(renderer);
  const scene=makeArenaScene(lighting);
  const apexFill=new T.DirectionalLight('#ffe3cb',.62);
  apexFill.position.set(1,12,5);
  scene.add(apexFill);
  const camera=new T.OrthographicCamera(-1,1,1,-1,.1,80);
  const floorShadow=shadowTexture();
  const plane=new T.PlaneGeometry(1,1);
  plane.rotateX(-Math.PI/2);
  function addShadow() {
    const mesh=new T.Mesh(plane,new T.MeshBasicMaterial({map:floorShadow,transparent:true,opacity:.66,depthWrite:false}));
    scene.add(mesh);
    return mesh;
  }
  const balance=object(models.balance,'Balance scale · lift');
  const beam=object(balance,'Scale fulcrum');
  const pans=names.map(name=>object(beam,name+' pan · stays level'));
  const contacts=names.map(name=>object(beam,name+' pan surface contact'));
  const floorClip=new T.Plane(new T.Vector3(0,1,0),.035);
  balance.traverse(node=>{
    if(node.isMesh) {
      node.material=node.material.clone();
      node.material.clippingPlanes=[floorClip];
    }
  });
  scene.add(balance);
  const balanceShadow=addShadow();
  balanceShadow.scale.set(3.2,1,2.1);
  balanceShadow.position.set(.13,-.04,.02);

  function makeBox(card) {
    const root=new T.Group();
    const body=object(models[card.id+'-box'],card.name+' box').clone(true);
    body.position.set(0,0,0);
    body.quaternion.identity();
    const lid=object(models[card.id+'-lid'],card.name+' lid hinge').clone(true);
    const pivot=new T.Group();
    const contents=new T.Group();
    pivot.position.y=1.22;
    contents.position.y=-1.22;
    contents.add(body,lid);
    pivot.add(contents);
    root.add(pivot);
    scene.add(root);
    const shadow=addShadow();
    shadow.scale.set(3.45,1,2.86);
    return {root,pivot,lid,shadow,card};
  }
  const gifts=cards.map((card,index)=>{
    const box=makeBox(card);
    const paper=models.paper.clone(true);
    const ribbon=models.ribbon.clone(true);
    if(index!==0) {
      const colors=index===1?['#256e6a','#f7deb8']:['#b97e26','#fff0cd'];
      [paper,ribbon].forEach((object,i)=>object.traverse(mesh=>{
        if(!mesh.isMesh) return;
        const tint=material=>{
          const clone=material.clone();
          clone.color.set(colors[i]);
          return clone;
        };
        mesh.material=Array.isArray(mesh.material)?mesh.material.map(tint):tint(mesh.material);
      }));
    }
    box.root.add(paper,ribbon);
    const playRibbon=actionPlayer(ribbon,'Ribbon pull',timing.actions['Ribbon pull'],timing.fps);
    const playPaper=actionPlayer(paper,'Paper peel',timing.actions['Paper peel'],timing.fps);
    return {...box,paper,ribbon,playRibbon,playPaper};
  });
  const standby=cards.map(makeBox);
  const figures=cards.map(card=>{
    const mesh=object(models[card.id+'-figure'],card.figure);
    if(card.id==='heat-pump') frostPumpFan(mesh);
    mesh.position.set(0,0,0);
    mesh.quaternion.identity();
    mesh.scale.setScalar(1);
    const bounds=new T.Box3().setFromObject(mesh);
    mesh.position.y-=bounds.min.y;
    const root=new T.Group();
    root.add(mesh);
    scene.add(root);
    return root;
  });

  const cameraRotation=new T.Quaternion();
  function configureCamera(width,height,before,after,blend,side=1) {
    const aspect=width/height;
    const sourceWidth=T.MathUtils.lerp(before[7],after[7],blend);
    const span=aspect<.85?Math.min(sourceWidth,11.8):sourceWidth*Math.max(1,aspect/(16/9));
    camera.left=-span/2;
    camera.right=-camera.left;
    camera.top=span/aspect/2;
    camera.bottom=-camera.top;
    camera.position.fromArray(before).lerp(new T.Vector3().fromArray(after),blend);
    camera.quaternion.fromArray(before,3).normalize().slerp(cameraRotation.fromArray(after,3).normalize(),blend);
    if(side<1) {
      camera.position.x*=side;
      cameraRotation.copy(camera.quaternion);
      cameraRotation.y*=-1;
      cameraRotation.z*=-1;
      camera.quaternion.slerp(cameraRotation,(1-side)/2);
    }
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }
  function positionBalance(y,tilt) {
    balance.position.y=y;
    balance.visible=y>-5.2;
    balanceShadow.visible=y>-.55;
    beam.rotation.z=tilt;
    pans.forEach(pan=>{pan.rotation.z=-tilt;});
    balance.updateMatrixWorld(true);
  }
  return {renderer,scene,camera,configureCamera,gifts,standby,figures,balance,contacts,positionBalance};
}
