import { init, shapes, presets, stops } from "./data";
import { upgradeFaces } from "./face";
export const clamp = (n, a = 0, b = 1) => Math.min(b, Math.max(a, n)),
  smooth = (n) => clamp(n) ** 2 * (3 - 2 * clamp(n));
function sameDesign(x, p) {
  return x === p || (x.name === p.name && x.path === p.path &&
    JSON.stringify(x.colors) === JSON.stringify(p.colors) &&
    JSON.stringify(x.states) === JSON.stringify(p.states));
}

export function refreshWeights(scene, lib) {
  return { ...scene, slots: scene.slots.map((slot) => {
    const project = lib.find((p) => sameDesign(slot.project, p));
    if (!project || project.weight === slot.project.weight) return slot;
    return { ...slot, project: { ...slot.project, weight: project.weight },
      weight: project.weight ?? slot.weight };
  }) };
}

export function library(p, projects = {}) {
  let a = Object.values(projects).map((x) => upgradeFaces(x));
  const match = a.findIndex((x) => sameDesign(x, p));
  if (match < 0) a.push(p);
  else a[match] = p;
  for (let [shape, preset] of [
    ["Heart", "Bewusster Konsum"],
    ["Flower", "Ernährung"],
    ["Blob", "Strom"],
  ])
    if (!Object.keys(projects).length && a.length < 3)
      a.push({
        ...init,
        name: shape,
        shape,
        preset,
        path: shapes[shape],
        colors: stops(presets[preset]),
      });
  return a;
}
export const scaleTypes = ["Balance", "Seesaw", "Iceberg"];
export function uniqueStarts(slots) {
  const used = new Set();
  const reserved = new Set(slots.map((a) => a.start));
  return slots.map((a, i) => {
    if (!directions.includes(a.start)) return a;
    if (!used.has(a.start)) {
      used.add(a.start);
      return a;
    }
    const start = Object.keys(ground).find((x) => !reserved.has(x));
    reserved.add(start);
    return { ...a, start };
  });
}
// Upgrade only the original untouched sizing preset, keeping custom curves.
function sizeCurve(s) {
  return s.mapping === "Logarithmic" && s.min === 1 && s.max === 100 &&
    s.small === 1 && s.large === 2 && s.power === 2
    ? "Proportional" : s.mapping;
}
export function restoreScene(c) {
  return {
    ...c,
    goal: Math.max(1, Number(c.goal) || 100),
    labels: { ...c.labels, unit: "kg CO₂" },
    cues: c.cues.filter((q) => q.track !== 4),
    effects: [],
    scale: {
      ...c.scale,
      mapping: sizeCurve(c.scale),
      type: scaleTypes.includes(c.scale.type) ? c.scale.type : "Balance",
    },
    slots: uniqueStarts(c.slots),
  };
}
export function fresh(lib, demo = false) {
  let pool = [...lib];
  return {
    quality: "Balanced",
    sound: false,
    trails: true,
    shake: true,
    ripples: true,
    stars: true,
    goal: 100,
    name: "Balance 01",
    duration: 10,
    seed: 42,
    scale: {
      type: "Balance",
      shape: "Round",
      finish: "Metal",
      palette: "Oil Slick",
      reflect: 0.86,
      opacity: 1,
      glow: 0.3,
      round: 0.06,
      link: true,
      metal: "#8792ab",
      accent: "#83cfff",
      length: 2.24,
      height: 3.72,
      chain: 2.52,
      radius: 1.04,
      depth: 0.17,
      beam: 0.16,
      roughness: 0.27,
      friction: 0.5,
      rotation: 1,
      pivot: 0,
      tilt: 18,
      gravity: 10,
      damping: 5,
      sensitivity: 1,
      launch: 1,
      mode: "Playful",
      slow: true,
      elastic: 0.26,
      spring: 34,
      bounce: 1,
      min: 1,
      max: 100,
      small: 1,
      large: 2,
      mapping: "Proportional",
      power: 2,
      snap: true,
    },
    camera: {
      bloom: 0,
      blur: 0,
      focus: 0,
      preset: "Perspective",
      follow: 0,
      ambient: 1.25,
      key: 2,
      rim: 1,
      fog: 0,
      fov: 32,
      ground: "#242631",
      auto: true,
      x: 0,
      y: 0,
      bg: "#12131a",
      zoom: 1,
      yaw: 0,
      pitch: 14,
    },
    slots: [0, 1, 2].map((i) => {
      if (!pool.length) pool = [...lib];
      const project = pool.splice(
        demo ? 0 : Math.floor(Math.random() * pool.length),
        1,
      )[0];
      return {
        project,
        weightLock: false,
        bindings: {},
        description: "",
        distance: 1,
        name: project.name,
        weight: project.weight ?? [8, 76, 32][i],
        start: demo
          ? ["Left", "Right", "Center"][i]
          : ["West", "East", "Center"][i],
        lock: false,
        expression: 0,
        speed: 1,
        reaction: 1,
        personality: ["Curious", "Bouncy", "Shy"][i],
      };
    }),
    labels: {
      style: "Floating",
      font: 1,
      color: "#ffffff",
      offset: 0.34,
      delay: 0.55,
      duration: 7,
      decimals: 1,
      unit: "kg CO₂",
      count: true,
    },
    cues: demo ? [] : sequence(),
    effects: [],
  };
}
export const ground = {
  West: [-3.1, 0, 1.9],
  East: [3.1, 0, 1.9],
  Center: [0, 0, 1.95],
};
export const directions = ["Left", "Right"];
export const tracks = [
  "A",
  "B",
  "C",
  "Scale",
  "Environment",
  "Camera",
  "Text",
  "Audio",
];
export const cue = (track, action, time, duration = 0.9) => ({
  track,
  action,
  time,
  duration,
});
export const sequence = () => [
  cue(0, "Left", 0.65),
  cue(1, "Right", 3.1),
  cue(3, "Compare", 5.35),
  cue(2, "Cheer", 6.25, 1.65),
];
export function magnitude(s, m, heaviest = s.max) {
  if (s.mapping === "Proportional") {
    // Scale volume with savings. Keep tiny and zero-weight actors draggable.
    if (heaviest <= 0) return 1.18;
    return Math.max(0.48, s.large * Math.cbrt(Math.max(0, m) / heaviest));
  }
  let a = Math.max(0.001, s.min),
    b = Math.max(a, s.max),
    x = b > a ? clamp((m - a) / (b - a)) : 0;
  if (s.mapping === "Fixed") return 1.18;
  if (b > a)
    switch (s.mapping) {
      case "Logarithmic":
        x = Math.log(clamp(m, a, b) / a) / Math.log(b / a);
        break;
      case "Cube root":
        x =
          (Math.cbrt(clamp(m, a, b)) - Math.cbrt(a)) /
          (Math.cbrt(b) - Math.cbrt(a));
        break;
      case "Custom":
        x = x ** s.power;
    }
  return s.small + (s.large - s.small) * x;
}
const revealProgress = (elapsed) => smooth(elapsed / 0.65);
const cache = new WeakMap();
function initial(c) {
  return {
    health: 0.5,
    saved: 0,
    angle: 0,
    v: 0,
    swing: 0,
    sv: 0,
    t: -1 / 60,
    tick: -1,
    actors: uniqueStarts(c.slots).map((x, i) => ({
      i,
      place: x.start,
      land: 0,
      from: x.start,
      jump: -1,
      end: -1,
      reveal: Infinity,
      flight: null,
    })),
    loads: [0, 0],
    compare: Infinity,
    launched: false,
  };
}
const ring = (u, k = 8) => (u < 0 ? 0 : Math.sin(u * 19) * Math.exp(-k * u));
function step(c, w, t) {
  const s = c.scale,
    dt = 1 / 60,
    actors = w.actors,
    loads = [0, 0],
    torque = [0, 0],
    labels = c.labels,
    at = (x) => x.time <= t + 1e-7 && x.time > t - dt + 1e-7;
  w.t = t;
  function jump(a, dest, dur, height, origin) {
    if (
      directions.includes(dest) &&
      actors.some((b) => b !== a && b.place === dest)
    )
      return false;
    a.from = a.place;
    a.place = dest;
    a.jump = t;
    a.end = t + dur;
    a.height = height;
    a.origin = origin;
    a.land = a.end;
    return true;
  }
  for (let x of c.cues.filter(at)) {
    let a = actors[x.track];
    if (a && (directions.includes(x.action) || ground[x.action])) {
      if (!jump(a, x.action, x.duration, x.origin ? 0.08 : 1.25, x.origin))
        continue;
      a.reveal = Infinity;
      a.manualX = x.manualX;
      w.launched = false;
      w.compare = Infinity;
      w.fire = undefined;
      w.winner = null;
    }
    if (x.action === "Compare") w.compare = t;
    if (x.action === "Reveal")
      actors.forEach((a) => {
        if (directions.includes(a.place)) a.reveal = t;
      });
  }
  for (let a of actors) {
    let side = directions.indexOf(a.place),
      x = c.slots[a.i];
    a.side = side;
    a.contact = side >= 0 && t >= a.end - 1e-6;
    if (!a.contact || c.waiting) continue;
    if (a.reveal === Infinity) a.reveal = a.land + labels.delay;
    if (t >= a.reveal) a.credited ??= t;
    const mass = x.weight * (c.pair ? revealProgress(t - a.reveal) : 1);
    loads[side] += mass;
    torque[side] += mass * (1 + ((side ? -1 : 1) * s.pivot) / s.length);
    if (Math.abs(t - a.land) < dt / 2) w.v += (side ? -1 : 1) * 0.52 * s.bounce;
  }
  // Once revealed, the saving belongs to this round even after takeoff.
  w.saved = actors.reduce(
    (total, a) =>
      total +
      (a.credited == null
        ? 0
        : c.slots[a.i].weight *
          (labels.count ? revealProgress(t - a.credited) : 1)),
    0,
  );
  const progress = clamp(w.saved / c.goal);
  if (!c.waiting)
    w.health += (progress - w.health) * (1 - Math.exp(-dt / 1.65));
  w.loads = loads;
  let both =
      !c.waiting &&
      actors.some((a) => a.contact && a.side === 0) &&
      actors.some((a) => a.contact && a.side === 1),
    diff = Math.abs(loads[0] - loads[1]) / Math.max(...loads, 1),
    light = +(loads[0] > loads[1]);
  if (
    both &&
    !c.demo &&
    w.compare === Infinity &&
    !c.cues.some((x) => x.action === "Compare")
  )
    w.compare = t + labels.delay + 0.7;
  let elapsed = t - w.compare;
  if (
    both &&
    !actors.some((a) => a.reveal + 0.55 > t && a.contact) &&
    !w.launched &&
    elapsed >= 0.58
  ) {
    w.launched = true;
    w.fire = t;
    w.light = light;
    w.winner =
      diff > 0 ? actors.find((a) => a.contact && a.side !== light)?.i : null;
    w.source = w.winner == null ? 0 : actors[w.winner].pos[0];
    let h =
      (diff < 0.1
        ? 0
        : diff < 0.3
          ? 0.32
          : diff < 0.6
            ? 1
            : diff < 0.85
              ? 2.45
              : 3.85) * s.launch;
    if (s.mode === "Realistic")
      h = clamp(Math.abs(w.v) * s.length, 0, 2) ** 2 / (2 * s.gravity);
    if (s.type === "Iceberg" && diff > 0) h = 0.45 + 1.52 * diff;
    if (h > 0.02)
      for (let a of actors.filter((a) => a.contact && a.side === light)) {
        const flight = Math.sqrt((8 * h) / s.gravity) * (s.slow ? 1.32 : 1);
        jump(
          a,
          s.type === "Iceberg" || h > 1.3 ? (light ? "East" : "West") : a.place,
          flight,
          h,
          w.actors[a.i].pos,
        );
        a.flight = t;
        a.contact = false;
        a.manualX = null;
      }
  }
  let limit = Math.min(
      (s.tilt * Math.PI) / 180,
      Math.asin(
        clamp(
          (s.height - s.chain - s.depth - 0.035) /
            (s.length + Math.abs(s.pivot)),
        ),
      ),
    ),
    delta = (torque[0] - torque[1]) / (torque[0] + torque[1] + 4),
    target =
      limit *
      clamp((delta * s.sensitivity * s.length) / 2.24, -1, 1) *
      (both && elapsed < 0.42 ? 0.27 : 1);
  if (c.demo) target = 0.125 * Math.cos(t * 1.3);
  const floating = s.type === "Iceberg";
  if (floating) {
    limit = 0.178;
    target = clamp(target, -limit, limit) + 0.018 * Math.sin(t * 2.7);
  }

  let acc =
    (target - w.angle) * s.spring * s.gravity * 0.1 * s.rotation -
    w.v * (s.damping + s.friction);
  if (s.mode === "Realistic") {
    const arm = s.length,
      m0 = torque[0],
      m1 = torque[1],
      inertia = (m0 + m1 + 5) * arm * arm;
    acc =
      ((m0 - m1) * s.gravity * arm * Math.cos(w.angle) * s.sensitivity) /
        inertia -
      w.v * (s.damping * 0.35 + s.friction) -
      w.angle * 1.5;
  }
  w.v += acc * dt * (floating ? 0.56 : 1);
  w.angle += w.v * dt;
  if (Math.abs(w.angle) > limit) {
    w.angle = Math.sign(w.angle) * limit;
    w.v *= -s.elastic;
  }
  w.sv += (-w.swing * 10 - w.sv * 2 + acc * 0.09) * dt;
  w.swing += w.sv * dt;
  if (c.pair && t > c.duration - 0.9) {
    const f = 1 - smooth((t - c.duration + 0.9) / 0.75);
    w.angle *= f;
    w.swing *= f;
    w.v *= f;
    w.health += (0.5 - w.health) * (1 - f);
  }
  let angle = w.angle;
  w.pans = [-1, 1].map((d, j) => [
    s.pivot +
      (d * s.length - s.pivot) * Math.cos(angle) +
      s.chain * Math.sin(w.swing),
    s.height +
      (d * s.length - s.pivot) * Math.sin(angle) -
      s.chain * Math.cos(w.swing),
    0,
  ]);

  if (floating) {
    w.water = 0.081 + (c.scenery === "Rising Seas" ? (1 - w.health) * 0.28 : 0);
    const draft = clamp((loads[0] + loads[1]) / 180);
    w.deck = 0.76 + 0.26 * w.health + 0.044 * Math.sin(t * 2.6) - draft * 0.1;
    w.pans = [-1, 1].map((d) => [
      d * s.length * Math.cos(angle),
      w.deck + d * s.length * Math.sin(angle),
      0,
    ]);
  }
  if (s.type === "Seesaw")
    w.pans = [-1, 1].map((d) => [
      d * s.length * Math.cos(angle),
      s.height - s.chain + d * s.length * Math.sin(angle) + s.beam / 2,
      0,
    ]);
  function base(a, place) {
    if (s.type === "Iceberg" && ground[place]) {
      let x =
        a.manualX ?? (place === "West" ? -2.95 : place === "East" ? 2.95 : 0);
      return [
        x,
        w.water + 0.129 + 0.045 * Math.sin(t * 2.35 + a.i),
        place === "Center" ? 3.42 : 3.04,
      ];
    }
    let j = directions.indexOf(place);
    if (j < 0 && a.manualX != null && a.place === place)
      return [a.manualX, 0, 1.8];
    return j < 0 ? ground[place] || ground.Center : w.pans[j];
  }
  const proportional = s.mapping === "Proportional";
  const heaviest = proportional ? Math.max(...c.slots.map(x => x.weight)) : 0;
  for (let a of actors) {
    let x = c.slots[a.i],
      u = t - a.land,
      r = t - a.reveal,
      jumping = u < 0,
      age = t - a.jump,
      progress = clamp(age / Math.max(0.001, a.end - a.jump)),
      fly = a.flight === a.jump,
      anticipate = c.cues.find(
        (q) =>
          q.track === a.i &&
          q.time > t &&
          q.time < t + 0.24 &&
          directions.includes(q.action),
      ),
      bracing = both && elapsed > 0 && elapsed < 0.58 && !w.launched;
    a.size = c.demo
      ? 1.67
      : 1.18 + (magnitude(s, x.weight, heaviest) - 1.18) *
        (proportional ? revealProgress(r) : smooth(r / 0.53) + 0.14 * ring(r - 0.42, 5));
    a.pos = [...base(a, a.place)];
    a.floor = a.pos[1];
    a.squash = ring(u) * 0.46 * s.bounce;
    a.roll = 0;
    a.face = x.expression;
    a.soot = 0;
    a.caption = "";
    a.event = "Waiting";
    a.particle = a.sound = "None";
    if (jumping) {
      let from = a.origin || base(a, a.from),
        p = fly && s.slow ? 0.5 + 4 * (progress - 0.5) ** 3 : progress;
      a.pos = a.pos.map((v, k) => from[k] + (v - from[k]) * smooth(p));
      a.pos[1] += 4 * a.height * p * (1 - p);
      a.floor = Math.min(from[1], a.floor);
      a.squash = -0.22 * Math.abs(2 * p - 1);
      a.roll = (a.i === 1 ? -1 : 1) * Math.sin(2 * Math.PI * p) * 0.22;
      a.face = fly ? "OAO" : 1;
      a.event = fly
        ? p < 0.4
          ? "Catapult"
          : p < 0.6
            ? "Reach apex"
            : "Falling"
        : "Approach";
    } else if (u < 0.55 && a.jump >= 0) {
      a.pos[1] += 0.22 * Math.max(0, -ring(u, 4)) * s.bounce;
      a.face = u < 0.18 ? 3 : 1;
      a.event = "Land";
    }
    if (r >= 0 && r < 0.7) {
      a.face = 1;
      a.event = "Weight reveal";
    }
    if (anticipate || bracing) {
      a.squash +=
        0.26 *
        Math.sin(
          Math.PI * (bracing ? elapsed / 0.58 : (anticipate.time - t) / 0.24),
        );
      a.face = a.side === light ? "OoO" : 3;
      a.event = a.side === light ? "Lighter" : "Heavier";
    }
    if (w.launched && t - w.fire < 1.6 && !jumping && a.contact) {
      a.face = 1;
      a.roll = 0.09 * Math.sin(t * 14);
    }
    if (
      c.cues.some(
        (q) =>
          q.action === "Cheer" &&
          q.track === a.i &&
          t >= q.time &&
          t < q.time + q.duration,
      )
    ) {
      a.face = 1;
      a.pos[1] += 0.26 * Math.abs(Math.sin(t * 9));
      a.roll = 0.18 * Math.sin(t * 10);
    }
    if (a.event === "Waiting" && !jumping && !c.demo && !a.contact && t > 1.5) {
      if (w.health < 0.19) {
        a.face = 2;
        a.event = "Dry spell";
      }
      if (w.health > 0.6) {
        a.face = 1;
        a.event = "Recovery";
      }
    }
    a.swim = s.type === "Iceberg" && fly && !jumping;
    if (a.swim) {
      a.floor = w.water + 0.009;
      a.pos[0] += 0.17 * Math.sin(2.7 * u);
      a.pos[1] =
        a.floor -
        a.size *
          (0.27 +
            0.38 * Math.exp(-3.7 * u) * Math.sin(u * 11) +
            0.047 * Math.sin(5 * u));
      a.roll = 0.15 * Math.sin(6 * u);
      a.squash = 0.13 * ring(u);
      a.face = u < 0.19 ? 3 : u < 0.55 ? "OoO" : 1;
      a.event = u < 0.55 ? "Touch water" : "Floating";
    }
    if (c.pair && t >= c.duration - 1) {
      let f = smooth((t - c.duration + 1) / 0.8);
      const home = base(a, a.i ? "East" : "West");
      a.pos = a.pos.map((v, k) => v + (home[k] - v) * f);
      a.pos[1] += Math.sin(f * Math.PI) * 1.12;
      a.size += (1.18 - a.size) * f;
      a.face = x.expression;
      a.roll *= 1 - f;
      a.swim = false;
      a.contact = false;
      a.floor = home[1];
      r = -Infinity;
    }
    a.slope = s.type === "Balance" ? 0 : angle;
    if (a.i === w.winner && t - w.fire < 3.6) {
      const age = t - w.fire,
        p = clamp((age - 0.21) / 0.62);
      a.event = "Victory";
      a.face = age < 0.2 ? 3 : 1;
      a.squash +=
        0.28 * Math.sin(Math.PI * clamp(age / 0.25)) -
        0.15 * Math.sin(Math.PI * p) +
        0.31 * ring(age - 0.83, 6);
      a.pos[1] += 0.52 * 4 * p * (1 - p);
      a.roll += 0.16 * Math.sin(2 * Math.PI * p) + 0.09 * Math.sin(6 * age);
    }
    if (a.event !== a.lastEvent) {
      a.lastEvent = a.event;
      a.since = t;
    }
    if (
      a.event === "Waiting" &&
      a.pending &&
      t - a.pending.time >
        (x.bindings[a.pending.name]?.duration || 0) +
          (x.bindings[a.pending.name]?.delay || 0) +
          0.65
    )
      a.pending = null;
    if (a.event !== "Waiting") a.pending = { name: a.event, time: a.since };
    let binding = x.bindings[a.pending?.name || a.event];
    if (binding) react(a, binding, t - (a.pending?.time ?? a.since));
    for (let q of c.cues)
      if (
        q.track === a.i &&
        q.time <= t &&
        t < q.time + q.duration &&
        reactions.includes(q.action)
      )
        react(
          a,
          q.binding || { ...reaction(q.action), duration: q.duration },
          t - q.time,
        );
    a.squash = clamp(a.squash * x.reaction, -0.45, 0.52);
    a.count = r < 0 ? 0 : labels.count ? revealProgress(r) : 1;
    if (
      !c.demo &&
      r >= 0 &&
      r < labels.duration &&
      !["Off", "Digital", "Minimal"].includes(labels.style)
    )
      a.caption =
        (x.weight * a.count).toFixed(labels.decimals) + " " + labels.unit;
  }
}
export function pairScene(c, places, running) {
  const delay = Math.max(0.35, c.labels.delay);
  const compare = delay + 0.9;
  return {
    ...c,
    pair: true,
    waiting: !running,
    duration: compare + 5.25,
    camera: { ...c.camera, follow: Math.min(1, c.camera.follow) },
    labels: { ...c.labels, delay },
    slots: c.slots
      .slice(0, 2)
      .map((a, i) => ({ ...a, start: places[i] || (i ? "East" : "West") })),
    cues: running ? [cue(3, "Compare", compare)] : [],
  };
}
export function frame(c, t) {
  let n = Math.round(t * 60),
    w = cache.get(c);
  if (!w || w.tick > n) {
    w = initial(c);
    cache.set(c, w);
  }
  while (w.tick < n) step(c, w, ++w.tick / 60);
  return w;
}
export const reactions = [
  "Curious",
  "Waiting",
  "Excited",
  "Nervous",
  "Surprised",
  "Scared",
  "Eek",
  "Too hot",
  "Too cold",
  "Dizzy",
  "Relieved",
  "Proud",
  "Confused",
  "Sleepy",
  "Wet",
  "Floating",
  "Falling",
  "Bracing",
  "Landing",
  "Celebrating",
];
export const events = [
  "Pickup",
  "Release",
  "Approach",
  "Land",
  "Weight reveal",
  "Heavier",
  "Victory",
  "Touch water",
  "Floating",
  "Lighter",
  "Catapult",
  "Reach apex",
  "Dry spell",
  "Recovery",
  "Waiting",
  "Falling",
];
export function reaction(name) {
  let i = reactions.indexOf(name);
  return {
    name,
    face: [
      0,
      0,
      1,
      2,
      "OoO",
      "OAO",
      "EEK",
      3,
      2,
      "xox",
      1,
      1,
      "o_O",
      3,
      2,
      "OuO",
      "OAO",
      3,
      3,
      1,
    ][i],
    motion: [
      "Lean",
      "Idle",
      "Hop",
      "Shake",
      "Stretch",
      "Shake",
      "Hop",
      "Squash",
      "Shake",
      "Lean",
      "Stretch",
      "Lean",
      "Lean",
      "Squash",
      "Shake",
      "Lean",
      "Stretch",
      "Squash",
      "Squash",
      "Hop",
    ][i],
    duration: 0.65,
    delay: 0,
    transition: 0.12,
    intensity: 1,
    sound: "None",
    particle: "None",
    next: "Waiting",
  };
}
export function react(a, r, u) {
  if (u < r.delay) return;
  let time = u - r.delay;
  if (time > r.duration) {
    if (r.next !== "Waiting" && time < r.duration + 0.65)
      react(a, reaction(r.next), time - r.duration);
    return;
  }
  let k =
    r.intensity *
    smooth(time / (r.transition + 0.001)) *
    smooth((r.duration - time) / (r.transition + 0.001));
  a.face = r.face;
  a.particle = r.particle;
  a.sound = r.sound;
  if (r.motion === "Hop") a.pos[1] += k * 0.38 * Math.abs(Math.sin(time * 10));
  if (r.motion === "Lean") a.roll += 0.3 * k;
  if (r.motion === "Shake") a.roll += k * 0.16 * Math.sin(40 * time);
  if (r.motion === "Stretch") a.squash -= 0.19 * k;
  if (r.motion === "Squash") a.squash += 0.24 * k;
}
