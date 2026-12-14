let outline = () => null;
export function setOutlines(fn) {
  outline = fn;
}
function interpolate(a, b, k) {
  let from = outline(a)?.rings,
    to = outline(b)?.rings;
  if (!from?.length || from.length !== to?.length) return null;
  return from
    .map(
      (ring, i) =>
        "M" +
        ring
          .map(([x, y], j) => [
            x + (to[i][j][0] - x) * k,
            y + (to[i][j][1] - y) * k,
          ])
          .join("L") +
        "Z",
    )
    .join("");
}
export const behaviors = [
  "Random blink",
  "Double blink",
  "Breathing",
  "Eye tracking",
  "Follow cursor",
  "Look around",
  "Occasional smile",
  "Sleep after inactivity",
  "React on click",
  "Squish on press",
  "Return to idle",
];
const legacyDefaults = Object.entries({
  Normal: "owo",
  Happy: "^w^",
  Sad: ";︵;",
  "Eyes closed": "-w-",
  Surprised: "OoO",
  Sleepy: "-w-",
  Excited: ">w<",
  Confused: "o_O",
  Blink: "-w-",
  Dead: "x_x",
  Love: "♡w♡",
  Annoyed: "¬_¬",
  Neutral: "o_o",
}).map(([name, s]) => ({
  name,
  Duration: 45,
  Spring: 30,
  Damping: 65,
  Overshoot: 12,
  Delay: 0,
  Easing: "Spring",
  parts: [...s].map((Text, i) => ({
    Text,
    X: 500 + (i - 1) * 142,
    Y: 620,
    Size: 139,
    Spacing: 0,
    Width: 100,
    Height: 100,
    Angle: 0,
    Stroke: 0,
    Color: "#f6f7ff",
    Opacity: 97,
    Glow: 2,
    Curve: 0,
    Scale: 100,
    Openness: 100,
  })),
}));
const expressions = legacyDefaults.slice(0, 4);
export const faceDefaults = {
  states: expressions,
  faceVersion: 3,
  index: 0,
  idle: 0,
  visible: true,
  Snap: true,
  "Return to idle": true,
  "Squish on press": true,
  "React on click": true,
  sequence: [],
  sync: true,
  animate: true,
};
export function morph(a, b, t) {
  let x = Math.max(
    0,
    Math.min(1, (t - b.Delay * 0.01) / Math.max(0.01, b.Duration * 0.01)),
  );
  if (x >= 1 || !a) return b;
  let k =
    b.Easing === "Linear"
      ? x
      : b.Easing === "Smooth"
        ? x * x * (3 - 2 * x)
        : 1 -
          Math.exp(-x * (3 + b.Damping * 0.06)) *
            Math.cos((2 + b.Spring * 0.09) * x) +
          Math.sin(Math.PI * x) * b.Overshoot * 0.005;
  return {
    ...b,
    parts: b.parts.map((end, i) => {
      let start = a.parts[i],
        o = { ...end };
      for (let key in end)
        if (typeof end[key] === "number")
          o[key] = start[key] + k * (end[key] - start[key]);
      if (start.Text !== end.Text && !start.Curve && !end.Curve)
        o.outline = interpolate(start.Text, end.Text, k);
      if (start.Text !== end.Text && !o.outline) {
        o.Text = x < 0.5 ? start.Text : end.Text;
        o.Openness *= Math.pow(Math.abs(Math.cos(Math.PI * x)), 0.7);
      }
      return o;
    }),
  };
}
export function pose(p, t) {
  if (!p.sequence.length) return p.states[p.index];
  let len = p.sequence.reduce((a, b) => a + b.hold, 0),
    u = t % len;
  for (let [i, s] of p.sequence.entries()) {
    if (u < s.hold)
      return morph(
        p.states[p.sequence.at(i - 1).id],
        { ...p.states[s.id], Duration: s.fade },
        u,
      );
    u -= s.hold;
  }
  return p.states[p.index];
}
export function paint(c, state) {
  let x = c.getContext("2d");
  x.clearRect(0, 0, c.width, c.height);
  if (!state) return;
  for (let o of state.parts) {
    x.save();
    x.scale(c.width / 1000, c.height / 1000);
    x.translate(o.X, o.Y);
    x.rotate((o.Angle * Math.PI) / 180);
    x.scale((o.Width * o.Scale) / 1e4, (o.Height * o.Scale * o.Openness) / 1e6);
    x.font = o.Size + "px Michroma, sans-serif";
    x.letterSpacing = o.Spacing + "px";
    x.fillStyle = x.strokeStyle = x.shadowColor = o.Color;
    x.globalAlpha = Math.max(0, Math.min(1, o.Opacity / 100));
    x.shadowBlur = o.Glow;
    let m = x.measureText(o.Text),
      tx = -m.width / 2,
      ty = (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
    const glyph = !o.Curve && o.Text !== "︵" && outline(o.Text);
    if (o.outline || glyph) {
      x.scale(o.Size / 100, o.Size / 100);
      if (!o.outline) x.translate(glyph.x, glyph.y);
      let path = new Path2D(o.outline || glyph.d);
      x.fill(path, "evenodd");
      if (o.Stroke) {
        x.lineWidth = (o.Stroke * 100) / o.Size;
        x.stroke(path);
      }
    } else if (o.Curve || o.Text === "︵") {
      x.beginPath();
      x.moveTo(-o.Size * 0.4, 0);
      x.quadraticCurveTo(0, (o.Curve || -45) * 1.6, o.Size * 0.4, 0);
      x.lineWidth = 7 + o.Stroke;
      x.lineCap = "round";
      x.stroke();
    } else {
      x.fillText(o.Text, tx, ty);
      if (o.Stroke > 0) {
        x.lineWidth = o.Stroke;
        x.strokeText(o.Text, tx, ty);
      }
    }
    x.restore();
  }
}
export function faceSVG(state) {
  return state.parts
    .map(
      (o) =>
        '<g transform="translate(' +
        o.X +
        " " +
        o.Y +
        ") rotate(" +
        o.Angle +
        ") scale(" +
        (o.Width * o.Scale) / 1e4 +
        " " +
        (o.Height * o.Scale * o.Openness) / 1e6 +
        ')" opacity="' +
        o.Opacity / 100 +
        '" stroke="' +
        o.Color +
        '">' +
        (o.Curve || o.Text === "︵"
          ? '<path fill="none" stroke-width="' +
            (7 + o.Stroke) +
            '" d="M-' +
            o.Size * 0.4 +
            " 0 Q0 " +
            (o.Curve || -45) * 1.6 +
            " " +
            o.Size * 0.4 +
            ' 0"/>'
          : outline(o.Text)
            ? glyphSVG(o)
            : '<text text-anchor="middle" dominant-baseline="central" font-family="Michroma" font-size="' +
              o.Size +
              '" letter-spacing="' +
              o.Spacing +
              '" stroke-width="' +
              o.Stroke +
              '" fill="' +
              o.Color +
              '">' +
              o.Text.replaceAll("&", "&amp;").replaceAll("<", "&lt;") +
              "</text>") +
        "</g>",
    )
    .join("");
}

function glyphSVG(o) {
  let a = outline(o.Text);
  return (
    '<path transform="scale(' +
    o.Size / 100 +
    ") translate(" +
    (o.outline ? 0 : a.x) +
    " " +
    (o.outline ? 0 : a.y) +
    ')" stroke-width="' +
    (100 * o.Stroke) / Math.max(1, o.Size) +
    '" fill="' +
    o.Color +
    '" fill-rule="evenodd" d="' +
    (o.outline || a.d) +
    '"/>'
  );
}

// Keep edited expressions and timeline references when retiring the extra presets.
export function upgradeFaces(project) {
  if (project.faceVersion >= 3) return project;
  let states = project.states.slice();
  if (
    !project.faceVersion &&
    ["Normal", "Happy", "Surprised", "Sleepy", "Sad"].every(
      (name, i) => states[i]?.name === name,
    )
  ) {
    states.splice(2, 0, states.splice(4, 1)[0]);
    if (!states.some((s) => s.name === "Eyes closed"))
      states.splice(3, 0, expressions[3]);
  }
  const retained = new Set(project.sequence.map((s) => project.states[s.id]));
  const filtered = states.filter((s) => {
    const preset = legacyDefaults.slice(4).find((x) => x.name === s.name);
    if (!preset || retained.has(s)) return true;
    const dx = s.parts[1].X - 500,
      dy = s.parts[1].Y - 620;
    return ![2, 9].some(
      (Glow) =>
        JSON.stringify(s) ===
        JSON.stringify({
          ...preset,
          parts: preset.parts.map((o) => ({
            ...o,
            X: o.X + dx,
            Y: o.Y + dy,
            Glow,
          })),
        }),
    );
  });
  if (filtered.length) states = filtered;
  const remap = (i) => Math.max(0, states.indexOf(project.states[i]));
  return {
    ...project,
    faceVersion: 3,
    states,
    index: remap(project.index),
    idle: remap(project.idle),
    sequence: project.sequence.map((s) => ({ ...s, id: remap(s.id) })),
  };
}
