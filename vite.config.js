import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

// The three supplied MORPH exports contain the same renderer. Expose its model
// factories to the games, without running the standalone player or bundling
// another copy of Three.js. Fail the build if a new export changes this API.
export default defineConfig({
  plugins:[{
    name:'morph-exports',
    resolveId(id) { if(id==='virtual:morph') return '\0morph'; },
    load(id) {
      if(id!=='\0morph') return;
      const projects={};
      let runtime,fonts;
      for(const key of ['bunny','strawberry','heat-pump']) {
        const path='public/morph/'+key+'.html';
        this.addWatchFile(path);
        const html=readFileSync(path,'utf8');
        const project=JSON.parse(html.match(/<script[^>]+project[^>]*>([\s\S]*?)<\/script>/)[1]).project;
        delete project.source; // Original PNG is redundant with the vector path.
        projects[key]=project;
        const code=html.match(/var sl=\(\)=>null;[\s\S]*?(?=var wn=document.querySelector\("canvas"\))/)?.[0];
        if(!code?.includes('Ph(t,f.foils||[]),d.render(i,e)') || (runtime && runtime!==code))
          this.error('Incompatible MORPH renderer in '+path);
        runtime=code;
        fonts=html.match(/@font-face\s*\{[^}]+\}/g).join('');
      }
      return `
        import {BufferGeometry as en, Float32BufferAttribute as at, DataTexture as Gi,
          RedFormat as As, FloatType as qt, LinearFilter as bt, WebGLRenderer as Ca,
          Scene as ci, OrthographicCamera as ui, PerspectiveCamera as St,
          CanvasTexture as tn, Vector2 as Ue, ShaderMaterial as Tt, PlaneGeometry as Wt,
          Mesh as vt, Euler as cn, Plane as Gt, Vector3 as B, Quaternion as Vt,
          BoxGeometry as Sn, SRGBColorSpace as Nt, MeshStandardMaterial as hn,
          RepeatWrapping as Ni, Color as Be, MeshBasicMaterial as hi, Group as Nn,
          DoubleSide as nn, TorusGeometry as Vi, CylinderGeometry as gs,
          HemisphereLight as vs, DirectionalLight as Ms, Raycaster as Ss,
          NoColorSpace as pn} from 'three';
        ${runtime.replace('Ph(t,f.foils||[]),d.render(i,e)','Ph(t,f.foils||[]);return {body:t.body,inside:a}')}
        export const projects=${JSON.stringify(projects)};
        export const fonts=${JSON.stringify(fonts)};
        export {Ih as character, Nh as packaging, bh as normalize, Dh as defaults};
      `;
    }
  }]
});
