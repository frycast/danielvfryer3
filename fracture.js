// How the floor comes apart. Every joint has a jagged break line that both its
// neighbours share, so pieces fit until they fall. Cracks show the thickness of
// the page as layers of paper, with light coming up from the cavern below.
import { clamp, lerp } from "./util.js";

const COS = Math.cos(Math.PI / 6), SIN = 0.5, INK = "#0a0d0b", GLOW = "#3dff6e";
const K = 5; // straight pieces per break line
const rand = (a, b) => a + Math.random() * (b - a);

export function fracture(grid) {
  const { N, M, E, H0, JOINTS, JA, JB, SIDE } = grid;
  // Corners wander a little, and outwards along the edge of the floor.
  const cx = new Float32Array(M * M), cy = new Float32Array(M * M), spikes = [];
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
    const c = j * M + i, ex = i === 0 ? -1 : i === N ? 1 : 0, ey = j === 0 ? -1 : j === N ? 1 : 0;
    cx[c] = i - E + (ex ? 0 : rand(-0.19, 0.19));
    cy[c] = j - E + (ey ? 0 : rand(-0.19, 0.19));
    if (!ex && !ey) continue;
    const round = ex && ey, out = round ? rand(0.06, 0.2) : (i + j + (ex ? 1 : 0)) % 2 ? rand(0.3, 0.62) : rand(-0.12, 0.14);
    cx[c] += ex * out;
    cy[c] += ey * out;
    if (out > 0.28 || round) spikes.push({ x: cx[c], y: cy[c], a: Math.atan2(cy[c] * 0.9, cx[c] * 0.9) + rand(-0.25, 0.25), big: !round });
  }
  const ends = (k) => (k < H0 ? [k, k + M] : [Math.floor((k - H0) / N) * M + ((k - H0) % N), Math.floor((k - H0) / N) * M + ((k - H0) % N) + 1]);
  const EA = new Uint8Array(JOINTS), EB = new Uint8Array(JOINTS);
  // Break lines: K+1 points each, in floor units.
  const lx = new Float32Array(JOINTS * (K + 1)), ly = new Float32Array(JOINTS * (K + 1));
  const size = new Float32Array(JOINTS);
  for (let k = 0; k < JOINTS; k++) {
    const [a, b] = ends(k), dx = cx[b] - cx[a], dy = cy[b] - cy[a], o = k * (K + 1);
    EA[k] = a; EB[k] = b;
    size[k] = rand(0.055, 0.12);
    let side = Math.random() < 0.5 ? -1 : 1;
    for (let n = 0; n <= K; n++) {
      const f = n === 0 || n === K ? n / K : (n + rand(-0.25, 0.25)) / K, w = n === 0 || n === K ? 0 : side * rand(0.02, 0.11);
      if (Math.random() < 0.72) side = -side;
      lx[o + n] = cx[a] + dx * f - dy * w;
      ly[o + n] = cy[a] + dy * f + dx * w;
    }
  }
  // Long cracks that run out across the page, with thinner branches.
  const veins = [];
  const grow = (x, y, a, steps, width, delay, depth) => {
    const points = [x, y], home = a;
    let bend = rand(-0.5, 0.5);
    for (let n = 0; n < steps; n++) {
      bend = clamp(-bend * rand(0.5, 1.2) + rand(-0.3, 0.3), -0.85, 0.85);
      const l = rand(0.24, 0.46) * (depth ? 0.75 : 1), h = home + bend;
      x += Math.cos(h) * l; y += Math.sin(h) * l;
      points.push(x, y);
      if (depth < 2 && n > 0 && n < steps - 2 && Math.random() < (depth ? 0.25 : 0.42)) grow(x, y, h + (Math.random() < 0.5 ? -1 : 1) * rand(0.5, 1.05), Math.ceil((steps - n) * rand(0.4, 0.75)), width * (1 - n / steps) * 0.55, delay + (n / steps) * 0.5, depth + 1);
    }
    veins.push({ p: Float32Array.from(points), width, delay });
  };
  spikes.sort(() => Math.random() - 0.5).forEach((s, k) => { if (k < 11) grow(s.x, s.y, s.a, Math.round(s.big ? rand(7, 12) : rand(5, 8)), s.big ? rand(0.17, 0.25) : 0.12, rand(0, 0.12), 0); });

  // ---- Per frame: where each break line is now, on screen ----
  // Lines start straight and jag out as the crack opens.
  const sx = new Float32Array(lx.length), sy = new Float32Array(ly.length); // floor units
  const px = new Float32Array(lx.length), py = new Float32Array(ly.length); // pixels, at floor level
  const loose = new Float32Array(M * M);
  let view = null;
  const X = (x, y) => view.cx + (x * view.c - y * view.s) * view.unit, Y = (x, y) => view.cy + (x * view.s + y * view.c) * SIN * view.unit;
  function settle(open, v) {
    view = v;
    loose.fill(0);
    for (let k = 0; k < JOINTS; k++) { const o = open[k]; if (o > loose[EA[k]]) loose[EA[k]] = o; if (o > loose[EB[k]]) loose[EB[k]] = o; }
    for (let k = 0; k < JOINTS; k++) {
      const a = EA[k], b = EB[k], o = k * (K + 1), wa = loose[a], wb = loose[b], w = open[k];
      const ax = lerp((a % M) - E, cx[a], wa), ay = lerp(Math.floor(a / M) - E, cy[a], wa), bx = lerp((b % M) - E, cx[b], wb), by = lerp(Math.floor(b / M) - E, cy[b], wb);
      for (let n = 0; n <= K; n++) {
        const f = n / K, x = ax + (bx - ax) * f, y = ay + (by - ay) * f;
        const inner = n === 0 || n === K ? 0 : w;
        sx[o + n] = x + (lx[o + n] - x) * inner; sy[o + n] = y + (ly[o + n] - y) * inner;
        px[o + n] = X(sx[o + n], sy[o + n]); py[o + n] = Y(sx[o + n], sy[o + n]);
      }
    }
  }
  // Follow one side of tile t, lifted to the heights of that tile's corners.
  // Sides run clockwise from the back corner: 2, 1, 3 (reversed), 0 (reversed).
  function trace(ctx, t, side, za, zb, reverse, skip) {
    const o = SIDE[t * 4 + side] * (K + 1), lift = COS * view.unit;
    for (let n = skip ? 1 : 0; n <= K; n++) {
      const m = reverse ? K - n : n, z = lerp(za, zb, n / K) * lift;
      ctx.lineTo(px[o + m], py[o + m] - z);
    }
  }
  const zs = (t, p, out) => { for (let k = 0; k < 4; k++) { const i = (t % N) - E + (k === 1 || k === 2 ? 1 : 0), j = Math.floor(t / N) - E + (k > 1 ? 1 : 0); out[k] = (Y(i, j) - p[t * 8 + k * 2 + 1]) / (COS * view.unit); } return out; };
  const h = [0, 0, 0, 0], FLAT = [0, 0, 0, 0];
  function around(ctx, t, z) {
    const o = SIDE[t * 4 + 2] * (K + 1);
    ctx.moveTo(px[o], py[o] - z[0] * COS * view.unit);
    trace(ctx, t, 2, z[0], z[1], false, true); trace(ctx, t, 1, z[1], z[2], false, true);
    trace(ctx, t, 3, z[2], z[3], true, true); trace(ctx, t, 0, z[3], z[0], true, true);
    ctx.closePath();
  }
  const shape = {
    lx, ly, EA, EB, K, veins, size, sx, sy,
    settle,
    middle(k) { const o = k * (K + 1) + 2; return [lx[o], ly[o]]; },
    tile(ctx, t, p) { around(ctx, t, zs(t, p, h)); },
    // The visible thickness of a tile along an open front edge.
    edge(ctx, t, side, p, wide) {
      const z = zs(t, p, h), [za, zb] = side === 1 ? [z[1], z[2]] : [z[3], z[2]], o = SIDE[t * 4 + side] * (K + 1), lift = COS * view.unit;
      const line = (down, first) => { for (let n = 0; n <= K; n++) { const y = py[o + n] - lerp(za, zb, n / K) * lift + down; n || !first ? ctx.lineTo(px[o + n], y) : ctx.moveTo(px[o + n], y); } };
      ctx.beginPath();
      line(0, true);
      for (let n = K; n >= 0; n--) ctx.lineTo(px[o + n], py[o + n] - lerp(za, zb, n / K) * lift + wide);
      ctx.closePath();
      ctx.fillStyle = side === 1 ? "#6d7871" : "#b4beb7";
      ctx.fill();
      ctx.beginPath(); line(wide * 0.34, true); line(wide * 0.67, true);
      ctx.strokeStyle = side === 1 ? "#39423c" : "#7a857e"; ctx.lineWidth = 0.8; ctx.stroke();
      ctx.beginPath(); line(wide, true);
      ctx.strokeStyle = INK; ctx.lineWidth = 1; ctx.stroke();
    },
    // Everything that can be seen through: the floor area, plus wherever fallen
    // edge tiles have torn the page beyond it.
    hole(ctx, alive, v) {
      ctx.moveTo(X(-E, -E), Y(-E, -E)); ctx.lineTo(X(E, -E), Y(E, -E)); ctx.lineTo(X(E, E), Y(E, E)); ctx.lineTo(X(-E, E), Y(-E, E)); ctx.closePath();
      for (let t = 0; t < N * N; t++) { const i = t % N, j = Math.floor(t / N); if (!alive[t] && (!i || !j || i === N - 1 || j === N - 1)) around(ctx, t, FLAT); }
    },
    rim(ctx, alive) {
      ctx.beginPath();
      for (let k = 0; k < JOINTS; k++) {
        const t = JA[k] < 0 ? JB[k] : JB[k] < 0 ? JA[k] : -1;
        if (t < 0 || alive[t]) continue;
        const o = k * (K + 1);
        ctx.moveTo(px[o], py[o]);
        for (let n = 1; n <= K; n++) ctx.lineTo(px[o + n], py[o + n]);
      }
      ctx.lineJoin = "round";
      ctx.strokeStyle = "#3dff6e2e"; ctx.lineWidth = 9; ctx.stroke();
      ctx.strokeStyle = INK; ctx.lineWidth = 1.6; ctx.stroke();
    },
    // A piece's outline around its own centre, for when it falls.
    outline(t) {
      const x = (t % N) - E + 0.5, y = Math.floor(t / N) - E + 0.5, out = [];
      for (const [side, reverse] of [[2, false], [1, false], [3, true], [0, true]]) { const o = SIDE[t * 4 + side] * (K + 1); for (let n = 0; n < K; n++) { const m = o + (reverse ? K - n : n); out.push(lx[m] - x, ly[m] - y); } }
      return Float32Array.from(out);
    },
  };
  return shape;
}

// ---- Cracks ----
const MAX = 400;
const ux = new Float32Array(MAX), uy = new Float32Array(MAX), dx = new Float32Array(MAX), dy = new Float32Array(MAX), mx = new Float32Array(MAX), my = new Float32Array(MAX);
const runs = []; // [start, end] pairs into the arrays above
export function drawCracks(ctx, v, floor, grid) {
  const { shape, open, alive } = floor, { size, EA, EB, veins, sx, sy } = shape, { JOINTS, JA, JB, M } = grid;
  const u = v.unit, since = floor.collapsing ? floor.age - floor.collapsedAt : 0, swell = 1 + clamp(since * 2.2, 0, 1.3);
  // How wide each corner is: a crack that stops there comes to a point.
  const meet = floor.meet ??= new Float32Array(M * M), count = floor.count ??= new Uint8Array(M * M);
  meet.fill(0); count.fill(0);
  for (let k = 0; k < JOINTS; k++) if (open[k]) for (const c of [EA[k], EB[k]]) { count[c]++; meet[c] = Math.max(meet[c], size[k] * open[k]); }
  runs.length = 0;
  let n = 0;
  const point = (x, y, z, nx, ny, w) => {
    const X = v.cx + (x * v.c - y * v.s) * u, Y = v.cy + ((x * v.s + y * v.c) * SIN - z * COS) * u;
    const ox = (nx * v.c - ny * v.s) * u * w, oy = (nx * v.s + ny * v.c) * SIN * u * w, up = oy < 0 ? 1 : -1;
    mx[n] = X; my[n] = Y;
    ux[n] = X + ox * up; uy[n] = Y + oy * up; dx[n] = X - ox * up; dy[n] = Y - oy * up;
    n++;
  };
  const flush = () => { if (runs.length) paint(ctx, u); runs.length = 0; n = 0; };
  for (let k = 0; k < JOINTS; k++) {
    const a = JA[k], b = JB[k];
    if (!open[k] || (a >= 0 && !alive[a]) || (b >= 0 && !alive[b])) continue;
    if (n + K + 2 > MAX) flush();
    const start = n, o = k * (K + 1), z = ((a < 0 ? 0 : floor.z[a]) + (b < 0 ? 0 : floor.z[b])) / 2;
    const wa = count[EA[k]] > 1 ? meet[EA[k]] : 0, wb = count[EB[k]] > 1 ? meet[EB[k]] : 0;
    for (let m = 0; m <= K; m++) {
      const p = o + Math.max(0, m - 1), q = o + Math.min(K, m + 1), ex = sx[q] - sx[p], ey = sy[q] - sy[p], l = Math.hypot(ex, ey) || 1, f = m / K;
      const w = (m === 0 ? wa : m === K ? wb : lerp(lerp(wa, wb, f), size[k] * open[k] * (m % 2 ? 1.15 : 0.75), Math.sin(f * Math.PI))) * swell * 0.5;
      point(sx[o + m], sy[o + m], z, -ey / l, ex / l, w);
    }
    runs.push(start, n);
  }
  if (since > 0.18) for (const vein of veins) {
    const t = clamp((since - 0.18 - vein.delay * 0.6) / 0.5, 0, 1);
    if (!t) continue;
    const { p } = vein, total = p.length / 2, reach = (1 - (1 - t) ** 3) * (total - 1);
    if (n + total + 2 > MAX) flush();
    const start = n;
    for (let m = 0; m < total; m++) {
      const f = Math.min(m, reach), i = Math.floor(f), r = f - i, j = Math.min(total - 1, i + 1);
      const x = lerp(p[i * 2], p[j * 2], r), y = lerp(p[i * 2 + 1], p[j * 2 + 1], r), i0 = Math.max(0, i - 1);
      const ex = p[j * 2] - p[i0 * 2], ey = p[j * 2 + 1] - p[i0 * 2 + 1], l = Math.hypot(ex, ey) || 1;
      const taper = 1 - f / Math.max(0.01, reach), w = vein.width * taper ** 0.95 * (m % 2 ? 1.12 : 0.8) * (0.55 + 0.45 * t) * 0.5;
      point(x, y, 0, -ey / l, ex / l, Math.max(w, 0.004));
      if (m >= reach) break;
    }
    runs.push(start, n);
  }
  flush();
}
function paint(ctx, u) {
  const wall = u * 0.1;
  const middle = () => { ctx.beginPath(); for (let r = 0; r < runs.length; r += 2) { ctx.moveTo(mx[runs[r]], my[runs[r]]); for (let n = runs[r] + 1; n < runs[r + 1]; n++) ctx.lineTo(mx[n], my[n]); } };
  ctx.lineJoin = ctx.lineCap = "round";
  // Light spilling on to the page
  middle();
  for (const [w, colour] of [[0.52, "#3dff6e0c"], [0.4, "#3dff6e0e"], [0.29, "#3dff6e14"], [0.18, "#3dff6e1e"]]) { ctx.strokeStyle = colour; ctx.lineWidth = u * w; ctx.stroke(); }
  // The gap, then the lit depth showing below its far edge
  ctx.beginPath();
  for (let r = 0; r < runs.length; r += 2) {
    const a = runs[r], b = runs[r + 1];
    ctx.moveTo(ux[a], uy[a]);
    for (let n = a + 1; n < b; n++) ctx.lineTo(ux[n], uy[n]);
    for (let n = b - 1; n >= a; n--) ctx.lineTo(dx[n], dy[n]);
    ctx.closePath();
  }
  ctx.fillStyle = "#121814"; ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = 1; ctx.stroke();
  ctx.beginPath();
  for (let r = 0; r < runs.length; r += 2) {
    const a = runs[r], b = runs[r + 1];
    for (let n = a; n < b; n++) { const y = uy[n] + Math.min((dy[n] - uy[n]) * 0.6, wall); n === a ? ctx.moveTo(ux[n], y) : ctx.lineTo(ux[n], y); }
    for (let n = b - 1; n >= a; n--) ctx.lineTo(dx[n], dy[n]);
    ctx.closePath();
  }
  ctx.fillStyle = GLOW; ctx.fill();
  // Two paper layers in the wall
  ctx.beginPath();
  for (let r = 0; r < runs.length; r += 2) for (const f of [0.22, 0.44]) for (let n = runs[r]; n < runs[r + 1]; n++) { const y = uy[n] + Math.min((dy[n] - uy[n]) * 0.6, wall) * f * 1.6; n === runs[r] ? ctx.moveTo(ux[n], y) : ctx.lineTo(ux[n], y); }
  ctx.strokeStyle = "#8d9890"; ctx.lineWidth = 0.6; ctx.stroke();
}

// ---- Falling pieces ----
const ax = new Float32Array(32), ay = new Float32Array(32), bx = new Float32Array(32), by = new Float32Array(32);
export function drawShard(ctx, v, b) {
  const { shard, m, p } = b, n = shard.length / 2, u = v.unit, T = 0.085;
  const X = (x, y) => v.cx + (x * v.c - y * v.s) * u, Y = (x, y, z) => v.cy + ((x * v.s + y * v.c) * SIN - z * COS) * u;
  for (let k = 0; k < n; k++) {
    const x = shard[k * 2], y = shard[k * 2 + 1], wx = p[0] + m[0] * x + m[1] * y, wy = p[1] + m[3] * x + m[4] * y, wz = p[2] + m[6] * x + m[7] * y;
    ax[k] = X(wx + m[2] * T, wy + m[5] * T); ay[k] = Y(wx + m[2] * T, wy + m[5] * T, wz + m[8] * T);
    bx[k] = X(wx - m[2] * T, wy - m[5] * T); by[k] = Y(wx - m[2] * T, wy - m[5] * T, wz - m[8] * T);
  }
  const top = v.eye[0] * m[2] + v.eye[1] * m[5] + v.eye[2] * m[8] > 0;
  const [fx, fy, gx, gy] = top ? [ax, ay, bx, by] : [bx, by, ax, ay];
  // The deeper a piece is, the more it takes on the light down there.
  const d = clamp(-p[2] / 7, 0, 1), tint = (r, g, c) => `rgb(${lerp(r, 4, d ** 0.7)} ${lerp(g, 52, d ** 0.8)} ${lerp(c, 22, d ** 0.7)})`;
  ctx.lineJoin = "round";
  ctx.beginPath();
  for (let k = 0; k < n; k++) { const j = (k + 1) % n; ctx.moveTo(fx[k], fy[k]); ctx.lineTo(fx[j], fy[j]); ctx.lineTo(gx[j], gy[j]); ctx.lineTo(gx[k], gy[k]); ctx.closePath(); }
  ctx.fillStyle = tint(112, 124, 116); ctx.fill("nonzero");
  ctx.strokeStyle = tint(60, 70, 63); ctx.lineWidth = 0.6; ctx.stroke();
  ctx.beginPath();
  for (let k = 0; k < n; k++) k ? ctx.lineTo((fx[k] + gx[k]) / 2, (fy[k] + gy[k]) / 2) : ctx.moveTo((fx[k] + gx[k]) / 2, (fy[k] + gy[k]) / 2);
  ctx.closePath();
  ctx.strokeStyle = tint(214, 221, 216); ctx.lineWidth = 0.8; ctx.stroke();
  ctx.beginPath();
  for (let k = 0; k < n; k++) k ? ctx.lineTo(fx[k], fy[k]) : ctx.moveTo(fx[k], fy[k]);
  ctx.closePath();
  ctx.fillStyle = top ? tint(248, 250, 248) : tint(196, 205, 198); ctx.fill();
  ctx.strokeStyle = d > 0.5 ? tint(10, 13, 11) : INK; ctx.lineWidth = 1; ctx.stroke();
}

// ---- The cavern ----
// Painted once into two pictures: walls behind, pillars in front. What lives
// down there swims between them.
export function cavern(shape, grid, v, scale) {
  const { N, M, E, H0 } = grid, u = v.unit, L = v.cx - 7.1 * u * 0.82, T = v.cy - 3.9 * u * 0.82 - u * 0.4;
  const W = Math.ceil(7.1 * 0.82 * 2 * u), H = Math.ceil(3.9 * 0.82 * 2 * u + u * 0.8);
  const sheet = () => { const c = document.createElement("canvas"); c.width = Math.ceil(W * scale); c.height = Math.ceil(H * scale); const g = c.getContext("2d"); g.setTransform(scale, 0, 0, scale, -L * scale, -T * scale); return [c, g]; };
  const X = (x, y) => v.cx + (x * v.c - y * v.s) * u, Y = (x, y, z) => v.cy + ((x * v.s + y * v.c) * SIN - z * COS) * u;
  const [backCanvas, g] = sheet(), [frontCanvas, f] = sheet();
  g.fillStyle = "#010503"; g.fillRect(L, T, W, H);
  const midX = v.cx, midY = v.cy + u * 1.1;
  // The two far walls, from the left corner round the back to the right corner.
  const wall = [], add = (k, reverse) => { const o = k * (shape.K + 1); for (let n = 0; n < shape.K; n++) { const m = o + (reverse ? shape.K - n : n); wall.push([shape.lx[m], shape.ly[m]]); } };
  for (let j = N - 1; j >= 0; j--) add(j * M, true);
  for (let i = 0; i < N; i++) add(H0 + i, false);
  const last = (H0 + N - 1) * (shape.K + 1) + shape.K;
  wall.push([shape.lx[last], shape.ly[last]]);
  const depth = 5.2, LIP = 0.44;
  let glowing = 0.6;
  const facets = wall.slice(0, -1).map((p, k) => {
    const q = wall[k + 1], turn = Math.atan2(q[1] - p[1], q[0] - p[0]);
    glowing = clamp(glowing + rand(-0.3, 0.3), 0.12, 1);
    return { p, q, lit: glowing * (0.55 + 0.45 * Math.abs(Math.sin(turn * 1.7 + 0.4))) };
  });
  for (const { p, q, lit } of facets) {
    const y0 = Y(p[0], p[1], -LIP * 0.7), shade = g.createLinearGradient(0, y0, 0, y0 + depth * COS * u * 0.8);
    shade.addColorStop(0, `rgb(${10 + lit * 22} ${44 + lit * 120} ${24 + lit * 52})`);
    shade.addColorStop(0.22, `rgb(${8 + lit * 40} ${36 + lit * 190} ${20 + lit * 84})`);
    shade.addColorStop(0.6, `rgb(${3 + lit * 6} ${16 + lit * 50} ${8 + lit * 22})`);
    shade.addColorStop(1, "#010503");
    g.beginPath();
    g.moveTo(X(...p), Y(...p, 0)); g.lineTo(X(...q), Y(...q, 0)); g.lineTo(X(...q) + 0.6, Y(...q, -depth)); g.lineTo(X(...p), Y(...p, -depth));
    g.closePath(); g.fillStyle = shade; g.fill();
  }
  // Streaks and shelves in the rock
  for (const { p, q, lit } of facets) for (let k = 0; k < 4; k++) {
    const r = Math.random(), x = lerp(X(...p), X(...q), r), y = lerp(Y(...p, 0), Y(...q, 0), r), a = rand(0.4, 1.4), b = a + rand(0.4, 2.2);
    g.beginPath(); g.moveTo(x, y + a * u * COS); g.lineTo(x + rand(-2, 2), y + ((a + b) / 2) * u * COS); g.lineTo(x + rand(-3, 3), y + b * u * COS);
    const bright = Math.random() < 0.45;
    g.strokeStyle = bright ? `rgba(150,255,180,${0.12 + lit * 0.4})` : "rgba(0,8,3,0.55)"; g.lineWidth = bright ? rand(0.5, 1.4) : rand(1, 3.5); g.stroke();
  }
  const glow = g.createRadialGradient(midX, midY + u * 0.4, 0, midX, midY + u * 0.4, u * 3.4);
  glow.addColorStop(0, "rgba(61,255,110,0.30)"); glow.addColorStop(0.5, "rgba(61,255,110,0.10)"); glow.addColorStop(1, "rgba(61,255,110,0)");
  g.fillStyle = glow; g.fillRect(L, T, W, H);
  // The torn edge: a stack of paper, seen from the side.
  const layers = ["#ffffff", "#c3ccc6", "#eef2ef", "#8f9a92", "#dfe5e1", "#6a746d", "#b2bcb5", "#39423c"];
  const edges = Array.from({ length: layers.length + 1 }, (_, n) => wall.map(() => (n ? (n / layers.length) * LIP * rand(0.8, 1.2) + (n === layers.length ? rand(0, 0.16) : 0) : 0)));
  layers.forEach((colour, n) => {
    g.beginPath();
    wall.forEach((p, k) => g[k ? "lineTo" : "moveTo"](X(...p), Y(...p, -edges[n][k])));
    for (let k = wall.length - 1; k >= 0; k--) g.lineTo(X(...wall[k]), Y(...wall[k], -Math.max(edges[n][k], edges[n + 1][k])));
    g.closePath(); g.fillStyle = colour; g.fill();
    g.strokeStyle = n === layers.length - 1 ? INK : "rgba(10,13,11,0.45)"; g.lineWidth = n === layers.length - 1 ? 1.4 : 0.6; g.stroke();
  });
  // Pillars of the same paper and rock, some tall, some lost in the dark.
  const pillars = Array.from({ length: 19 }, (_, k) => { const a = (k / 19) * Math.PI * 2 + rand(-0.15, 0.15), d = rand(1.9, 3.3), x = Math.cos(a) * d, y = Math.sin(a) * d; return { x, y, z: -rand(0.9, 2.7) - Math.max(0, x + y) * 0.5, r: rand(0.15, 0.4) }; }).sort((a, b) => a.x + a.y - b.x - b.y);
  for (const c of pillars) {
    const sides = 6, ring = Array.from({ length: sides }, (_, k) => { const a = (k / sides) * Math.PI * 2 + rand(-0.25, 0.25), r = c.r * rand(0.75, 1.2); return [c.x + Math.cos(a) * r, c.y + Math.sin(a) * r, c.z + rand(-0.07, 0.07)]; });
    const faces = ring.map((p, k) => ({ p, q: ring[(k + 1) % sides] })).filter(({ p, q }) => (p[0] + q[0]) / 2 + (p[1] + q[1]) / 2 > c.x + c.y).sort((a, b) => a.p[0] + a.p[1] - b.p[0] - b.p[1]);
    for (const { p, q } of faces) {
      const right = X(p[0], p[1]) + X(q[0], q[1]) > 2 * X(c.x, c.y), inward = (X(c.x, c.y) < midX) === right, y0 = Y(...p), y1 = y0 + rand(2.2, 3.4) * u, shade = f.createLinearGradient(0, y0, 0, y1);
      shade.addColorStop(0, inward ? "#2fae58" : "#0d3a20"); shade.addColorStop(0.25, inward ? "#49e07a" : "#0f4826"); shade.addColorStop(0.7, inward ? "rgba(12,70,34,0.95)" : "rgba(3,20,10,0.95)"); shade.addColorStop(1, "rgba(1,5,3,0)");
      f.beginPath(); f.moveTo(X(p[0], p[1]), Y(...p)); f.lineTo(X(q[0], q[1]), Y(...q)); f.lineTo(X(q[0], q[1]), y1); f.lineTo(X(p[0], p[1]), y1); f.closePath(); f.fillStyle = shade; f.fill();
      for (let k = 0; k < 3; k++) { const r = Math.random(), x = lerp(X(p[0], p[1]), X(q[0], q[1]), r); f.beginPath(); f.moveTo(x, y0 + rand(0.2, 0.6) * u); f.lineTo(x + rand(-1.5, 1.5), y0 + rand(0.9, 2) * u); f.strokeStyle = inward ? "rgba(190,255,208,0.4)" : "rgba(0,6,2,0.6)"; f.lineWidth = rand(0.6, 1.8); f.stroke(); }
    }
    f.beginPath(); ring.forEach((p, k) => f[k ? "lineTo" : "moveTo"](X(p[0], p[1]), Y(...p))); f.closePath();
    const far = clamp((-c.z - 0.9) / 2.6, 0, 1);
    f.fillStyle = `rgb(${lerp(214, 40, far)} ${lerp(240, 120, far)} ${lerp(222, 66, far)})`; f.fill(); f.strokeStyle = INK; f.lineWidth = 0.9; f.stroke();
  }
  const motes = Array.from({ length: 34 }, () => ({ x: rand(-3, 3), y: rand(-3, 3), z: rand(-5, 0.4), v: rand(0.25, 0.9), r: rand(0.6, 1.7) }));
  return {
    unit: u, yaw: v.yaw,
    back(ctx) { ctx.drawImage(backCanvas, L, T, W, H); },
    front(ctx, t) {
      ctx.drawImage(frontCanvas, L, T, W, H);
      ctx.fillStyle = "#c8ffd6";
      for (const m of motes) { const z = ((m.z + 5 + t * m.v) % 5.4) - 5; ctx.globalAlpha = clamp((z + 5) * 0.6, 0, 1) * clamp((0.4 - z) * 2, 0, 1) * 0.85; ctx.beginPath(); ctx.arc(X(m.x, m.y), Y(m.x, m.y, z), m.r, 0, 7); ctx.fill(); }
      ctx.globalAlpha = 1;
    },
  };
}
