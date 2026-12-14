import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { engine, canvas } from "./engine";
import { presets } from "./data";
import { react, frame, clamp, smooth } from "./world";
import { paint } from "./face";
const V = (...a) => new T.Vector3(...a);
function add(parent, obj, x = 0, y = 0, z = 0) {
  parent.add(obj);
  obj.position.set(x, y, z);
  return obj;
}
function discard(g) {
  g.traverse((m) => {
    if (m.isInstancedMesh) m.dispose();
    m.geometry?.dispose();
    m.material?.map?.dispose();
    m.material?.dispose();
    for (let u of Object.values(m.material?.uniforms || {}))
      u.value?.dispose?.();
  });
  g.removeFromParent();
}
const mesh = (p, g, m, ...xyz) => add(p, new T.Mesh(g, m), ...xyz),
  box = (p, m, w, h, d, x, y, z, r = 0.06) =>
    mesh(p, new RoundedBoxGeometry(w, h, d, 3, r), m, x, y, z),
  disk = (p, m, r, h, ...xyz) =>
    mesh(p, new T.CylinderGeometry(r, r, h, 64), m, ...xyz);
function shadow(parent, r) {
  let c = canvas(128),
    ctx = c.getContext("2d"),
    g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "#000d");
  g.addColorStop(1, "#0000");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  let o = mesh(
    parent,
    new T.PlaneGeometry(2 * r, 2 * r),
    new T.MeshBasicMaterial({
      map: new T.CanvasTexture(c),
      transparent: true,
      depthWrite: false,
    }),
  );
  o.rotation.x = -Math.PI / 2;
  return o;
}
function rig(root, s) {
  if (s.type === "Iceberg") return icebergRig(root);
  let group = add(root, new T.Group()),
    metal = new T.MeshPhysicalMaterial({
      color: s.metal,
      metalness: ["Glass", "Plastic", "Matte", "Acrylic"].includes(s.finish)
        ? 0.05
        : s.reflect,
      roughness:
        s.finish === "Chrome"
          ? 0.05
          : s.finish === "Matte"
            ? 0.91
            : s.roughness,
      transparent: true,
      opacity: s.opacity * ({ Glass: 0.36, Acrylic: 0.64 }[s.finish] || 1),
      clearcoat: s.finish === "Plastic" ? 1 : 0,
    }),
    dark = new T.MeshStandardMaterial({ color: "#252835", metalness: 0.6 }),
    accent = new T.MeshStandardMaterial({
      color: s.accent,
      emissive: s.accent,
      emissiveIntensity: s.glow,
    }),
    H = s.height,
    L = s.length,
    type = s.type,
    balance = type === "Balance",
    lever = type === "Seesaw";
  if (s.finish === "Liquid") {
    let cc = canvas(256),
      ctx = cc.getContext("2d"),
      g = ctx.createLinearGradient(0, 0, 180, 180);
    presets[s.palette].forEach((v, i, a) =>
      g.addColorStop(i / (a.length - 1), v),
    );
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
    metal.map = new T.CanvasTexture(cc);
    metal.map.wrapS = metal.map.wrapT = T.RepeatWrapping;
    metal.color.set("#ffffff");
  }
  let beam = add(group, new T.Group(), 0, lever ? H - s.chain : H, 0),
    pivot = beam.position.y;
  if (balance || lever) {
    disk(group, dark, 0.94, 0.18, 0, 0.1, 0);
    disk(group, metal, 0.82, 0.16, 0, 0.23, 0);
    disk(group, accent, 0.72, 0.034, 0, 0.32, 0);
    box(
      group,
      metal,
      0.32,
      pivot,
      0.4,
      balance ? s.pivot : 0,
      pivot / 2,
      -0.18,
    );
  }
  if (balance || lever) {
    let width = 2 * L + (lever ? 1.8 : 0.24),
      depth = lever ? 1.6 : 0.24;
    box(beam, metal, width, s.beam, depth, 0, 0, 0, s.round);
    box(beam, accent, width - 0.15, 0.028, 0.02, 0, 0, depth / 2 + 0.002);
    for (let [r, m, z] of [
      [0.33, dark, 0.1],
      [0.26, metal, 0.19],
      [0.16, accent, 0.26],
      [0.071, dark, 0.32],
    ])
      disk(
        group,
        m,
        r,
        0.12,
        balance ? s.pivot : 0,
        pivot,
        z + (lever ? 0.69 : 0),
      ).rotation.x = Math.PI / 2;
  }
  let update = lever
    ? []
    : [-1, 1].map((d, j) => {
        if (balance)
          disk(beam, accent, 0.11, 0.32, d * L, 0, 0).rotation.x = Math.PI / 2;
        let pan = add(group, new T.Group()),
          R = s.radius * (d ? 1 : 1.55);
        let plate = (m, r, h, y) =>
          s.shape === "Round"
            ? disk(pan, m, r, h, 0, y, 0)
            : box(pan, m, 2 * r, h, R * 1.6, 0, y, 0, s.round);
        plate(metal, R, s.depth, -s.depth / 2);
        plate(dark, R * 0.94, 0.022, 0);
        plate(accent, R + 0.006, 0.032, -s.depth * 0.67);
        let cables = balance
          ? [0, Math.PI, Math.PI * 1.5].map((a) => {
              let base = V(0.98 * R * Math.cos(a), 0, 0.98 * R * Math.sin(a)),
                o = disk(group, metal, 0.017, 1);
              return (top) => {
                let b = base.clone().add(pan.position),
                  v = top.clone().sub(b);
                o.scale.y = v.length();
                o.position.copy(b).lerp(top, 0.5);
                o.quaternion.setFromUnitVectors(V(0, 1, 0), v.normalize());
              };
            })
          : [];
        return (w) => {
          pan.position.set(...w.pans[j]);
          cables.forEach((f) =>
            f(
              V(d * L, 0, 0)
                .applyEuler(beam.rotation)
                .add(beam.position),
            ),
          );
        };
      });
  return {
    group,
    update(w) {
      if (metal.map) metal.map.offset.x = w.t * 0.15;
      beam.rotation.z = w.angle;
      if (balance) {
        beam.position.x = s.pivot * (1 - Math.cos(w.angle));
        beam.position.y = H - s.pivot * Math.sin(w.angle);
      }
      update.forEach((f) => f(w));
    },
  };
}
export function stage(el) {
  let r = new T.WebGLRenderer({
      canvas: el,
      alpha: true,
      antialias: true,
      preserveDrawingBuffer: true,
    }),
    scene = new T.Scene(),
    camera = new T.PerspectiveCamera(32, 1, 0.05, 110),
    pm = new T.PMREMGenerator(r),
    room = new RoomEnvironment(),
    env = pm.fromScene(room, 0, 0.1, 100, { size: 32 });
  room.dispose();
  pm.dispose();
  scene.environment = env.texture;
  let ambient = add(scene, new T.HemisphereLight(0xffffff, 0x828bc4, 1.25));
  let keyLight = add(scene, new T.DirectionalLight(0xffffff, 2), 4, 7, 5);
  let rim = add(scene, new T.DirectionalLight(0x78b9ff), -2, 2, -4),
    perspective = camera,
    ortho = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 110),
    title = tag(scene);
  // Screen-space studio light, independent of orbit and camera projection.
  const backdrop = mesh(scene, new T.PlaneGeometry(2, 2), new T.ShaderMaterial({
    depthWrite: false,
    uniforms: { tint: { value: new T.Color() } },
    vertexShader: `varying vec2 v;
      void main(){ v = uv; gl_Position = vec4(position.xy, 1., 1.); }`,
    fragmentShader: `varying vec2 v;
      uniform vec3 tint;
      void main(){
        vec2 d = (v - vec2(.5,.46)) * vec2(1.45,1.9);
        float halo = exp(-3.8 * dot(d,d));
        gl_FragColor = vec4(tint * (.21 + 1.7 * halo) + vec3(.002,.009,.023)*halo, 1.);
        #include <colorspace_fragment>
      }`,
  }));
  backdrop.frustumCulled = false;
  backdrop.renderOrder = -100;
  let ground = disk(
    scene,
    new T.MeshStandardMaterial({ color: "#242631", roughness: 0.82, metalness: 0.24 }),
    4.86,
    0.24,
    0,
    -0.125,
    0,
  );
  const dryness = droughtSurface(ground.material);
  ground.scale.z = 0.78;
  let edge = disk(
    scene,
    new T.MeshStandardMaterial({ color: "#5d6577", metalness: 0.85 }),
    4.87,
    0.045,
    0,
    -0.22,
    0,
  );
  edge.scale.z = 0.78;
  let ring = mesh(
    scene,
    new T.RingGeometry(4.59, 4.603, 128),
    new T.MeshBasicMaterial({ color: "#6296c9" }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.scale.y = 0.78;
  shadow(scene, 1.65).position.y = 0.01;
  let optics = lens(r),
    localTime = 0,
    localConfig,
    gaze = 0,
    readings = [tag(scene), tag(scene)],
    victory = celebration(scene),
    climateView = surroundings(scene),
    garden = habitat(scene),
    weather = weatherLayer(scene),
    tags = [tag(scene), tag(scene), tag(scene)],
    models = [],
    machine,
    key,
    w,
    ray = new T.Raycaster(),
    hover = -1,
    drag = null,
    prev = 0;
  function render(
    c,
    t,
    now = t,
    width = el.clientWidth,
    height = el.clientHeight,
    alpha = false,
  ) {
    if (!width || !height) return;
    let k = JSON.stringify(c.scale);
    if (key !== k) {
      if (machine) discard(machine.group);
      machine = rig(scene, c.scale);
      key = k;
    }
    if (width !== el.width || height !== el.height)
      r.setSize(width, height, false);
    localTime = performance.now() / 1000;
    localConfig = c;
    w = frame(c, t);
    machine.update(w, now, c.scenery);
    const arctic = c.scale.type === "Iceberg";
    ground.visible = edge.visible = ring.visible = !arctic;
    garden(c, w);
    victory(w);
    weather(c, w);
    let peak = Math.max(0, ...w.actors.map((x) => x.pos[1] + x.size - 4.1)),
      cam = c.camera,
      yaw = (cam.yaw * Math.PI) / 180,
      pitch = (cam.pitch * Math.PI) / 180;
    let current = c.cues.filter((q) => q.time <= t && t < q.time + q.duration),
      shot = current.find((q) => q.track === 5),
      style = cam.preset;
    let ease = shot
      ? smooth((t - shot.time) * 3) *
        smooth((shot.time + shot.duration - t) * 3)
      : 0;
    if (arctic && cam.pitch === 14) pitch = 0.327;
    if (style === "Front") {
      yaw = 0;
      pitch = 0.025;
    }
    if (style === "Isometric") {
      yaw = 0.68;
      pitch = 0.58;
    }
    if (style === "Overhead") pitch = 1.48;
    if (style === "Cinematic") yaw += 0.33 * Math.sin(0.63 * t);
    if (shot?.action === "Orbit") yaw += ease * 0.64;
    camera = style === "Orthographic" ? ortho : perspective;
    camera.fov = cam.fov;
    camera.aspect = width / height;
    ambient.intensity = cam.ambient;
    keyLight.intensity = cam.key;
    rim.intensity = cam.rim;
    dryness.value = c.scenery === "Drought" ? 1 - w.health : 0;
    ground.material.color.set(cam.ground);
    if (!c.demo)
      ground.material.color.lerp(
        new T.Color("#15131c").lerp(new T.Color("#142339"), w.health),
        0.75,
      );
    scene.fog = cam.fog ? new T.FogExp2(cam.bg, cam.fog * 0.018) : null;
    if (!cam.auto) peak = 0;
    let dist =
        Math.max(
          (arctic ? 7.25 : 6.6) + peak,
          (arctic ? 11.8 : 10.4) / camera.aspect,
        ) /
        (0.5735 * cam.zoom),
      target = V(
        0,
        c.demo
          ? 1.72
          : (c.scale.type === "Balance" ? 1.65 : arctic ? 0.95 : 1.04) +
              peak * 0.78,
        0,
      );
    target.x += cam.x;
    target.y += cam.y;
    let focus = w.actors[cam.follow],
      factor =
        (style === "Close-up" ? 1.5 : 1) *
        (1 +
          (shot?.action === "Zoom"
            ? 0.42
            : shot?.action === "Wide"
              ? -0.25
              : 0) *
            ease);
    if (focus && (style === "Follow" || shot?.action === "Follow")) {
      let k = style === "Follow" ? 1 : ease;
      target.lerp(V(...focus.pos).add(V(0, 0.7, 0)), k);
      factor *= 1 + k * 0.8;
    }
    if (c.shake && w.fire && t - w.fire < 0.35)
      target.y += 0.08 * Math.sin(66 * t) * (1 - (t - w.fire) / 0.35);
    if (cam.auto && !c.demo && w.actors.length)
      factor +=
        0.055 *
        Math.max(
          ...w.actors.map((a) =>
            a.count > 0 ? Math.sin(a.count * Math.PI) : 0,
          ),
        );
    dist /= factor;
    ortho.top = dist * 0.287;
    ortho.bottom = -ortho.top;
    ortho.right = ortho.top * camera.aspect;
    ortho.left = -ortho.right;
    let caption = current.find((q) => q.action === "Title");
    title(caption?.text || "", V(0, 4.7, 0), { ...c.labels, font: 2 });
    camera.position
      .setFromSphericalCoords(dist, Math.PI / 2 - pitch, yaw)
      .add(target);
    camera.lookAt(target);
    camera.updateProjectionMatrix();
    readings.forEach((f, j) => {
      let actors = w.actors.filter((a) => a.contact && a.side === j),
        visible =
          actors.some((a) => a.count && t - a.reveal < c.labels.duration) &&
          !current.some((x) => x.action === "Hide labels") &&
          c.labels.style !== "Off" &&
          ["Digital", "Minimal"].includes(c.labels.style);
      let p = V(...w.pans[j]);
      p.z += c.scale.radius;
      p.y -= 0.14;
      if (c.labels.style === "Minimal") p.set(j ? 1 : -1, 4.45, 0);
      f(
        visible
          ? actors
              .reduce((n, a) => n + c.slots[a.i].weight * a.count, 0)
              .toFixed(c.labels.decimals) +
              " " +
              c.labels.unit
          : "",
        p,
        { ...c.labels, color: c.scale.accent },
      );
    });
    while (models.length > c.slots.length) {
      const m = models.pop();
      discard(m.body);
      discard(m.shadow);
      tags[models.length]("");
    }
    c.slots.forEach((slot, i) => {
      let p = slot.project,
        m = models[i];
      if (!m || m.p !== p || m.quality !== c.quality) {
        if (m) {
          discard(m.body);
          discard(m.shadow);
        }
        let body = add(scene, new T.Group());
        engine(el, r).draw(
          {
            ...p,
            Resolution:
              c.quality === "High" ? p.Resolution : Math.min(p.Resolution, 18),
          },
          0,
          512,
          [0, 0],
          p.states[p.index],
          true,
          0,
          0,
          false,
          (r, obj) => {
            obj.material.uniforms.bend = { value: 0 };
            obj.material.uniforms.soot = { value: 0 };
            obj.material.fragmentShader =
              "uniform float soot;" +
              obj.material.fragmentShader.replace(
                "vec4(c,alpha)",
                "vec4(mix(c,vec3(.09),soot*.75),alpha)",
              );
            obj.material.vertexShader =
              "uniform float bend;" +
              obj.material.vertexShader.replace(
                "vec4(position,1.)",
                "vec4(position.x + bend*(1.-uv.y)*(1.-uv.y),position.yz,1.)",
              );
            let g = obj.geometry;
            g.computeBoundingBox();
            let b = g.boundingBox,
              v = b.getSize(V()),
              scale = 1 / Math.max(v.x, v.y);
            obj.scale.setScalar(scale);
            obj.rotation.set(0, 0, 0);
            body.add(obj);
            obj.position.copy(b.getCenter(V())).multiplyScalar(-scale);
            obj.position.y = -b.min.y * scale;
            models[i] = m = {
              body,
              p,
              obj,
              quality: c.quality,
              shadow: shadow(scene, 0.78),
              h: v.y * scale,
            };
          },
        );
      }
      let a = { ...w.actors[i], pos: [...w.actors[i].pos] },
        phase =
          now *
            slot.speed *
            ({
              Bouncy: 4,
              Curious: 2.8,
              Shy: 1.9,
              Sleepy: 1.45,
              Chaotic: 5.5,
              Brave: 2.4,
              Dramatic: 3.64,
            }[slot.personality] || 2.8) +
          i * 2,
        held = drag?.i === i,
        size = a.size * (hover === i ? 1.06 : 1),
        pickup = held ? localTime - drag.time : 0;
      if (held && slot.bindings.Pickup) react(a, slot.bindings.Pickup, pickup);
      if (a.origin && a.jump >= 0 && slot.bindings.Release)
        react(a, slot.bindings.Release, w.t - a.jump);
      let lag = held ? clamp(drag.cur.x - drag.to.x, -1, 1) : 0;
      let squash = clamp(
        0.032 * Math.sin(phase) +
          (held
            ? 0.34 * Math.exp(-pickup * 17) - 0.16 - 0.11 * Math.abs(lag)
            : 0) +
          (a.squash || 0),
        -0.48,
        0.55,
      );
      m.obj.material.uniforms.soot.value = a.soot || 0;
      m.obj.material.uniforms.bend.value = held ? lag * 0.24 : a.roll * 0.15;
      m.body.position.set(...a.pos);
      if (held) {
        drag.cur.lerp(
          drag.to,
          1 - Math.exp(-18 * Math.max(0.015, localTime - prev)),
        );
        m.body.position.copy(drag.cur);
        m.body.position.y += 0.24 * smooth(pickup * 5);
      }
      m.body.scale.set(size * (1 + squash * 0.52), size * (1 - squash), size);
      m.body.rotation.z =
        (c.scale.type !== "Balance" && a.contact ? w.angle : 0) +
        0.045 * Math.sin(phase * 0.6) +
        (held ? clamp((drag.cur.x - drag.to.x) * 0.5, -0.4, 0.4) : 0) +
        (a.roll || 0);
      m.body.rotation.y =
        yaw * 0.65 +
        0.12 * Math.sin(phase * 0.55) +
        (a.event === "Lighter" || a.event === "Heavier"
          ? -0.29 * Math.sign(a.pos[0])
          : 0);
      m.shadow.visible = !a.swim;
      m.shadow.position.set(
        m.body.position.x,
        held ? 0.012 : (a.floor ?? a.pos[1]) + 0.015,
        m.body.position.z,
      );
      m.shadow.scale.setScalar(size * 0.85);
      let tp = m.body.position.clone();
      tp.y += m.h * size + c.labels.offset;
      if (c.labels.style === "Pan") {
        tp.y = a.floor - 0.2;
        tp.z += c.scale.radius;
      }
      tags[i](
        held || current.some((x) => x.action === "Hide labels")
          ? ""
          : a.caption,
        tp,
        i === w.winner ? { ...c.labels, color: "#b6ff78" } : c.labels,
      );
      let u = m.obj.material.uniforms,
        face = held
          ? slot.bindings.Pickup
            ? a.face
            : Math.abs(lag) > 0.64
              ? "OAO"
              : "OoO"
          : hover === i
            ? 1
            : a.event === "Waiting" && phase % 11 < 0.28 && now > 0.5
              ? 3
              : a.face;
      u.t.value = p.animate ? (now * (p.speed || 1)) / 24 : 0;
      let look = held ? Math.round(-lag * 25) : hover === i ? gaze : 0;
      if (face !== m.face || look !== m.look) {
        m.face = face;
        m.look = look;
        let st = p.states[face] || p.states[0];
        if (typeof face === "string")
          st = {
            ...st,
            parts: st.parts.map((x, j) => ({ ...x, Text: face[j] })),
          };
        if (look)
          st = {
            ...st,
            parts: st.parts.map((x, j) =>
              j === 1 ? x : { ...x, X: x.X + look },
            ),
          };
        paint(u.face.value.image, p.visible ? st : null);
        u.face.value.needsUpdate = true;
      }
    });
    prev = localTime;
    scene.background = alpha ? null : new T.Color(cam.bg);
    if (!alpha && !c.demo)
      scene.background.lerp(
        new T.Color("#13101c").lerp(new T.Color("#0b1c34"), w.health),
        0.78,
      );
    if (arctic && !alpha)
      scene.background = new T.Color(cam.bg).lerp(
        new T.Color("#112a4b"),
        0.26 + w.health * 0.4,
      );
    climateView(c, w, now);
    backdrop.visible = !alpha && !c.demo;
    if (backdrop.visible) backdrop.material.uniforms.tint.value.copy(scene.background);
    optics.draw(scene, camera, cam, dist, width, height);
  }
  function pick(e) {
    let b = el.getBoundingClientRect();
    ray.setFromCamera(
      {
        x: ((e.clientX - b.left) / b.width) * 2 - 1,
        y: 1 - ((e.clientY - b.top) / b.height) * 2,
      },
      camera,
    );
    let hit = ray.intersectObjects(models.map((m) => m.obj))[0];
    return models.findIndex((m) => m.obj === hit?.object);
  }
  function move(e) {
    hover = pick(e);
    if (hover >= 0) {
      let obj = models[hover].body.position.clone().project(camera),
        rect = el.getBoundingClientRect();
      gaze = Math.round(
        clamp(
          (((e.clientX - rect.left) / rect.width) * 2 - 1 - obj.x) * 9,
          -1,
          1,
        ) * 18,
      );
    }
    if (drag) {
      ray.ray.intersectPlane(drag.plane, drag.to);
      drag.to.sub(drag.offset);
      drag.to.y = Math.max(0, drag.to.y);
    }
    el.style.cursor = drag ? "grabbing" : hover >= 0 ? "grab" : "default";
  }
  function down(e) {
    let i = pick(e);
    if (i < 0) return -1;
    let cur = models[i].body.position.clone(),
      plane = new T.Plane().setFromNormalAndCoplanarPoint(
        camera.getWorldDirection(V()),
        cur,
      );
    drag = {
      i,
      time: performance.now() / 1000,
      cur,
      plane,
      to: cur.clone(),
      offset: ray.ray.intersectPlane(plane, V()).sub(cur),
    };
    return i;
  }
  function up() {
    if (!drag) return;
    let { i, to } = drag;
    drag = null;
    let side = +(to.x > 0),
      p = w.pans[side],
      start =
        Math.abs(to.x - p[0]) <
          localConfig.scale.radius * (localConfig.scale.snap ? 1.52 : 1) &&
        to.y > p[1] - (localConfig.scale.snap ? 0.65 : 0.12)
          ? ["Left", "Right"][side]
          : to.x < -1
            ? "West"
            : to.x > 1
              ? "East"
              : "Center";
    return {
      i,
      start,
      origin: to.toArray(),
      manualX: clamp(to.x, -3.45, 3.45),
    };
  }
  return {
    render,
    move,
    down,
    up,
    scene,
    get world() {
      return w;
    },
    dispose() {
      optics.dispose();
      discard(scene);
      env.dispose();
      r.dispose();
    },
  };
}
function tag(root) {
  let c = canvas(512);
  c.height = 108;
  let map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  let o = add(
    root,
    new T.Sprite(
      new T.SpriteMaterial({ map, depthTest: false, depthWrite: false }),
    ),
  );
  o.renderOrder = 50;
  let last = "";
  return (text, p, settings) => {
    o.visible = !!text;
    if (!text) return;
    o.position.copy(p);
    o.scale.set(1.86, 0.39, 1).multiplyScalar(settings.font);
    if (last === text + settings.color) return;
    last = text + settings.color;
    let ctx = c.getContext("2d");
    ctx.clearRect(0, 0, 512, 108);
    ctx.font = "54px Michroma";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    let width = Math.min(512, ctx.measureText(text).width + 74);
    ctx.fillStyle = "#080911ee";
    ctx.beginPath();
    ctx.roundRect(256 - width / 2, 0, width, 108, 52);
    ctx.fill();
    ctx.fillStyle = settings.color;
    ctx.fillText(text, 256, 51, 455);
    map.needsUpdate = true;
  };
}
function weatherLayer(scene) {
  let group = add(scene, new T.Group());
  let ripples = [0, 1, 2].map(() => {
    let o = mesh(
      group,
      new T.RingGeometry(0.93, 1, 48),
      new T.MeshBasicMaterial({ transparent: true, side: T.DoubleSide }),
    );
    o.rotation.x = -Math.PI / 2;
    return o;
  });
  let pool = [],
    n;
  function bit(x, y, z, w, h, d, color, angle = 0) {
    let o =
      pool[n++] ||
      mesh(
        group,
        new T.OctahedronGeometry(1, 1),
        new T.MeshStandardMaterial({ roughness: 0.38 }),
      );
    pool[n - 1] = o;
    o.visible = true;
    o.material.color.set(color);
    o.position.set(x, y, z);
    o.scale.set(w, h, d);
    o.rotation.set(0, 0, angle);
    return o;
  }
  return (c, w) => {
    n = 0;
    let t = w.t;
    ripples.forEach((o) => (o.visible = false));
    w.actors.forEach((a, i) => {
      let o = ripples[i],
        [x, y, z] = a.pos;
      o.visible = c.ripples && a.jump >= 0 && t >= a.land && t - a.land < 0.5;
      if (o.visible) {
        let p = 2 * (t - a.land);
        o.position.set(x, y + 0.028, z);
        o.scale.setScalar(0.38 + p * 0.78);
        o.material.opacity = 0.62 * (1 - p);
      }
      if (a.swim) {
        let u = t - a.land;
        for (let j = 0; j < 20; j++) {
          let v = u / (0.42 + 0.2 * Math.sin(j * 73));
          if (v >= 1) continue;
          let r = 0.42 + 0.61 * v;
          bit(
            x + Math.cos(j * 2.4) * r,
            w.water + 0.06 + 4 * v * (1 - v) * (0.48 + 0.65 * Math.sin(j * 39) ** 2),
            z + Math.sin(j * 2.4) * r,
            0.049,
            0.119,
            0.052,
            "#bffaff",
            Math.cos(j) * 0.4,
          );
        }
        o.visible = true;
        o.position.set(x, w.water + 0.086, z);
        o.scale.setScalar(0.52 + (u % 1.16) * 0.74);
        o.material.opacity = 0.75 * (1 - (u % 1.16) / 1.16);
      }
      if (a.particle !== "None")
        for (let j = 0; j < 10; j++)
          bit(
            x + Math.cos(j * 2.4 + t) * 0.85,
            y + 0.7 + Math.sin(j * 2.4 + t) * 0.8,
            z + 0.4,
            0.04,
            0.08,
            0.04,
            a.particle === "Stars" ? "#ffe160" : "#4dcbff",
            t,
          );
      if (c.stars && a.jump >= 0 && t >= a.land && t - a.land < 0.38)
        for (let k = 0; k < 8; k++) {
          let d = t - a.land;
          bit(
            x + (0.45 + d) * Math.cos(k * 3.9),
            y + d * (4 - 10 * d),
            z + (0.45 + d) * Math.sin(k * 3.9),
            0.048,
            0.09,
            0.04,
            "#ffec92",
            d * 6 + k,
          );
        }
      if (c.trails && a.flight != null && t - a.flight < 0.58)
        for (let k = 0; k < 9; k++)
          bit(
            x + Math.cos(k * 7) * 0.51,
            y + 0.4 - 0.18 * k,
            z + 0.32,
            0.035,
            0.16,
            0.03,
            "#ffec92",
          );
    });
    for (let i = n; i < pool.length; i++) pool[i].visible = false;
  };
}
function lens(renderer) {
  let target, pass;
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  return {
    draw(scene, cam, c, dist, width, height) {
      if (!c.bloom && !c.blur) {
        renderer.render(scene, cam);
        return;
      }
      if (!target) {
        target = new T.WebGLRenderTarget(width, height, {
          depthTexture: new T.DepthTexture(width, height),
        });
        target.texture.colorSpace = T.SRGBColorSpace;
        pass = new T.Mesh(
          new T.PlaneGeometry(2, 2),
          new T.ShaderMaterial({
            uniforms: {
              picture: { value: target.texture },
              depth: { value: target.depthTexture },
              settings: { value: new T.Vector4() },
              range: { value: new T.Vector3() },
            },
            vertexShader:
              "varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}",
            fragmentShader: `varying vec2 v;uniform sampler2D picture,depth;uniform vec4 settings;uniform vec3 range;
 void main(){
 float z=texture2D(depth,v).x;
 float d=range.z>.5?mix(range.x,range.y,z):range.x*range.y/(range.y-z*(range.y-range.x));
 float radius=smoothstep(.6,4.,abs(settings.z-d))*settings.y;
 vec4 base=texture2D(picture,v);
 vec3 glow=vec3(0.);
 vec4 sum=base;
 for(int i=0;i<16;i++){
 float a=float(i)*2.39996;vec2 p=vec2(cos(a)*settings.w,sin(a))*sqrt((float(i)+1.)/16.);
 sum+=texture2D(picture,v+p*.012*radius);
 vec3 hot=texture2D(picture,v+p*.026).rgb;
 glow+=max(vec3(0.),hot-.59);
 }
 gl_FragColor=sum/17.+vec4(glow*settings.x*.16,0.);
 #include <colorspace_fragment>
 }`,
          }),
        );
      }
      target.setSize(width, height);
      pass.material.uniforms.settings.value.set(
        c.bloom,
        c.blur,
        dist + c.focus,
        height / width,
      );
      pass.material.uniforms.range.value.set(
        cam.near,
        cam.far,
        cam.isOrthographicCamera ? 1 : 0,
      );
      renderer.setRenderTarget(target);
      renderer.render(scene, cam);
      renderer.setRenderTarget(null);
      renderer.render(pass, camera);
    },
    dispose() {
      target?.dispose();
      pass?.material.dispose();
      pass?.geometry.dispose();
    },
  };
}
const surface = (color, roughness = 0.74) =>
  new T.MeshStandardMaterial({ color, roughness, metalness: 0.32, flatShading: true });
function icebergRig(root) {
  const group = add(root, new T.Group()),
    deck = add(group, new T.Group());
  const pale = surface("#c5faff"),
    side = surface("#245486"),
    base = surface("#112949"),
    snow = surface("#f3ffff");
  const crackedIce = droughtSurface(pale);
  const peaks = [];
  const ocean = iceOcean(group);
  deck.scale.set(1.23, 1.14, 1.67);
  const tier = (parent, y, top, bottom, h, m, depth = 0.34) => {
    let geo = new T.CylinderGeometry(top, bottom, h, 14, 1),
      p = geo.attributes.position;
    for (let j = 0; j < p.count; j++) {
      let x = p.getX(j),
        z = p.getZ(j),
        a = Math.atan2(x, z),
        r = 1 + 0.046 * Math.sin(a * 5) + 0.043 * Math.cos(a * 4);
      p.setXYZ(j, x * r, p.getY(j), z * r * depth);
    }
    return mesh(parent, geo, m, 0, y, 0);
  };
  tier(deck, -0.07, 3.38, 3.49, 0.14, pale);
  tier(deck, -0.26, 3.49, 3.25, 0.25, side);
  tier(deck, -0.55, 3.25, 2.54, 0.34, base);
  tier(deck, -1.06, 2.54, 1.43, 0.68, base);
  for (let j = 0; j < 7; j++) {
    const h = [0.33, 0.68, 1.21, 0.86, 1.57, 0.64, 0.35][j],
      x = (j - 3) * 0.51;
    let peak = add(deck, new T.Group(), x, 0, -0.73);
    mesh(peak, new T.ConeGeometry(0.53, h, 5), pale, 0, h / 2, 0);
    mesh(peak, new T.ConeGeometry(0.203, h * 0.38, 5), snow, 0, h * 0.815, 0);
    peaks.push(peak);
  }
  return {
    group,
    update(w, now, scenery) {
      deck.position.y = w.deck;
      deck.rotation.z = w.angle;
      ocean(w, now, scenery);
      crackedIce.value = scenery === "Drought" ? 1 - w.health : 0;
      peaks.forEach(
        (p, j) => (p.scale.y = 0.12 + w.health * (1.02 + j * 0.045)),
      );
      pale.color.set("#254465").lerp(new T.Color("#5487ad"), w.health);
      snow.color.set("#bcdfff");
    },
  };
}
// Combine repeated opaque geometry while keeping local animation transforms.
function batchDetails(parent, geometry, material, nodes) {
  const instances = add(parent, new T.InstancedMesh(geometry, material, nodes.length));
  instances.frustumCulled = false;
  instances.instanceMatrix.setUsage(T.DynamicDrawUsage);
  const transforms = nodes.map((node) => {
    const group = node.parent === parent ? null : node.parent;
    node.removeFromParent();
    node.updateMatrix();
    return { node, group };
  });
  const matrix = new T.Matrix4();
  return () => {
    transforms.forEach(({node, group}, i) => {
      if (group) {
        group.updateMatrix();
        matrix.multiplyMatrices(group.matrix, node.matrix);
      } else {
        node.updateMatrix();
        matrix.copy(node.matrix);
      }
      instances.setMatrixAt(i, matrix);
    });
    instances.instanceMatrix.needsUpdate = true;
  };
}

// Shade cracks only on upward-facing surfaces. The gaps close as savings grow.
function droughtSurface(material) {
  const stress = { value: 0 };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.dryness = stress;
    shader.vertexShader = "varying vec3 soil;\n" + shader.vertexShader.replace(
      "#include <begin_vertex>", "#include <begin_vertex>\nsoil = vec3(position.xz,normal.y);");
    shader.fragmentShader = "varying vec3 soil; uniform float dryness;\n" +
      shader.fragmentShader.replace("#include <color_fragment>", `
        #include <color_fragment>
        if (dryness > .001 && soil.z > .7) {
          vec2 uvSoil = soil.xy * 1.8;
          uvSoil += .06*sin(uvSoil.yx*6.)+.015*sin(uvSoil.yx*19.);
          vec2 nearest = vec2(10.);
          for (int i=-1; i<=1; i++) for (int j=-1; j<=1; j++) {
            vec2 cell = floor(uvSoil)+vec2(float(i),float(j));
            vec2 offset = fract(sin(vec2(dot(cell,vec2(17.,31.)),dot(cell,vec2(53.,23.))))*937.5);
            vec2 delta = cell+.12+.76*offset-uvSoil;
            float d = dot(delta,delta);
            nearest.y = min(nearest.y,max(nearest.x,d));
            nearest.x = min(nearest.x,d);
          }
          float gap = nearest.y-nearest.x;
          float edge = smoothstep(.055*dryness,.055*dryness+.025,gap);
          vec3 clay = vec3(.34,.155,.063)*(.56+.42*nearest.x)*mix(.045,1.,edge);
          diffuseColor.rgb = mix(diffuseColor.rgb,clay,smoothstep(.0,.68,dryness));
        }`);
  };
  return stress;
}
function habitat(scene) {
  const group = add(scene, new T.Group()),
    trees = [],
    buds = [],
    fractures = [];
  const trunk = surface("#272533"),
    leaf = surface("#468647"),
    leaf2 = surface("#99c544"),
    petals = ["#98d9ff", "#d6f3ff", "#859afa"].map((c) => surface(c)),
    earth = surface("#0a0c12");
  function tree(x, z, h) {
    let g = add(group, new T.Group(), x, 0, z);
    g.scale.setScalar(h);
    mesh(g, new T.CylinderGeometry(0.045, 0.104, 1, 7), trunk, 0, 0.5, 0);
    for (let d of [-1, 1])
      disk(g, trunk, 0.04, 0.55, d * 0.16, 0.76, 0).rotation.z = -d * 0.68;
    for (let [dx, y, r] of [
      [-0.27, 1, 0.36],
      [0.25, 1.1, 0.38],
      [0, 1.35, 0.47],
    ]) {
      let ball = mesh(
        g,
        new T.DodecahedronGeometry(1),
        dx < 0 ? leaf : leaf2,
        dx,
        y,
        0,
      );
      trees.push({ ball, r });
    }
    shadow(g, 0.57).position.y = 0.012;
  }
  for (let d of [-1, 1]) {
    tree(d * 3.91, -0.76, 1.11);
    tree(d * 3.37, -1.96, 0.79);
    tree(d * 1.17, -2.78, 0.74);
  }
  const blade = new T.OctahedronGeometry(1),
    flower = new T.IcosahedronGeometry(0.075);
  for (let j = 0; j < 44; j++) {
    let a = j * 2.4,
      r = 4.05 + 0.43 * Math.sin(j * 3.73),
      x = r * Math.cos(a),
      z = r * Math.sin(a) * 0.78;
    if (Math.abs(Math.abs(x) - 3) < 0.66 && z > 0) continue;
    let g = add(group, new T.Group(), x, 0, z);
    for (let d of [-1, 1]) {
      let b = mesh(g, blade, leaf, d * 0.08, 0.1, 0);
      b.scale.set(0.07, 0.22, 0.07);
      b.rotation.z = -d * 0.74;
    }
    if (j % 3) {
      mesh(g, flower, petals[(j % 5) % 3], 0, 0.26, 0);
    }
    buds.push(g);
    if (j % 2)
      for (let k = 0; k < 3; k++) {
        const mark = mesh(
          group,
          blade,
          earth,
          x * 0.78 + k * 0.18,
          0.012,
          z * 0.78 + Math.sin(k * 3 + j) * 0.04,
        );
        mark.rotation.y = Math.sin(j + k) * 0.5;
        fractures.push(mark);
      }
  }
  const parts = buds.flatMap((bud) => bud.children);
  const batches = [leaf, ...petals].map((mat) =>
    batchDetails(group, mat === leaf ? blade : flower, mat, parts.filter((x) => x.material === mat)));
  batches.push(batchDetails(group, blade, earth, fractures));
  return (c, w) => {
    group.visible = !c.demo && c.scale.type !== "Iceberg";
    if (!group.visible) return;
    const h = c.scenery === "Drought" ? w.health ** 2 : w.health,
      t = w.t;
    const growth = (o) => {
      if (w.winner == null) return 0;
      const v =
        t -
        w.fire -
        0.83 -
        Math.hypot(o.position.x - w.source, o.position.z) / 4.2;
      return smooth(v / 0.19) * (1 - smooth((v - 0.25) / 0.8));
    };
    leaf.color.set("#252334").lerp(new T.Color("#174669"), h);
    leaf2.color.set("#433345").lerp(new T.Color("#428aaa"), h);
    if (c.scenery === "Drought") {
      leaf.color.lerp(new T.Color("#86492c"), 1-h);
      leaf2.color.lerp(new T.Color("#d29047"), 1-h*h);
    }
    trees.forEach(({ ball, r }, j) => {
      ball.scale.setScalar(
        r *
          (0.02 + smooth((h - 0.03) / 0.74) + growth(ball.parent) * 0.3) *
          (1 + 0.035 * Math.sin(t * 2 + j)),
      );
      ball.rotation.y = Math.sin(t + j) * 0.1;
    });
    buds.forEach((o, j) => {
      o.scale.setScalar(
        0.02 + smooth((h - 0.12 - (j % 6) * 0.08) * 3) + growth(o) * 0.8,
      );
      o.rotation.z = 0.16 * Math.sin(t * 2 + j);
    });
    fractures.forEach((o) =>
      o.scale.set(0.24, 0.006, 0.035).multiplyScalar(1 - smooth(h * 2)),
    );
    for (const update of batches) update();
  };
}

// Short celebration, positioned in world space so it also appears in exports.
function celebration(scene) {
  const group = add(scene, new T.Group()),
    halo = add(group, new T.Group()),
    crown = add(group, new T.Group());
  const mint = new T.MeshBasicMaterial({
      color: "#abff83",
      transparent: true,
      depthWrite: false,
    }),
    gold = new T.MeshBasicMaterial({
      color: "#fff49a",
      transparent: true,
      depthWrite: false,
    });
  const ring = mesh(halo, new T.RingGeometry(0.93, 1, 80), mint);
  ring.rotation.x = -Math.PI / 2;
  const sparkles = [];
  for (let j = 0; j < 14; j++) {
    const star = add(group, new T.Group());
    for (let d of [0, 1]) {
      const petal = mesh(
        star,
        new T.OctahedronGeometry(1),
        j % 2 ? mint : gold,
      );
      petal.scale.set(0.026, 0.11, 0.026);
      petal.rotation.z = (d * Math.PI) / 2;
    }
    sparkles.push(star);
  }
  for (let d of [-1, 0, 1]) {
    const leaf = mesh(
      crown,
      new T.OctahedronGeometry(1, 1),
      d ? mint : gold,
      d * 0.25,
      d ? 0 : 0.1,
      0,
    );
    leaf.scale.set(0.085, 0.218, 0.048);
    leaf.rotation.z = -d * 0.84;
  }
  const light = add(group, new T.PointLight(0x9cff72, 0, 4));
  const ripples = [0, 1].map(() => {
    const mat = new T.MeshBasicMaterial({
      color: "#a9ff81",
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
    });
    const o = mesh(group, new T.RingGeometry(0.97, 1, 160), mat);
    o.rotation.x = -Math.PI / 2;
    return o;
  });
  return (w) => {
    const age = w.t - w.fire,
      actor = w.actors[w.winner];
    group.visible = !!actor && age < 3.6;
    if (!group.visible) return;
    let [x, y, z] = actor.pos,
      fade = smooth(age / 0.28) * (1 - smooth((age - 2.65) / 0.95));
    let pulse = 4.2 * (age - 0.83);
    mint.opacity = gold.opacity = fade;
    light.position.set(x, actor.floor + 0.63, z + 0.8);
    light.intensity = fade * (1.9 + Math.sin(age * 7));
    halo.position.set(x, actor.floor + 0.04, z);
    halo.rotation.z = actor.slope || 0;
    halo.scale.setScalar(0.81 + 0.09 * Math.sin(age * 8));
    crown.position.set(x, y + actor.size + 0.9 + 0.055 * Math.sin(age * 5), z);
    crown.scale.setScalar(
      smooth((age - 0.12) / 0.45) * (1 + 0.12 * Math.sin(10 * age)),
    );
    sparkles.forEach((star, j) => {
      let f = (age * 0.7 + j * 0.37) % 1,
        a = j * 2.4 + age * 0.72;
      star.position.set(
        x + Math.cos(a) * (1 + f * 0.42),
        actor.floor + 0.23 + f * 2.4,
        z + Math.sin(a) * 0.78,
      );
      star.scale.setScalar(Math.sin(Math.PI * f) * (0.6 + (j % 3) * 0.29));
    });
    ripples.forEach((o, j) => {
      const radius = pulse - j * 0.4;
      o.visible = radius > 0.02 && radius < 8;
      if (!o.visible) return;
      o.position.set(w.source, 0.165, 0);
      o.scale.setScalar(radius);
      o.material.opacity = (j ? 0.32 : 0.82) * clamp(1 - radius / 8);
      const pos = o.geometry.attributes.position;
      for (let k = 0; k < pos.count; k++) {
        let xx = w.source + radius * pos.getX(k),
          zz = radius * pos.getY(k);
        pos.setZ(
          k,
          Math.pow(xx / 4.7, 2) + Math.pow(zz / 3.66, 2) > 1
            ? -0.3 / radius
            : 0,
        );
      }
      pos.needsUpdate = true;
    });
  };
}
// Evaluate the same wave functions in the vertex shader without streaming
// thousands of modified positions from the CPU on every frame.
function waveMotion(material, expression) {
  const wave = { value: new T.Vector2() };
  material.customProgramCacheKey = () => expression;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.wave = wave;
    shader.vertexShader = "uniform vec2 wave;\n" + shader.vertexShader.replace(
      "#include <begin_vertex>",
      `#include <begin_vertex>
       transformed.z = ${expression};`,
    );
  };
  return wave.value;
}
function iceOcean(group) {
  // One continuous water surface. Analytic slopes keep reflections smooth
  // without a second render pass or a per-frame geometry upload.
  const ocean = new T.Vector3();
  const sea = mesh(group, new T.PlaneGeometry(46, 46, 132, 132),
    new T.ShaderMaterial({
      uniforms: { ocean: { value: ocean } },
      transparent: true,
      vertexShader: `
        uniform vec3 ocean;
        varying vec3 water;
        varying vec2 slope;
        void swell(vec2 k, float speed, float amplitude, inout float height) {
          float phase = dot(k,position.xy)+speed*ocean.x;
          height += amplitude*sin(phase);
          slope += amplitude*k*cos(phase);
        }
        void main(){
          float height = 0.;
          slope = vec2(0.);
          swell(vec2(.84,1.8),.9,.038,height);
          swell(vec2(-1.6,2.4),-.73,.021,height);
          swell(vec2(.35,4.2),1.3,.011,height);
          swell(vec2(2.1,5.1),-.94,.006,height);
          water = (modelMatrix*vec4(position.xy,height*(1.+ocean.z),1.)).xyz;
          gl_Position = projectionMatrix*viewMatrix*vec4(water,1.);
        }`,
      fragmentShader: `
        uniform vec3 ocean;
        varying vec3 water;
        varying vec2 slope;
        void main(){
          vec2 p = water.xz;
          float t = ocean.x;
          float ripple = sin(p.y*18.+p.x*3.+t*1.6+sin(p.x*4.+t))*.018
                       + sin(p.y*29.-p.x*6.-t*1.8)*.009;
          vec3 n = normalize(vec3(-slope.x,1.,slope.y+ripple));
          vec3 v = normalize(cameraPosition-water);
          vec3 r = reflect(-v,n);
          float fresnel = pow(1.-clamp(dot(n,v),0.,1.),3.);
          float coast = length(p/vec2(3.75,1.73))-1.+ripple*2.;
          float shallows = exp(-3.8*abs(coast));
          float glint = pow(max(0.,dot(r,normalize(vec3(-.25,.44,-1.)))),75.);
          float streak = pow(max(0.,dot(r,normalize(vec3(.44,.28,-1.)))),155.);
          vec3 col = mix(vec3(.002,.013,.046),vec3(.006,.078,.17),ocean.y);
          col += vec3(.016,.11,.21)*fresnel + vec3(.025,.25,.32)*shallows;
          col += vec3(.25,.55,.8)*(glint*.65+streak*.56);
          col += vec3(.22,.6,.76)*pow(shallows,7.)*smoothstep(-.02,.04,ripple+slope.y);
          float alpha = 1.-smoothstep(5.3,14.,length(p));
          gl_FragColor = vec4(col,alpha);
          #include <colorspace_fragment>
        }`,
    }));
  sea.rotation.x = -Math.PI / 2;
  const ice = surface("#6fa3c9"),
    rim = surface("#245282");
  const floes = [0, 1, 2].map(() => {
    let g = add(group, new T.Group());
    mesh(g, new T.CylinderGeometry(0.87, 0.93, 0.12, 9), ice, 0, -0.06, 0);
    mesh(g, new T.CylinderGeometry(0.93, 0.71, 0.24, 9), rim, 0, -0.24, 0);
    return g;
  });
  const shards = Array.from({ length: 26 }, (_, j) => {
    let a = j * 2.399,
      r = 4.72 + 0.93 * Math.sin(j * 13.9);
    let o = mesh(
      group,
      new T.DodecahedronGeometry(1),
      ice,
      Math.cos(a) * r,
      0,
      Math.sin(a) * r * 0.82,
    );
    o.visible = o.position.z < 1.6 || Math.abs(o.position.x) > 4.4;
    return o;
  });
  return (w, t, scenery) => {
    const h = w.health;
    const surge = scenery === "Rising Seas" ? 1 - h : 0;
    ocean.set(t, h, surge);
    sea.position.y = w.water;
    floes.forEach((g, i) => {
      let a = w.actors[i];
      if (!a) {
        g.visible = false;
        return;
      }
      g.visible = a.side < 0 && !a.swim && a.land <= t;
      g.position.set(a.pos[0], a.floor, a.pos[2]);
      g.rotation.y = t * 0.1 + i;
    });
    shards.forEach((o, j) => {
      o.position.y = sea.position.y + 0.038 * Math.cos(t * 2 + j);
      o.scale
        .set(0.36, 0.19, 0.28)
        .multiplyScalar((0.54 + 0.43 * Math.sin(j * 35)) * (0.4 + h));
      o.rotation.y = t * 0.14 + j;
    });
  };
}

function surroundings(scene) {
  const sea = add(scene, new T.Group()),
    fire = add(scene, new T.Group());
  const geo = new T.RingGeometry(0.001, 21, 128, 48);
  const surf = mesh(
    sea,
    geo,
    new T.MeshStandardMaterial({
      color: "#0a2348",
      metalness: 0.35,
      roughness: 0.27,
      flatShading: true,
    }),
  );
  const wave = waveMotion(surf.material,
    "(0.035+0.08*wave.y)*sin(2.4*position.x+wave.x*2.)*cos(1.7*position.y-wave.x*2.)+0.028*cos(4.*position.y+wave.x)");
  surf.rotation.x = -Math.PI / 2;
  const foam = Array.from({ length: 26 }, (_, j) => {
    const o = mesh(
      sea,
      new T.RingGeometry(0.994, 1, 36, 1, j * 2.39, 0.18 + (j % 5) * 0.1),
      new T.MeshBasicMaterial({
        color: "#68acdf",
        transparent: true,
        opacity: 0.57,
      }),
      0,
      0.081,
      0,
    );
    o.rotation.x = -Math.PI / 2;
    return o;
  });
  const coal = surface("#191727"),
    red = new T.MeshBasicMaterial({ color: "#cb382b" }),
    amber = new T.MeshBasicMaterial({ color: "#ff803e" }),
    hot = new T.MeshBasicMaterial({ color: "#ffd299" });
  const sparks = [],
    flames = [],
    flame = new T.ConeGeometry(1, 1, 6),
    ash = new T.OctahedronGeometry(0.034);
  for (let j = 0; j < 39; j++) {
    let a = Math.PI * (j / 38),
      x = 4.55 * Math.cos(a),
      z = -3.13 * Math.sin(a) - 0.34;
    const g = add(fire, new T.Group(), x, 0, z);
    if (j % 4 === 0) {
      const h = 1.2 + 0.65 * Math.sin(j * 4);
      disk(fire, coal, 0.079, h, x, h / 2, z);
      mesh(fire, new T.ConeGeometry(0.51, 1.35, 7), coal, x, h, z);
    }
    for (let k = 0; k < 3; k++) {
      const h = [1, 0.69, 0.36][k];
      const o = mesh(g, flame, [red, amber, hot][k], 0, h * 0.5, k * 0.12);
      o.scale.set(0.32 - k * 0.074, h, 0.28 - k * 0.05);
    }
    flames.push(g);
    sparks.push(mesh(fire, ash, j % 2 ? amber : hot, x, 0, z));
  }
  const layers = flames.flatMap((g) => g.children);
  const batches = [red, amber, hot].map((mat) =>
    batchDetails(fire, flame, mat, layers.filter((x) => x.material === mat)));
  for (const mat of [amber, hot])
    batches.push(batchDetails(fire, ash, mat, sparks.filter((x) => x.material === mat)));
  const light = add(fire, new T.PointLight(0xff6315, 0, 12), 0, 2, -1);
  return (c, w, time) => {
    sea.visible = c.scenery === "Rising Seas" && c.scale.type !== "Iceberg";
    fire.visible = c.scenery === "Bushfire";
    let stress = 1 - w.health;
    if (sea.visible) {
      sea.position.y = -0.65 + stress * 1.17;
      wave.set(time, stress);
      foam.forEach((o, j) => {
        let r = 3.5 + (j % 11) * 0.74 + 0.39 * Math.sin(time + j);
        o.scale.set(r, r * 0.8, 1);
        o.rotation.z = time * 0.1;
      });
    }
    if (fire.visible) {
      const power = 0.04 + stress * 1.54;
      light.intensity = power * (15 + 3 * Math.sin(time * 8));
      flames.forEach((g, j) => {
        const h =
          power *
          (1.18 +
            0.64 * Math.sin(j * 9 + time * 5) +
            0.22 * Math.cos(time * 10 + j));
        g.scale.set(0.8 + stress * 0.45, h, 1);
        g.rotation.z = 0.13 * Math.sin(time * 5 + j * 0.7) - 0.14;
        const f = (time * 0.53 + j * 0.618) % 1,
          o = sparks[j];
        o.position.set(
          g.position.x + f * 0.42,
          power * (0.6 + f * 2.8),
          g.position.z + 0.2,
        );
        o.scale.setScalar((1 - f) * power);
      });
      for (const update of batches) update();
    }
    if (scene.background && c.scenery === "Drought")
      scene.background.lerp(new T.Color("#55321e"), stress * 0.86);
    if (scene.background && (fire.visible || c.scenery === "Rising Seas"))
      scene.background.lerp(
        new T.Color(fire.visible ? "#361923" : "#0b2445"),
        0.27 + stress * 0.62,
      );
  };
}
