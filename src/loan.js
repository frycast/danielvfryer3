// A warm-up for the papers, from "There are no free explanations" (thesis, section 1.2.4):
// a model whose SHAP values are all exactly zero for a decision that two facts plainly drive.
import { fit, lerp, live, pal } from "./util.js";

const FACTS = ["Credit card", "Car loan", "Cat"], SAM = [1, 1, 0], PASS = 60;
const STATES = Array.from({ length: 8 }, (_, k) => [k >> 2, (k >> 1) & 1, k & 1]);
const score = ([card, car]) => [10, 90, 50][card + car]; // the thesis's labels, stretched to 0-100
const share = ([card, car]) => (card === car ? 1 / 6 : 1 / 12); // how common each kind of applicant is

// SHAP values, worked out exactly rather than typed in.
function shap(x) {
  const n = x.length, fact = (k) => (k < 2 ? 1 : k * fact(k - 1));
  const worth = (known) => STATES.reduce((sum, s) => sum + share(s) * score(s.map((v, i) => (known & (1 << i) ? x[i] : v))), 0);
  return x.map((_, i) => {
    let total = 0;
    for (let team = 0; team < 2 ** n; team++) {
      if (team & (1 << i)) continue;
      const k = [...team.toString(2)].filter((c) => c === "1").length;
      total += ((fact(k) * fact(n - k - 1)) / fact(n)) * (worth(team | (1 << i)) - worth(team));
    }
    return Math.round(total * 10) / 10 + 0;
  });
}

export function loan(root) {
  const box = root.querySelector(".loan");
  const why = shap(SAM);
  box.innerHTML = `<canvas role="img" aria-label="Sam stands on one of eight blocks, one for each version of the application. Most are still hidden."></canvas><div class="readout"><p class="verdict" aria-live="polite"></p><div class="levers" role="group" aria-label="Facts about Sam">${FACTS.map((f, k) => `<button type="button"><span>${f}</span><b></b><small>Importance ${why[k]}</small></button>`).join("")}</div></div>`;
  const canvas = box.querySelector("canvas"), verdict = box.querySelector(".verdict"), buttons = [...box.querySelectorAll("button")];
  const now = [...SAM], id = (s) => s.join(""), known = { [id(SAM)]: 1 }, tall = {};
  // One block per version of Sam: card and car loan set the corner, the cat sets the island.
  const place = ([card, car, cat]) => [1 - card + cat * 2.36, 1 - car - cat * 2.36];
  const goal = (s) => (known[id(s)] ? { 10: 0.26, 50: 0.74, 90: 1.45 }[score(s)] : 0.12);
  for (const s of STATES) tall[id(s)] = goal(s);
  let from = [...SAM], hop = 1, shown = 50;

  // Stack the possible messages so the controls stay put as the verdict changes.
  const approval = (debt) => `Sam gets the loan. So, how important was the question about the ${debt}? Apparently, about as important as the one about the cat.`;
  const messages = [
    "Suppose Sam applies for a loan and the bank says no. Which of the following answers would you suggest Sam change? Have a go.",
    "Well, Sam now has a cat. Unfortunately, Sam still doesn’t have the loan. Perhaps try changing one of the other answers.",
    "Sam has neither a credit card nor a car loan, and is now considerably worse off. What happens if you put either one back?",
    approval("credit card"), approval("car loan"),
  ];
  verdict.innerHTML = messages.map(text => `<span aria-hidden="true">${text}</span>`).join("");
  const say = () => {
    const [card, car, cat] = now;
    const active = score(now) >= PASS ? 3 + card : !card && !car ? 2 : cat;
    [...verdict.children].forEach((el, i) => el.setAttribute("aria-hidden", i !== active));
    canvas.setAttribute("aria-label", `Sam’s score is ${score(now)}. Needs ${PASS} for approval. ${cat ? "Cat" : "No cat"}.`);
    buttons.forEach((b, k) => { b.setAttribute("aria-pressed", !!now[k]); b.querySelector("b").textContent = now[k] ? "Yes" : "No"; });
  };
  buttons.forEach((b, k) => b.addEventListener("click", () => { from = [...now]; now[k] = 1 - now[k]; hop = 0; say(); kick(); }));

  const kick = live(canvas, (time, dt, ambient) => {
    const [g, w, h] = fit(canvas), c = pal(), dark = c.paper === "#030d07", t = ambient ? time : 0;
    g.clearRect(0, 0, w, h);
    g.lineJoin = g.lineCap = "round";
    const U = Math.min((w - 4) / 6.5, (h - 4) / 3.84), lw = Math.max(1.2, U * 0.028), cx = w / 2 - U * 1.67, cy = h - U * 1.76;
    const P = (x, y, z = 0) => [cx + (x - y) * U * 0.7071, cy + (x + y) * U * 0.3536 - z * U * 0.866];
    const poly = (pts, fill, stroke = c.ink) => { g.beginPath(); pts.forEach((p) => g.lineTo(...p)); g.closePath(); if (fill) (g.fillStyle = fill), g.fill(); if (stroke) (g.strokeStyle = stroke), (g.lineWidth = lw), g.stroke(); };
    const block = (a, b, d, e, z, top, [T, L, R], edge) => {
      poly([P(a, e, z), P(b, e, z), P(b, e, top), P(a, e, top)], L, edge);
      poly([P(b, d, z), P(b, e, z), P(b, e, top), P(b, d, top)], R, edge);
      poly([P(a, d, top), P(b, d, top), P(b, e, top), P(a, e, top)], T, edge);
    };
    const words = (text, x, y, size, align = "center", color = c.ink, weight = 650) => { g.fillStyle = color; g.font = `${weight} ${size}px ${dark ? '"DM Mono"' : '"DM Sans"'}, sans-serif`; g.textAlign = align; g.textBaseline = "alphabetic"; g.fillText(text, x, y); };

    let moving = hop < 1;
    hop = Math.min(1, hop + dt * 2.2);
    if (hop > 0.86) known[id(now)] = 1;
    for (const s of STATES) { const k = id(s), to = goal(s); tall[k] += (to - tall[k]) * (1 - Math.exp(-dt * 9)); if (Math.abs(to - tall[k]) > 0.003) moving = true; else tall[k] = to; }
    if (hop === 1) shown += (score(now) - shown) * (1 - Math.exp(-dt * 9));
    if (Math.abs(shown - score(now)) > 0.4) moving = true; else shown = score(now);

    // The blocks: black until you try them, then as tall as the score they give.
    const here = id(hop < 0.5 ? from : now), edge = dark ? c.paper : c.ink;
    for (const cat of [0, 1]) {
      const [ox, oy] = [cat * 2.36, -cat * 2.36];
      block(ox - 0.12, ox + 2.12, oy - 0.12, oy + 2.12, -0.22, 0, [c.paper, c.faint, c.ink]);
      for (const s of STATES.filter((s) => s[2] === cat).sort((a, b) => b[0] + b[1] - a[0] - a[1])) {
        const [x, y] = place(s), k = id(s), seen = known[k], won = score(s) >= PASS, z = tall[k];
        block(x + 0.07, x + 0.93, y + 0.07, y + 0.93, 0, z, !seen ? [c.ink, c.ink, c.ink] : won ? [c.glow, dark ? c.mid : c.hot, c.ink] : [c.paper, c.faint, c.ink], !seen || (won && dark) ? c.paper : c.ink);
        if (!seen) { const [qx, qy] = P(x + 0.5, y + 0.5, z); g.save(); g.translate(qx, qy); g.scale(1, 0.62); words("?", 0, U * 0.17, U * 0.5, "center", c.paper); g.restore(); }
        if (k === here) sam();
      }
    }
    for (const cat of [0, 1]) { const [x, y] = P(cat * 2.36 + 2.12, 2.12 - cat * 2.36, -0.22); words(cat ? "Cat" : "No cat", x + U * 0.42, y, Math.max(12, U * 0.23), "left", dark ? c.ink : "#57615a", 450); }

    function sam() {
      const a = place(from), b = place(now), e = hop * hop * (3 - 2 * hop);
      const x = lerp(a[0], b[0], e) + 0.5, y = lerp(a[1], b[1], e) + 0.5;
      const z = lerp(tall[id(from)], tall[id(now)], e) + Math.sin(hop * Math.PI) * 0.75, happy = hop === 1 && score(now) >= PASS;
      const lift = happy ? Math.abs(Math.sin(t * 5)) * 0.1 : 0, q = 0.98;
      if (now[2] || (from[2] && hop < 0.5)) {
        // The cat, unbothered.
        const X = x + 0.3, Y = y - 0.12, tail = Math.sin(t * 2.4) * 0.05;
        block(X - 0.09, X + 0.09, Y - 0.15, Y + 0.1, z, z + 0.17, [c.ink, c.ink, c.ink], edge);
        block(X - 0.1, X + 0.1, Y + 0.02, Y + 0.18, z + 0.14, z + 0.31, [c.ink, c.ink, c.ink], edge);
        for (const s of [-0.07, 0.07]) poly([P(X + s - 0.04, Y + 0.1, z + 0.3), P(X + s + 0.04, Y + 0.1, z + 0.3), P(X + s, Y + 0.1, z + 0.42)], c.ink, null);
        g.strokeStyle = c.ink; g.lineWidth = lw * 1.8; g.beginPath(); g.moveTo(...P(X, Y - 0.15, z + 0.12)); g.quadraticCurveTo(...P(X, Y - 0.32, z + 0.15), ...P(X + tail, Y - 0.27, z + 0.42)); g.stroke();
        g.fillStyle = c.glow; for (const s of [-0.045, 0.045]) { g.beginPath(); g.arc(...P(X + s, Y + 0.18, z + 0.235), U * 0.017, 0, 7); g.fill(); }
      }
      const Z = z + lift, white = [c.paper, c.faint, c.paper];
      block(x - 0.2 * q, x + 0.2 * q, y - 0.16, y + 0.16, Z, Z + 0.42 * q, [c.ink, c.ink, c.ink], edge);
      block(x - 0.18, x + 0.18, y - 0.17, y + 0.17, Z + 0.42, Z + 0.72, white);
      block(x - 0.2, x + 0.2, y - 0.19, y + 0.19, Z + 0.7, Z + 0.79, [c.ink, c.ink, c.ink], edge);
      g.fillStyle = c.ink; for (const s of [-0.08, 0.08]) { g.beginPath(); g.ellipse(...P(x + s, y + 0.17, Z + 0.6), U * 0.022, U * 0.034, 0, 0, 7); g.fill(); }
      g.strokeStyle = c.ink; g.lineWidth = lw; g.beginPath(); g.moveTo(...P(x - 0.06, y + 0.17, Z + 0.5)); g.quadraticCurveTo(...P(x, y + 0.17, Z + (happy ? 0.45 : 0.53)), ...P(x + 0.06, y + 0.17, Z + 0.5)); g.stroke();
      if (hop === 1) {
        const [px, py] = P(x, y, Z + 1.08), text = score(now) >= PASS ? "Yes" : "No", W = U * 0.62, H = U * 0.34;
        g.fillStyle = happy ? c.glow : c.paper; g.strokeStyle = c.ink; g.lineWidth = lw;
        g.beginPath(); g.moveTo(px - W / 2, py - H / 2); g.lineTo(px + W / 2, py - H / 2); g.lineTo(px + W / 2, py + H / 2); g.lineTo(px + H * 0.25, py + H / 2); g.lineTo(px, py + H * 0.82); g.lineTo(px - H * 0.25, py + H / 2); g.lineTo(px - W / 2, py + H / 2); g.closePath(); g.fill(); g.stroke();
        words(text, px, py + H * 0.29, H * 0.84, "center", happy && dark ? c.paper : c.ink);
      }
    }
    const big = Math.max(25, U * 0.56), small = Math.max(12, U * 0.23);
    words(Math.round(shown), w / 2, big * 0.8, big); words(`needs ${PASS}`, w / 2, big * 0.8 + small * 1.35, small, "center", dark ? c.ink : "#57615a", 450);
    return ambient || moving;
  });
  root.hidden = false;
  say();
}
