import { makeBox as morphBox, ready } from './morph.js';
import * as T from 'three';

import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const url=import.meta.env.BASE_URL+'higher/';
export {cards} from './co2-cards.js';
import {cards} from './co2-cards.js';
function makeArenaLighting(renderer) {
  const bg = document.createElement('canvas');
  bg.width=8;
  bg.height=256;
  const ctx=bg.getContext('2d');
  const gradient=ctx.createLinearGradient(0,0,0,256);
  gradient.addColorStop(0,'#10131e');
  gradient.addColorStop(.28,'#151d30');
  gradient.addColorStop(.44,'#223451');
  gradient.addColorStop(.58,'#324967');
  gradient.addColorStop(.79,'#233751');
  gradient.addColorStop(1,'#142135');
  ctx.fillStyle=gradient;
  ctx.fillRect(0,0,8,256);
  const backdrop = new T.CanvasTexture(bg);
  backdrop.colorSpace=T.SRGBColorSpace;
  const room = new RoomEnvironment();
  const pmrem = new T.PMREMGenerator(renderer);
  const reflections = pmrem.fromScene(room,.06);
  room.dispose();
  pmrem.dispose();
  return {backdrop,reflections:reflections.texture};
}

function makeArenaScene(lighting) {
  const scene=new T.Scene();
  scene.background=lighting.backdrop;
  scene.environment=lighting.reflections;
  scene.environmentIntensity=.53;
  scene.add(new T.HemisphereLight('#fff3e6','#9d796c',1.18));
  for (const [x,y,z,energy,color] of [
    [-4,9,6,2.0,'#fff0de'],[5,6,3,.72,'#e1ebff'],[1,8,-5,2.05,'#ffe9d9'],[0,10,0,.29,'#fff6ee']
  ]) {
    const light=new T.DirectionalLight(color,energy);
    light.position.set(x,y,z);
    scene.add(light);
  }
  return scene;
}

export async function loadBoxAssets() {
  const timing=fetch(url+'timing.json').then(response=>{
    if(!response.ok) throw new Error('Higher or Lower timing could not load');
    return response.json();
  });
  const performance=fetch(url+'performance.json').then(response=>{
    if(!response.ok) throw new Error('Higher or Lower motion could not load');
    return response.json();
  });
  const [beats,motion]=await Promise.all([timing,performance,ready]);
  return {timing:beats,motion};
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

export function makeBoxScene(canvas) {
  const renderer=new T.WebGLRenderer({canvas,antialias:true});
  renderer.toneMapping=T.NeutralToneMapping;
  renderer.toneMappingExposure=.97;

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
  function makeBox(card) {
    const root=new T.Group();
    const body=morphBox(card);
    const pivot=new T.Group();
    const contents=new T.Group();
    pivot.position.y=1.22;
    contents.position.y=-1.22;
    contents.add(body);
    pivot.add(contents);
    root.add(pivot);
    scene.add(root);
    const shadow=addShadow();
    shadow.scale.set(3.45,1,2.86);
    return {root,pivot,open:body.open,shadow,card};
  }
  const gifts=cards.map(makeBox);
  const cameraRotation=new T.Quaternion();
  function configureCamera(width,height,before,after,blend) {
    const aspect=width/height;
    const sourceWidth=T.MathUtils.lerp(before[7],after[7],blend);
    const span=aspect<.85?Math.min(sourceWidth,11.8):sourceWidth*Math.max(1,aspect/(16/9));
    camera.left=-span/2;
    camera.right=-camera.left;
    camera.top=span/aspect/2;
    camera.bottom=-camera.top;
    camera.position.fromArray(before).lerp(new T.Vector3().fromArray(after),blend);
    camera.quaternion.fromArray(before,3).normalize().slerp(cameraRotation.fromArray(after,3).normalize(),blend);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }
  return {renderer,scene,camera,configureCamera,gifts};
}
