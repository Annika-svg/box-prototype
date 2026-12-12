import * as T from 'three';

export function makeDiscoveryPrize(id, simplified = false) {
  const shape = new T.Group();
  function part(geometry,color,x,y,z,scale) {
    const mesh = new T.Mesh(geometry,new T.MeshStandardMaterial({color,roughness:.48}));
    mesh.position.set(x,y,z);
    if (scale) mesh.scale.set(...scale);
    mesh.castShadow = true;
    shape.add(mesh);
    return mesh;
  }
  if (id === 'heat-pump') {
    part(new T.BoxGeometry(1.15,.88,.57),'#e8ddd3',0,.54,0);
    part(new T.CylinderGeometry(.33,.33,.045,32),'#414857',-.15,.54,.30).rotation.x = Math.PI/2;
    for (let i=0;i<(simplified ? 0 : 6);i++) {
      const angle = i*Math.PI/3;
      part(new T.BoxGeometry(.105,.22,.025),'#abb5ba',-.15+Math.sin(angle)*.14,.54+Math.cos(angle)*.14,.33).rotation.z = -angle+.35;
    }
    part(new T.BoxGeometry(.14,.035,.02),'#24556d',.38,.75,.30);
  } else {
    part(new T.SphereGeometry(.5,32,20),'#c83349',0,.59,0,[.84,1.04,.74]);
    for (let i=0;i<(simplified ? 0 : 21);i++) {
      const ring = Math.floor(i/7);
      const angle = (i%7)*Math.PI*2/7+ring*.4;
      const radius = [.32,.415,.38][ring];
      part(new T.SphereGeometry(.021,7,5),'#ffd990',Math.sin(angle)*radius,.36+ring*.22,Math.cos(angle)*radius*.87,[.88,1.28,.82]);
    }
    for (let i=0;i<5;i++) {
      const angle = i*Math.PI*2/5;
      const leaf = part(new T.SphereGeometry(.24,14,9),'#36724b',Math.sin(angle)*.14,1.04,Math.cos(angle)*.14,[.36,.16,1.1]);
      leaf.rotation.y = angle;
    }
  }
  return shape;
}

export function discoveryCover(card) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const heat = card.id === 'heat-pump';
  ctx.fillStyle = heat ? '#754724' : '#a9c688';
  ctx.fillRect(0,0,512,512);
  ctx.fillStyle = heat ? '#fff7ed' : '#233d25';
  ctx.font = 'bold 43px Arial';
  ctx.textAlign = 'center';
  ctx.fillText(card.name,256,102,460);
  if (heat) {
    ctx.fillStyle = '#e8ddd3';
    ctx.fillRect(111,208,290,168);
    ctx.fillStyle = '#414857';
    ctx.beginPath(); ctx.arc(205,291,65,0,Math.PI*2); ctx.fill();
    for(let i=0;i<6;i++){
      ctx.beginPath(); ctx.moveTo(205,291);
      ctx.arc(205,291,58,i*Math.PI/3,(i+.38)*Math.PI/3);
      ctx.fillStyle='#aab4b8';ctx.fill();
    }
    ctx.fillStyle='#24556d';ctx.fillRect(328,249,42,12);
  } else {
    ctx.fillStyle='#c83349';
    ctx.beginPath();ctx.ellipse(256,304,98,110,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#36724b';
    ctx.beginPath();ctx.ellipse(256,208,83,22,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#ffd990';
    for(let row=0;row<4;row++)for(let col=0;col<4;col++){
      ctx.beginPath();ctx.ellipse(205+col*33+(row%2)*8,250+row*36,4,7,0,0,Math.PI*2);ctx.fill();
    }
  }
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  return new T.MeshStandardMaterial({map,roughness:.7});
}
