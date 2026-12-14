import * as T from "three";
import { paint } from "./face";
export const volume = {
  Inflation: 65,
  Thickness: 45,
  Roundness: 58,
  Bevel: 50,
  Smoothing3D: 60,
  Resolution: 50,
  "Front curvature": 65,
  "Back curvature": 65,
};
export const physics = {
  Squishiness: 65,
  Elasticity: 60,
  Gravity: 20,
  Bounce: 55,
};
export const modelDefaults = {
  ...volume,
  ...physics,
  Orbit: 0,
  Tilt: 0,
  Auto: false,
  View: "Orthographic",
  Finish: "Liquid chrome",
  Relief: "Decal",
  Environment: 65,
  "Shadow softness": 40,
};
// Flood exterior air only, preserving notches and gaps between objects.
function seal(data, n) {
  const outside = new Uint8Array(n * n),
    queue = new Int32Array(n * n);
  let head = 0,
    tail = 0;
  function visit(i) {
    if (outside[i] || data[i * 4 + 3] >= 128) return;
    outside[i] = 1;
    queue[tail++] = i;
  }
  for (let i = 0; i < n; i++) {
    visit(i);
    visit(n * (n - 1) + i);
    visit(i * n);
    visit(i * n + n - 1);
  }
  while (head < tail) {
    const i = queue[head++];
    if (i % n) visit(i - 1);
    if (i % n < n - 1) visit(i + 1);
    if (i >= n) visit(i - n);
    if (i < n * (n - 1)) visit(i + n);
  }
  let count = 0;
  for (let i = 0; i < outside.length; i++) {
    if (!outside[i] && data[i * 4 + 3] < 128) {
      data[i * 4 + 3] = 255;
      count++;
    }
  }
  return count;
}
let cached;
export function shell(path) {
  if (cached?.path === path) return cached;
  const n = 1000,
    canvas = document.createElement("canvas");
  canvas.width = canvas.height = n;
  const ctx = canvas.getContext("2d");
  ctx.fill(new Path2D(path), "evenodd");
  const image = ctx.getImageData(0, 0, n, n);
  const filled = seal(image.data, n);
  ctx.putImageData(image, 0, 0);
  return (cached = { path, canvas, filled });
}

export function inflated(p) {
  let n = 64 + Math.round(p.Resolution * 1.6),
    w = n + 1,
    c = document.createElement("canvas");
  c.width = c.height = n;
  let x = c.getContext("2d");
  x.drawImage(shell(p.path).canvas, 0, 0, n, n);
  let alpha = x.getImageData(0, 0, n, n).data,
    inside = (i, j) =>
      i >= 0 && i < n && j >= 0 && j < n && alpha[4 * (j * n + i) + 3] > 127;
  // Downsampling can close narrow openings.
  seal(alpha, n);
  let coords = [],
    ids = new Map(),
    edges = [],
    index = [],
    border = new Set();
  function id(i, j) {
    let k = i + j * w;
    if (!ids.has(k)) {
      ids.set(k, coords.length);
      coords.push([i / n - 0.5, 0.5 - j / n, 0, k]);
    }
    return ids.get(k);
  }
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++)
      if (inside(i, j)) {
        let a = id(i, j),
          b = id(i + 1, j),
          d = id(i, j + 1),
          e = id(i + 1, j + 1);
        index.push(a, d, e, a, e, b);
        if (!inside(i - 1, j)) edges.push([a, d]);
        if (!inside(i, j + 1)) edges.push([d, e]);
        if (!inside(i + 1, j)) edges.push([e, b]);
        if (!inside(i, j - 1)) edges.push([b, a]);
      }
  let count = coords.length;
  if (!count) throw Error("Increase mesh resolution");
  let adj = new Map();
  for (let [a, b] of edges) {
    border.add(a);
    border.add(b);
    for (let [i, j] of [
      [a, b],
      [b, a],
    ]) {
      if (!adj.has(i)) adj.set(i, []);
      adj.get(i).push(j);
    }
  }
  for (let t = 0; t < Math.round(p.Smoothing3D * 0.16); t++) {
    let next = coords.slice();
    for (let [i, ns] of adj) {
      let [a, b] = ns;
      next[i] = coords[i].map((v, k) =>
        k < 2 ? 0.5 * v + 0.25 * (coords[a][k] + coords[b][k]) : v,
      );
    }
    coords = next;
  }
  let h = new Float32Array(w * w),
    inner = coords.filter((o, i) => !border.has(i)).map((o) => o[3]);
  for (let step = 0; step < Math.round(n * 1.4); step++)
    for (let i of inner)
      h[i] +=
        1.83 * ((h[i - 1] + h[i + 1] + h[i - w] + h[i + w] + 1) / 4 - h[i]);
  let peak = h.reduce((max, v) => Math.max(max, v), 1);
  let relief;
  if (p.visible && p.Relief !== "Decal") {
    x.resetTransform();
    paint(c, p.states[p.index]);
    relief = x.getImageData(0, 0, n, n).data;
  }
  let pos = [],
    uv = [];
  for (let front of [true, false])
    for (let [a, b, , k] of coords) {
      let t = Math.max(0, h[k] / peak),
        curve = p[front ? "Front curvature" : "Back curvature"] / 100;
      let z =
        (0.02 + p.Thickness * 0.002) *
        (0.04 +
          0.001 * p.Bevel +
          (0.08 + p.Inflation * 0.019) *
            Math.pow(t, 0.98 - 0.007 * p.Roundness) *
            (0.4 + curve));
      if (front && relief)
        z +=
          (((p.Relief === "Emboss" ? 0.012 : -0.009) *
            (relief[
              4 * (Math.floor((0.5 - b) * n) * n + Math.floor((a + 0.5) * n)) +
                3
            ] || 0)) /
            255) *
          Math.min(1, t * 20);
      pos.push(a, b, front ? z : -z);
      uv.push(a + 0.5, b + 0.5);
    }
  let l = index.length;
  for (let i = 0; i < l; i += 3)
    index.push(index[i] + count, index[i + 2] + count, index[i + 1] + count);
  for (let [a, b] of edges)
    index.push(b, a, a + count, b, a + count, b + count);
  let g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}
export function validate(g) {
  let a = g.index.array,
    map = new Map(),
    v = g.attributes.position;
  for (let i = 0; i < a.length; i += 3) {
    let t = new T.Triangle(
      ...[0, 1, 2].map((j) => new T.Vector3().fromBufferAttribute(v, a[i + j])),
    );
    if (!(t.getArea() > 1e-14))
      throw Error("Degenerate triangle. Adjust resolution.");
    for (let j = 0; j < 3; j++) {
      let x = a[i + j],
        y = a[i + ((j + 1) % 3)],
        k = Math.min(x, y) * v.count + Math.max(x, y);
      let s = map.get(k) || [0, 0];
      s[0]++;
      s[1] += x < y ? 1 : -1;
      map.set(k, s);
    }
  }
  for (let [n, d] of map.values())
    if (n !== 2 || d)
      throw Error("Mesh is not closed. Change smoothing or resolution.");
}
