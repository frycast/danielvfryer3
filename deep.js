// What lives under the floor: a plesiosaur and two sharks, each a tube of rings
// around a spine that follows its own head, plus whatever fell through.
//
// Drawn afresh every frame, so points and faces live in flat typed arrays that
// are reused, and faces are ordered with a counting sort.
import { clamp, lerp } from "./util.js";

function curve(points, s) {
  let k = 1;
  while (k < points.length - 1 && points[k][0] < s) k++;
  const [a, x] = points[k - 1], [b, y] = points[k];
  const t = clamp((s - a) / (b - a), 0, 1);
  return lerp(x, y, t * t * (3 - 2 * t));
}

export const PLESIOSAUR = {
  length: 10, rings: 58, sides: 10, speed: 1.7, sway: 0.1, beat: 1.5,
  width: [[0, 0.05], [0.025, 0.15], [0.06, 0.2], [0.09, 0.13], [0.3, 0.17], [0.42, 0.42], [0.54, 0.86], [0.66, 0.68], [0.76, 0.3], [0.9, 0.1], [1, 0.02]],
  tall: 0.82, eye: 0.05,
  // at, sideways, up, span, chord, sweep, flap
  fins: [[0.47, 1, -0.25, 2.1, 0.62, 1.0, 0.55, 0], [0.47, -1, -0.25, 2.1, 0.62, 1.0, 0.55, 0], [0.68, 1, -0.3, 1.6, 0.5, 0.9, 0.5, 1.4], [0.68, -1, -0.3, 1.6, 0.5, 0.9, 0.5, 1.4], [0.94, 0, 1, 0.42, 0.5, 0.5, 0, 0]],
};
export const shark = (hammer) => ({
  length: 3.6, rings: 26, sides: 8, speed: 1.15, sway: 0.3, beat: 3.4,
  width: [[0, 0.04], [0.06, 0.17], [0.2, 0.33], [0.36, 0.38], [0.55, 0.28], [0.8, 0.09], [1, 0.05]],
  tall: 1.1, eye: hammer ? 0 : 0.09,
  fins: [[0.4, 0, 1, 0.62, 0.5, 0.42, 0, 0], [0.32, 1, -0.3, 0.85, 0.42, 0.55, 0.08, 0], [0.32, -1, -0.3, 0.85, 0.42, 0.55, 0.08, 0], [0.98, 0, 1, 0.75, 0.36, 0.6, 0, 0], [0.98, 0, -1, 0.42, 0.3, 0.35, 0, 0], ...(hammer ? [[0.05, 1, 0, 0.55, 0.26, 0.05, 0, 0], [0.05, -1, 0, 0.55, 0.26, 0.05, 0, 0]] : [])],
});

// ---- Shared mesh buffers ----
const POINTS = 2600, FACES = 2400, FAR = 14; // FAR: camera distance
const X = new Float32Array(POINTS), Y = new Float32Array(POINTS), Z = new Float32Array(POINTS);
const SX = new Float32Array(POINTS), SY = new Float32Array(POINTS), SZ = new Float32Array(POINTS), SK = new Float32Array(POINTS);
const Q = new Uint16Array(FACES * 4), QZ = new Float32Array(FACES), QL = new Float32Array(FACES), QT = new Int16Array(FACES); // QT: -1 plain, -2 eye, else a label
let points = 0, faces = 0;
const BUCKETS = 1024, heads = new Int32Array(BUCKETS), after = new Int32Array(FACES);
const put = (x, y, z) => { X[points] = x; Y[points] = y; Z[points] = z; return points++; };
function face(a, b, c, d, light, tag) {
  const o = faces * 4;
  Q[o] = a; Q[o + 1] = b; Q[o + 2] = c; Q[o + 3] = d;
  QL[faces] = light; QT[faces++] = tag;
}
// A face of a closed shape around (tx, ty, tz): skipped when it points away.
function shell(a, b, c, d, tx, ty, tz, tag) {
  const ux = X[c] - X[a], uy = Y[c] - Y[a], uz = Z[c] - Z[a], vx = X[d] - X[b], vy = Y[d] - Y[b], vz = Z[d] - Z[b];
  let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  const l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1, mx = (X[a] + X[c]) / 2, my = (Y[a] + Y[c]) / 2, mz = (Z[a] + Z[c]) / 2;
  if (nx * (mx - tx) + ny * (my - ty) + nz * (mz - tz) < 0) { nx = -nx; ny = -ny; nz = -nz; }
  if (-nx * mx - ny * my + nz * (-FAR - mz) < 0) return;
  face(a, b, c, d, 0.55 + (0.45 * ny) / l, tag);
}
const fills = new Map();
function fillFor(light, fade) {
  const l = Math.round(light * 60), f = Math.round(fade * 40), key = l * 64 + f;
  let s = fills.get(key);
  if (!s) fills.set(key, (s = `rgb(${2 + (l / 60) * 5} ${12 + (l / 60) * 34 * (f / 40)} ${6 + (l / 60) * 14 * (f / 40)})`));
  return s;
}

export class Creature {
  constructor(spec, home, seed) {
    Object.assign(this, { spec, home, seed, phase: seed * 7, startle: 0, goal: null });
    const n = spec.rings;
    this.head = [home[0] + 3, home[1], home[2]];
    this.dir = [-1, 0, 0];
    this.sx = new Float32Array(n); this.sy = new Float32Array(n); this.sz = new Float32Array(n);
    this.radius = Float32Array.from({ length: n }, (_, k) => curve(spec.width, k / (n - 1)));
    this.frames = new Float32Array(n * 12); // tangent, side, up, position
    for (let k = 0; k < n; k++) { this.sx[k] = this.head[0] + (k * spec.length) / n; this.sy[k] = this.head[1]; this.sz[k] = this.head[2]; }
  }
  get tail() { const k = this.spec.rings - 1; return [this.sx[k], this.sy[k], this.sz[k]]; }
  step(dt, t, lure) {
    const { spec, home, seed, agile, head, dir, sx, sy, sz } = this;
    const a = t * 0.17 + seed * 5, goal = this.goal || lure;
    const wx = (goal ? goal[0] : home[0] + Math.sin(a) * home[3]) - head[0], wy = (goal ? goal[1] : home[1] + Math.sin(a * 1.7 + 1) * home[4]) - head[1], wz = (goal ? goal[2] : home[2] + Math.cos(a * 1.3) * 1.8) - head[2];
    const far = Math.sqrt(wx * wx + wy * wy + wz * wz), away = far || 1;
    this.startle = Math.max(0, this.startle - dt);
    const speed = agile ? spec.speed * (this.pace ?? 1) * clamp(far, 0.3, 1) : spec.speed * (this.startle ? 2.6 : lure ? clamp(far * 0.6, 0.55, 1.7) : 1);
    const turn = agile ? 1 - Math.exp(-dt * 5) : dt * (lure ? 2 : 0.9);
    const dx = dir[0] + (wx / away) * turn, dy = dir[1] + (wy / away) * turn, dz = dir[2] + (wz / away) * turn, l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
    dir[0] = dx / l; dir[1] = clamp(dy / l, agile ? -0.96 : -0.7, agile ? 0.96 : 0.7); dir[2] = dz / l;
    for (let k = 0; k < 3; k++) head[k] += dir[k] * speed * dt;
    this.phase += dt * spec.beat * (0.6 + speed / spec.speed);
    const n = spec.rings, gap = spec.length / n;
    sx[0] = head[0]; sy[0] = head[1]; sz[0] = head[2];
    for (let k = 1; k < n; k++) {
      const ex = sx[k] - sx[k - 1], ey = sy[k] - sy[k - 1], ez = sz[k] - sz[k - 1], m = gap / (Math.sqrt(ex * ex + ey * ey + ez * ez) || 1);
      sx[k] = sx[k - 1] + ex * m; sy[k] = sy[k - 1] + ey * m; sz[k] = sz[k - 1] + ez * m;
    }
  }
  mesh() {
    const { spec, phase, sx, sy, sz, radius, frames: F } = this, n = spec.rings, m = spec.sides;
    let lx = 0, ly = 0, lz = 1, prev = 0;
    for (let k = 0; k < n; k++) {
      const a = Math.max(0, k - 1), b = Math.min(n - 1, k + 1), o = k * 12;
      let tx = sx[a] - sx[b], ty = sy[a] - sy[b], tz = sz[a] - sz[b], l = Math.sqrt(tx * tx + ty * ty + tz * tz) || 1;
      tx /= l; ty /= l; tz /= l;
      // side = tangent x up, eased from ring to ring so it never flips
      let ax = -tz + lx * 0.35, ay = ly * 0.35, az = tx + lz * 0.35;
      l = Math.sqrt(ax * ax + ay * ay + az * az) || 1;
      ax /= l; ay /= l; az /= l;
      lx = ax; ly = ay; lz = az;
      const ux = ay * tz - az * ty, uy = az * tx - ax * tz, uz = ax * ty - ay * tx;
      const s = k / (n - 1), wave = Math.sin(s * 5.5 - phase) * spec.sway * s * s * 1.6, w = radius[k];
      const x = sx[k] + ax * wave, y = sy[k] + ay * wave, z = sz[k] + az * wave;
      F[o] = tx; F[o + 1] = ty; F[o + 2] = tz; F[o + 3] = ax; F[o + 4] = ay; F[o + 5] = az; F[o + 6] = ux; F[o + 7] = uy; F[o + 8] = uz; F[o + 9] = x; F[o + 10] = y; F[o + 11] = z;
      const ring = points;
      for (let e = 0; e < m; e++) { const q = (e / m) * Math.PI * 2, c = Math.cos(q) * w, d = Math.sin(q) * w * spec.tall; put(x + ax * c + ux * d, y + ay * c + uy * d, z + az * c + uz * d); }
      if (k) for (let e = 0; e < m; e++) { const f = (e + 1) % m; shell(prev + e, prev + f, ring + f, ring + e, x, y, z, -1); }
      prev = ring;
    }
    for (const [at, side, up, span, chord, sweep, flap, lag] of spec.fins) {
      const ring = Math.round(at * (n - 1)), o = ring * 12, w = radius[ring];
      const [tx, ty, tz, ax, ay, az, ux, uy, uz] = F.subarray(o, o + 9);
      let bx = ax * side + ux * up, by = ay * side + uy * up, bz = az * side + uz * up, l = Math.sqrt(bx * bx + by * by + bz * bz) || 1;
      bx /= l; by /= l; bz /= l;
      const [vx, vy, vz] = side ? [ux, uy, uz] : [ax, ay, az];
      let x = F[o + 9] + bx * w * 0.75, y = F[o + 10] + by * w * 0.75, z = F[o + 11] + bz * w * 0.75, row = 0;
      for (let k = 0; k <= 5; k++) {
        const u = k / 5;
        if (k) {
          const bend = flap * Math.sin(phase - lag - u * 1.1) * (0.6 + u * 0.7), dx = bx + vx * bend, dy = by + vy * bend, dz = bz + vz * bend, d = span / 5 / (Math.sqrt(dx * dx + dy * dy + dz * dz) || 1), back = (-sweep / 5) * (0.5 + u);
          x += dx * d + tx * back; y += dy * d + ty * back; z += dz * d + tz * back;
        }
        const c = chord * (1 - 0.78 * u ** 1.6), line = points;
        put(x + tx * c * 0.55, y + ty * c * 0.55, z + tz * c * 0.55); put(x + tx * c * 0.05, y + ty * c * 0.05, z + tz * c * 0.05); put(x - tx * c * 0.45, y - ty * c * 0.45, z - tz * c * 0.45);
        if (k) { face(row, row + 1, line + 1, line, 0.7, -1); face(row + 1, row + 2, line + 2, line + 1, 0.7, -1); }
        row = line;
      }
    }
    if (spec.eye) {
      const ring = Math.max(1, Math.round(spec.eye * (n - 1))), o = ring * 12, w = radius[ring];
      for (const s of [1, -1]) {
        const z = F[o + 11] + F[o + 5] * s * w * 0.95 + F[o + 8] * w * 0.42;
        // The eye on the far side of the head stays hidden.
        if (z < F[o + 11] + 0.02) { const p = put(F[o + 9] + F[o + 3] * s * w * 0.95 + F[o + 6] * w * 0.42, F[o + 10] + F[o + 4] * s * w * 0.95 + F[o + 7] * w * 0.42, z); face(p, p, p, p, w * 0.16, -2); }
      }
    }
  }
}

const CUBE = [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]];
const SIDES = [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [3, 7, 6, 2], [0, 4, 7, 3], [1, 2, 6, 5]];

export class Deep {
  constructor() {
    this.creatures = [
      new Creature(PLESIOSAUR, [0, 0.2, 0, 4.4, 2], 0.3),
      new Creature(shark(false), [-3, 1.8, 6.5, 6, 1.5], 0.8),
      new Creature(shark(true), [2, -1.6, 8.5, 7, 1.4], 0.1),
    ];
    for (let k = 0; k < 300; k++) this.creatures.forEach((c) => c.step(0.04, k * 0.04));
    this.dust = Array.from({ length: 90 }, () => [(Math.random() - 0.5) * 24, (Math.random() - 0.5) * 11, Math.random() * 14 - 4]);
    this.pings = [];
    this.wreck([]);
  }
  wreck(skins) {
    this.blocks = skins.slice(-7).map((skin, k) => ({
      label: skin.name, half: [skin.size[0] * 0.38, skin.h * 0.42, skin.size[1] * 0.38], a: [k * 1.3, k * 2.1], w: [0.12 + (k % 3) * 0.07, 0.1 - (k % 4) * 0.05],
      p: [((k * 2.63) % 11) - 5.5, 4.5 + k * 0.8, ((k * 1.7) % 5) + 2.5], v: [0, -0.9, 0], rest: ((k * 1.37) % 4.6) - 2.9,
    }));
  }
  ping(x, y) {
    this.pings.push({ x, y, t: 0 });
    this.creatures[0].startle = 0.9;
  }
  step(dt, t, lure) {
    for (let k = 0; k < this.creatures.length; k++) this.creatures[k].step(dt, t, k ? null : lure);
    const { head } = this.creatures[0];
    for (const b of this.blocks) {
      const { p, v, a, w } = b, x = p[0] - head[0], y = p[1] - head[1], z = p[2] - head[2], d = Math.sqrt(x * x + y * y + z * z) || 1;
      if (d < 1.4) { v[0] += (x / d) * dt * 6; v[1] += (y / d) * dt * 6; v[2] += (z / d) * dt * 6; }
      v[1] += (b.rest + Math.sin(t * 0.5 + b.rest * 9) * 0.25 - p[1]) * dt * 0.35;
      for (let k = 0; k < 3; k++) { v[k] *= 1 - dt * 0.55; p[k] += v[k] * dt; }
      p[0] = clamp(p[0], -9, 7);
      a[0] += w[0] * dt; a[1] += w[1] * dt;
    }
    for (const d of this.dust) { d[1] += dt * 0.1; if (d[1] > 5.5) d[1] = -5.5; }
    if (this.pings.length) { for (const p of this.pings) p.t += dt; this.pings = this.pings.filter((p) => p.t < 1.4); }
  }
  unproject(x, y, c) { return [((x - c.x) / c.f) * FAR, (-(y - c.y) / c.f) * FAR, 0]; }
  draw(ctx, w, h, c) {
    const px = (x, z) => c.x + (x * c.f) / (z + FAR), py = (y, z) => c.y - (y * c.f) / (z + FAR);
    ctx.lineWidth = 1;
    // Sea floor
    ctx.strokeStyle = "#3dff6e";
    for (let k = 0; k <= 12; k++) {
      const z = k * 2.2 - 6;
      ctx.globalAlpha = 0.34 * (1 - k / 13);
      ctx.beginPath();
      ctx.moveTo(px(-26, z), py(-4.6, z)); ctx.lineTo(px(26, z), py(-4.6, z));
      ctx.stroke();
    }
    ctx.globalAlpha = 0.13;
    ctx.beginPath();
    for (let x = -26; x <= 26; x += 2.2) { ctx.moveTo(px(x, -6), py(-4.6, -6)); ctx.lineTo(px(x, 20), py(-4.6, 20)); }
    ctx.stroke();
    ctx.fillStyle = "#3dff6e";
    for (const d of this.dust) { ctx.globalAlpha = clamp(1.1 - (d[2] + FAR) / 24, 0.1, 0.6); ctx.fillRect(px(d[0], d[2]), py(d[1], d[2]), 1.6, 1.6); }
    ctx.globalAlpha = 1;

    points = faces = 0;
    for (const creature of this.creatures) creature.mesh();
    this.blocks.forEach((b, n) => {
      const ca = Math.cos(b.a[0]), sa = Math.sin(b.a[0]), cb = Math.cos(b.a[1]), sb = Math.sin(b.a[1]), o = points;
      for (const [x0, y0, z0] of CUBE) {
        const x = x0 * b.half[0], y = y0 * b.half[1], z = z0 * b.half[2], x1 = x * ca + z * sa, z1 = z * ca - x * sa;
        put(b.p[0] + x1, b.p[1] + (y * cb - z1 * sb), b.p[2] + (y * sb + z1 * cb));
      }
      for (const [i, j, k, l] of SIDES) shell(o + i, o + j, o + k, o + l, b.p[0], b.p[1], b.p[2], n);
    });
    this.paint(ctx, c, 1);
    for (const p of this.pings) {
      ctx.strokeStyle = "#d9ffe2";
      for (let k = 0; k < 3; k++) {
        const u = p.t - k * 0.13;
        if (u <= 0) continue;
        ctx.globalAlpha = Math.max(0, 0.7 - u * 0.6);
        ctx.beginPath(); ctx.arc(p.x, p.y, u * 260, 0, 7); ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }
  // Just the plesiosaur, seen through the hole in the floor.
  glimpse(ctx, c, alpha) {
    points = faces = 0;
    this.creatures[0].mesh();
    this.paint(ctx, c, alpha);
    ctx.globalAlpha = 1;
  }
  paint(ctx, c, alpha) {
    for (let k = 0; k < points; k++) { const z = Z[k] + FAR, s = c.f / z; SX[k] = c.x + X[k] * s; SY[k] = c.y - Y[k] * s; SZ[k] = z; SK[k] = s; }
    // Furthest first
    heads.fill(-1);
    for (let k = 0; k < faces; k++) {
      const o = k * 4, z = QT[k] === -2 ? SZ[Q[o]] - 0.3 : (SZ[Q[o]] + SZ[Q[o + 1]] + SZ[Q[o + 2]] + SZ[Q[o + 3]]) / 4;
      QZ[k] = z;
      const b = clamp(((z - 3) * (BUCKETS / 34)) | 0, 0, BUCKETS - 1);
      after[k] = heads[b]; heads[b] = k;
    }
    ctx.lineJoin = "round";
    ctx.lineWidth = 1;
    ctx.strokeStyle = "#3dff6e";
    let fill = "";
    for (let b = BUCKETS - 1; b >= 0; b--) for (let k = heads[b]; k >= 0; k = after[k]) {
      const o = k * 4, i = Q[o], j = Q[o + 1], l = Q[o + 2], m = Q[o + 3], fade = clamp(1.7 - QZ[k] / 15, 0.12, 1), light = QL[k];
      if (QT[k] === -2) {
        ctx.fillStyle = fill = "#d9ffe2";
        ctx.globalAlpha = fade * alpha;
        ctx.beginPath(); ctx.arc(SX[i], SY[i], Math.max(1.5, light * SK[i]), 0, 7); ctx.fill();
        continue;
      }
      ctx.beginPath();
      ctx.moveTo(SX[i], SY[i]); ctx.lineTo(SX[j], SY[j]); ctx.lineTo(SX[l], SY[l]); ctx.lineTo(SX[m], SY[m]);
      ctx.closePath();
      ctx.globalAlpha = alpha;
      const next = fillFor(light, fade);
      if (next !== fill) ctx.fillStyle = fill = next;
      ctx.fill();
      ctx.globalAlpha = fade * (0.25 + light * 0.65) * alpha;
      ctx.stroke();
      if (QT[k] >= 0) { this.label(ctx, this.blocks[QT[k]].label, i, j, m, fade); fill = ""; }
    }
  }
  label(ctx, label, i, j, m, fade) {
    const a = SX[j] - SX[i], b = SY[j] - SY[i], c = SX[m] - SX[i], d = SY[m] - SY[i];
    ctx.save();
    ctx.globalAlpha = fade * 0.9;
    ctx.transform(a / 100, b / 100, c / 100, d / 100, SX[i], SY[i]);
    // Undo mirroring so labels always read left to right.
    if (a * d - b * c < 0) { ctx.translate(100, 0); ctx.scale(-1, 1); }
    ctx.fillStyle = "#3dff6e";
    ctx.font = `${Math.min(30, 150 / label.length)}px "DM Mono", monospace`;
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(label, 50, 50);
    ctx.restore();
  }
}
