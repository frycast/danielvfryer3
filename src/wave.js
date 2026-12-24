// Round three: the floor will not stop shaking. With three dials you build the
// exact opposite wave, crest against trough, and the two add up to nothing. The
// floor always shows their sum.
import { view } from "./floor.js";
import { clamp, lerp } from "./util.js";

const GREEN = "#3dff6e", PALE = "#d9ffe2", TAU = Math.PI * 2;
const DIALS = [
  { key: "height", name: "Height", from: 0, to: 1, start: 22 },
  { key: "waves", name: "Spacing", from: 0.6, to: 3.2, start: 88 },
  { key: "timing", name: "Timing", from: -Math.PI, to: Math.PI, start: 50 },
];

const M = 21, tones = new Map();
function tone(g, lit) {
  const a = Math.round(g), b = Math.round(lit * 32), key = a * 40 + b;
  let s = tones.get(key);
  if (!s) tones.set(key, (s = `rgb(${lerp(a * 0.2, 30, b / 32)} ${lerp(a, 150, b / 32)} ${lerp(a * 0.5, 66, b / 32)})`));
  return s;
}

export class Wave {
  constructor({ say, onSolved, kick, deep }) {
    Object.assign(this, { say, onSolved, kick, deep, age: 0, clock: 0, done: 0, still: 0, calm: 1, stage: 0 });
    const some = (a, b) => a + Math.random() * (b - a);
    // Percent along each dial. Kept away from the ends and from where they start.
    this.goal = { height: some(58, 86), waves: some(22, 56), timing: Math.random() < 0.5 ? some(16, 34) : some(66, 84) };
    for (const k of ["gx", "gy", "gz"]) this[k] = new Float32Array((M + 1) ** 2);
    this.edge = new Float32Array(2 * M + 1);
    this.at = Object.fromEntries(DIALS.map((d) => [d.key, d.start]));
  }
  controls(box) {
    box.replaceChildren(...DIALS.map((d) => {
      const label = document.createElement("label"), input = document.createElement("input");
      Object.assign(input, { type: "range", min: 0, max: 100, step: 0.5, value: d.start });
      label.append(d.name, input);
      input.addEventListener("input", () => { this.at[d.key] = +input.value; this.auto = false; this.kick(); });
      d.input = input;
      return label;
    }));
  }
  leave() { this.deep.creatures[0].goal = null; }
  layout(x, y, w, h) {
    this.area = [x, y, w, h];
    const unit = Math.min((w * 0.94) / (7 * Math.SQRT2), (h * 0.5) / (7 * 0.707));
    this.unit = unit;
    this.floor = view(x + w / 2, y + h - 7 * 0.3536 * unit - unit * 0.8, unit);
    this.half = 7 * 0.7071 * unit;
    this.scope = [x + w / 2, y + (h - 7 * 0.707 * unit - unit * 1.6) * 0.5, Math.max(26, (h - 7 * 0.707 * unit - unit * 1.6) * 0.36)];
  }
  wants() { return false; }
  down() { return false; }
  hover() {}
  move() {}
  up() {}
  lure() { return null; }
  get active() { return this.auto || this.still > 0 || this.done > 0 || Math.abs(this.calm - this.gap()) > 0.004; }
  solve() { this.auto = true; }
  // Being nearly right counts: each dial settles onto the answer as it gets close.
  value(d, percent) { return lerp(d.from, d.to, percent / 100); }
  mine(d) {
    const off = this.at[d.key] - this.goal[d.key], a = Math.abs(off);
    return this.value(d, this.goal[d.key] + off * clamp((a - 2.5) / 3.5, 0, 1));
  }
  wave(values, s) { const [a, n, p] = values; return a * Math.sin(n * TAU * s * 0.5 + p + this.clock * 1.3); }
  both() { return [DIALS.map((d) => this.value(d, this.goal[d.key])), DIALS.map((d) => this.mine(d))]; }
  gap() {
    const [shake, mine] = this.both();
    let sum = 0;
    for (let k = 0; k <= 40; k++) sum += (this.wave(shake, k / 20 - 1) - this.wave(mine, k / 20 - 1)) ** 2;
    return Math.sqrt(sum / 41) / (shake[0] * 0.7071);
  }
  step(dt, { ambient }) {
    this.age += dt;
    if (ambient) this.clock += dt;
    // She keeps her distance while you work the dials.
    this.deep.creatures[0].goal = [Math.sin(this.age * 0.3) * 6, 2.6 + Math.cos(this.age * 0.4), 9];
    if (this.auto) for (const d of DIALS) {
      this.at[d.key] = lerp(this.at[d.key], this.goal[d.key], 1 - Math.exp(-dt * 3.4));
      if (d.input) d.input.value = this.at[d.key];
    }
    const gap = this.gap();
    this.calm = lerp(this.calm, gap, 1 - Math.exp(-dt * 9));
    if (this.done) {
      this.done += dt;
      if (this.done > 2.6 && !this.told) (this.told = true), this.onSolved();
      return;
    }
    this.still = gap < 0.1 ? this.still + dt : 0;
    const right = DIALS.filter((d) => Math.abs(this.at[d.key] - this.goal[d.key]) < 2.5);
    for (const d of DIALS) d.input?.parentElement.classList.toggle("right", right.includes(d));
    if (right.length > this.stage) {
      const fresh = right.find((d) => !this.had?.includes(d)) || right[0];
      this.say(this.still ? "That’s it. Hold it…" : `${fresh.name} matches. ${right.length > 1 ? "One" : "Two"} to go.`);
    }
    this.stage = right.length;
    this.had = right;
    if (this.still > 0.7) {
      this.done = 0.001;
      for (const d of DIALS) if (d.input) d.input.disabled = true;
      this.say("Listen to that. Nothing. Thank you!");
    }
  }
  draw(ctx) {
    const [shake, mine] = this.both(), { floor: v, half } = this;
    // Your wave is upside down compared with the shaking, so adding them cancels.
    const yours = (s) => -this.wave(mine, s), rest = 1 - clamp(this.done * 2, 0, 1), left = (s) => (this.wave(shake, s) + yours(s)) * rest;
    // The traces, lined up with the floor below them.
    const [cx, cy, amp] = this.scope;
    const trace = (f, colour, width, dash = []) => {
      ctx.strokeStyle = colour; ctx.lineWidth = width; ctx.setLineDash(dash); ctx.lineJoin = "round";
      ctx.beginPath();
      for (let k = 0; k <= 120; k++) { const s = k / 60 - 1; ctx[k ? "lineTo" : "moveTo"](cx + s * half, cy - f(s) * amp); }
      ctx.stroke(); ctx.setLineDash([]);
    };
    ctx.globalAlpha = 0.35;
    trace(() => 0, GREEN, 1, [2, 6]);
    ctx.globalAlpha = 1;
    trace((s) => this.wave(shake, s), "#3dff6e33", 9);
    trace((s) => this.wave(shake, s), GREEN, 2);
    trace((s) => -this.wave(shake, s), "#d9ffe2b0", 2, [1.5, 5.5]); // where yours needs to be
    trace(yours, PALE, 2.8);
    ctx.font = '14px "DM Mono", monospace'; ctx.textBaseline = "alphabetic";
    const top = cy - amp - 12;
    ctx.fillStyle = GREEN; ctx.textAlign = "left"; ctx.fillText("— shaking", cx - half, top);
    ctx.fillStyle = "#d9ffe2b0"; ctx.textAlign = "center"; ctx.fillText("··· opposite", cx, top);
    ctx.fillStyle = PALE; ctx.textAlign = "right"; ctx.fillText("— you", cx + half, top);
    // The floor itself: crests run away from you, so it lines up with the traces.
    const { gx, gy, gz } = this, u = v.unit;
    for (let i = 0; i <= M; i++) for (let j = 0; j <= M; j++) {
      const x = (i / M) * 7 - 3.5, y = (j / M) * 7 - 3.5, k = i * (M + 1) + j;
      // Height is the same all along a crest, so work out each crest once.
      if (!i || !j) this.edge[i - j + M] = left((x - y) / 7);
      const z = this.edge[i - j + M];
      gz[k] = z; gx[k] = v.cx + (x * v.c - y * v.s) * u; gy[k] = v.cy + ((x * v.s + y * v.c) * 0.5 - z * 0.95 * 0.8660254) * u;
    }
    for (let sum = 0; sum <= 2 * M - 2; sum++) for (let i = Math.max(0, sum - M + 1); i <= Math.min(M - 1, sum); i++) {
      const j = sum - i, a = i * (M + 1) + j, b = a + M + 1, lit = this.done ? clamp(this.done * 9 - Math.hypot(i - M / 2, j - M / 2), 0, 1) : 0;
      ctx.beginPath(); ctx.moveTo(gx[a], gy[a]); ctx.lineTo(gx[b], gy[b]); ctx.lineTo(gx[b + 1], gy[b + 1]); ctx.lineTo(gx[a + 1], gy[a + 1]); ctx.closePath();
      const colour = tone(clamp(34 + (gz[b] - gz[a + 1]) * 96, 10, 110), lit);
      ctx.fillStyle = colour; ctx.fill(); ctx.strokeStyle = colour; ctx.lineWidth = 0.7; ctx.stroke();
    }
    ctx.strokeStyle = GREEN;
    for (let k = 0; k <= M; k += 3) {
      ctx.lineWidth = k % M ? 1 : 2; ctx.globalAlpha = k % M ? 0.75 : 1;
      ctx.beginPath();
      for (let n = 0; n <= M; n++) { const a = k * (M + 1) + n; n ? ctx.lineTo(gx[a], gy[a]) : ctx.moveTo(gx[a], gy[a]); }
      for (let n = 0; n <= M; n++) { const a = n * (M + 1) + k; n ? ctx.lineTo(gx[a], gy[a]) : ctx.moveTo(gx[a], gy[a]); }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
}
