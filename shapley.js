// Shapley values for a tiny made-up prediction problem, computed exactly.
import { drag } from "./util.js";

const PLAYERS = [
  { id: "shoe", name: "Shoe size" },
  { id: "cm", name: "Arm span (cm)", span: true },
  { id: "inch", name: "Arm span (inches)", span: true },
  { id: "cubit", name: "Arm span (cubits)", span: true },
  { id: "star", name: "Star sign" },
];
// Variation in height explained by a team. Copies of arm span add nothing new.
function worth(team) {
  const shoe = team.some((p) => p.id === "shoe"), span = team.some((p) => p.span);
  return shoe && span ? 0.8 : span ? 0.6 : shoe ? 0.4 : 0;
}
const factorial = (n) => (n < 2 ? 1 : n * factorial(n - 1));
export function credit(team) {
  const n = team.length;
  return team.map((player) => {
    const others = team.filter((p) => p !== player);
    let total = 0;
    for (let mask = 0; mask < 2 ** others.length; mask++) {
      const before = others.filter((_, k) => mask & (1 << k));
      const weight = (factorial(before.length) * factorial(n - before.length - 1)) / factorial(n);
      total += weight * (worth([...before, player]) - worth(before));
    }
    return total;
  });
}
const pct = (v) => `${Math.round(v * 100)}%`;

export function shapley(box) {
  const team = box.querySelector('[data-zone="team"]'), bench = box.querySelector('[data-zone="bench"]');
  const bar = box.querySelector(".credit-bar"), note = box.querySelector("[data-note]");
  const chips = new Map(), parts = new Map();
  for (const player of PLAYERS) {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "chip";
    chip.textContent = player.name;
    chips.set(player.id, chip);
    const part = document.createElement("div");
    part.className = "credit";
    part.innerHTML = `<b></b><span>${player.name}</span>`;
    parts.set(player.id, part);
    bar.append(part);
    let from, moved;
    drag(chip, {
      start(e) { from = [e.clientX, e.clientY]; moved = false; },
      move(e) {
        const x = e.clientX - from[0], y = e.clientY - from[1];
        if (!moved && Math.hypot(x, y) < 6) return;
        moved = true;
        chip.classList.add("held");
        chip.style.transform = `translate(${x}px, ${y}px)`;
      },
      end(e) {
        chip.classList.remove("held");
        chip.style.transform = "";
        if (moved) {
          const over = [team, bench].find((z) => { const r = z.getBoundingClientRect(); return e.clientX > r.left - 20 && e.clientX < r.right + 20 && e.clientY > r.top - 20 && e.clientY < r.bottom + 20; });
          if (over) move(chip, over);
        }
        setTimeout(() => (moved = false));
      },
    });
    chip.addEventListener("click", () => !moved && move(chip, team.contains(chip) ? bench : team));
  }
  function move(chip, zone) {
    const focused = document.activeElement === chip;
    zone.querySelector(".chips").append(chip);
    if (focused) chip.focus();
    update();
  }
  function update() {
    const on = PLAYERS.filter((p) => team.contains(chips.get(p.id)));
    const shares = credit(on), share = (id) => shares[on.findIndex((p) => p.id === id)] ?? 0;
    const has = (id) => on.some((p) => p.id === id), spans = on.filter((p) => p.span);
    for (const p of PLAYERS) {
      const part = parts.get(p.id), value = share(p.id);
      part.style.setProperty("--share", value * 100);
      part.classList.toggle("off", !has(p.id));
      part.querySelector("b").textContent = pct(value);
      chips.get(p.id).setAttribute("aria-label", `${p.name}: ${has(p.id) ? "on the team, take off" : "on the bench, add"}`);
    }
    const total = worth(on);
    box.querySelector("[data-total]").textContent = pct(total);
    const each = spans.length ? share(spans[0].id) : 0;
    note.textContent =
      !on.length ? "Nobody on the team, so nothing is explained."
      : spans.length > 1 && has("shoe") && each < share("shoe") - 1e-9 ? "Now shoe size ranks first, even though arm span is the better predictor. Each copy of arm span took a share of the same credit. Pick features by this ranking and you would throw out the best one."
      : spans.length > 1 ? "The extra arm spans add no information, so they split the credit. Arm span didn’t get less useful. It just has company."
      : has("star") && share("star") < 1e-9 ? "Star sign explains nothing, so it gets nothing. That axiom works in everyone’s favour."
      : on.length === 1 ? "On its own, a feature gets all the credit."
      : "Arm span and shoe size overlap, so they share what they both explain. Now try adding arm span again in other units.";
  }
  for (const id of ["shoe", "cm"]) team.querySelector(".chips").append(chips.get(id));
  for (const id of ["inch", "cubit", "star"]) bench.querySelector(".chips").append(chips.get(id));
  box.hidden = false;
  update();
}
