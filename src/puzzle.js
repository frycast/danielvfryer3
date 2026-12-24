// Round one: a jigsaw of the floor. Six parts of a survey system fit
// together in a five by five hole. Any arrangement that fills it counts.
import { view } from "./floor.js";
import { clamp, lerp } from "./util.js";

const S = 5, GREEN = "#3dff6e", THICK = 0.2;
const MAP = ["ssscc", "siccr", "iiirr", "wippr", "wwwpp"];
export const PIECES = { s: "Sampling", c: "Consent", i: "Incentives", r: "Reminders", w: "Weighting", p: "Reporting" };
const ORDER = ["s", "c", "i", "r", "w", "p"]; // the order the finished floor lights up

export class Puzzle {
  constructor({ say, onSolved, kick, finished = false }) {
    Object.assign(this, { say, onSolved, kick, held: null, ghost: null, idle: 0, done: 0, queue: [], age: 0 });
    let map = MAP.map((row) => [...row]);
    for (let turns = Math.floor(Math.random() * 4); turns > 0; turns--) map = map[0].map((_, i) => map.map((row) => row[i]).reverse());
    this.pieces = ORDER.map((id, k) => {
      const all = [];
      map.forEach((row, y) => row.forEach((c, x) => c === id && all.push([x, y])));
      const ox = Math.min(...all.map((c) => c[0])), oy = Math.min(...all.map((c) => c[1]));
      const cells = all.map(([x, y]) => [x - ox, y - oy]);
      const w = Math.max(...cells.map((c) => c[0])) + 1, h = Math.max(...cells.map((c) => c[1])) + 1;
      return { id, name: PIECES[id], cells, w, h, home: [ox, oy], at: null, slot: [4, 1, 3, 0, 5, 2][k], off: [0, 0], push: [0, 0], grow: 0, glow: 0, run: longest(cells) };
    });
    if (finished) for (const p of this.pieces) (p.at = p.home), (p.grow = 1);
    this.finished = finished;
  }
  // Buttons that fit a piece for you, for anyone not using a pointer.
  controls(box) {
    if (this.finished) return;
    box.replaceChildren(...this.pieces.map((piece) => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = `Fit ${piece.name.toLowerCase()}`;
      button.addEventListener("click", () => { this.settle(piece); this.kick(); });
      piece.button = button;
      return button;
    }));
  }
  leave() {}
  get active() { return !!this.held || this.done > 0 || this.queue.length > 0 || this.pieces.some((p) => p.glow > 0 || Math.hypot(...p.off) > 1); }
  wants(x, y) { return !!this.held || (!this.finished && !this.done && !this.queue.length && !!this.hit(x, y, this.age)); }
  down(x, y, touch) {
    if (!this.wants(x, y)) return false;
    this.reach = touch ? this.board.unit * 0.8 : 0; // keep the piece clear of the finger
    this.grab(this.hit(x, y, this.age), x, y - this.reach);
    return true;
  }
  move(x, y) { this.carry(x, y - this.reach); }
  hover() {}
  up(cancelled) { if (cancelled) this.ghost = null; this.release(this.age); }
  lure() { const p = this.hint(); return p && this.float(p, this.age); }
  layout(x, y, w, h) {
    const unit = Math.min((w * 0.94) / (S * Math.SQRT2), (h * 0.42) / (S * 0.707));
    this.board = view(x + w / 2, y + h - unit * (S * 0.3536 + 0.36), unit);
    const top = h - unit * (S * 0.707 + 0.36);
    this.float = (p, t) => {
      const col = p.slot % 3, row = Math.floor(p.slot / 3);
      return [x + w * (0.17 + col * 0.33) + Math.sin(t * 0.7 + p.slot * 2) * 5, y + top * (0.24 + row * 0.5) + (row && col !== 1 ? unit * 0.75 : 0) + Math.cos(t * 0.9 + p.slot) * 5];
    };
  }
  // Where a piece is now: loose pieces are smaller than ones in hand or in place.
  pose(p, t) {
    if (p.at) return { v: this.board, o: [p.at[0] - S / 2, p.at[1] - S / 2] };
    const [fx, fy] = p === this.held ? this.held.xy : this.float(p, t);
    const unit = this.board.unit * lerp(0.6, 1, p.grow);
    return { v: view(fx + p.off[0], fy + p.off[1], unit), o: [-p.w / 2, -p.h / 2] };
  }
  free(p, x, y) {
    return p.cells.every(([a, b]) => {
      const i = x + a, j = y + b;
      return i >= 0 && j >= 0 && i < S && j < S && !this.pieces.some((q) => q !== p && q.at && q.cells.some(([c, d]) => q.at[0] + c === i && q.at[1] + d === j));
    });
  }
  hit(px, py, t) {
    let best = null, near = 0.85;
    for (const p of [...this.pieces].reverse()) {
      const { v, o } = this.pose(p, t), [x, y] = v.from(px, py);
      for (const [a, b] of p.cells) {
        const d = Math.max(Math.abs(x - o[0] - a - 0.5), Math.abs(y - o[1] - b - 0.5));
        if (d < (p.at ? 0.5 : near)) (best = p), (near = Math.min(near, d));
      }
    }
    return best;
  }
  grab(p, x, y) {
    this.held = p;
    p.at = null;
    p.off = [0, 0];
    this.idle = 0;
    this.carry(x, y);
    this.say(`${p.name}. Where does it go?`);
  }
  carry(x, y) {
    const p = this.held;
    p.xy = [x, y];
    const [bx, by] = this.board.from(x, y), gx = bx + S / 2 - p.w / 2, gy = by + S / 2 - p.h / 2;
    this.ghost = null;
    let near = 1.05;
    for (let i = 0; i <= S - p.w; i++) for (let j = 0; j <= S - p.h; j++) {
      const d = Math.hypot(gx - i, gy - j);
      if (d < near && this.free(p, i, j)) (near = d), (this.ghost = [i, j]);
    }
  }
  release(t) {
    const p = this.held;
    this.held = null;
    if (this.ghost) this.place(p, this.ghost);
    else {
      const [x, y] = this.float(p, t);
      p.off = [p.xy[0] - x, p.xy[1] - y];
    }
    this.ghost = null;
  }
  place(p, at) {
    p.at = at;
    p.glow = 1;
    p.off = [0, 0];
    this.idle = 0;
    const { left } = this;
    this.say(left ? `${p.name}: in. ${["", "One", "Two", "Three", "Four", "Five"][left]} to go.` : "That’s stronger than before. Thank you!");
    for (const q of this.pieces) if (q.button) q.button.hidden = !!q.at;
    if (!left) this.done = 0.001;
  }
  get left() { return this.pieces.filter((p) => !p.at).length; }
  // Put one piece where it belongs, sending anything in the way back to float.
  settle(p) {
    for (const q of this.pieces) if (q !== p && q.at && p.cells.some(([a, b]) => q.cells.some(([c, d]) => q.at[0] + c === p.home[0] + a && q.at[1] + d === p.home[1] + b))) q.at = null;
    this.place(p, p.home);
  }
  solve() { if (!this.done && !this.queue.length) this.queue = this.pieces.filter((p) => !p.at || p.at + "" !== p.home + "").map((p, k) => ({ p, t: this.age + k * 0.22 })); }
  hint() { return !this.finished && this.idle > 11 && !this.held && !this.done ? this.pieces.find((p) => !p.at) : null; }
  step(dt, { creature }) {
    this.age += dt;
    this.idle += dt;
    if (this.queue[0] && this.queue[0].t <= this.age) this.settle(this.queue.shift().p);
    for (const p of this.pieces) {
      p.grow = lerp(p.grow, p === this.held || p.at ? 1 : 0, 1 - Math.exp(-dt * 14));
      p.glow = Math.max(0, p.glow - dt * 1.8);
      if (p.at || p === this.held) continue;
      // The plesiosaur shoulders loose pieces aside; they drift back.
      const [x, y] = this.float(p, this.age), d = Math.hypot(x + p.off[0] - creature[0], y + p.off[1] - creature[1]) || 1;
      for (let k = 0; k < 2; k++) {
        if (d < 80) p.push[k] += (([x, y][k] + p.off[k] - creature[k]) / d) * dt * 160;
        p.push[k] += -p.off[k] * dt * 9;
        p.push[k] *= 1 - dt * 3;
        p.off[k] = clamp(p.off[k] + p.push[k] * dt, -400, 400);
      }
    }
    if (this.done) {
      this.done += dt;
      if (this.done > 2.5 && !this.told) (this.told = true), this.onSolved();
    }
  }
  draw(ctx) {
    const v = this.board, E = S / 2, t = this.age;
    const poly = (points) => { ctx.beginPath(); points.forEach((p, k) => ctx[k ? "lineTo" : "moveTo"](...p)); ctx.closePath(); };
    const cell = (i, j, z = 0) => [v.to(i - E, j - E, z), v.to(i + 1 - E, j - E, z), v.to(i + 1 - E, j + 1 - E, z), v.to(i - E, j + 1 - E, z)];
    poly([v.to(-E, -E, 0), v.to(E, -E, 0), v.to(E, E, 0), v.to(-E, E, 0)]);
    ctx.fillStyle = "#010603ee"; ctx.fill();
    ctx.lineWidth = 1; ctx.strokeStyle = "#3dff6e3a";
    ctx.beginPath();
    for (let k = 1; k < S; k++) { ctx.moveTo(...v.to(k - E, -E, 0)); ctx.lineTo(...v.to(k - E, E, 0)); ctx.moveTo(...v.to(-E, k - E, 0)); ctx.lineTo(...v.to(E, k - E, 0)); }
    ctx.stroke();
    poly([v.to(-E, -E, 0), v.to(E, -E, 0), v.to(E, E, 0), v.to(-E, E, 0)]);
    ctx.strokeStyle = GREEN; ctx.lineWidth = 2; ctx.stroke();
    const mark = (p, [x, y], alpha) => { ctx.fillStyle = GREEN; ctx.globalAlpha = alpha; for (const [a, b] of p.cells) { poly(cell(x + a, y + b)); ctx.fill(); } ctx.globalAlpha = 1; };
    const hint = this.hint();
    if (hint) mark(hint, hint.home, 0.16 + 0.14 * Math.sin(t * 4));
    if (this.held && this.ghost) mark(this.held, this.ghost, 0.34);
    const placed = this.pieces.filter((p) => p.at).sort((a, b) => a.at[0] + a.at[1] - b.at[0] - b.at[1]);
    // Draw placed pieces cell by cell so their edges overlap correctly.
    for (const p of placed) this.drawPiece(ctx, p, t, hint);
    for (const p of this.pieces) if (!p.at && p !== this.held) this.drawPiece(ctx, p, t, hint);
    if (this.held) this.drawPiece(ctx, this.held, t, hint);
  }
  drawPiece(ctx, p, t, hint) {
    const { v, o } = this.pose(p, t);
    const lift = p === this.held ? 0.35 : 0, z = THICK + lift, low = lift;
    const has = (a, b) => p.cells.some((c) => c[0] === a && c[1] === b);
    const lit = this.done ? clamp((this.done - 0.35 - ORDER.indexOf(p.id) * 0.2) * 5, 0, 1) : p.glow;
    const pulse = p === hint ? 0.5 + 0.5 * Math.sin(t * 4) : 0;
    const shade = (r, g, b) => `rgb(${lerp(r, 61, lit)} ${lerp(g, 255, lit)} ${lerp(b, 110, lit)})`;
    const quad = (points, fill) => { ctx.beginPath(); points.forEach((q, k) => ctx[k ? "lineTo" : "moveTo"](...v.to(q[0] + o[0], q[1] + o[1], q[2]))); ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); ctx.strokeStyle = fill; ctx.lineWidth = 0.7; ctx.stroke(); };
    const top = p.at ? shade(13, 66, 32) : p === this.held ? shade(20, 96, 46) : `rgb(${8 + pulse * 20} ${40 + pulse * 80} ${20 + pulse * 40})`;
    const edges = [];
    for (const [a, b] of [...p.cells].sort((c, d) => c[0] + c[1] - d[0] - d[1])) {
      if (!has(a + 1, b)) { quad([[a + 1, b, z], [a + 1, b + 1, z], [a + 1, b + 1, low], [a + 1, b, low]], "#04200e"); edges.push([a + 1, b, z, a + 1, b + 1, z], [a + 1, b + 1, z, a + 1, b + 1, low], [a + 1, b, low, a + 1, b + 1, low]); }
      if (!has(a, b + 1)) { quad([[a, b + 1, z], [a + 1, b + 1, z], [a + 1, b + 1, low], [a, b + 1, low]], "#07351a"); edges.push([a, b + 1, z, a + 1, b + 1, z], [a, b + 1, z, a, b + 1, low], [a, b + 1, low, a + 1, b + 1, low]); }
      if (!has(a - 1, b)) edges.push([a, b, z, a, b + 1, z]);
      if (!has(a, b - 1)) edges.push([a, b, z, a + 1, b, z]);
      quad([[a, b, z], [a + 1, b, z], [a + 1, b + 1, z], [a, b + 1, z]], top);
    }
    ctx.beginPath();
    for (const e of edges) { ctx.moveTo(...v.to(e[0] + o[0], e[1] + o[1], e[2])); ctx.lineTo(...v.to(e[3] + o[0], e[4] + o[1], e[5])); }
    ctx.strokeStyle = GREEN; ctx.lineWidth = p === this.held ? 2.2 : 1.5; ctx.lineCap = "round"; ctx.stroke();
    // The name runs along the piece's longest straight stretch.
    const { x, y, n, down } = p.run, size = Math.min(0.42, (n * 0.92) / (p.name.length * 0.6));
    if (size * v.unit < 7) return;
    const at = v.to(o[0] + x + (down ? 0.5 : n / 2), o[1] + y + (down ? n / 2 : 0.5), z);
    const a = v.to(0, 0, 0), r = down ? v.to(0, -1, 0) : v.to(1, 0, 0), d = down ? v.to(1, 0, 0) : v.to(0, 1, 0);
    ctx.save();
    ctx.transform(r[0] - a[0], r[1] - a[1], d[0] - a[0], d[1] - a[1], at[0], at[1]);
    ctx.scale(0.01, 0.01);
    ctx.fillStyle = lit > 0.5 ? "#030d07" : GREEN;
    ctx.font = `${size * 100}px "DM Mono", monospace`;
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(p.name, 0, 3);
    ctx.restore();
  }
}
function longest(cells) {
  const has = (a, b) => cells.some((c) => c[0] === a && c[1] === b);
  let best = { n: 0 };
  for (const [x, y] of cells) for (const down of [false, true]) {
    let n = 1;
    while (has(x + (down ? 0 : n), y + (down ? n : 0))) n++;
    if (n > best.n) best = { x, y, n, down };
  }
  return best;
}
