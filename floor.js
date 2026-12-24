// The breakable floor. Each tile is a mass joined to its neighbours by springs.
// Weight makes the sheet sag, over-stretched joints snap, and tiles that lose
// their last connection to the page fall into the dark underneath.
//
// This runs every frame on phones, so the physics works on flat typed arrays
// and drawing avoids creating objects.
import { cavern, drawCracks, drawShard, fracture } from "./fracture.js";
import { clamp, lerp } from "./util.js";

const N = 7;
const STIFF = 520, DAMP = 6, GRAVITY = 20;
const COS = Math.cos(Math.PI / 6), SIN = 0.5; // 30 degree view
const INK = "#0a0d0b", GLOW = "#3dff6e";

// The things that really break research systems. `size` is the footprint in tiles,
// `load` is how hard it is on the floor, and `parts` are boxes around the centre.
const box = (c, s, tone, label, sides) => ({ c, s, tone, label, sides });
export const SKINS = [
  { id: "quick", name: "Quick fix", one: "quick fix", many: "quick fixes", load: 3, size: [1, 1], h: 0.5,
    parts: [box([0, 0, 0], [0.62, 0.62, 0.5], "white", ["quick", "fix"])] },
  { id: "final", name: "final_v2_FINAL", one: "final version", many: "final versions", load: 5, size: [1, 1], h: 0.84,
    parts: [[0.02, -0.05], [-0.06, 0.03], [0.05, 0.05], [-0.03, -0.06], [0.07, -0.01], [-0.02, 0.03]].map(([x, y], k) => box([x, y, k * 0.14 - 0.35], [0.8, 0.7, 0.14], "white", k === 5 && ["final_v2", "_FINAL"])) },
  { id: "missing", name: "Missing data", one: "gap in the data", many: "gaps in the data", load: 6, size: [1, 1], h: 0.9,
    parts: [box([0, 0, -0.225], [0.9, 0.9, 0.45], "grey", ["missing", "data"], true), box([-0.225, 0, 0.225], [0.45, 0.9, 0.45], "grey"), box([0.225, -0.225, 0.225], [0.45, 0.45, 0.45], "grey")] },
  { id: "question", name: "One more question", one: "more question", many: "more questions", load: 7, size: [3, 1], h: 0.42,
    parts: [box([0, 0, 0], [2.86, 0.56, 0.42], "white", ["One more question"])] },
  { id: "friday", name: "Friday deploy", one: "Friday deploy", many: "Friday deploys", load: 13, size: [1, 1], h: 0.94,
    parts: [box([0, 0, 0], [0.9, 0.9, 0.94], "green", ["Friday", "deploy"])] },
  { id: "migration", name: "Migration", one: "migration", many: "migrations", load: 24, size: [2, 2], h: 0.8,
    parts: [box([0, 0, 0], [1.88, 1.88, 0.8], "black", ["Migration"])] },
];
const TONES = {
  white: ["#ffffff", "#e4e9e5", "#c8d0ca", INK],
  grey: ["#c9d1cb", "#a3aea6", "#828e86", INK],
  black: ["#3a423c", "#171c18", "#050705", "#ffffff"],
  green: ["#8dffab", "#3dff6e", "#12c94c", INK],
};

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const FACES = [
  [[0, 0, 1], [-1, 0, 0]], [[0, 0, -1], [1, 0, 0]],
  [[1, 0, 0], [0, 0, 1]], [[-1, 0, 0], [0, 0, 1]],
  [[0, 1, 0], [0, 0, 1]], [[0, -1, 0], [0, 0, 1]],
];
const SPIN0 = [1, 0, 0, 0, 1, 0, 0, 0, 1];
const turn = (m, v) => [
  m[0] * v[0] + m[1] * v[1] + m[2] * v[2],
  m[3] * v[0] + m[4] * v[1] + m[5] * v[2],
  m[6] * v[0] + m[7] * v[1] + m[8] * v[2],
];
function spin(m, w, dt) {
  const angle = Math.hypot(...w) * dt;
  if (!angle) return m;
  const [x, y, z] = w.map((c) => (c * dt) / angle);
  const c = Math.cos(angle), s = Math.sin(angle), t = 1 - c;
  const r = [t * x * x + c, t * x * y - s * z, t * x * z + s * y, t * x * y + s * z, t * y * y + c, t * y * z - s * x, t * x * z - s * y, t * y * z + s * x, t * z * z + c];
  const out = [];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) out.push(r[i * 3] * m[j] + r[i * 3 + 1] * m[3 + j] + r[i * 3 + 2] * m[6 + j]);
  return out;
}

export function view(cx, cy, unit, yaw = Math.PI / 4) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return {
    unit, yaw, cx, cy, c, s,
    to: (x, y, z) => [cx + (x * c - y * s) * unit, cy + ((x * s + y * c) * SIN - z * COS) * unit],
    from(px, py) {
      const a = (px - cx) / unit, b = (py - cy) / (unit * SIN);
      return [a * c + b * s, b * c - a * s];
    },
    eye: [s * COS, c * COS, SIN],
  };
}
const facing = (v, n) => v.eye[0] * n[0] + v.eye[1] * n[1] + v.eye[2] * n[2];

const widths = new Map();
function write(ctx, lines, w, h, unit, colour) {
  const key = lines.join("|");
  if (!widths.has(key) || !widths.get(key).loaded) {
    ctx.font = '700 100px "DM Sans", sans-serif';
    widths.set(key, { w: Math.max(...lines.map((l) => ctx.measureText(l).width)), loaded: document.fonts?.check('700 100px "DM Sans"') });
  }
  const size = Math.min((h * 0.8) / lines.length, (w * 0.88 * 100) / widths.get(key).w, 40);
  if ((size * unit) / 100 < 4.5) return;
  ctx.fillStyle = colour;
  ctx.font = `700 ${size}px "DM Sans", sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  lines.forEach((l, k) => ctx.fillText(l, w / 2, h / 2 + (k - (lines.length - 1) / 2) * size * 0.98 + size * 0.04));
}
export function drawBox(ctx, v, centre, half, m = SPIN0, tone = null, label = null, alpha = 1, sides = false) {
  const fill = tone ? TONES[tone] : ["#f6f9f7", "#8f9a92", "#4c554f", INK];
  ctx.globalAlpha = alpha;
  ctx.lineJoin = "round";
  for (let [n0, u0] of FACES) {
    const n = turn(m, n0);
    if (facing(v, n) < 0.001) continue;
    if (n0[2] && half[0] > half[1] * 1.5) u0 = [0, -n0[2], 0]; // run text along long blocks
    const r0 = cross(n0, u0), u = turn(m, u0), r = turn(m, r0);
    const along = (a) => Math.abs(a[0] * half[0] + a[1] * half[1] + a[2] * half[2]);
    const hn = along(n0), hu = along(u0), hr = along(r0);
    const at = (a, b) => v.to(...[0, 1, 2].map((k) => centre[k] + n[k] * hn + r[k] * hr * a + u[k] * hu * b));
    const [p, q, o, w] = [at(-1, 1), at(1, 1), at(1, -1), at(-1, -1)];
    const outline = () => { ctx.beginPath(); ctx.moveTo(...p); ctx.lineTo(...q); ctx.lineTo(...o); ctx.lineTo(...w); ctx.closePath(); };
    outline();
    ctx.fillStyle = fill[n[2] > 0.6 ? 0 : n[0] > n[1] ? 2 : 1];
    ctx.fill();
    if (label && !(sides && n0[2])) {
      const W = hr * 200, H = hu * 200;
      ctx.save();
      ctx.transform((q[0] - p[0]) / W, (q[1] - p[1]) / W, (w[0] - p[0]) / H, (w[1] - p[1]) / H, p[0], p[1]);
      write(ctx, label, W, H, v.unit, fill[3]);
      ctx.restore();
      outline();
    }
    ctx.strokeStyle = INK;
    ctx.lineWidth = tone ? Math.max(1, v.unit / 42) : 0.8;
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}
export function drawShape(ctx, v, centre, skin, m = SPIN0, alpha = 1) {
  skin.parts
    .map((part) => { const c = turn(m, part.c); return { part, at: centre.map((x, k) => x + c[k]), depth: facing(v, c) }; })
    .sort((a, b) => a.depth - b.depth)
    .forEach(({ part, at }) => drawBox(ctx, v, at, part.s.map((x) => x / 2), m, part.tone, part.label, alpha, part.sides));
}

// A resting block looks the same wherever it stands, so work its faces out once
// per camera angle and replay them.
const lists = new Map();
function faces(v, skin) {
  const known = lists.get(skin);
  if (known && known.yaw === v.yaw && known.unit === v.unit && known.fonts === fontsReady) return known.list;
  const list = [], o = v.to(0, 0, 0);
  const parts = skin.parts.map((part) => ({ part, depth: facing(v, part.c) })).sort((a, b) => a.depth - b.depth);
  for (const { part } of parts) {
    const half = part.s.map((x) => x / 2), fill = TONES[part.tone];
    for (let [n, u] of FACES) {
      if (facing(v, n) < 0.001) continue;
      if (n[2] && half[0] > half[1] * 1.5) u = [0, -n[2], 0];
      const r = cross(n, u), along = (a) => Math.abs(a[0] * half[0] + a[1] * half[1] + a[2] * half[2]);
      const hn = along(n), hu = along(u), hr = along(r);
      const at = (a, b) => { const p = v.to(...[0, 1, 2].map((k) => part.c[k] + n[k] * hn + r[k] * hr * a + u[k] * hu * b)); return [p[0] - o[0], p[1] - o[1]]; };
      const [p, q, s, w] = [at(-1, 1), at(1, 1), at(1, -1), at(-1, -1)];
      const face = { x0: p[0], y0: p[1], x1: q[0], y1: q[1], x2: s[0], y2: s[1], x3: w[0], y3: w[1], fill: fill[n[2] > 0.6 ? 0 : n[0] > n[1] ? 2 : 1], text: null };
      if (part.label && !(part.sides && n[2])) {
        const W = hr * 200, H = hu * 200;
        face.text = { a: (q[0] - p[0]) / W, b: (q[1] - p[1]) / W, c: (w[0] - p[0]) / H, d: (w[1] - p[1]) / H, W, H, lines: part.label, ink: fill[3] };
      }
      list.push(face);
    }
  }
  lists.set(skin, { yaw: v.yaw, unit: v.unit, fonts: fontsReady, list });
  return list;
}
let fontsReady = false;
document.fonts?.load('700 40px "DM Sans"').then(() => (fontsReady = true));
function drawResting(ctx, v, x, y, skin) {
  ctx.save();
  ctx.translate(x, y);
  ctx.lineJoin = "round";
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(1, v.unit / 42);
  for (const f of faces(v, skin)) {
    ctx.beginPath();
    ctx.moveTo(f.x0, f.y0); ctx.lineTo(f.x1, f.y1); ctx.lineTo(f.x2, f.y2); ctx.lineTo(f.x3, f.y3);
    ctx.closePath();
    ctx.fillStyle = f.fill;
    ctx.fill();
    if (f.text) {
      const t = f.text;
      ctx.save();
      ctx.transform(t.a, t.b, t.c, t.d, f.x0, f.y0);
      write(ctx, t.lines, t.W, t.H, v.unit, t.ink);
      ctx.restore();
      ctx.beginPath();
      ctx.moveTo(f.x0, f.y0); ctx.lineTo(f.x1, f.y1); ctx.lineTo(f.x2, f.y2); ctx.lineTo(f.x3, f.y3);
      ctx.closePath();
    }
    ctx.stroke();
  }
  ctx.restore();
}

// ---- Layout of the grid ----
const M = N + 1, E = N / 2, TILES = N * N, H0 = N * M, JOINTS = 2 * H0;
// Joints 0..H0-1 lie between neighbours in i, the rest between neighbours in j.
const JA = new Int8Array(JOINTS), JB = new Int8Array(JOINTS); // tiles on each side, -1 for the page
const SIDE = new Uint8Array(TILES * 4), NEXT = new Int8Array(TILES * 4); // per tile: joint and neighbour at i-1, i+1, j-1, j+1
for (let j = 0; j < N; j++) for (let i = 0; i <= N; i++) { const k = j * M + i; JA[k] = i ? j * N + i - 1 : -1; JB[k] = i < N ? j * N + i : -1; }
for (let j = 0; j <= N; j++) for (let i = 0; i < N; i++) { const k = H0 + j * N + i; JA[k] = j ? (j - 1) * N + i : -1; JB[k] = j < N ? j * N + i : -1; }
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
  const t = (j * N + i) * 4;
  SIDE.set([j * M + i, j * M + i + 1, H0 + j * N + i, H0 + (j + 1) * N + i], t);
  NEXT.set([i ? t / 4 - 1 : -1, i < N - 1 ? t / 4 + 1 : -1, j ? t / 4 - N : -1, j < N - 1 ? t / 4 + N : -1], t);
}
const BACK_TO_FRONT = [...Array(TILES).keys()].sort((a, b) => (a % N) + Math.floor(a / N) - (b % N) - Math.floor(b / N));
const SHADES = Array.from({ length: 256 }, (_, k) => `rgb(${(252 * k) / 255} ${(253 * k) / 255} ${(252 * k) / 255})`);
export const GRID = { N, M, E, H0, JOINTS, JA, JB, SIDE, NEXT };

export class Floor {
  constructor({ onStatus, onCollapse }) {
    this.onStatus = onStatus;
    this.onCollapse = onCollapse;
    this.level = 0; // goes up with every rebuild; at 3 nothing breaks it
    this.z = new Float32Array(TILES);
    this.v = new Float32Array(TILES);
    this.f = new Float32Array(TILES);
    this.weight = new Float32Array(TILES);
    this.alive = new Uint8Array(TILES);
    this.fallAt = new Float32Array(TILES);
    this.ok = new Uint8Array(JOINTS); // joint still holds
    this.wear = new Float32Array(JOINTS);
    this.crackAt = new Float32Array(JOINTS); // when a joint starts to show as a crack
    this.open = new Float32Array(JOINTS); // how far that crack has opened, 0 to 1
    this.corners = new Float32Array(TILES * 4);
    this.p = new Float32Array(TILES * 8); // projected corners
    this.reset();
  }
  reset() {
    this.z.fill(0); this.v.fill(0); this.wear.fill(0); this.open.fill(0);
    this.alive.fill(1); this.ok.fill(1);
    this.fallAt.fill(Infinity); this.crackAt.fill(Infinity);
    this.cracks = Array.from({ length: TILES }, () => []);
    this.shape = fracture(GRID); // every break is different
    this.cave = null;
    this.blocks = [];
    this.bodies = [];
    this.chips = [];
    this.swallowed = [];
    this.load = 0;
    this.extra = 0; // tries after the floor has clearly won
    this.broken = 0;
    this.fallen = 0;
    this.strain = 0;
    this.collapsing = false;
    this.collapsedAt = 0;
    this.age = 0;
    this.held = null;
    this.status = this.said = "";
    this.stale = true;
  }
  // Draw the cavern ahead of time, so the break itself has nothing to set up.
  prepare(v, scale) {
    if (!this.cave || this.cave.unit !== v.unit || this.cave.yaw !== v.yaw) this.cave = cavern(this.shape, GRID, v, scale);
  }

  // ---- Blocks ----
  under(b) {
    const out = [];
    for (let i = b.i; i < b.i + b.skin.size[0]; i++) for (let j = b.j; j < b.j + b.skin.size[1]; j++) out.push(j * N + i);
    return out;
  }
  covers(b, t) { const i = t % N, j = (t / N) | 0; return i >= b.i && j >= b.j && i < b.i + b.skin.size[0] && j < b.j + b.skin.size[1]; }
  overlap(a, b) { return a.i < b.i + b.skin.size[0] && b.i < a.i + a.skin.size[0] && a.j < b.j + b.skin.size[1] && b.j < a.j + a.skin.size[1]; }
  // How high a new block would sit with its corner on tile (i, j).
  rest(skin, i, j) {
    const spot = { skin, i, j };
    let top = 0;
    for (const b of this.blocks) if (b.base + b.skin.h > top && this.overlap(b, spot)) top = b.base + b.skin.h;
    return top;
  }
  fits(skin, i, j) { return this.blocks.length < 40 && this.rest(skin, i, j) + skin.h < 4.4 && this.under({ skin, i, j }).some((t) => this.alive[t]); }
  // The corner tile for a block whose middle is under the pointer.
  cellAt(v, px, py, skin) {
    const [x, y] = v.from(px, py), [w, d] = skin.size;
    if (Math.max(Math.abs(x), Math.abs(y)) > E + 0.9) return null;
    const cell = [clamp(Math.round(x + E - w / 2), 0, N - w), clamp(Math.round(y + E - d / 2), 0, N - d)];
    return this.fits(skin, ...cell) ? cell : null;
  }
  // A sensible spot for blocks placed by click or keyboard: low, and near the middle.
  autoCell(skin) {
    const [w, d] = skin.size, spots = [];
    for (let i = 0; i <= N - w; i++) for (let j = 0; j <= N - d; j++) {
      const off = Math.hypot(i + w / 2 - E, j + d / 2 - E);
      if (off < 2.3 && this.fits(skin, i, j)) spots.push([off + this.rest(skin, i, j) * 1.2, i, j]);
    }
    return spots.sort((a, b) => a[0] - b[0])[0]?.slice(1);
  }
  try() { if (this.level > 2 && this.load > 200) this.extra++; }
  drop(skin, i, j, from) {
    if (this.collapsing) return;
    this.try();
    const base = this.rest(skin, i, j), b = { skin, i, j, base, z: base + (from ?? 3.2), v: 0, landed: false, free: true };
    b.tiles = this.under(b);
    this.blocks.push(b);
    this.stale = true;
  }
  lift(block) {
    this.blocks = this.blocks.filter((b) => b !== block);
    if (block.landed) this.load -= block.skin.load;
    this.stale = true;
  }
  above(block) { return this.blocks.filter((b) => b !== block && b.base >= block.base + block.skin.h - 0.01 && this.overlap(b, block)); }
  middle(b) { return [b.i + b.skin.size[0] / 2 - E, b.j + b.skin.size[1] / 2 - E, b.z + b.skin.h / 2]; }
  // Work out once per change what each tile carries, which blocks can be picked
  // up, and the order to paint them in.
  refresh() {
    this.stale = false;
    this.weight.fill(0);
    for (const b of this.blocks) {
      b.free = !this.above(b).length;
      b.live = b.tiles.filter((t) => this.alive[t]);
      if (b.landed) for (const t of b.live) this.weight[t] += b.skin.load / b.live.length;
    }
    // Paint each block only once everything behind and beneath it is done.
    const first = (a, c) => a.i + a.skin.size[0] <= c.i || a.j + a.skin.size[1] <= c.j || a.base + a.skin.h <= c.base + 0.12;
    const left = [...this.blocks], order = [];
    while (left.length) {
      const k = left.findIndex((a) => !left.some((c) => c !== a && first(c, a) && !first(a, c)));
      order.push(left.splice(Math.max(0, k), 1)[0]);
    }
    this.blocks = order;
  }
  pick(v, px, py) {
    if (this.stale) this.refresh();
    let best = null, front = -Infinity;
    for (const b of this.blocks) {
      if (!b.free) continue;
      const [x, y, z] = this.middle(b), reach = v.unit * (0.5 + 0.22 * Math.min(...b.skin.size));
      // Test along the length, so long blocks can be grabbed anywhere.
      for (let k = 0; k < b.skin.size[0]; k++) {
        const [sx, sy] = v.to(x + k + 0.5 - b.skin.size[0] / 2, y, z);
        if (Math.hypot(px - sx, py - sy) < reach && b.i + b.j + b.z > front) (best = b), (front = b.i + b.j + b.z);
      }
    }
    return best;
  }

  // ---- Breaking ----
  splinter(t) {
    const list = this.cracks[t];
    if (list.length > 3) return;
    const line = [[Math.random(), Math.random() < 0.5 ? 0 : 1]];
    for (let k = 0; k < 4; k++) line.push([clamp(line[k][0] + (Math.random() - 0.5) * 0.5, 0, 1), lerp(line[0][1], 0.5, (k + 1) / 4) + (Math.random() - 0.5) * 0.2]);
    list.push(line);
  }
  snap(k) {
    this.ok[k] = 0;
    this.broken++;
    if (this.crackAt[k] > this.age) this.crackAt[k] = this.age;
    if (JA[k] >= 0) this.splinter(JA[k]);
    if (JB[k] >= 0) this.splinter(JB[k]);
  }
  release(t) {
    if (!this.alive[t]) return;
    this.alive[t] = 0;
    this.fallen++;
    this.stale = true;
    const x = (t % N) - E + 0.5, y = Math.floor(t / N) - E + 0.5, r = () => (Math.random() - 0.5) * 2;
    // Pieces tip towards the middle of the hole as they go.
    const lean = this.collapsing ? 1.5 : 0.4, far = Math.hypot(x - this.low[0], y - this.low[1]) || 1;
    this.bodies.push({
      p: [x, y, this.z[t] - 0.085], v: [r() * 0.3, r() * 0.3, Math.min(this.v[t], 0)], m: SPIN0,
      w: [((y - this.low[1]) / far) * -lean + r() * 0.9, ((x - this.low[0]) / far) * lean + r() * 0.9, r() * 0.8],
      shard: this.shape.outline(t),
    });
    // Blocks fall once half their footprint has gone, and take whatever is on top.
    const going = new Set(this.blocks.filter((b) => this.covers(b, t) && b.tiles.filter((c) => !this.alive[c]).length * 2 >= b.tiles.length));
    for (const b of going) for (const top of this.above(b)) going.add(top);
    for (const b of going) this.swallow(b, [r() * 0.4, r() * 0.4, Math.min(b.v, 0)], [r() * 2.4, r() * 2.4, r() * 1.6]);
  }
  swallow(b, v, w) {
    this.bodies.push({ p: this.middle(b), v, w, m: SPIN0, skin: b.skin });
    this.swallowed.push(b.skin);
    this.lift(b);
  }
  collapse() {
    if (this.collapsing) return;
    this.collapsing = true;
    this.collapsedAt = this.age;
    // Start from the deepest point: cracks race outwards, hang for a beat, then
    // the pieces go.
    let low = 0;
    for (let t = 0; t < TILES; t++) if (this.alive[t] && this.z[t] < this.z[low]) low = t;
    if (this.z[low] > -0.02) low = (TILES - 1) / 2;
    const li = low % N, lj = Math.floor(low / N);
    this.low = [li - E + 0.5, lj - E + 0.5];
    let reach = 1;
    for (let t = 0; t < TILES; t++) reach = Math.max(reach, Math.hypot((t % N) - li, Math.floor(t / N) - lj));
    for (let t = 0; t < TILES; t++) this.fallAt[t] = this.age + 0.5 + (Math.hypot((t % N) - li, Math.floor(t / N) - lj) / reach) * 0.62 + Math.random() * 0.13;
    for (let k = 0; k < JOINTS; k++) {
      const [x, y] = this.shape.middle(k);
      this.crackAt[k] = Math.min(this.crackAt[k], this.age + (Math.hypot(x - this.low[0], y - this.low[1]) / reach) * 0.26 + Math.random() * 0.05);
    }
    for (let k = 0; k < 30; k++) {
      const a = Math.random() * 7, d = Math.random() * 1.6, s = 0.05 + Math.random() * 0.1;
      this.chips.push({ x: this.low[0] + Math.cos(a) * d, y: this.low[1] + Math.sin(a) * d, z: 0.05, vx: Math.cos(a) * (0.6 + d), vy: Math.sin(a) * (0.6 + d), vz: 2.5 + Math.random() * 4, a: Math.random() * 7, w: (Math.random() - 0.5) * 16, s });
    }
    this.onCollapse?.();
  }
  loose() {
    // Anything without an unbroken path back to the page falls.
    const seen = new Uint8Array(TILES), queue = [];
    for (let k = 0; k < JOINTS; k++) if (this.ok[k] && (JA[k] < 0 || JB[k] < 0)) { const t = JA[k] < 0 ? JB[k] : JA[k]; if (this.alive[t] && !seen[t]) (seen[t] = 1), queue.push(t); }
    while (queue.length) { const t = queue.pop(); for (let s = 0; s < 4; s++) { const n = NEXT[t * 4 + s]; if (n >= 0 && !seen[n] && this.alive[n] && this.ok[SIDE[t * 4 + s]]) (seen[n] = 1), queue.push(n); } }
    for (let t = 0; t < TILES; t++) if (this.alive[t] && !seen[t]) this.release(t);
  }
  step(dt) {
    this.age += dt;
    const { z, v, f, alive, ok, level } = this;
    const steps = Math.max(1, Math.ceil(dt * 240 - 0.05)), h = dt / steps;
    const stiff = STIFF * (1 + level * 0.45);
    const limit = level > 2 ? Infinity : 0.46 * (1 + level * 0.22) * (1 - Math.min(0.75, this.load / (105 + level * 45)));
    let moving = false, worst = 0, dropping = false;
    const before = this.broken;
    this.low ??= [0, 0];
    for (let s = 0; s < steps; s++) {
      if (this.stale) this.refresh();
      const { weight } = this;
      for (let t = 0; t < TILES; t++) f[t] = -GRAVITY * weight[t] - DAMP * v[t];
      for (let k = 0; k < JOINTS; k++) {
        if (!ok[k]) continue;
        const a = JA[k], b = JB[k];
        if (a < 0) f[b] -= stiff * z[b];
        else if (b < 0) f[a] -= stiff * z[a];
        else if (alive[a] && alive[b]) { const pull = stiff * (z[b] - z[a]); f[a] += pull; f[b] -= pull; }
      }
      for (let t = 0; t < TILES; t++) if (alive[t]) { v[t] += f[t] * h; z[t] += v[t] * h; }
      for (let n = this.blocks.length - 1; n >= 0; n--) {
        const b = this.blocks[n], live = b.live;
        if (!live.length) { if (b.z < 0.4) this.swallow(b, [0, 0, b.v], [1, 2, 0.5]); else (b.v -= 26 * h), (b.z += b.v * h); continue; }
        let sum = 0;
        for (let k = 0; k < live.length; k++) sum += z[live[k]];
        const top = b.base + sum / live.length;
        if (b.landed) { b.z = top; continue; }
        b.v -= 26 * h;
        b.z += b.v * h;
        if (b.z <= top) {
          b.landed = true;
          this.load += b.skin.load;
          for (const t of live) v[t] += (b.v * b.skin.load * 0.006) / live.length;
          b.z = top;
          this.stale = true;
        }
      }
    }
    for (let t = 0; t < TILES; t++) {
      if (!alive[t]) continue;
      if (this.fallAt[t] < this.age) this.release(t);
      else if (Math.abs(v[t]) > 0.002) moving = true;
    }
    for (let k = 0; k < JOINTS; k++) {
      const a = JA[k], b = JB[k];
      if (ok[k] && (a < 0 || alive[a]) && (b < 0 || alive[b])) {
        const pull = Math.abs((b < 0 ? 0 : z[b]) - (a < 0 ? 0 : z[a])) / limit;
        if (pull > worst) worst = pull;
        if (pull > 0.62) this.wear[k] += dt * 0.16 * pull * (a < 0 || b < 0 ? 1 : 2);
        if (pull > 1 || this.wear[k] > 1) this.snap(k);
      }
      if (this.crackAt[k] <= this.age && this.open[k] < 1) {
        if (!this.open[k] && this.collapsing) { if (a >= 0 && Math.random() < 0.5) this.splinter(a); }
        this.open[k] = Math.min(1, this.open[k] + dt * 7);
        moving = true;
      }
    }
    if (this.broken !== before && !this.collapsing) {
      const { fallen } = this;
      this.loose();
      // A hole weakens everything around it.
      if (this.fallen > fallen) for (let k = 0; k < JOINTS; k++) this.wear[k] += Math.random() * 0.35;
    }
    if (!this.collapsing && (this.fallen >= 2 || this.broken >= 12)) this.collapse();
    this.strain = worst;
    for (const b of this.bodies) {
      b.v[2] -= 15 * dt;
      for (let k = 0; k < 3; k++) b.p[k] += b.v[k] * dt;
      b.m = spin(b.m, b.w, dt);
    }
    if (this.bodies.length) this.bodies = this.bodies.filter((b) => b.p[2] > -11);
    for (const c of this.chips) { c.vz -= 15 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; c.a += c.w * dt; }
    if (this.chips.length) this.chips = this.chips.filter((c) => c.z > 0);
    for (const b of this.blocks) if (!b.landed) dropping = true;
    const status = this.collapsing ? "Oh no." : this.fallen ? "There’s something down there." : this.broken ? "That’s a crack." : level > 2 ? (this.extra > 1 ? "Yep, it’s unbreakable now." : this.load > 200 ? "I think we did it." : this.load > 120 ? "It’s still holding?!" : this.load > 60 ? "Still holding." : "Holding.") : worst > 0.62 ? "It’s creaking." : worst > 0.34 ? "It’s sagging." : "Holding.";
    const key = `${status}${this.blocks.length}`;
    if (key !== this.said) this.onStatus?.((this.status = status), (this.said = key));
    return moving || worst > 0.62 || this.bodies.length > 0 || this.collapsing || this.age < 1.6 || dropping;
  }

  // ---- Drawing ----
  // Corners are shared by joined tiles, so the sheet bends smoothly and only
  // opens up where a joint has snapped.
  linked(t, s) { const n = NEXT[t * 4 + s]; return this.ok[SIDE[t * 4 + s]] && (n < 0 || this.alive[n]); }
  corner(t, sa, sb) {
    const { z } = this;
    let sum = z[t], count = 1, across = null;
    for (let k = 0; k < 2; k++) {
      const s = k ? sb : sa, other = k ? sa : sb;
      if (!this.linked(t, s)) continue;
      const n = NEXT[t * 4 + s];
      if (n < 0) return 0;
      sum += z[n];
      count++;
      if (across === null && this.linked(n, other)) { const d = NEXT[n * 4 + other]; if (d < 0) return 0; across = z[d]; }
    }
    return across === null ? sum / count : (sum + across) / (count + 1);
  }
  project(v) {
    const { p, corners } = this, { cx, cy, unit, c, s } = v;
    for (let t = 0; t < TILES; t++) {
      if (!this.alive[t]) continue;
      const x = (t % N) - E, y = Math.floor(t / N) - E, o = t * 4;
      corners[o] = this.corner(t, 0, 2); corners[o + 1] = this.corner(t, 1, 2); corners[o + 2] = this.corner(t, 1, 3); corners[o + 3] = this.corner(t, 0, 3);
      for (let k = 0; k < 4; k++) {
        const X = x + (k === 1 || k === 2 ? 1 : 0), Y = y + (k > 1 ? 1 : 0);
        p[t * 8 + k * 2] = cx + (X * c - Y * s) * unit;
        p[t * 8 + k * 2 + 1] = cy + ((X * s + Y * c) * SIN - corners[o + k] * COS) * unit;
      }
    }
  }
  draw(ctx, v, extra) {
    const { p, corners, alive, open, shape } = this, u = v.unit, intro = this.age;
    const cracked = this.broken > 0 || this.collapsing;
    this.project(v);
    ctx.save();
    if (cracked) {
      this.prepare(v, ctx.getTransform().a);
      shape.settle(open, v);
      ctx.save();
      ctx.beginPath();
      shape.hole(ctx, alive, v);
      ctx.clip();
      this.cave.back(ctx);
      extra?.(ctx);
      // The lowest pieces are behind the pillars, the rest still in front of them.
      for (const b of this.bodies) if (b.p[2] < -2) this.drawBody(ctx, v, b, clamp(1.15 + b.p[2] / 11, 0, 1));
      this.cave.front(ctx, intro);
      for (const b of this.bodies) if (b.p[2] < -0.05 && b.p[2] >= -2) this.drawBody(ctx, v, b, 1);
      ctx.restore();
      shape.rim(ctx, alive);
    } else {
      ctx.beginPath(); ctx.moveTo(...v.to(-E, -E, 0)); ctx.lineTo(...v.to(E, -E, 0)); ctx.lineTo(...v.to(E, E, 0)); ctx.lineTo(...v.to(-E, E, 0)); ctx.closePath();
      ctx.clip();
    }
    const wide = u * 0.17;
    for (let n = 0; n < TILES; n++) {
      const t = BACK_TO_FRONT[n];
      if (!alive[t]) continue;
      const q = t * 8, o = t * 4;
      if (cracked) {
        for (const side of [1, 3]) if (!this.linked(t, side)) shape.edge(ctx, t, side, p, wide);
      }
      const dx = (corners[o + 1] + corners[o + 2] - corners[o] - corners[o + 3]) / 2, dy = (corners[o + 2] + corners[o + 3] - corners[o] - corners[o + 1]) / 2;
      const shade = clamp(1 - Math.max(0, dy * 1.15 - dx * 0.35) - Math.max(0, -this.z[t]) * 0.12, 0.62, 1);
      ctx.beginPath();
      if (cracked) shape.tile(ctx, t, p);
      else { ctx.moveTo(p[q], p[q + 1]); ctx.lineTo(p[q + 2], p[q + 3]); ctx.lineTo(p[q + 4], p[q + 5]); ctx.lineTo(p[q + 6], p[q + 7]); ctx.closePath(); }
      ctx.fillStyle = SHADES[Math.round(shade * 255)];
      ctx.fill();
      const wait = intro > 1.6 ? 1 : clamp((intro - Math.hypot((t % N) - 3, Math.floor(t / N) - 3) * 0.12) * 2.5, 0, 1);
      ctx.strokeStyle = wait === 1 ? "rgba(10,13,11,0.2)" : `rgba(10,13,11,${0.2 * wait})`;
      ctx.lineWidth = 1;
      ctx.stroke();
      if (this.target && this.held && this.covers({ skin: this.held.skin, i: this.target[0], j: this.target[1] }, t)) { ctx.fillStyle = "#3dff6e88"; ctx.fill(); }
      if (this.level) this.brace(ctx, t, wait);
      if (this.cracks[t].length) this.splinters(ctx, t);
    }
    if (cracked) drawCracks(ctx, v, this, GRID);
    // Shadows fall to the right, across whatever is beside each block.
    if (this.blocks.length) {
      const edge = () => { ctx.beginPath(); ctx.moveTo(...v.to(-E, -E, 0)); ctx.lineTo(...v.to(E, -E, 0)); ctx.lineTo(...v.to(E, E, 0)); ctx.lineTo(...v.to(-E, E, 0)); ctx.closePath(); };
      ctx.save();
      edge();
      ctx.clip();
      ctx.beginPath();
      for (const b of this.blocks) {
        if (!b.landed) continue;
        const z = b.z - b.base, l = 0.5 * (b.base + b.skin.h), k = l * 0.45;
        const x0 = b.i - E + 0.08, y0 = b.j - E + 0.08, x1 = b.i + b.skin.size[0] - E - 0.08, y1 = b.j + b.skin.size[1] - E - 0.08;
        const go = (x, y, first) => { const X = v.cx + (x * v.c - y * v.s) * u, Y = v.cy + ((x * v.s + y * v.c) * SIN - z * COS) * u; first ? ctx.moveTo(X, Y) : ctx.lineTo(X, Y); };
        go(x0, y0, true); go(x0 + l, y0 - k); go(x1 + l, y0 - k); go(x1 + l, y1 - k); go(x1, y1); go(x0, y1);
        ctx.closePath();
      }
      ctx.fillStyle = "#0a0d0b22";
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
    if (this.stale) this.refresh();
    for (const b of this.blocks) {
      const x = b.i + b.skin.size[0] / 2 - E, y = b.j + b.skin.size[1] / 2 - E, z = b.z + b.skin.h / 2;
      drawResting(ctx, v, v.cx + (x * v.c - y * v.s) * u, v.cy + ((x * v.s + y * v.c) * SIN - z * COS) * u, b.skin);
    }
    for (const b of this.bodies) if (b.p[2] >= -0.05) this.drawBody(ctx, v, b, 1);
    if (this.chips.length) {
      ctx.beginPath();
      for (const c of this.chips) {
        const x = v.cx + (c.x * v.c - c.y * v.s) * u, y = v.cy + ((c.x * v.s + c.y * v.c) * SIN - c.z * COS) * u, r = c.s * u;
        ctx.moveTo(x + Math.cos(c.a) * r, y + Math.sin(c.a) * r * 0.7); ctx.lineTo(x + Math.cos(c.a + 2.2) * r, y + Math.sin(c.a + 2.2) * r * 0.7); ctx.lineTo(x + Math.cos(c.a + 4) * r, y + Math.sin(c.a + 4) * r * 0.7);
        ctx.closePath();
      }
      ctx.fillStyle = "#f1f5f2"; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 0.9; ctx.stroke();
    }
  }
  drawBody(ctx, v, b, alpha) {
    if (b.skin) drawShape(ctx, v, b.p, b.skin, b.m, alpha);
    else drawShard(ctx, v, b);
  }
  inTile(ctx, t, a, b, first) {
    const { p } = this, q = t * 8;
    const x = lerp(lerp(p[q], p[q + 2], a), lerp(p[q + 6], p[q + 4], a), b), y = lerp(lerp(p[q + 1], p[q + 3], a), lerp(p[q + 7], p[q + 5], a), b);
    first ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
  }
  splinters(ctx, t) {
    ctx.beginPath();
    for (const line of this.cracks[t]) for (let k = 0; k < line.length; k++) this.inTile(ctx, t, line[k][0], line[k][1], !k);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
  // Each rebuild leaves the floor visibly stronger: plates over the joints, then
  // cross-braces, then a second layer inlaid in green.
  brace(ctx, t, wait) {
    ctx.globalAlpha = wait;
    if (this.level > 1) {
      const w = 0.05;
      ctx.beginPath();
      if (((t % N) + Math.floor(t / N)) % 2) { this.inTile(ctx, t, 0, w, true); this.inTile(ctx, t, w, 0); this.inTile(ctx, t, 1, 1 - w); this.inTile(ctx, t, 1 - w, 1); }
      else { this.inTile(ctx, t, 1 - w, 0, true); this.inTile(ctx, t, 1, w); this.inTile(ctx, t, w, 1); this.inTile(ctx, t, 0, 1 - w); }
      ctx.closePath();
      ctx.fillStyle = this.level > 2 ? GLOW : "#cfd7d1";
      ctx.fill();
      ctx.strokeStyle = INK; ctx.lineWidth = 0.9; ctx.stroke();
    }
    ctx.fillStyle = INK;
    ctx.beginPath();
    for (let k = 0; k < 4; k++) {
      const a = k === 1 || k === 2 ? 1 : 0, b = k > 1 ? 1 : 0, ia = a ? 0.87 : 0.13, ib = b ? 0.87 : 0.13;
      this.inTile(ctx, t, a, b, true); this.inTile(ctx, t, ia, b); this.inTile(ctx, t, ia, ib); this.inTile(ctx, t, a, ib);
      ctx.closePath();
    }
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}
export const SIZE = N;
