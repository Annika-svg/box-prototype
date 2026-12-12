import * as T from 'three';
import { MarchingCubes } from 'three/addons/objects/MarchingCubes.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const FILL_HEIGHT = .79;

const volumes = [
  [[.45,.58,.42],[0,.57,0]],
  [[.37,.35,.34],[0,1.05,.13]],
  [[.23,.17,.20],[0,.92,.35]],
  [[.20,.20,.20],[0,.38,-.39]],
  ...[-1,1].flatMap(side => [
    [[.24,.22,.28],[side*.28,.21,.18]],
    [[.125,.40,.12],[side*.18,1.53,.07],-side*.20]
  ])
].map(([radii,center,tilt=0]) => ({
  radii, center, sin:Math.sin(tilt), cos:Math.cos(tilt), minRadius:Math.min(...radii)
}));

function vesselDistance(x,y,z) {
  let distance = Infinity;
  for (const {radii:[rx,ry,rz], center:[cx,cy,cz], sin, cos, minRadius} of volumes) {
    const dx=x-cx, dy=y-cy;
    const localX = (dx*cos+dy*sin)/rx;
    const localY = (dy*cos-dx*sin)/ry;
    const localZ = (z-cz)/rz;
    const part = (Math.sqrt(localX*localX+localY*localY+localZ*localZ)-1)*minRadius;
    const blend = Math.max(.062-Math.abs(distance-part),0)/.062;
    distance = Math.min(distance,part)-blend*blend*.0155;
  }
  return distance;
}

const geometryCache = new Map();

function bunnyGeometry(resolution,material) {
  if (geometryCache.has(resolution)) return geometryCache.get(resolution);
  const shell = new MarchingCubes(resolution,material,false,false,24000);
  const fill = new MarchingCubes(resolution,material,false,false,24000);
  shell.isolation = fill.isolation = 0;
  const bounds = [.74,1.08,.73];
  const step = bounds.map(bound=>2*bound/resolution);
  for (let z=0;z<resolution;z++) {
    for (let y=0;y<resolution;y++) {
      const height = 1-bounds[1]+y*step[1];
      for (let x=0;x<resolution;x++) {
        const outer = vesselDistance(x*step[0]-bounds[0],height,z*step[2]-bounds[2]);
        shell.setCell(x,y,z,-outer);
        fill.setCell(x,y,z,-Math.max(outer+.022,height-FILL_HEIGHT));
      }
    }
  }
  function extract(field) {
    field.update();
    const geometry = new T.BufferGeometry();
    for (const name of ['position','normal']) {
      const values = field.geometry.getAttribute(name).array.slice(0,field.count*3);
      geometry.setAttribute(name,new T.BufferAttribute(values,3));
    }
    geometry.scale(...bounds);
    geometry.translate(0,1,0);
    geometry.normalizeNormals();
    geometry.computeBoundingSphere();
    field.geometry.dispose();
    return geometry;
  }
  const geometry = {shell:extract(shell),fill:extract(fill)};
  geometryCache.set(resolution,geometry);
  return geometry;
}

function addLiquidMotion(material) {
  const uniforms = {
    liquidSlope:{value:new T.Vector2()},
    liquidRipple:{value:0},
    liquidPhase:{value:0},
    fillHeight:{value:FILL_HEIGHT}
  };
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms,uniforms);
    const declarations = [
      'uniform vec2 liquidSlope;',
      'uniform float liquidRipple, liquidPhase, fillHeight;',
      'vec4 liquidOffset(vec3 p) {',
      '  float level = clamp((p.y-fillHeight+0.32)/0.28,0.0,1.0);',
      '  float weight = level*level*(3.0-2.0*level);',
      '  float rise = 6.0*level*(1.0-level)/0.28;',
      '  vec2 waveDirection = vec2(8.0,5.0);',
      '  float phase = dot(p.xz,waveDirection)-liquidPhase;',
      '  float height = dot(p.xz,liquidSlope)+sin(phase)*liquidRipple;',
      '  vec2 gradient = (liquidSlope+cos(phase)*liquidRipple*waveDirection)*weight;',
      '  return vec4(height*weight,gradient.x,height*rise,gradient.y);',
      '}'
    ].join('\n');
    shader.vertexShader = declarations+'\n'+shader.vertexShader
      .replace('#include <beginnormal_vertex>',[
        '#include <beginnormal_vertex>',
        'vec4 slosh = liquidOffset(position);',
        'float displacedY = objectNormal.y/max(0.45,1.0+slosh.z);',
        'objectNormal = vec3(objectNormal.x-slosh.y*displacedY,displacedY,objectNormal.z-slosh.w*displacedY);'
      ].join('\n'))
      .replace('#include <begin_vertex>','#include <begin_vertex>\ntransformed.y += slosh.x;');
  };
  return uniforms;
}

export function makeBunnyModels(renderer,{particlesOnly=false}={}) {
  const room = new RoomEnvironment();
  const generator = new T.PMREMGenerator(renderer);
  const reflections = generator.fromScene(room,.045).texture;
  room.dispose();
  generator.dispose();

  const glass = new T.MeshPhysicalMaterial({
    color:'#f9d5dc', transmission:.84, thickness:.16, roughness:.26, ior:1.37,
    attenuationColor:'#ed91a8', attenuationDistance:1.05,
    clearcoat:.42, clearcoatRoughness:.21, envMap:reflections, envMapIntensity:.8
  });
  const showerGlass = new T.MeshPhysicalMaterial({
    color:'#f5bccd', roughness:.24, transparent:true, opacity:.62, depthWrite:false,
    clearcoat:.5, clearcoatRoughness:.2, envMap:reflections, envMapIntensity:.83
  });
  const syrup = new T.MeshPhysicalMaterial({
    color:'#ce496d', roughness:.22, clearcoat:.53, clearcoatRoughness:.19,
    envMap:reflections, envMapIntensity:.56
  });
  const eye = new T.MeshStandardMaterial({color:'#60374c',roughness:.33});
  const dot = new T.SphereGeometry(1,12,8);
  const heroGeometry = particlesOnly ? null : bunnyGeometry(62,glass);
  const animatedSyrup = syrup.clone();
  const liquidMotion = particlesOnly ? null : addLiquidMotion(animatedSyrup);
  const showerGeometry = bunnyGeometry(30,showerGlass);
  function bunny(shower = false) {
    const model = new T.Group();
    const fill = new T.Mesh(shower ? showerGeometry.fill : heroGeometry.fill,shower ? syrup : animatedSyrup);
    fill.castShadow = fill.receiveShadow = !shower;
    model.add(fill);
    model.add(new T.Mesh(shower ? showerGeometry.shell : heroGeometry.shell, shower ? showerGlass : glass));
    for (const side of [-1,1]) {
      const accent = new T.Mesh(dot,eye);
      accent.scale.set(.027,.031,.02);
      accent.position.set(side*.19,1.105,.427);
      model.add(accent);
    }
    return model;
  };
  return {bunny,liquidMotion,reflections};
}


