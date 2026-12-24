// Runs the hero canvas: the floor on paper, and the rebuilding underneath.
import { Floor, SKINS, drawShape, view } from "./floor.js";
import { Deep } from "./deep.js";
import { Puzzle } from "./puzzle.js";
import { Ride } from "./ride.js";
import { Wave } from "./wave.js";
import { calm, crt, drag, idle, lerp, live, local, root, still } from "./util.js";

const IDLE = ["Go on, try to break it.", "It’s stronger now. Try again.", "Stronger still. Try again.", "Stronger again. Go on."];
// Each time the floor breaks, a different game puts it back together.
const ROUNDS = [
  { id: "puzzle", Game: Puzzle, ask: "Let’s rebuild it stronger. Can I have a hand?" },
  { id: "ride", Game: Ride, ask: "You broke it again! It needs better engineering. Steer her to all eight ideas, and dodge the failures." },
  { id: "wave", Game: Wave, ask: "Now it won’t stop shaking. Match the dotted wave guide. It’s the exact opposite, so they’ll cancel out." },
];

export function hero(section, toPhosphor, toPaper) {
  let canvas = section.querySelector("canvas");
  const stage = section.querySelector(".stage");
  const tray = section.querySelector(".tray");
  const status = section.querySelector("[data-floor-status]");
  const guide = section.querySelector("[data-guide]");
  const clear = section.querySelector("[data-clear]");
  const fix = section.querySelector("[data-fix]");
  const parts = section.querySelector("[data-parts]");
  const dials = section.querySelector("[data-dials]");
  let ctx = canvas.getContext("2d");
  // Each world gets a canvas of its own, so nothing from the last one can linger.
  function freshCanvas() {
    const next = canvas.cloneNode(false);
    canvas.replaceWith(next);
    canvas.width = canvas.height = 0; // hand the memory back now
    canvas = next;
    ctx = canvas.getContext("2d");
    canvas.addEventListener("contextrestored", () => kick());
  }
  let quality = 2, slow = 0;
  let v, camera, area, kick = () => {}, deep, game, tilt = 0, aim = 0, clock = 0;
  let pointer = null, pointerAt = -9, below = false, touched = false;

  const floor = new Floor({
    onStatus(text) {
      if (touched && text.startsWith("Yep")) {
        // Only once: rewriting the same link would make it hard to tap.
        if (!status.querySelector("a")) status.innerHTML = 'Yep, it’s unbreakable now, go <a href="#explore">explore the rest of my site</a>!';
      } else status.textContent = touched ? `${text} ${tally()}`.trim() : IDLE[floor.level];
      clear.hidden = !touched || floor.collapsing || !floor.blocks.length;
    },
    onCollapse() {
      // Keep everything where it is while the lettering changes.
      pin(copy, true);
      benches.forEach((el) => el.offsetHeight && pin(el, true));
      toPhosphor();
    },
  });
  // "2 quick fixes, 1 migration", newest kinds first.
  function tally() {
    const kinds = [...new Set(floor.blocks.map((b) => b.skin).reverse())];
    const count = (skin) => floor.blocks.filter((b) => b.skin === skin).length;
    const said = kinds.slice(0, 3).map((s) => `${count(s)} ${count(s) > 1 ? s.many : s.one}`);
    if (kinds.length > 3) said.push(`${kinds.slice(3).reduce((n, s) => n + count(s), 0)} other things`.replace(/^1 other things/, "1 other thing"));
    if (floor.collapsing || !said.length) return "";
    return `${said.join(", ").replace(/^./, (c) => c.toUpperCase())}.`;
  }

  // Measuring the page is slow, so only do it when something has changed size.
  let stale = true, W = 0, H = 0;
  const copy = section.querySelector(".hero-copy"), benches = section.querySelectorAll(".bench");
  const measure = new ResizeObserver(() => { stale = true; kick(); });
  for (const el of [section, stage, copy]) measure.observe(el);
  const pin = (el, on) => { el.style.height = on ? `${el.offsetHeight}px` : ""; };

  function layout() {
    if (!stale) {
      if (v.tilt !== tilt) aimView();
      return;
    }
    stale = false;
    ready(700);
    W = canvas.clientWidth;
    H = canvas.clientHeight;
    const a = section.getBoundingClientRect(), b = stage.getBoundingClientRect();
    const w = b.width, h = b.height, x = b.left - a.left, y = b.top - a.top;
    area = [x, y, w, h];
    // Leave headroom for stacks above the floor.
    aimView();
    camera = { x: x + w / 2, y: y + h * 0.42, f: Math.min(w * 1.25, 1150) };
  }

  function aimView() {
    const [x, y, w, h] = area, size = Math.min(w / 9.7, h / 6.9);
    v = view(x + w / 2, y + h - size * 3.75, size, Math.PI / 4 + tilt);
    v.tilt = tilt;
  }
  // Get the creatures and the cavern ready while nothing is happening.
  let waiting = 0;
  const ready = (wait = 0) => {
    clearTimeout(waiting);
    waiting = setTimeout(() => {
      idle(() => { deep ??= new Deep(); });
      idle(() => { if (!crt() && v && !floor.broken && !floor.collapsing) floor.prepare(v, sharp()); });
    }, wait);
  };
  const sharp = () => Math.min(devicePixelRatio || 1, quality);

  function descend() {
    for (const el of [copy, ...benches]) pin(el, false);
    guide.style.minHeight = "";
    below = true;
    stale = true;
    floor.cave = null;
    deep ??= new Deep();
    deep.wreck(floor.swallowed);
    const finished = floor.level > 2;
    // Steering needs movement, so with motion off that round is a jigsaw instead.
    const round = finished || (floor.level === 1 && still()) ? ROUNDS[0] : ROUNDS[floor.level];
    section.dataset.game = round.id;
    guide.textContent = finished ? "Still standing. Come and go as you like." : floor.level && round === ROUNDS[0] ? "You broke it again! Same deal?" : round.ask;
    fix.textContent = finished ? "Back up" : "Just fix it";
    parts.replaceChildren();
    dials.replaceChildren();
    game = new round.Game({
      deep, finished, kick: () => kick(),
      say: (text) => (guide.textContent = text),
      onSolved() {
        floor.level = Math.min(3, floor.level + 1);
        toPaper();
      },
    });
    game.controls(round.id === "wave" ? dials : parts);
    // Shorter lines later on must not make the bubble shrink and shift the page.
    guide.style.minHeight = `${guide.offsetHeight}px`;
  }
  function ascend() {
    below = false;
    game.leave();
    game = null;
    delete section.dataset.game;
    stale = true;
    floor.reset();
    starter();
    ready(1800);
  }

  kick = live(section, (t, dt, ambient) => {
    if (crt() !== below) {
      freshCanvas();
      below ? ascend() : descend();
    }
    layout();
    pace(dt);
    const d = sharp(), w = W, h = H, cw = Math.round(w * d), ch = Math.round(h * d);
    if (canvas.width !== cw || canvas.height !== ch) (canvas.width = cw), (canvas.height = ch);
    ctx.setTransform(d, 0, 0, d, 0, 0);
    ctx.clearRect(0, 0, w, h);
    if (crt()) {
      clock += ambient ? dt : 0;
      game.layout(...area, camera);
      const hint = game.lure(), lure = hint || (pointer && t - pointerAt < 4 ? pointer : null);
      if (ambient) deep.step(dt, clock, lure && deep.unproject(...lure, camera));
      deep.draw(ctx, w, h, camera);
      const head = deep.creatures[0].head, s = camera.f / (head[2] + 14);
      game.step(dt, { ambient, creature: ambient ? [camera.x + head[0] * s, camera.y - head[1] * s] : [-999, -999] });
      game.draw(ctx);
      return ambient || game.active;
    }
    // Hold the camera still once something has cracked.
    if (!floor.broken && !floor.collapsing) tilt = lerp(tilt, aim, 1 - Math.exp(-dt * 5));
    const busy = floor.step(dt);
    if (calm() && floor.age < 1.6) floor.age = 1.6;
    const since = floor.collapsing ? floor.age - floor.collapsedAt : 0;
    if (since && since < 0.6 && !calm()) ctx.translate(Math.sin(since * 71) * 5 * Math.exp(-since * 7), Math.cos(since * 57) * 4 * Math.exp(-since * 7));
    if (since > 0.4) {
      deep ??= new Deep();
      deep.step(dt, (clock += dt), null);
    }
    floor.draw(ctx, v, since > 0.6 ? glimpse : null);
    if (floor.held) {
      const { x, y, skin } = floor.held, cell = floor.target;
      if (cell) {
        const p = v.to(cell[0] + skin.size[0] / 2 - 3.5, cell[1] + skin.size[1] / 2 - 3.5, floor.rest(skin, ...cell));
        ctx.strokeStyle = "#0a0d0b"; ctx.lineWidth = 1; ctx.setLineDash([2, 5]);
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(...p); ctx.stroke(); ctx.setLineDash([]);
      }
      drawShape(ctx, view(x, y, v.unit, Math.PI / 4 + tilt), [0, 0, 0], skin);
    }
    return busy || !!floor.held || (!floor.broken && Math.abs(aim - tilt) > 0.0005);
  });

  const glimpse = (c) => deep.glimpse(c, { x: v.cx, y: v.cy + v.unit * 1.25, f: v.unit * 6.6 }, Math.min(1, (floor.age - floor.collapsedAt - 0.6) * 1.2));
  // Drop the resolution a notch if this device clearly cannot keep up.
  function pace(dt) {
    slow = slow * 0.96 + (dt > 0.026 ? 0.04 : 0);
    if (slow > 0.6 && quality > 1.25) (quality -= 0.25), (slow = 0);
  }

  function starter() {
    touched = false;
    clear.hidden = true;
    status.textContent = IDLE[floor.level];
    if (calm()) return;
    floor.drop(SKINS[0], 3, 3, 7);
    floor.drop(SKINS[2], 4, 2, 10);
  }
  starter();
  ready(1800); // once the opening drop has settled

  // Picking blocks up, from the drawers or off the floor.
  let lift = 0;
  function hold(event, skin) {
    touched = true;
    lift = event.pointerType === "touch" ? v.unit * 0.9 : 0;
    floor.held = { skin };
    root.classList.add("dragging");
    carry(event);
  }
  function carry(event) {
    const [x, y] = local(event, canvas);
    Object.assign(floor.held, { x, y: y - lift });
    floor.target = floor.cellAt(v, x, y - lift + v.unit * 1.3, floor.held.skin);
    kick();
  }
  function letGo(event) {
    const { held, target } = floor;
    floor.held = floor.target = null;
    root.classList.remove("dragging");
    if (target && event.type !== "pointercancel") floor.drop(held.skin, ...target, 1.2);
    kick();
  }

  SKINS.forEach((skin) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "block";
    button.setAttribute("aria-label", `Drop on the floor: ${skin.name}`);
    button.innerHTML = `<canvas width="264" height="206" aria-hidden="true"></canvas><span aria-hidden="true">${skin.name.replace("_FINAL", "<wbr>_FINAL")}</span>`;
    tray.append(button);
    let from, moved;
    drag(button, {
      start(event) {
        if (crt() || floor.collapsing) return false;
        from = [event.clientX, event.clientY];
        moved = false;
      },
      move(event) {
        if (!moved && Math.hypot(event.clientX - from[0], event.clientY - from[1]) > 6) { moved = true; hold(event, skin); }
        if (moved && floor.held) carry(event);
      },
      end(event) {
        if (moved && floor.held) letGo(event);
        setTimeout(() => (moved = false));
      },
    });
    button.addEventListener("click", () => {
      if (moved || crt() || floor.collapsing) return;
      const cell = floor.autoCell(skin);
      if (!cell) return floor.try(), kick();
      touched = true;
      floor.drop(skin, ...cell);
      kick();
    });
  });
  const paint = () => tray.querySelectorAll("canvas").forEach((c, k) => {
    const ctx = c.getContext("2d"), skin = SKINS[k], [w, d] = skin.size;
    // Small blocks are drawn a little larger than scale; names are on the drawer.
    const unit = w * d === 1 ? 90 : w === d ? 60 : 70, plain = { ...skin, parts: skin.parts.map((p) => ({ ...p, label: null })) };
    ctx.clearRect(0, 0, 264, 206);
    // Stand each block on the bottom edge so it rises out of its drawer.
    const reach = (w + d) * 0.3536 * unit * 0.95;
    drawShape(ctx, view(132, 203 - reach - skin.h * 0.433 * unit, unit), [0, 0, 0], plain);
  });
  paint();
  document.fonts?.load('700 40px "DM Sans"').then(() => { paint(); kick(); });

  const onStage = (event) => !event.target.closest("a, button, input, label");
  let playing = false;
  drag(section, {
    start(event) {
      if (!onStage(event) || !v) return false;
      const at = local(event, canvas);
      if (crt()) {
        pointer = at;
        pointerAt = performance.now() / 1000;
        playing = !!game?.down(...at, event.pointerType === "touch");
        if (playing) root.classList.add("dragging");
        else deep?.ping(...at);
        kick();
        return playing;
      }
      const block = !floor.collapsing && floor.pick(v, ...at);
      if (!block) return false;
      floor.lift(block);
      hold(event, block.skin);
    },
    move(event) {
      if (playing) game?.move(...local(event, canvas)), kick();
      else if (floor.held) carry(event);
    },
    end(event) {
      root.classList.remove("dragging");
      if (playing) {
        playing = false;
        game?.up(event.type === "pointercancel");
        kick();
      } else if (floor.held) letGo(event);
    },
  });
  // Let the page scroll under a finger unless it is on something you can move.
  // pointerdown runs first, so that thing may already be in hand.
  section.addEventListener("touchstart", (event) => {
    if (!onStage(event) || !v) return;
    const at = local(event.touches[0], canvas);
    if (floor.held || playing || (crt() ? game?.wants(...at) : floor.pick(v, ...at))) event.preventDefault();
  }, { passive: false });
  section.addEventListener("pointermove", (event) => {
    const [x, y] = local(event, canvas);
    pointer = [x, y];
    pointerAt = performance.now() / 1000;
    if (event.pointerType !== "mouse" || !v) return;
    const over = onStage(event) && (crt() ? game?.wants(x, y) : floor.pick(v, x, y));
    if (crt()) game?.hover(x, y);
    section.style.cursor = over ? "grab" : "";
    if (!crt() && !calm()) {
      aim = (x / W - 0.5) * 0.08;
      ready(500);
      kick();
    }
  });

  // Phones with enlarged text can push the name past the edge; shrink it to fit.
  const name = section.querySelector("h1");
  const fitName = () => {
    name.style.zoom = 1;
    const room = name.parentElement.clientWidth, width = name.querySelector(".name-solid").getBoundingClientRect().width;
    if (width > room) name.style.zoom = room / width;
  };
  new ResizeObserver(fitName).observe(name.parentElement);
  document.fonts?.ready.then(fitName);

  clear.addEventListener("click", () => {
    if (floor.collapsing) return;
    floor.reset();
    floor.age = 1.6;
    touched = false;
    status.textContent = IDLE[floor.level];
    clear.hidden = true;
    ready();
    kick();
  });
  fix.addEventListener("click", () => {
    if (floor.level > 2) return toPaper();
    game?.solve();
    kick();
  });
  return {
    // The header switch breaks the floor too, unless it is past breaking.
    breakNow() {
      const box = section.getBoundingClientRect();
      if (box.bottom < innerHeight * 0.3 || calm() || floor.collapsing || floor.level > 2) return false;
      floor.collapse();
      kick();
      return true;
    },
  };
}
