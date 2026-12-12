import * as T from 'three';
import { MarchingCubes } from 'three/addons/objects/MarchingCubes.js';

const cream = new T.Color('#fff1cd');
const honey = new T.Color('#e79a52');
const skin = new T.MeshPhysicalMaterial({
  vertexColors:true,roughness:.27,clearcoat:.67,clearcoatRoughness:.19
});
const dark = new T.MeshPhysicalMaterial({color:'#2a170e',roughness:.19,clearcoat:.8});
const peach = new T.MeshStandardMaterial({color:'#ce886d',roughness:.5});
const eyeGeometry = new T.SphereGeometry(1,18,12);
const components = [
  // Rounded, crouched body with short front paws and backward-swept ears.
  [[.32,.305,.33],[0,-.08,-.075]],
  [[.26,.255,.24],[0,-.025,.16]],
  [[.18,.13,.13],[0,-.135,.29]],
  [[.12,.09,.16],[-.143,-.306,.205]],
  [[.12,.09,.16],[.143,-.306,.205]],
  [[.095,.102,.089],[.02,-.16,-.38]],
  [[.09,.195,.087],[-.123,.224,.075],-.54,-.17],
  [[.091,.198,.092],[.125,.225,.095],-.63,.22]
].map(([scale,center,pitch=0,roll=0]) => ({
  center:new T.Vector3(...center), radii:new T.Vector3(...scale),
  inverse:new T.Quaternion().setFromEuler(new T.Euler(pitch,0,roll)).invert(),
  minRadius:Math.min(...scale)
}));

let sculpture;
function bunnySculpture() {
  if (sculpture) return sculpture;
  const resolution = 44;
  const sample = new MarchingCubes(resolution,skin,false,false,18000);
  sample.isolation = 0;
  const point = new T.Vector3();
  const local = new T.Vector3();
  for(let z=0;z<resolution;z++){
    for(let y=0;y<resolution;y++){
      for(let x=0;x<resolution;x++){
        point.set(x/resolution-.5,y/resolution-.5,z/resolution-.5);
        let distance = Infinity;
        for(const {center,radii,inverse,minRadius} of components){
          const shape = (local.copy(point).sub(center).applyQuaternion(inverse).divide(radii).length()-1)*minRadius;
          const join = Math.max(0,.049-Math.abs(shape-distance))/.049;
          distance = Math.min(shape,distance)-join*join*.01225;
        }
        sample.setCell(x,y,z,-distance);
      }
    }
  }
  sample.update();
  sculpture = new T.BufferGeometry();
  for(const name of ['position','normal']){
    sculpture.setAttribute(name,new T.BufferAttribute(sample.geometry.getAttribute(name).array.slice(0,sample.count*3),3));
  }
  sculpture.scale(.5,.5,.5);
  sculpture.normalizeNormals();
  sculpture.computeBoundingBox();
  const positions = sculpture.getAttribute('position');
  const colors = new Float32Array(positions.count*3);
  const color = new T.Color();
  for(let i=0;i<positions.count;i++){
    const toast = T.MathUtils.smoothstep(positions.getY(i)-positions.getZ(i)*.21,-.15,.37);
    color.copy(cream).lerp(honey,toast*.88).toArray(colors,i*3);
  }
  sculpture.setAttribute('color',new T.BufferAttribute(colors,3));
  sample.geometry.dispose();
  return sculpture;
}

function placeAccent(group,material,position,scale) {
  const mesh = new T.Mesh(eyeGeometry,material);
  mesh.position.set(...position);
  mesh.scale.set(...scale);
  group.add(mesh);
  return mesh;
}

function makeBunny() {
  const group = new T.Group();
  const body = new T.Mesh(bunnySculpture(),skin);
  body.castShadow = true;
  group.add(body);
  for(const side of [-1,1]){
    const eye = placeAccent(group,dark,[side*.174,-.045,.330],[.027,.032,.018]);
    eye.rotation.y = side*.48;
  }
  placeAccent(group,peach,[0,-.111,.412],[.019,.013,.012]);
  const mouth = new T.LineSegments(
    new T.BufferGeometry().setFromPoints([
      new T.Vector3(0,-.124,.415),new T.Vector3(0,-.143,.417),
      new T.Vector3(0,-.143,.417),new T.Vector3(-.019,-.156,.411),
      new T.Vector3(0,-.143,.417),new T.Vector3(.019,-.156,.411)
    ]),new T.LineBasicMaterial({color:'#74492d'})
  );
  group.add(mouth);
  group.rotation.y = -.34;
  group.position.y = -.492-body.geometry.boundingBox.min.y;
  return group;
}

const glass = new T.MeshPhysicalMaterial({
  color:'#f4f5f4',roughness:.26,metalness:0,transmission:.97,ior:1.38,thickness:.095,
  attenuationColor:'#edf1ef',attenuationDistance:3.2,
  clearcoat:.24,clearcoatRoughness:.24
});
const seamGeometry = new T.BufferGeometry().setFromPoints([
  new T.Vector3(-.495,-.11,.501),new T.Vector3(.495,-.11,.501),
  new T.Vector3(.501,-.11,-.495),new T.Vector3(-.495,-.11,-.501)
]);
const seamMaterial = new T.LineBasicMaterial({color:'#e7eeed',transparent:true,opacity:.37});

export function frostedCube(geometry) {
  const cube = new T.Mesh(geometry,glass);
  cube.add(makeBunny(),new T.LineLoop(seamGeometry,seamMaterial));
  return cube;
}

function pixelsFromImage(image) {
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const context = canvas.getContext('2d',{willReadFrequently:true});
  context.drawImage(image,0,0);
  return context.getImageData(0,0,image.width,image.height);
}

export function addGlassPrint(cube, image, blank, frame, anisotropy) {
  if (frame === 87) return;
  const pixels = pixelsFromImage(image);
  const bounds = frame === 83 ? [16,84] : frame === 84 ? [303,374] :
    frame <= 86 ? [257,370] : [305,image.height];
  const printed = document.createElement('canvas');
  printed.width = image.width;
  printed.height = image.height;
  const context = printed.getContext('2d');
  const ink = context.createImageData(image.width,image.height);
  for (let y=bounds[0]; y<bounds[1]; y++) {
    for (let x=2; x<image.width-2; x++) {
      const i = (y*image.width+x)*4;
      const diff = Math.max(...[0,1,2].map(c => Math.abs(pixels.data[i+c]-blank.data[i+c])));
      const opacity = T.MathUtils.smoothstep(diff,7,frame === 90 ? 36 : 58);
      ink.data[i] = frame >= 89 ? pixels.data[i] : 247;
      ink.data[i+1] = frame >= 89 ? pixels.data[i+1] : 247;
      ink.data[i+2] = frame >= 89 ? pixels.data[i+2] : 245;
      ink.data[i+3] = Math.round(255*opacity);
    }
  }
  context.putImageData(ink,0,0);
  const map = new T.CanvasTexture(printed);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = anisotropy;
  const material = frame === 90
    ? new T.MeshPhysicalMaterial({
      map,transparent:true,depthWrite:false,roughness:.25,metalness:.35,
      iridescence:1,iridescenceIOR:1.36,iridescenceThicknessRange:[150,510]
    })
    : new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,toneMapped:false});
  const print = new T.Mesh(new T.PlaneGeometry(1,1),material);
  print.position.z = .504;
  cube.add(print);
}

export async function blankGlassArtwork(loader,url) {
  const texture = await loader.loadAsync(url);
  const pixels = pixelsFromImage(texture.image);
  texture.dispose();
  return pixels;
}



