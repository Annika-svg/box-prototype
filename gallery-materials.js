import * as T from 'three';

const finishProperties = {
  metal: {color:'#b2b5b6',metalness:.93,roughness:.29},
  'holo-dark': {color:'#1b1b1b',metalness:.04,roughness:.65},
  'holo-light': {color:'#f2f0ed',metalness:.03,roughness:.62}
};

export function boxMaterials({finish,color}) {
  const base = finishProperties[finish] ?? {color,roughness:.72,metalness:0};
  const side = new T.MeshStandardMaterial(base);
  const top = side.clone();
  top.roughness += .06;
  const front = new T.MeshPhysicalMaterial({...base,envMapIntensity:1.14});
  return {front,faces:[side,side,top,side,front,side]};
}

const smooth = T.MathUtils.smoothstep;

function fitArtwork(texture,width,height,faceAspect) {
  const aspect = width/height/faceAspect;
  texture.repeat.set(Math.max(1,1/aspect),Math.max(1,aspect));
  texture.offset.set((1-texture.repeat.x)/2,(1-texture.repeat.y)/2);
}

export function applyFrontArtwork(front, image, design, anisotropy, faceAspect = 1) {
  const { finish, foilOnlyTitle } = design;
  if (finish === 'matte') {
    const map = new T.Texture(image);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = anisotropy;
    fitArtwork(map,image.width,image.height,faceAspect);
    map.needsUpdate = true;
    front.map = map;
    front.color.set('#ffffff');
    front.needsUpdate = true;
    return;
  }
  const {width,height} = image;
  const artwork = document.createElement('canvas');
  artwork.width = width;
  artwork.height = height;
  const ctx = artwork.getContext('2d',{willReadFrequently:true});
  ctx.drawImage(image,0,0,width,height);
  const pixels = ctx.getImageData(0,0,width,height);
  const mask = document.createElement('canvas');
  mask.width = width;
  mask.height = height;
  const maskCtx = mask.getContext('2d');
  const channels = maskCtx.createImageData(width,height);
  const metallicDesign = finish === 'metal';

  for (let i=0; i<pixels.data.length; i+=4) {
    const r = pixels.data[i], g = pixels.data[i+1], b = pixels.data[i+2];
    const high = Math.max(r,g,b), low = Math.min(r,g,b), chroma = high-low;
    const ink = Math.max(smooth(chroma,13,56),smooth(low,172,228));
    const metal = metallicDesign ? 1-ink : 0;
    const foil = finish === 'holo-light'
      ? Math.max(smooth(chroma,4,19),1-smooth(low,227,248))
      : smooth(chroma,4,19)*smooth(high,52,132);
    const row = Math.floor(i/4/width)/height;
    const foilMask = metallicDesign || (foilOnlyTitle && row > .23) ? 0 : foil;
    channels.data[i] = Math.round(foilMask*255);
    channels.data[i+1] = Math.round((metallicDesign
      ? T.MathUtils.lerp(.57,.25,metal)
      : T.MathUtils.lerp(.62,.13+row*.19,foilMask))*255);
    channels.data[i+2] = Math.round((metallicDesign ? metal*.92 : .04+foilMask*.55)*255);
    channels.data[i+3] = 255;
    if (metallicDesign) {
      for (let channel=0; channel<3; channel++) {
        const value = pixels.data[i+channel];
        // Preserve the brushed grain and embossed type while leaving room for moving reflections.
        pixels.data[i+channel] = Math.round(T.MathUtils.lerp(value,106+value*.66,metal*.84));
      }
    }
  }
  ctx.putImageData(pixels,0,0);
  maskCtx.putImageData(channels,0,0);
  const artworkMap = new T.CanvasTexture(artwork);
  artworkMap.colorSpace = T.SRGBColorSpace;
  artworkMap.anisotropy = anisotropy;
  const packedMap = new T.CanvasTexture(mask);
  packedMap.anisotropy = anisotropy;
  fitArtwork(artworkMap,width,height,faceAspect);
  fitArtwork(packedMap,width,height,faceAspect);
  Object.assign(front,{map:artworkMap,roughnessMap:packedMap,metalnessMap:packedMap,roughness:1,metalness:1});
  front.color.set('#ffffff');

  if (!metallicDesign) {
    Object.assign(front,{
      iridescence:1,iridescenceIOR:1.36,iridescenceMap:packedMap,
      iridescenceThicknessMap:packedMap,iridescenceThicknessRange:[150,575]
    });
    addFoilSheen(front);
  } else {
    front.onBeforeCompile = shader => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>',[
        'outgoingLight = mix(outgoingLight,diffuseColor.rgb,0.64*(1.0-metalnessFactor));',
        '#include <opaque_fragment>'
      ].join('\n'));
    };
  }
  front.needsUpdate = true;
}





function addFoilSheen(front) {
  front.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>',[
      'float foilMask = texture2D(iridescenceMap,vIridescenceMapUv).r;',
      'vec3 viewRay = normalize(vViewPosition);',
      'vec3 reflectionRay = reflect(-viewRay,normal);',
      'float phase = reflectionRay.x*3.1+reflectionRay.y*2.0+vIridescenceMapUv.y*2.6;',
      'vec3 spectrum = 0.55+0.45*cos(phase+vec3(0.0,2.094,4.188));',
      'float sheen = 0.12+0.32*pow(max(0.0,1.0-abs(reflectionRay.y+0.15)),2.0);',
      'outgoingLight = mix(outgoingLight,outgoingLight*0.68+spectrum*sheen,foilMask*0.70);',
      '#include <opaque_fragment>'
    ].join('\n'));
  };
}

export function makeFoilMaterial(reflections) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const context = canvas.getContext('2d');
  const pixels = context.createImageData(64,64);
  for (let y=0;y<64;y++) {
    for (let x=0;x<64;x++) {
      const i = (y*64+x)*4;
      pixels.data[i] = 255;
      pixels.data[i+1] = Math.round(92+57*Math.sin(x*.05+y*.087));
      pixels.data[i+2] = pixels.data[i+3] = 255;
    }
  }
  context.putImageData(pixels,0,0);
  const coating = new T.CanvasTexture(canvas);
  const foil = new T.MeshPhysicalMaterial({
    color:'#d4d9e8',metalness:.52,roughness:.26,envMap:reflections,envMapIntensity:.74,
    iridescence:1,iridescenceIOR:1.38,iridescenceMap:coating,
    iridescenceThicknessMap:coating,iridescenceThicknessRange:[155,610],
    clearcoat:.32,clearcoatRoughness:.24
  });
  addFoilSheen(foil);
  return foil;
}
