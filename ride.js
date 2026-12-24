// Round two: steer the plesiosaur to eight engineering ideas and tow them home.
// Failures (the sharks) go for whatever she is towing. Where an idea can do its
// real job in the game, it does, for as long as she has it.
import { Creature, PLESIOSAUR, shark } from "./deep.js";
import { view } from "./floor.js";
import { clamp, lerp } from "./util.js";

const IDEAS = [
  { id: "idempotency", name: "Idempotency", says: "Do it twice, get the same result." }, // picking something up again is harmless
  { id: "monitoring", name: "Monitoring", says: "Now you can see failures coming." }, // sharks light up as they close in
  { id: "backups", name: "Backups", says: "The next loss gets restored." }, // undoes one bite
  { id: "coupling", name: "Loose coupling", says: "One thing fails, the rest carry on." }, // a bite takes one, not two
  { id: "breaker", name: "Circuit breaker", says: "After a failure, everything gets time to recover." }, // sharks stay away longer
  { id: "retries", name: "Retries", says: "Anything lost comes back for another go." }, // lost ideas drift to her
  { id: "tests", name: "Automated tests", says: "Fewer problems get through." }, // sharks are slower
  { id: "versions", name: "Version control", says: "Every change can be undone." },
];
const FAILURES = ["Outage", "Bad data"];
const COUNT = IDEAS.length, GREEN = "#3dff6e", PALE = "#d9ffe2";
const scaled = (spec, k, speed) => ({
  ...spec, speed, length: spec.length * k, width: spec.width.map(([s, r]) => [s, r * k]),
  fins: spec.fins.map(([at, x, y, span, chord, sweep, ...rest]) => [at, x, y, span * k, chord * k, sweep * k, ...rest]),
});
const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

export class Ride {
  constructor({ say, onSolved, deep }) {
    Object.assign(this, { say, onSolved, deep, age: 0, done: 0, auto: false, tail: [], bump: 0, target: null });
    this.before = deep.creatures;
    this.hero = new Creature(scaled(PLESIOSAUR, 0.5, 4.1), [0, 0, 0, 2, 1], 0.3);
    this.sharks = [new Creature(scaled(shark(false), 0.62, 1.9), [-3, 1, 0, 4, 2], 0.7), new Creature(scaled(shark(true), 0.62, 2.2), [3, -1, 0, 4, 2], 0.2)];
    this.sharks.forEach((s, k) => { s.head = [k ? 5 : -5, k ? -2.4 : 2.6, 0]; s.agile = true; s.away = 2.5 + k * 2; });
    this.hero.agile = true;
    deep.creatures = [this.hero, ...this.sharks];
  }
  leave() { this.deep.creatures = this.before; }
  layout(x, y, w, h, camera) {
    const s = 14 / camera.f;
    this.camera = camera;
    this.edge = [x - 14, x + w + 14];
    this.box = [(x + 26 - camera.x) * s, (x + w - 26 - camera.x) * s, -(y + h - 24 - camera.y) * s, -(y + 24 - camera.y) * s];
    const unit = Math.min((w * 0.8) / (4 * Math.SQRT2), h / 4.4);
    this.board = view(x + w / 2, y + h * 0.5, unit);
    if (this.loose) return;
    // Spread the braces over the space, away from where she starts.
    const [x0, x1, y0, y1] = this.box;
    const order = IDEAS.map((_, k) => k).sort(() => Math.random() - 0.5);
    this.loose = Array.from({ length: COUNT }, (_, k) => ({
      ...IDEAS[order[k]], n: k, a: k, p: [lerp(x0, x1, ((k % 4) + 0.5) / 4 + (Math.random() - 0.5) * 0.14), lerp(y0, y1, k < 4 ? 0.14 + Math.random() * 0.2 : 0.66 + Math.random() * 0.2)],
      v: [(Math.random() - 0.5) * 0.9, (Math.random() - 0.5) * 0.9],
    }));
  }
  has(id) { return this.tail.some((b) => b.id === id); }
  world([x, y]) { return this.deep.unproject(x, y, this.camera); }
  screen(p) { const s = this.camera.f / 14; return [this.camera.x + p[0] * s, this.camera.y - p[1] * s]; }
  inside([x, y]) { const [a, b, c, d] = this.box, p = this.world([x, y]); return p[0] > a - 0.6 && p[0] < b + 0.6 && p[1] > c - 0.6 && p[1] < d + 0.6; }
  wants(x, y) { return !this.done && !!this.box && this.inside([x, y]); }
  down(x, y) { if (!this.wants(x, y)) return false; this.target = this.world([x, y]); return true; }
  move(x, y) { this.target = this.world([x, y]); }
  hover(x, y) { if (this.wants(x, y)) this.target = this.world([x, y]); }
  up() {}
  solve() { this.auto = true; }
  controls() {}
  lure() { return null; }
  get active() { return true; }
  step(dt, { ambient }) {
    if (!ambient && !this.done) return;
    this.age += dt;
    if (this.done) return this.finish(dt);
    const { hero } = this, [x0, x1, y0, y1] = this.box;
    if (this.auto && this.loose.length) this.target = [...this.loose.reduce((a, b) => (far(a.p, hero.head) < far(b.p, hero.head) ? a : b)).p, 0];
    hero.goal = this.target && [clamp(this.target[0], x0, x1), clamp(this.target[1], y0, y1), 0];
    const retry = this.has("retries");
    for (const b of this.loose) {
      b.a += dt * 0.7;
      if (retry && b.seen && !b.safe) for (const k of [0, 1]) b.v[k] += clamp(hero.head[k] - b.p[k], -1, 1) * dt * 5;
      for (const k of [0, 1]) {
        b.p[k] += b.v[k] * dt;
        const [lo, hi] = k ? [y0, y1] : [x0, x1];
        if (b.p[k] < lo) (b.p[k] = lo), (b.v[k] = Math.abs(b.v[k]));
        if (b.p[k] > hi) (b.p[k] = hi), (b.v[k] = -Math.abs(b.v[k]));
        if (Math.abs(b.v[k]) > 0.45) b.v[k] *= 1 - dt * 1.4;
      }
      b.safe = Math.max(0, (b.safe || 0) - dt);
    }
    // Nothing counts until you steer, and the instructions stay up long enough to read.
    const near = this.target && this.loose.find((b) => !b.safe && far(b.p, hero.head) < 0.62);
    if (near) {
      this.loose = this.loose.filter((b) => b !== near);
      this.tail.push(near);
      near.lit = 1;
      if (!this.loose.length) { this.done = 0.001; this.from = this.tail.map((b) => this.screen(b.p)); this.say("That’s all eight. Let’s build them in."); return; }
      const count = `${this.tail.length} of ${COUNT}.`;
      if (near.seen) this.say(this.has("idempotency") && near.id !== "idempotency" ? `${near.name} again. No harm done, it’s idempotent. ${count}` : `${near.name}, back again. ${count}`);
      else if (this.age > 3) this.say(`${near.name}. ${near.says} ${count}`);
      near.seen = true;
    }
    let lead = hero.tail;
    for (const b of this.tail) {
      const d = far(b.p, lead) || 1, gap = 0.52;
      if (d > gap) for (const k of [0, 1]) b.p[k] = lerp(b.p[k], lead[k] + ((b.p[k] - lead[k]) / d) * gap, 1 - Math.exp(-dt * 16));
      b.a += dt;
      b.lit = Math.max(0, (b.lit || 0) - dt * 2);
      lead = b.p;
    }
    this.bump = Math.max(0, this.bump - dt * 1.6);
    if (this.target) this.sharks.forEach((s, n) => {
      s.away = Math.max(0, s.away - dt);
      const prey = this.tail[Math.floor(this.tail.length / 2)];
      s.goal = s.away || !prey ? [Math.sin(this.age * 0.5 + n * 3) * x1 * 0.95, Math.cos(this.age * 0.37 + n * 2) * y1 * 0.95, 0] : [...prey.p, 0];
      s.pace = this.has("tests") ? 0.72 : 1;
      if (s.away || this.auto) return;
      const bite = this.tail.findIndex((b) => far(b.p, s.head) < 0.5);
      if (bite < 0) return;
      const what = FAILURES[n];
      s.away = this.has("breaker") ? 11 : 6.5;
      this.bump = 1;
      if (this.has("backups") && !this.restored) {
        this.restored = true;
        return this.say(`${what}! Restored from backup. Nothing lost.`);
      }
      const lost = this.tail.splice(Math.max(bite, this.tail.length - (this.has("coupling") ? 1 : 2)));
      for (const b of lost) { const a = Math.random() * 7; b.v = [Math.cos(a) * 2.6, Math.sin(a) * 2.6]; b.safe = 0.9; this.loose.push(b); }
      this.say(`${what}! Lost ${lost.map((b) => b.name.toLowerCase()).join(" and ")}.`);
    });
  }
  finish(dt) {
    this.done += dt;
    this.hero.goal = [Math.sin(this.age) * 2.5, this.box[3] * 0.8, 3];
    this.sharks.forEach((s, n) => (s.goal = [n ? 8 : -8, 3, 6]));
    if (this.done > 1.7 && !this.thanked) (this.thanked = true), this.say("Much better design. Thank you!");
    if (this.done > 3.2 && !this.told) (this.told = true), this.onSolved();
  }
  bar(ctx, x, y, r, a, colour, width) {
    // A brace is two crossed bars, seen at the floor's angle.
    ctx.lineCap = "butt";
    for (const [w, c] of [[width + 3, colour], [width, "#062a13"]]) {
      ctx.strokeStyle = c; ctx.lineWidth = w;
      ctx.beginPath();
      for (const q of [0, Math.PI / 2]) { const e = w > width ? 1 : 0.93, dx = Math.cos(a + q) * r * e, dy = Math.sin(a + q) * r * 0.62 * e; ctx.moveTo(x - dx, y - dy); ctx.lineTo(x + dx, y + dy); }
      ctx.stroke();
    }
  }
  label(ctx, text, x, y, colour) {
    ctx.font = '12px "DM Mono", monospace';
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    // Keep names inside the frame, with a dark edge so they read over anything.
    const half = text.length * 3.6 + 4, [x0, x1] = this.edge;
    x = clamp(x, x0 + half, x1 - half);
    ctx.lineJoin = "round"; ctx.lineWidth = 4; ctx.strokeStyle = "#030d07"; ctx.strokeText(text, x, y);
    ctx.fillStyle = colour; ctx.fillText(text, x, y);
  }
  draw(ctx) {
    const size = clamp(this.camera.f / 60, 9, 15);
    if (this.done) {
      const u = clamp(this.done / 0.9, 0, 1), v = this.board, line = (a, b) => { ctx.moveTo(...v.to(...a, 0)); ctx.lineTo(...v.to(...b, 0)); };
      ctx.globalAlpha = u;
      ctx.beginPath();
      [[-2, -2], [2, -2], [2, 2], [-2, 2]].forEach((p, k) => ctx[k ? "lineTo" : "moveTo"](...v.to(...p, 0)));
      ctx.closePath();
      ctx.fillStyle = "#04190cf2"; ctx.fill(); ctx.strokeStyle = GREEN; ctx.lineWidth = 2; ctx.stroke();
      ctx.beginPath();
      for (let k = -1; k < 2; k++) line([k, -2], [k, 2]), line([-2, k], [2, k]);
      ctx.lineWidth = 1; ctx.stroke();
      ctx.globalAlpha = 1;
      const cells = [];
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2 === 0) cells.push([i - 1.5, j - 1.5]);
      this.tail.forEach((b, k) => {
        const t = clamp((this.done - k * 0.09) / 0.8, 0, 1), e = t * t * (3 - 2 * t), c = v.to(...cells[k], 0), from = this.from[k];
        if (t < 1) return this.bar(ctx, lerp(from[0], c[0], e), lerp(from[1], c[1], e) - Math.sin(e * 3.14) * 40, size, b.a, PALE, 3);
        const [i, j] = cells[k];
        ctx.beginPath(); line([i - 0.5, j - 0.5], [i + 0.5, j + 0.5]); line([i + 0.5, j - 0.5], [i - 0.5, j + 0.5]);
        ctx.strokeStyle = this.done > 1.7 ? PALE : GREEN; ctx.lineWidth = v.unit * 0.09; ctx.stroke();
      });
      return;
    }
    if (this.tail.length) {
      ctx.strokeStyle = "#3dff6e88"; ctx.lineWidth = 1.2; ctx.setLineDash([3, 4]);
      ctx.beginPath(); ctx.moveTo(...this.screen(this.hero.tail));
      for (const b of this.tail) ctx.lineTo(...this.screen(b.p));
      ctx.stroke(); ctx.setLineDash([]);
    }
    for (const b of this.loose) {
      const [x, y] = this.screen(b.p), pulse = (this.age * 0.6 + b.n * 0.37) % 1;
      ctx.strokeStyle = GREEN; ctx.globalAlpha = 0.5 * (1 - pulse); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(x, y, size + pulse * 14, 0, 7); ctx.stroke();
      ctx.globalAlpha = 1;
      this.bar(ctx, x, y, size, b.a, GREEN, 3);
      this.label(ctx, b.name, x, y + size + 14, PALE);
    }
    this.sharks.forEach((s, n) => {
      const [x, y] = this.screen(s.head), near = this.tail.length ? Math.min(...this.tail.map((b) => far(b.p, s.head))) : 9;
      this.label(ctx, FAILURES[n], x, y - 16, GREEN);
      if (!this.has("monitoring") || s.away || near > 3) return;
      ctx.globalAlpha = 0.45 + 0.45 * Math.sin(this.age * 14);
      ctx.strokeStyle = PALE; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(x, y, 20, 0, 7); ctx.stroke();
      ctx.globalAlpha = 1;
    });
    for (const b of this.tail) { const [x, y] = this.screen(b.p); this.bar(ctx, x, y, size * (1 + b.lit * 0.6), b.a, b.lit ? PALE : GREEN, 3); }
    if (this.bump) { ctx.globalAlpha = this.bump * 0.8; ctx.strokeStyle = PALE; ctx.lineWidth = 2; const s = this.screen(this.tail.at(-1)?.p || this.hero.tail); ctx.beginPath(); ctx.arc(...s, (1 - this.bump) * 90 + 8, 0, 7); ctx.stroke(); ctx.globalAlpha = 1; }
  }
}
