import * as T from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const ratio = 16/9;
const stride = 11;
const q = new T.Quaternion();

export function makeArenaLighting(renderer) {
  const bg = document.createElement('canvas');
  bg.width=8;
  bg.height=256;
  const ctx=bg.getContext('2d');
  const gradient=ctx.createLinearGradient(0,0,0,256);
  gradient.addColorStop(0,'#383334');
  gradient.addColorStop(.28,'#544d48');
  gradient.addColorStop(.44,'#99846f');
  gradient.addColorStop(.58,'#e1cbb0');
  gradient.addColorStop(.79,'#f6e5ce');
  gradient.addColorStop(1,'#faeddd');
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

export function makeArenaScene(lighting,withBackdrop=true) {
  const scene=new T.Scene();
  scene.background=withBackdrop ? lighting.backdrop : null;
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

function applyTrack(object,track,frame,cut=false) {
  let a=0;
  let b=track.length/stride-1;
  while (b-a>1) {
    const mid=(a+b)>>1;
    if (track[mid*stride]<=frame) a=mid;
    else b=mid;
  }
  a*=stride;
  b*=stride;
  const gap=track[b]-track[a];
  let p=gap ? T.MathUtils.clamp((frame-track[a])/gap,0,1) : 0;
  if (cut && p<1 && (Math.abs(track[a+2]-track[b+2])>.94 ||
      Math.abs(track[a+1]-track[b+1])>1.3 || Math.abs(track[a+3]-track[b+3])>1.5)) p=0;
  const mix = i=>T.MathUtils.lerp(track[a+i],track[b+i],p);
  object.position.set(mix(1),mix(2),mix(3));
  object.quaternion.fromArray(track,a+4).normalize();
  if (p) object.quaternion.slerp(q.fromArray(track,b+4).normalize(),p);
  object.scale.set(mix(8),mix(9),mix(10));
  object.visible=object.scale.lengthSq()>.00001;
}

function flareGeometry(vertices) {
  const shape=new T.Shape();
  vertices.forEach(([x,y],i)=>{
    if(i===0) shape.moveTo(x,y);
    else shape.lineTo(x,y);
  });
  shape.closePath();
  const geometry=new T.ShapeGeometry(shape);
  geometry.rotateX(-Math.PI/2);
  return geometry;
}

function fightBackdrop(scene,texture) {
  scene.background=null;
  const material=new T.ShaderMaterial({
    uniforms:{gradient:{value:texture},sky:{value:new T.Color('#494442')},blend:{value:0}},
    vertexShader:[
      'varying vec2 vUV;',
      'void main() {',
      '  vUV=uv;',
      '  gl_Position=vec4(position.xy,.99999,1.);',
      '}'
    ].join('\n'),
    fragmentShader:[
      'varying vec2 vUV;',
      'uniform sampler2D gradient;',
      'uniform vec3 sky;',
      'uniform float blend;',
      'void main() {',
      '  vec3 studio=texture2D(gradient,vUV).rgb;',
      '  float falloff=1.-.085*length(vUV-vec2(.5,.53));',
      '  gl_FragColor=vec4(mix(studio,sky*falloff,blend),1.);',
      '  #include <colorspace_fragment>',
      '}'
    ].join('\n'),
    depthWrite:false,depthTest:false,toneMapped:false
  });
  const panel=new T.Mesh(new T.PlaneGeometry(2,2),material);
  panel.frustumCulled=false;
  panel.renderOrder=-10;
  scene.add(panel);
  return material.uniforms.blend;
}

function contactTexture() {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=64;
  const ctx=canvas.getContext('2d');
  const gradient=ctx.createRadialGradient(32,32,1,32,32,31);
  gradient.addColorStop(0,'#2c1919ae');
  gradient.addColorStop(.49,'#2c19194a');
  gradient.addColorStop(1,'#2c191900');
  ctx.fillStyle=gradient;
  ctx.fillRect(0,0,64,64);
  return new T.CanvasTexture(canvas);
}

export function makeFight(lighting,motion,timing,boxModels,fighterModels,savings) {
  const scene=makeArenaScene(lighting);
  const skyBlend=fightBackdrop(scene,lighting.backdrop);
  const camera=new T.OrthographicCamera(-1,1,1,-1,.1,80);
  const shadowMap=contactTexture();
  const shadowGeometry=new T.PlaneGeometry(1,1);
  shadowGeometry.rotateX(-Math.PI/2);
  const tracks=motion.tracks;
  const [bunnyBox,berryBox]=boxModels;
  const [bunny,berry]=fighterModels;
  const landing=new T.Mesh(shadowGeometry,new T.MeshBasicMaterial({map:shadowMap,transparent:true,opacity:.75,depthWrite:false}));
  scene.add(bunnyBox,berryBox,bunny,berry,landing);
  const bunnyLid=new T.Object3D(),berryLid=new T.Object3D();
  const poses={camera,bunnyBox,berryBox,bunny,berry,landing,bunnyLid,berryLid};
  for(const name of Object.keys(tracks).filter(key=>key.includes(' · '))) {
    const flare=new T.Mesh(flareGeometry(motion.flares[name]),new T.MeshBasicMaterial({
      color:name.startsWith('Bunny')?'#ffebba':'#ffb0bd',side:T.DoubleSide,toneMapped:false
    }));
    scene.add(flare);
    poses[name]=flare;
  }
  const alternate={
    bunnyBox:'berryBox',berryBox:'bunnyBox',bunnyLid:'berryLid',berryLid:'bunnyLid',
    bunny:'berry',berry:'bunny'
  };
  const posed=Object.entries(poses).map(([name,object])=>({
    name,object,track:tracks[name],mirrored:tracks[alternate[name]??name]
  }));
  const unswapped=new T.Object3D();
  const gold=new T.Color('#ffebba');
  const rose=new T.Color('#ffb0bd');
  const shadows=[bunnyBox,berryBox,bunny,berry].map(object=>{
    const mesh=new T.Mesh(shadowGeometry,new T.MeshBasicMaterial({map:shadowMap,transparent:true,depthWrite:false}));
    scene.add(mesh);
    return {object,mesh};
  });
  const ends=timing.labels.filter(label=>label.name.startsWith('Final'));
  const labels=timing.labels.filter(label=>label.name.endsWith('introduction'));
  const firstValue=ends[0].start;
  const winnerIndex=savings[0].value>savings[1].value?0:1;
  const winner=savings[winnerIndex];
  const finalMessage=winner.name+' wins. '+savings.map(f=>f.name+': '+f.value+' kg.').join(' ');

  function setPose(frame,aspect,selected) {
    const index=T.MathUtils.clamp(frame-motion.start,0,motion.end-motion.start);
    // Mirror and swap the two entrances when Strawberry is selected. Once both
    // fighters are in the wide shot, blend back to their original fight tracks.
    const mirror= T.MathUtils.lerp(selected,winnerIndex,T.MathUtils.smoothstep(frame,339,357));
    for(const {object,name,track,mirrored} of posed) {
      const spark=name.includes(' · ');
      if(spark) object.material.color.copy(name.startsWith('Bunny')!==(selected===1) ? gold : rose);
      if(mirror===0 || name==='landing') {
        applyTrack(object,track,index,name==='camera');
        continue;
      }
      applyTrack(object,mirrored,index,name==='camera');
      object.position.x*=-1;
      object.quaternion.y*=-1;
      object.quaternion.z*=-1;
      if(mirror<1) {
        applyTrack(unswapped,track,index,name==='camera');
        object.position.lerp(unswapped.position,1-mirror);
        object.quaternion.slerp(unswapped.quaternion,1-mirror);
        object.scale.lerp(unswapped.scale,1-mirror);
        object.visible=object.scale.lengthSq()>.00001;
      }
    }
    // Use the storyboard hinge tracks only as progress for the MORPH seals.
    bunnyBox.open(Math.abs(bunnyLid.rotation.x)/2.8);
    berryBox.open(Math.abs(berryLid.rotation.x)/2.8);
    skyBlend.value=T.MathUtils.smoothstep(camera.position.y,5.9,8.35);
    landing.visible=frame>=453&&frame<firstValue;
    const i=Math.floor(index);
    const authored=T.MathUtils.lerp(motion.viewHeight[i],motion.viewHeight[i+1]??motion.viewHeight[i],index-i);
    const viewHeight=authored*Math.max(1,ratio/aspect);
    camera.top=viewHeight/2;
    camera.bottom=-camera.top;
    camera.right=camera.top*aspect;
    camera.left=-camera.right;
    camera.updateProjectionMatrix();
    for(const {object,mesh} of shadows) {
      mesh.visible=object.visible&&object.position.y<3;
      mesh.position.set(object.position.x+.09,.009,object.position.z-.08);
      const box=object===bunnyBox||object===berryBox;
      mesh.scale.set((box?3.2:1.75)*object.scale.x,1,(box?2.7:1.5)*object.scale.z);
      mesh.material.opacity=(box ? .69 : .64)*Math.max(0,1-object.position.y/3);
    }
  }

  return {
    render(renderer,frame,aspect,selected) {
      setPose(frame,aspect,selected);
      renderer.render(scene,camera);
    },
    cue(frame) {
      if(frame>=firstValue) return 'result';
      if(frame>=motion.fightCue.start&&frame<motion.fightCue.end+1) return 'fight';
      return labels.find(label=>frame>=label.start&&frame<label.end+1) ?? null;
    },
    graphic(cue,selected,width,height){
      const w=Math.min(width,height*ratio);
      const h=w/ratio;
      const place=([x,y,size],text,color,weight=750,scale=1.35)=>({
        text,color,weight,x:(width-w)/2+x*w,y:(height-h)/2+y*h,
        fontSize:Math.max(15,size*h*scale),maxWidth:w*.92
      });
      if(cue==='fight') return [place(motion.fightCue.pose,'FIGHT!','#fff0e2',850)];
      if(cue==='result') return ends.map((end,index)=>{
        const card=savings[index^winnerIndex];
        const [x,y,size]=end.pose;
        return place([winnerIndex===1?1-x:x,y,size],card.value+' kg',card.color,770,1.16);
      });
      if(!cue) return [];
      const index=(cue.name.startsWith('Bunny')?0:1)^selected;
      const [x,y,size]=cue.pose;
      return [place([selected===1?1-x:x,y,size],selected===index?'Your pick: '+savings[index].measure:'Opponent: '+savings[index].name,'#fff7ef')];
    },
    announce(cue,selected){
      if(cue==='result') return finalMessage;
      if(cue==='fight') return 'Fight!';
      if(!cue) return '';
      const index=(cue.name.startsWith('Bunny')?0:1)^selected;
      return selected===index?'Your pick: '+savings[index].measure:'Opponent: '+savings[index].name;
    }
  };
}
