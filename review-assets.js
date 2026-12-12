import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { frostPumpFan } from './pump-material.js';
import { artUrl } from './game-result.js';

const loading=new Map();
export function loadReview(card) {
  if(!loading.has(card.id)) {
    const path=import.meta.env.BASE_URL+'higher/'+card.id+'-figure.glb';
    const promise=Promise.all([new GLTFLoader().loadAsync(path),new T.TextureLoader().loadAsync(artUrl(card))])
      .then(([model,texture])=>{
        const figure=model.scene.getObjectByName(T.PropertyBinding.sanitizeNodeName(card.figure));
        if(card.id==='heat-pump') frostPumpFan(figure);
        figure.position.set(0,0,0);
        figure.quaternion.identity();
        figure.scale.setScalar(1);
        figure.updateMatrixWorld(true);
        const bounds=new T.Box3().setFromObject(figure);
        const adjustment=new T.Matrix4().makeTranslation(0,-bounds.min.y,0);
        const modelParts=new T.Group();
        figure.traverse(mesh=>{
          if(!mesh.isMesh) return;
          const part=mesh.clone();
          part.applyMatrix4(adjustment.clone().multiply(mesh.parent.matrixWorld));
          modelParts.add(part);
        });
        texture.colorSpace=T.SRGBColorSpace;
        return {parts:modelParts,cover:new T.MeshStandardMaterial({map:texture,roughness:.65})};
      }).catch(error=>{loading.delete(card.id);throw error;});
    loading.set(card.id,promise);
  }
  return loading.get(card.id);
}
