import { inflated, volume, shell } from "./mesh";
import { paint } from "./face";
import * as T from "three";
import { defaults } from "./data";
export const canvas = (n = 1000) =>
  Object.assign(document.createElement("canvas"), { width: n, height: n });
export function mask(path) {
  let c = canvas(),
    x = c.getContext("2d");
  x.fillStyle = "white";
  x.fill(new Path2D(path), "evenodd");
  return c;
}
function field(path) {
  let n = 512,
    c = canvas(n),
    x = c.getContext("2d");
  x.drawImage(mask(path), 0, 0, n, n);
  let a = x.getImageData(0, 0, n, n).data,
    src = Float32Array.from({ length: n * n }, (_, i) => a[4 * i + 3] / 255),
    res = new Float32Array(src.length);
  function blur(input, out, r) {
    for (let i = 0; i < n; i++) {
      let sum = 0;
      for (let j = -r; j < n; j++) {
        if (j + r < n) sum += input[i * n + j + r];
        if (j > r) sum -= input[i * n + j - r - 1];
        if (j >= 0) out[j * n + i] = sum / (2 * r + 1);
      }
    }
  }
  for (let [r, w] of [
    [60, 0.52],
    [24, 0.28],
    [8, 0.13],
    [2, 0.07],
  ]) {
    let b = src.slice(),
      tmp = new Float32Array(b.length);
    for (let i = 0; i < 3; i++) {
      blur(b, tmp, r);
      blur(tmp, b, r);
    }
    for (let i = 0; i < b.length; i++) res[i] += w * b[i];
  }
  let tex = new T.DataTexture(res, n, n, T.RedFormat, T.FloatType);
  tex.flipY = true;
  tex.minFilter = tex.magFilter = T.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}
export const vertexShader = `varying vec2 v;varying vec3 N;varying float front;
void main(){v=uv;front=normal.z;N=normalMatrix*normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
export const fragmentShader = `
varying vec2 v;varying vec3 N;varying float front;
uniform sampler2D fieldMap,tex,ramp,face;
uniform float ${Object.keys(defaults)
  .map((k) => k.replaceAll(" ", ""))
  .join(",")},t,amp,dir,depth;
uniform sampler2D shellMap;uniform mat3 normalMatrix; uniform float milkOpacity,baking,fullVinyl;uniform float env,soft;uniform int mode;
uniform vec2 mouse;
mat2 rot(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
float h(vec2 p){return texture2D(fieldMap,clamp(p,.001,.999)).r;}
void main(){
vec4 f=texture2D(tex,v);
float glass=0.;
if(depth>0.||baking>0.){
  glass=clamp(texture2D(shellMap,v).a-f.a,0.,1.);
}else if(f.a<.01)discard;
vec2 p=v-.5;
vec2 e=vec2(.004+Edgesoftness*.012,0);
vec2 g=vec2(h(v-e.xy)-h(v+e.xy),h(v-e.yx)-h(v+e.yx))/e.x*.14;
vec3 n=depth>0.?normalize(N):normalize(vec3(g*(.22+Curvature*1.6),1.));
float edge=1.-abs(n.z);
vec2 q=rot(Rotation*6.28)*(p+(.09+.26*Beveldepth)*n.xy*(.25+Reflection));
float a=t*6.283185;
vec2 d=rot(dir)*vec2(sin(a),cos(a)-1.)*amp;
if(mode==1)q=rot(a+sin(a)*amp+dir)*q;
if(mode==2)q*=1.+sin(a+dir)*amp*.35;
if(mode==3)q+=.08*amp*sin(length(p)*25.-a+dir);
if(mode==4)q.y+=amp*.14*sin(q.x*8.+a+dir);
if(mode==6)q+=d*.24;
if(mode==7)q+=rot(dir)*mouse*amp*.4;
q=rot(Flowdirection*6.28)*q*(.48+Noisescale*1.24)+Seed*9.-1.35;
if(mode==0)q+=d*.15;
float b=Lightdirection*6.28;
float w=Strength*(1.+Noisedetail*.65);
float m=q.y*6.-q.x*3.+w*(2.15*sin(q.x*5.+q.y*2.+b)+.77*sin(q.y*8.-q.x*4.+.6)+Noisedetail*sin(14.*q.x+5.*q.y));
float z=.5+.32*sin(m+b)+.18*cos(2.*m+q.x*5.+1.)+.12*sin(7.*q.x-3.*q.y);
z=mix(z,.5+.28*n.y,Roughness*.72);
z=(z-.5)*(Contrast*1.85+.22)*(.56+Metallic*.54)+Distribution+.36-Shadowdepth;
if(mode==5)z+=sin(a+dir)*amp*.38;
z+=.18*sin(12.*h(v)+q.y*3.)*edge;float rim=pow(edge,3.5-Beveldepth*2.);
z+=rim*.54;
vec3 c=texture2D(ramp,vec2(clamp(z,0.,1.),.5)).rgb;
c=mix(vec3(dot(c,vec3(.3,.6,.1))),c,Saturation*2.);
c+=Highlights*pow(max(0.,1.-abs(z-.83)),44.-Glossiness*35.)*(.25+Glossiness*.43);
c+=.25*pow(abs(sin(m+q.x*4.)),32.)*edge;c+=Rimlight*(rim+.52*(1.-smoothstep(.45,.52,h(v))))*vec3(.75,.95,1.);
c*=Brightness*2.;
if(depth>0.)c*=env*(.76+.24*smoothstep(-1.,soft,dot(n,normalize(vec3(cos(b),sin(b),.65)))));
float alpha=depth>0.||baking>0.?1.:f.a;
if((depth>0.||baking>0.)&&(glass>0.||fullVinyl>0.)){
  // The film bows across the opening and pulls taut at its heat seal.
  vec2 slope=g/(1.+length(g));
  vec2 bend=mat2(normalMatrix)*slope;
  vec3 film=normalize(n+vec3(bend*mix(.24,-.84,glass),0.));
  float fres=pow(1.-abs(film.z),2.);
  vec2 lightUV=rot(b-.48)*(film.xy+.32*p);
  float wave=.025*sin(16.*p.y+5.*p.x)+.016*sin(19.*p.x+8.*p.y);
  float strip=lightUV.y-.24+wave+.31*lightUV.x*lightUV.x;
  float softBox=exp(-85.*strip*strip);
  float gloss=exp(-2400.*strip*strip)*(1.-smoothstep(.08,.64,abs(lightUV.x+.14)));
  float bounce=exp(-200.*pow(abs(lightUV.y+.38+wave),2.));
  float contact=smoothstep(.22,.65,length(slope));
  float seal=pow(contact,6.)*glass;
  vec3 dye=texture2D(ramp,vec2(.56+.11*sin(m),.5)).rgb;
  vec3 tint=mix(vec3(.64,.85,.98),dye,.44+.23*contact);
  vec3 vinyl=mix(clamp(c,0.,1.),tint,.21+.79*glass);
  float shine=clamp((.26*softBox+.63*gloss+.12*bounce+.48*fres+.18*seal)*env*(.35+Glossiness),0.,.94);
  float density=mix(.56+.44*milkOpacity,milkOpacity,glass);
  alpha=mix(density,1.,clamp(shine+.34*seal+.38*fres,0.,1.));
  c=mix(vinyl,vec3(.97,.995,1.),shine/max(alpha,.01));
}
vec4 fc=texture2D(face,v);
if(front>0.){
  c=mix(c,fc.rgb,fc.a);
  alpha=mix(alpha,1.,fc.a);
}
gl_FragColor=vec4(c,alpha);}`;
export function engine(el, shared) {
  let renderer =
      shared ||
      new T.WebGLRenderer({
        canvas: el,
        alpha: true,
        antialias: true,
        preserveDrawingBuffer: true,
      }),
    scene = new T.Scene(),
    camera = new T.OrthographicCamera(-0.5, 0.5, 0.5, -0.5, 0.01, 20);
  camera.position.z = 3;
  let solid,
    key,
    perspective = new T.PerspectiveCamera(19, 1, 0.01, 20);
  perspective.position.z = 3;
  let prevFace,
    visible,
    u = {},
    set = (k, value) => ((u[k] ??= {}).value = value),
    tex = new T.CanvasTexture(canvas()),
    bar = canvas(512),
    ramp = new T.CanvasTexture(bar),
    face = new T.CanvasTexture(canvas(shared ? 384 : 1000)),
    last = "",
    palette = "";
  const shellMap = new T.CanvasTexture(canvas());
  set("shellMap", shellMap);
  set("tex", tex);
  set("ramp", ramp);
  set("face", face);
  set("depth", 0);
  set("mouse", new T.Vector2());
  let mat = new T.ShaderMaterial({
      uniforms: u,
      vertexShader,
      fragmentShader,
      transparent: true,
    }),
    plane = new T.PlaneGeometry(1, 1),
    mesh = new T.Mesh(plane, mat);
  scene.add(mesh);
  return {
    draw(
      p,
      t,
      size,
      mouse = [0, 0],
      state = p.states[p.index],
      three = false,
      squash = 0,
      spin = 0,
      baking = false,
      present,
    ) {
      if (!shared && el.width !== size) renderer.setSize(size, size, false);
      if (last !== p.path) {
        u.fieldMap?.value.dispose();
        set("fieldMap", field((last = p.path)));
        tex.image = mask(p.path);
        tex.needsUpdate = true;
      }
      set("baking", baking ? 1 : 0);
      set("milkOpacity", (p.milkOpacity ?? 34) / 100);
      set("fullVinyl", p.fullVinyl ? 1 : 0);
      if (three || baking) {
        const filled = shell(p.path).canvas;
        if (shellMap.image !== filled) {
          shellMap.image = filled;
          shellMap.needsUpdate = true;
        }
      }
      if (palette !== JSON.stringify(p.colors)) {
        palette = JSON.stringify(p.colors);
        let x = bar.getContext("2d"),
          g = x.createLinearGradient(0, 0, 512, 0);
        p.colors.forEach((s) => g.addColorStop(s.x, s.c));
        x.fillStyle = g;
        x.fillRect(0, 0, 512, 512);
        ramp.needsUpdate = true;
      }
      for (let k in defaults) set(k.replaceAll(" ", ""), p[k] / 100);
      set("t", (t / p.duration) * (p.seamless ? 1 : 0.73));
      set("mode", p.mode);
      set("amp", p.Intensity / 100);
      set("dir", p.Direction * 0.06283);
      u.mouse.value.set(...mouse);
      set("depth", three ? 1 : 0);
      set("env", 0.4 + p.Environment * 0.011);
      set("soft", 0.1 + p["Shadow softness"] * 0.01);
      if (three) {
        let k = [
          p.path,
          ...Object.keys(volume).map((k) => p[k]),
          p.Relief,
          p.Relief === "Decal"
            ? ""
            : JSON.stringify([p.visible, p.states[p.index]]),
        ].join("|");
        if (k !== key) {
          let next = inflated(p);
          solid?.dispose();
          solid = next;
          key = k;
        }
        mesh.geometry = solid;
      } else mesh.geometry = plane;
      mat.wireframe = three && p.View === "Wireframe";
      mesh.rotation.y = three ? (p.Orbit * Math.PI) / 180 + spin : 0;
      mesh.rotation.x = three ? (p.Tilt * Math.PI) / 180 : 0;
      mesh.rotation.z = (-p.Angle * Math.PI) / 180;
      mesh.scale.setScalar(p.Scale / 100);
      mesh.position.set(p.X / 100, -p.Y / 100, 0);
      if (state !== prevFace || visible !== p.visible) {
        paint(face.image, p.visible ? state : null);
        prevFace = state;
        visible = p.visible;
        face.needsUpdate = true;
      }
      mesh.scale.y *= 1 - squash;
      mesh.scale.x *= 1 + squash * 0.52;
      mesh.position.y -= squash * p.Gravity * 0.003;
      if (present) return present(renderer, mesh);
      renderer.render(
        scene,
        three && p.View === "Perspective" ? perspective : camera,
      );
    },
    mesh,
    renderer,
  };
}
