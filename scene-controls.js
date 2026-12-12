import * as T from 'three';

export function makeSceneControls(canvas) {
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(-1,1,1,-1,.1,10);
  camera.position.z = 2;
  camera.updateMatrixWorld();
  const geometry = new T.PlaneGeometry(1,1);
  const flash = new T.Mesh(geometry,new T.MeshBasicMaterial({
    color:'#fff8f0',transparent:true,depthTest:false,depthWrite:false,toneMapped:false
  }));
  flash.renderOrder = 20;
  flash.visible = false;
  scene.add(flash);
  const ray = new T.Raycaster();
  const pointer = new T.Vector2();
  let targets = [];
  const textures = new Map();
  let width = 1;
  let height = 1;
  function paint(item) {
    const key = JSON.stringify([item.text,item.fontSize,item.weight,item.maxWidth ?? width-24,
      item.minWidth,item.height,!!item.action,item.primary,item.focused,item.color,item.plain,item.arrow]);
    const cached = textures.get(key);
    if (cached) {
      textures.delete(key);
      textures.set(key,cached);
      return cached;
    }
    const fontSize = item.fontSize ?? 15;
    const image = document.createElement('canvas');
    const ctx = image.getContext('2d');
    const font = (item.weight ?? 600)+' '+fontSize+'px Helvetica, Arial, sans-serif';
    ctx.font = font;
    const textWidth = ctx.measureText(item.text).width;
    const w = Math.max(8,Math.ceil(Math.min(item.maxWidth ?? width-24,Math.max(item.minWidth ?? 0,textWidth+(item.action?32:8)))));
    const h = item.height ?? (item.action ? 44 : fontSize+12);
    image.width = w*2;
    image.height = h*2;
    ctx.scale(2,2);
    if (item.action && (!item.plain || item.focused)) {
      ctx.fillStyle = item.plain ? '#16131b' : item.primary ? '#162634' : '#fffcf8';
      ctx.strokeStyle = item.focused ? '#2676ad' : '#71818b';
      ctx.lineWidth = item.focused ? 3 : 1;
      ctx.beginPath();
      ctx.roundRect(2,2,w-4,h-4,h/2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = item.primary ? '#fff' : item.color ?? '#21303b';
    ctx.font = font;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (item.arrow) {
      const direction = item.arrow;
      ctx.strokeStyle = item.color ?? '#21303b';
      ctx.lineWidth = 1.65;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(w/2-direction*12,h/2);
      ctx.lineTo(w/2+direction*12,h/2);
      ctx.lineTo(w/2+direction*4,h/2-8);
      ctx.moveTo(w/2+direction*12,h/2);
      ctx.lineTo(w/2+direction*4,h/2+8);
      ctx.stroke();
    } else {
      ctx.fillText(item.text,w/2,h/2,w-(item.action?20:4));
    }
    const map = new T.CanvasTexture(image);
    map.colorSpace = T.SRGBColorSpace;
    const texture = {map,w,h};
    textures.set(key,texture);
    return texture;
  }
  const pool = [];
  function place(next) {
    const nextWidth = Math.max(1,canvas.clientWidth);
    const nextHeight = Math.max(1,canvas.clientHeight);
    if (width!==nextWidth || height!==nextHeight) {
      width = nextWidth;
      height = nextHeight;
      camera.left = -width/2;
      camera.right = width/2;
      camera.top = height/2;
      camera.bottom = -height/2;
      flash.scale.set(width,height,1);
      camera.updateProjectionMatrix();
    }
    targets = [];
    next.forEach((item,index)=>{
      let mesh = pool[index];
      const {map,w,h} = paint(item);
      if (!mesh) {
        mesh = new T.Mesh(geometry,new T.MeshBasicMaterial({map,transparent:true,depthTest:false,depthWrite:false,toneMapped:false}));
        pool.push(mesh);
        scene.add(mesh);
      } else {
        mesh.material.map = map;
      }
      mesh.visible = true;
      mesh.scale.set(w,h,1);
      mesh.position.set(item.x-width/2,height/2-item.y,0);
      mesh.userData.action = item.action;
      if (item.action) targets.push(mesh);
    });
    for (let i=next.length;i<pool.length;i++) pool[i].visible=false;
    for (const [key,{map}] of textures) {
      if (textures.size<=64) break;
      if (pool.some(mesh=>mesh.visible&&mesh.material.map===map)) continue;
      map.dispose();
      textures.delete(key);
    }
    scene.updateMatrixWorld(true);
  }
  return {
    place,
    render(renderer,opacity=0) {
      flash.visible = opacity>0;
      flash.material.opacity = opacity;
      const autoClear = renderer.autoClear;
      renderer.autoClear = false;
      renderer.render(scene,camera);
      renderer.autoClear = autoClear;
    },
    hit(event) {
      const rect = canvas.getBoundingClientRect();
      pointer.set((event.clientX-rect.left)/rect.width*2-1,1-(event.clientY-rect.top)/rect.height*2);
      ray.setFromCamera(pointer,camera);
      return ray.intersectObjects(targets)[0]?.object.userData.action;
    }
  };
}
