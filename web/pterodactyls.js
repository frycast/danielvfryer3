// One stride, from footfall through push-off and recovery. The long folded
// wing finger points back from the wrist while the short fingers bear weight.
const feet = [[4,0], [2,0], [0,0], [-2,0], [-4,0], [-3,-2], [0,-4], [3,-2]];
function pose(frame, watching = false, airborne = false) {
  const bob = watching ? -1 : airborne ? -2 : [0,0,1,1,0,0,1,1][frame];
  function limbs(offset) {
    const [fore, lift] = feet[(frame + offset) % 8];
    const [hind, kick] = feet[(frame + offset + 3) % 8];
    const wrist = 35 + fore, ankle = 16 + hind;
    return `<path d="M20 ${24+bob} l-7 6 L${ankle} ${39+kick} h4
      M33 ${21+bob} L39 28 L${wrist} ${38+lift} l4 1 m-4 -1 L7 ${21+bob} Z"/>`;
  }
  const wing = airborne
    ? `<path d="${frame % 2 ? 'M31 22 L20 8 L2 2 L10 15 L18 16 L23 23 Z M20 8 L10 15' : 'M32 21 L20 29 L3 34 L10 24 L19 21 Z M20 29 L10 24'}"/>`
    : limbs(0);
  const snap = watching && frame > 3 || airborne;
  return `<g opacity=".45" transform="translate(-2 -1)">${limbs(4)}</g>
    <path d="M10 ${25+bob} Q18 ${17+bob} 30 ${19+bob} L39 ${11+bob} L42 ${14+bob}
      L34 ${24+bob} Q28 ${29+bob} 18 ${27+bob} Z"/>
    ${wing}
    <g transform="translate(0 ${bob}) rotate(${watching ? -12 + frame : 0} 35 18)">
      <path d="M40 15 L33 4 L44 9 L48 9 L62 15 L48 14 L43 17 Z"/>
      <path d="M44 16 L${snap ? '59 21' : '61 15'} L47 15"/>
      <circle cx="45" cy="11.5" r=".9" fill="#33ff33" stroke="none"/>
    </g>`;
}
const poses = ["walk", "watch", "hop"].map(mode =>
  feet.map((_, i) => pose(i, mode === "watch", mode === "hop")));

export function createPterodactyls() {
  const root = document.createElement("div");
  root.className = "pterosaur-habitat";
  root.hidden = true;
  document.body.append(root);
  const targets = [
    ".warning-row, .affiliations, .resource-entry, .paper, .career-entry, .honors-list li",
    ".portrait-stage, .profile-notes, .paper-figure, .detail-figure",
  ].map(selector => [...document.querySelectorAll(selector)]);

  function creature(width, direction, start) {
    const lane = document.createElement("div");
    lane.className = "pterosaur-lane";
    lane.innerHTML = `<button type="button" class="pterosaur" aria-label="Startle pterodactyl">
      <span aria-hidden="true">*SKREE!*</span>
      <svg viewBox="0 0 64 40" aria-hidden="true"></svg></button>`;
    root.append(lane);
    const button = lane.firstElementChild;
    const svg = button.querySelector("svg");
    button.style.width = width + "px";
    svg.style.transform = `scaleX(${direction})`;
    let x, span = 0, stride = start * 8, lastPose;
    let fright = 0, rest = 0, untilRest = 3 + start * 9;
    function startle() {
      if (fright > 0) return;
      fright = 2.2;
      rest = 0;
    }
    button.addEventListener("pointerenter", startle);
    button.addEventListener("click", startle);
    return {
      place(left, floor, length) {
        const nextSpan = length + width;
        x = (span ? x / span : start) * nextSpan;
        span = nextSpan;
        lane.style.cssText = `left:${left}px;top:${floor}px;width:${length}px`;
      },
      tick(dt) {
        fright = Math.max(0, fright - dt);
        rest = Math.max(0, rest - dt);
        if (!fright && !rest && (untilRest -= dt) <= 0) {
          rest = 1.1;
          untilRest = 6 + Math.random() * 9;
        }
        const hop = fright > 1.65;
        const speed = rest ? 0 : width * (fright ? 1.6 : 0.43);
        x = (x + direction * speed * dt + span) % span;
        stride += dt * (rest ? 6 : fright ? 22 : 10);
        const frame = Math.floor(stride) % 8;
        const art = poses[hop ? 2 : rest ? 1 : 0][frame];
        if (art !== lastPose) svg.innerHTML = lastPose = art;
        const height = hop ? Math.sin(Math.PI * (2.2 - fright) / 0.55) * 18 : 0;
        button.classList.toggle("screech", fright > 1.35);
        button.style.transform = `translate(${x-width}px, ${-height}px)`;
      },
    };
  }
  const flock = [creature(46, 1, .28), creature(37, -1, .72), creature(53, 1, .87)];
  let frame, previous, layoutDue = 0;
  function layout() {
    const used = new Set();
    const floor = innerHeight - 1;
    const edges = targets.map(group => group.map(el => el.getBoundingClientRect())
      .filter(r => r.width > 80 && r.top > 30 && r.top < floor - 28));
    flock.forEach((bird, index) => {
      const edge = index < 2 && [...edges[index], ...edges[1-index]].find(r => !used.has(r.top));
      if (edge) {
        used.add(edge.top);
        bird.place(edge.left, edge.top, edge.width);
      } else bird.place(0, floor, document.documentElement.clientWidth);
    });
  }
  function draw(now) {
    if (now >= layoutDue) {
      layout();
      layoutDue = now + 350;
    }
    const dt = Math.min((now - previous) / 1000, .05);
    previous = now;
    flock.forEach(bird => bird.tick(dt));
    frame = requestAnimationFrame(draw);
  }
  function invalidate() { layoutDue = 0; }
  return { setActive(active) {
    if (active === !root.hidden) return;
    root.hidden = !active;
    if (active) {
      invalidate();
      previous = performance.now();
      draw(previous);
      window.addEventListener("scroll", invalidate, { passive: true });
      window.addEventListener("resize", invalidate);
    } else {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", invalidate);
      window.removeEventListener("resize", invalidate);
    }
  }};
}
