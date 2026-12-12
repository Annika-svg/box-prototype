import * as T from 'three';

export function frostPumpFan(root) {
  const panel=root.getObjectByName(T.PropertyBinding.sanitizeNodeName('Squishy · milchig-transparenter Lüftereinsatz'));
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=256;
  const ctx=canvas.getContext('2d');
  ctx.translate(128,128);
  const frost=ctx.createRadialGradient(-40,-52,12,0,0,137);
  frost.addColorStop(0,'#f2fff0');
  frost.addColorStop(.79,'#c7e5c4');
  frost.addColorStop(1,'#e9f4e3');
  ctx.fillStyle=frost;
  ctx.fillRect(-128,-128,256,256);
  ctx.strokeStyle='#edf9ec';
  ctx.lineWidth=6;
  ctx.beginPath();ctx.arc(0,0,121,0,2*Math.PI);ctx.stroke();
  ctx.fillStyle='#809b83';
  for(let i=0;i<3;i++) {
    ctx.beginPath();
    ctx.moveTo(-8,-3);
    ctx.bezierCurveTo(-58,-12,-91,-51,-57,-73);
    ctx.bezierCurveTo(-17,-99,13,-55,13,-9);
    ctx.fill();
    ctx.rotate(2*Math.PI/3);
  }
  ctx.beginPath();ctx.arc(0,0,18,0,2*Math.PI);ctx.fill();
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  const geometry=panel.geometry.clone();
  geometry.computeBoundingBox();
  const {min,max}=geometry.boundingBox;
  const vertices=geometry.attributes.position;
  const uv=new Float32Array(vertices.count*2);
  for(let i=0;i<vertices.count;i++) {
    uv[i*2]=(vertices.getX(i)-min.x)/(max.x-min.x);
    uv[i*2+1]=(vertices.getY(i)-min.y)/(max.y-min.y);
  }
  geometry.setAttribute('uv',new T.BufferAttribute(uv,2));
  panel.geometry=geometry;
  panel.position.z+=.023;
  panel.material=new T.MeshPhysicalMaterial({
    map,color:'#f2fff0',transmission:.24,roughness:.43,thickness:.15,
    ior:1.36,clearcoat:.22,clearcoatRoughness:.35,side:T.DoubleSide
  });
}
