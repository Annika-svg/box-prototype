import * as T from 'three';
import {projects, fonts, character, packaging, normalize, defaults} from 'virtual:morph';

const style=document.createElement('style');
style.textContent=fonts;
document.head.append(style);
export const ready=Promise.all(['400 64px Michroma','400 64px Inter','500 64px Inter'].map(font=>document.fonts.load(font)));

const templates=new Map();
function template({id}) {
  if(!templates.has(id)) {
    const project=normalize(projects[id]);
    const pack={...defaults,...project.pack};
    // The callback stops MORPH before its standalone render pass.
    const source=character(null,{});
    source.draw(project,0,512,[0,0],project.states[project.index],true,0,0,false,()=>{});
    templates.set(id,{project,pack,mesh:source.mesh});
  }
  return templates.get(id);
}

export function makeBox(card) {
  const {project,pack,mesh}=template(card);
  const player=packaging();
  const root=new T.Group();
  let last;
  // Games take control of the figure once it leaves its box.
  function open(progress,showInside=false) {
    progress=T.MathUtils.clamp(progress,0,1);
    if(last===progress && root.userData.showInside===showInside) return;
    last=progress;
    root.userData.showInside=showInside;
    const {body,inside}=player.render(null,mesh,project,pack,progress);
    if(body.parent!==root) {
      root.add(body);
      body.scale.setScalar(2.4);
      body.position.y=1.2;
    }
    inside.visible &&= showInside;
  }
  open(0);
  root.open=open;
  return root;
}
