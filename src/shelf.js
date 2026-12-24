// The working models on the Explore shelf, one function each.
import { clamp, crt, drag, fit, idle, lerp, live, local, pal, still } from "./util.js";

const svg = (box, view, markup) => {
  box.innerHTML = `<svg viewBox="0 0 ${view}" role="group">${markup}</svg>`;
  return box.firstElementChild;
};
const surface = (box, label) => {
  box.innerHTML = `<canvas role="img" aria-label="${label}"></canvas>`;
  return box.firstElementChild;
};
const pressable = (el, act) => {
  el.addEventListener("click", act);
  el.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") e.preventDefault(), act(); });
};

function sql(box) {
  // Approximate maximum lengths in metres.
  const rows = [["Whale shark", 18.8], ["Elasmosaurus", 10.3], ["White shark", 6.1], ["Scalloped hammerhead", 4.3], ["Bull shark", 3.4], ["Epaulette shark", 1]];
  box.innerHTML = `<div class="sql"><label><code>SELECT name FROM sea<br>WHERE metres &gt; <b>4</b></code><input type="range" min="0" max="19" step="0.5" value="4" aria-label="Minimum length in metres"></label><ul>${rows.map(([n, m]) => `<li style="--m:${(m / 18.8) * 100}"><span>${n}</span><i></i></li>`).join("")}</ul></div>`;
  const input = box.querySelector("input"), value = box.querySelector("b");
  const run = () => {
    value.textContent = input.value;
    input.setAttribute("aria-valuetext", `${input.value} metres, ${rows.filter((r) => r[1] > input.value).length} rows returned`);
    box.querySelectorAll("li").forEach((li, k) => li.classList.toggle("out", rows[k][1] <= +input.value));
  };
  input.addEventListener("input", run);
  run();
}

function git(box) {
  const X = [40, 104, 168, 232], IDS = ["9f1c", "a41c", "e07b", "3d92"];
  const NEW = [["b6e1", "77ad"], ["c203", "5e1f"], ["48da", "d9c0"], ["f3b7", "02ee"]];
  const el = svg(box, "360 230", `<path class="line" d="M40 160H232"/><path class="line link"/>${X.map((x, k) => `<circle class="dot" cx="${x}" cy="160" r="11"/><rect class="base" x="${x - 30}" y="134" width="60" height="68" fill="transparent"/><text x="${x}" y="194">${IDS[k]}</text>`).join("")}<text x="274" y="165" class="name">main</text><g class="branch" tabindex="0" role="slider" aria-label="Rebase the branch onto a commit" aria-valuemin="1" aria-valuemax="4"><rect x="-26" y="28" width="112" height="68" fill="transparent"/><path class="line" d="M0 70H52"/><circle class="dot hot" cx="0" cy="70" r="11"/><circle class="dot hot" cx="52" cy="70" r="11"/><text x="-2" y="44"></text><text x="52" y="44"></text></g><text x="40" y="222" class="cmd"></text>`);
  const branch = el.querySelector(".branch"), link = el.querySelector(".link"), cmd = el.querySelector(".cmd"), hashes = branch.querySelectorAll("text");
  let base = 1, x = X[1] + 40, goal = x;
  const put = () => {
    branch.setAttribute("transform", `translate(${x} 0)`);
    link.setAttribute("d", `M${X[base]} 160C${X[base] + 22} 130 ${x - 30} 74 ${x} 70`);
  };
  const say = () => {
    cmd.textContent = `git rebase ${IDS[base]}`;
    hashes.forEach((t, k) => (t.textContent = NEW[base][k]));
    branch.setAttribute("aria-valuenow", base + 1);
    branch.setAttribute("aria-valuetext", `Based on commit ${IDS[base]}`);
  };
  const kick = live(box, (t, dt) => {
    x = still() ? goal : lerp(x, goal, 1 - Math.exp(-dt * 14));
    put();
    return Math.abs(x - goal) > 0.2;
  });
  const rebase = (k) => { base = clamp(k, 0, 3); goal = X[base] + 40; say(); kick(); };
  let grab;
  const scale = () => 1 / el.getScreenCTM().a;
  // Tapping a commit on main rebases straight on to it.
  el.querySelectorAll(".base").forEach((spot, k) => spot.addEventListener("click", () => rebase(k)));
  drag(branch, {
    grip: () => true,
    start(e) { grab = e.clientX * scale() - x; },
    move(e) {
      goal = x = clamp(e.clientX * scale() - grab, 50, 276);
      const near = X.reduce((a, _, k) => (Math.abs(X[k] + 40 - x) < Math.abs(X[a] + 40 - x) ? k : a), 0);
      if (near !== base) (base = near), say();
      put();
    },
    end() { rebase(base); },
  });
  branch.addEventListener("keydown", (e) => {
    const step = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
    if (step) e.preventDefault(), rebase(base + step);
  });
  say();
  put();
}

function nand(box) {
  const input = (y, n) => `<g class="flip" tabindex="0" role="switch" aria-label="Input ${n}" aria-checked="${n === "A"}"><rect x="22" y="${y - 24}" width="84" height="48" fill="transparent"/><rect class="body" x="30" y="${y - 17}" width="64" height="34" rx="17"/><circle class="knob" cx="47" cy="${y}" r="12"/><text x="14" y="${y + 5}">${n}</text></g>`;
  const el = svg(box, "360 230", `<path class="wire a" d="M94 72H150V97H176"/><path class="wire b" d="M94 158H150V133H176"/><path class="gate" d="M176 74H214A41 41 0 0 1 214 156H176Z"/><circle class="gate" cx="263" cy="115" r="8"/><path class="wire q" d="M271 115H300"/><circle class="lamp" cx="322" cy="115" r="22"/><text x="203" y="120" class="name">NAND</text>${input(72, "A")}${input(158, "B")}<text x="322" y="164" class="out"></text>`);
  const flips = [...el.querySelectorAll(".flip")];
  const update = () => {
    const [a, b] = flips.map((f) => f.getAttribute("aria-checked") === "true"), q = !(a && b);
    el.querySelector(".a").classList.toggle("on", a);
    el.querySelector(".b").classList.toggle("on", b);
    el.querySelector(".q").classList.toggle("on", q);
    el.querySelector(".lamp").classList.toggle("on", q);
    el.querySelector(".out").textContent = q ? "1" : "0";
    el.setAttribute("aria-label", `NAND gate, output ${q ? 1 : 0}`);
  };
  flips.forEach((f) => pressable(f, () => { f.setAttribute("aria-checked", f.getAttribute("aria-checked") !== "true"); update(); }));
  update();
}

function drift(box) {
  const canvas = surface(box, "A drop of water under a microscope, with one small organism");
  let me = { x: 0, y: 0, vx: 0, vy: 0, r: 13, a: 0 }, goal = null, food = [], R = 90;
  const spawn = () => { const a = Math.random() * 7, d = Math.sqrt(Math.random()) * 0.82; return { x: Math.cos(a) * d, y: Math.sin(a) * d, s: Math.random() * 7 }; };
  food = Array.from({ length: 9 }, spawn);
  const specks = Array.from({ length: 40 }, spawn);
  const kick = live(box, (t, dt, ambient) => {
    const [ctx, w, h] = fit(canvas);
    ctx.clearRect(0, 0, w, h);
    R = Math.min(w, h) / 2 - 3;
    const cx = w / 2, cy = h / 2;
    const target = goal || (ambient ? [Math.cos(t * 0.4) * 0.5 * R, Math.sin(t * 0.63) * 0.5 * R] : [me.x, me.y]);
    me.vx += (target[0] - me.x) * dt * 5; me.vy += (target[1] - me.y) * dt * 5;
    me.vx *= 1 - dt * 3; me.vy *= 1 - dt * 3;
    me.x += me.vx * dt; me.y += me.vy * dt;
    const d = Math.hypot(me.x, me.y), edge = R - me.r - 4;
    if (d > edge) { me.x *= edge / d; me.y *= edge / d; }
    const speed = Math.hypot(me.vx, me.vy);
    if (speed > 3) { const want = Math.atan2(me.vy, me.vx); me.a += Math.atan2(Math.sin(want - me.a), Math.cos(want - me.a)) * dt * 6; }
    ctx.save();
    ctx.translate(cx, cy);
    ctx.beginPath(); ctx.arc(0, 0, R, 0, 7);
    ctx.fillStyle = "#040806"; ctx.fill();
    ctx.strokeStyle = pal().ink; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.clip();
    ctx.fillStyle = "#9fb5a6";
    for (const s of specks) { ctx.globalAlpha = 0.18 + 0.14 * Math.sin(s.s + t); ctx.fillRect(s.x * R, s.y * R, 1.5, 1.5); }
    ctx.globalAlpha = 1;
    food.forEach((f, k) => {
      const x = f.x * R, y = f.y * R;
      if (Math.hypot(x - me.x, y - me.y) < me.r + 4) { food[k] = spawn(); me.r = me.r > 25 ? 13 : me.r + 1.1; }
      ctx.save(); ctx.translate(x, y); ctx.rotate(f.s + t * 0.2);
      ctx.strokeStyle = "#3dff6e"; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.ellipse(0, 0, 5, 2.1, 0, 0, 7); ctx.moveTo(-5, 0); ctx.lineTo(5, 0); ctx.stroke();
      ctx.restore();
    });
    ctx.translate(me.x, me.y); ctx.rotate(me.a);
    const r = me.r, shape = (a) => { const wob = 1 + 0.05 * Math.sin(a * 3 + t * 3); return [Math.cos(a) * r * 1.65 * wob, Math.sin(a) * r * 0.85 * wob * (1 + 0.18 * Math.cos(a))]; };
    ctx.strokeStyle = "#e9fff0"; ctx.lineWidth = 0.9; ctx.globalAlpha = 0.75;
    ctx.beginPath();
    for (let k = 0; k < 44; k++) { const a = (k / 44) * Math.PI * 2, p = shape(a), beat = 0.45 * Math.sin(t * 13 - k * 0.8), n = Math.atan2(p[1] * 2.6, p[0]) + beat; ctx.moveTo(...p); ctx.lineTo(p[0] + Math.cos(n) * 6, p[1] + Math.sin(n) * 6); }
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.beginPath();
    for (let k = 0; k <= 40; k++) ctx.lineTo(...shape((k / 40) * Math.PI * 2));
    ctx.fillStyle = "#17241b"; ctx.fill(); ctx.lineWidth = 1.6; ctx.stroke();
    ctx.beginPath(); ctx.arc(-r * 0.3, 0, r * 0.34, 0, 7); ctx.fillStyle = "#e9fff0"; ctx.fill();
    ctx.beginPath(); ctx.arc(r * 0.62, r * 0.12, r * (0.16 + 0.05 * Math.sin(t * 2)), 0, 7); ctx.moveTo(-r * 1.05, 0); ctx.arc(-r * 1.15, 0, r * 0.13, 0, 7); ctx.lineWidth = 1; ctx.stroke();
    ctx.restore();
    return ambient || speed > 2 || !!goal;
  });
  const follow = (e) => { const [x, y] = local(e, canvas); goal = [x - canvas.clientWidth / 2, y - canvas.clientHeight / 2]; kick(); };
  canvas.addEventListener("pointermove", follow);
  canvas.addEventListener("pointerdown", follow);
  canvas.addEventListener("pointerleave", () => (goal = null));
  canvas.addEventListener("pointercancel", () => (goal = null));
}

function wave(box) {
  // The 2D wave equation on a grid, with a wall that has two slits in it.
  const canvas = surface(box, "Waves spreading from a source and passing through two slits");
  const W = 150, H = 100, WALL = 62, n = W * H;
  let now = new Float32Array(n), old = new Float32Array(n), next = new Float32Array(n);
  const open = new Uint8Array(n).fill(1), fade = new Float32Array(n).fill(1);
  for (let y = 0; y < H; y++) {
    const slit = (y > 32 && y < 40) || (y > 60 && y < 68);
    for (let x = 0; x < W; x++) {
      if (!slit && (x === WALL || x === WALL + 1)) open[y * W + x] = 0;
      const d = Math.min(x, y, W - 1 - x, H - 1 - y);
      if (d < 9) fade[y * W + x] = 0.86 + (0.14 * d) / 9;
    }
  }
  const small = new OffscreenCanvas(W, H), s = small.getContext("2d"), image = s.createImageData(W, H), px = new Uint32Array(image.data.buffer);
  let source = [24, 50], phase = 0, held = false, onSource = false, warm = 0;
  const rim = Uint32Array.from([...fade.keys()].filter((k) => fade[k] < 1)); // only the edges absorb
  // The wall is folded into the damping: where it stands, nothing gets through.
  const damp = fade.map((f, k) => (open[k] ? f : 0));
  const step = () => {
    phase += 0.42;
    const a = now, b = old, out = next, d = damp;
    for (let y = 1; y < H - 1; y++) {
      let k = y * W + 1, west = a[k - 1], c = a[k];
      for (const end = k + W - 2; k < end; k++) {
        const east = a[k + 1];
        out[k] = (1.04 * c - b[k] + 0.24 * (west + east + a[k - W] + a[k + W])) * d[k];
        west = c; c = east;
      }
    }
    const k = Math.round(source[1]) * W + Math.round(source[0]);
    next[k] += Math.sin(phase) * 1.5;
    [old, now, next] = [now, next, old];
    for (const i of rim) old[i] *= fade[i];
  };
  // Let the waves spread before anyone looks, a little at a time.
  const settle = () => { for (let k = 0; k < 10 && warm < 260; k++, warm++) step(); if (warm < 260) idle(settle); };
  idle(settle);
  // Every shade worked out once: 0..510 covers trough to crest.
  const table = (dark) => Uint32Array.from({ length: 511 }, (_, k) => {
    const v = (k - 255) / 255, a = Math.abs(v) ** 0.8;
    const [r, g, b] = dark ? [3 + a * (v > 0 ? 58 : 6), 13 + a * (v > 0 ? 242 : 90), 7 + a * (v > 0 ? 103 : 30)] : v > 0 ? [252 - a * 242, 253 - a * 240, 252 - a * 241] : [252 - a * 191, 253, 252 - a * 142];
    return (255 << 24) | (Math.round(b) << 16) | (Math.round(g) << 8) | Math.round(r);
  });
  const tables = [table(false), table(true)];
  const kick = live(box, (t, dt, ambient) => {
    if (warm < 260) for (let k = 0; k < 12 && warm < 260; k++, warm++) step();
    else if (ambient || held) { step(); step(); }
    const shade = tables[crt() ? 1 : 0];
    for (let y = 0, k = 0; y < H; y++) for (let x = 0; x < W; x++, k++) {
      const v = now[k] * (x > WALL ? 408 : 191.25);
      px[k] = shade[v > 255 ? 510 : v < -255 ? 0 : (v + 255.5) | 0];
    }
    s.putImageData(image, 0, 0);
    const [ctx, w, h] = fit(canvas), p = pal();
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(small, 0, 0, w, h);
    ctx.fillStyle = p.ink;
    const x = ((WALL + 0.5) / W) * w;
    for (const [a, b] of [[0, 32.5], [40, 60.5], [68, H]]) ctx.fillRect(x - 2, (a / H) * h, 5, ((b - a) / H) * h);
    ctx.beginPath(); ctx.arc((source[0] / W) * w, (source[1] / H) * h, 9, 0, 7);
    ctx.fillStyle = p.paper; ctx.fill(); ctx.strokeStyle = p.ink; ctx.lineWidth = 3; ctx.stroke();
    return ambient || held || warm < 260;
  });
  const place = (e) => {
    const [x, y] = local(e, canvas);
    let gx = clamp((x / canvas.clientWidth) * W, 11, W - 12);
    if (Math.abs(gx - WALL) < 4) gx = gx < WALL ? WALL - 4 : WALL + 5;
    source = [gx, clamp((y / canvas.clientHeight) * H, 11, H - 12)];
    kick();
  };
  drag(canvas, {
    // Scrolling past still works; only a finger on the source holds the page.
    grip: () => onSource,
    start(e) {
      const [x, y] = local(e, canvas);
      onSource = Math.hypot(x - (source[0] / W) * canvas.clientWidth, y - (source[1] / H) * canvas.clientHeight) < 44;
      held = true;
      place(e);
    }, move: place, end() { held = false; } });
}

// HEALPix: which equal-area pixel (ring order) a direction falls in.
function healpix(nside, z, phi) {
  const za = Math.abs(z), tt = (((phi / (Math.PI / 2)) % 4) + 4) % 4;
  if (za <= 2 / 3) {
    const a = nside * (0.5 + tt), b = nside * z * 0.75;
    const jp = Math.floor(a - b), jm = Math.floor(a + b), ir = nside + 1 + jp - jm, shift = 1 - (ir & 1);
    const ip = ((Math.floor((jp + jm - nside + shift + 1) / 2) % (4 * nside)) + 4 * nside) % (4 * nside);
    return 2 * nside * (nside - 1) + (ir - 1) * 4 * nside + ip;
  }
  const tp = tt - Math.floor(tt), m = nside * Math.sqrt(3 * (1 - za));
  const ir = Math.floor(tp * m) + Math.floor((1 - tp) * m) + 1, ip = Math.floor(tt * ir) % (4 * ir);
  return z > 0 ? 2 * ir * (ir - 1) + ip : 12 * nside * nside - 2 * ir * (ir + 1) + ip;
}
function sphere(box) {
  const canvas = surface(box, "A sphere divided into equal-area HEALPix pixels, coloured with simulated temperature noise");
  const NSIDE = 8, count = 12 * NSIDE * NSIDE, sum = new Float32Array(count), hits = new Uint16Array(count);
  const bumps = Array.from({ length: 60 }, (_, k) => { const z = Math.random() * 2 - 1, a = Math.random() * 7, r = Math.sqrt(1 - z * z), f = 2 + (k / 60) * 13; return [Math.cos(a) * r * f, Math.sin(a) * r * f, z * f, Math.random() * 7, 1 / Math.sqrt(f)]; });
  // Find the middle of every pixel, then sample the noise there.
  const mid = new Float32Array(count * 3);
  for (let k = 0; k < 12000; k++) {
    const z = 1 - (2 * k + 1) / 12000, a = k * 2.399963, r = Math.sqrt(1 - z * z), p = healpix(NSIDE, z, a);
    mid[p * 3] += Math.cos(a) * r; mid[p * 3 + 1] += Math.sin(a) * r; mid[p * 3 + 2] += z; hits[p]++;
  }
  for (let p = 0; p < count; p++) {
    const x = mid[p * 3] / hits[p], y = mid[p * 3 + 1] / hits[p], z = mid[p * 3 + 2] / hits[p];
    for (const b of bumps) sum[p] += Math.sin(b[0] * x + b[1] * y + b[2] * z + b[3]) * b[4];
    sum[p] *= hits[p];
  }
  const field = sum.map((v, k) => v / (hits[k] || 1)), order = [...field.keys()].sort((a, b) => field[a] - field[b]);
  order.forEach((k, rank) => (field[k] = rank / count));
  const D = 220, small = new OffscreenCanvas(D, D), s = small.getContext("2d"), image = s.createImageData(D, D), px = new Uint32Array(image.data.buffer);
  // The pixels of the disc: where each looks, and how lit it is. Spinning only
  // shifts the longitude, so the slow part is redone just when the tilt changes.
  const at = [], lit = [], alpha = [], ex = [], ey = [], ez = [];
  for (let j = 0; j < D; j++) for (let i = 0; i < D; i++) {
    const x = (i + 0.5) / (D / 2) - 1, y = 1 - (j + 0.5) / (D / 2), rr = x * x + y * y;
    if (rr > 1) continue;
    const z = Math.sqrt(1 - rr);
    at.push(j * D + i); ex.push(x); ey.push(y); ez.push(z); lit.push(Math.round((0.72 + 0.28 * z) * 63)); alpha.push(clamp((1 - Math.sqrt(rr)) * D * 0.7, 0, 1) * 255);
  }
  const total = at.length, where = Uint32Array.from(at), light = Uint8Array.from(lit), cover = Uint32Array.from(alpha, (a) => Math.round(a) << 24);
  const up = new Float32Array(total), turn = new Float32Array(total), level = Uint8Array.from(field, (v) => Math.min(255, Math.floor(v * 256)));
  const table = (dark) => {
    const out = new Uint32Array(256 * 64);
    for (let k = 0; k < 256; k++) for (let l = 0; l < 64; l++) {
      const v = (k + 0.5) / 256, b = l / 63, g = 18 + (v / 0.86) * 237;
      const [R, G, B] = dark ? [3 + v * v * 80, 22 + v * 233, 10 + v * 100] : v > 0.86 ? [61, 255, 110] : [g, g, g];
      out[k * 64 + l] = (Math.round(B * b) << 16) | (Math.round(G * b) << 8) | Math.round(R * b);
    }
    return out;
  };
  const tables = [table(false), table(true)];
  let yaw = 0.4, pitch = 0.45, spin = 0, held = null, tilted = null, shown = 9, seen = null, wide = 0;
  const kick = live(box, (t, dt, ambient) => {
    if (!held) { yaw += spin * dt; spin *= Math.exp(-dt * 1.6); if (ambient) yaw += dt * 0.12; }
    // Turning by less than a pixel changes nothing worth redrawing.
    if (tilted === pitch && seen === crt() && Math.abs(yaw - shown) < 0.0045 && canvas.width === wide) return ambient || !!held || Math.abs(spin) > 0.02;
    if (tilted !== pitch) {
      tilted = pitch;
      const cp = Math.cos(pitch), sp = Math.sin(pitch);
      for (let k = 0; k < total; k++) { up[k] = clamp(ey[k] * cp + ez[k] * sp, -1, 1); turn[k] = Math.atan2(ex[k], ez[k] * cp - ey[k] * sp); }
    }
    const shade = tables[crt() ? 1 : 0];
    for (let k = 0; k < total; k++) px[where[k]] = shade[level[healpix(NSIDE, up[k], turn[k] + yaw)] * 64 + light[k]] | cover[k];
    s.putImageData(image, 0, 0);
    const [ctx, w, h] = fit(canvas), size = Math.min(w, h) - 4;
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(small, (w - size) / 2, (h - size) / 2, size, size);
    ctx.beginPath(); ctx.arc(w / 2, h / 2, size / 2 - 0.5, 0, 7); ctx.strokeStyle = pal().ink; ctx.lineWidth = 1.5; ctx.stroke();
    shown = yaw; seen = crt(); wide = canvas.width;
    return ambient || !!held || Math.abs(spin) > 0.02;
  });
  drag(canvas, {
    start(e) { held = [e.clientX, e.clientY]; spin = 0; kick(); },
    move(e) {
      const k = 2 / Math.min(canvas.clientWidth, canvas.clientHeight), dx = (e.clientX - held[0]) * k;
      yaw -= dx; spin = lerp(spin, -dx * 60, 0.4);
      pitch = clamp(pitch + (e.clientY - held[1]) * k, -1.4, 1.4);
      held = [e.clientX, e.clientY]; kick();
    },
    end() { held = null; kick(); },
  });
}

const TOYS = { sql, git, nand, drift, wave, sphere };
export function shelf(box) {
  // Each model is set up shortly before it scrolls into view.
  const watch = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting) continue;
      watch.unobserve(target);
      idle(() => TOYS[target.dataset.toy]?.(target));
    }
  }, { rootMargin: "900px 0px" });
  box.querySelectorAll("[data-toy]").forEach((el) => {
    el.closest(".play").hidden = false;
    watch.observe(el);
  });
}
