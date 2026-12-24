// Moving between paper and phosphor. Going down plays the full scene: the page
// loses sync, mini Danny notices, the name cracks, and the tube switches over.
import { calm, crt, root, wakeAll } from "./util.js";

const dialog = document.querySelector(".crt-scene");
const surface = document.querySelector(".page-surface");
const switches = document.querySelectorAll("[data-phosphor]");
let timers = [];

const show = () => switches.forEach((s) => s.setAttribute("aria-checked", crt()));
function set(theme) {
  root.dataset.theme = theme;
  show();
  try {
    localStorage.setItem("color-theme", theme);
  } catch {
    // The page still works when storage is unavailable.
  }
}
async function change(theme, first) {
  if (calm() || !document.startViewTransition) return first?.(), set(theme);
  root.dataset.vt = theme;
  const transition = document.startViewTransition(() => (first?.(), set(theme)));
  // Make sure everything is moving again once the new world is showing.
  transition.ready.then(wakeAll, wakeAll);
  await transition.finished.catch(() => {});
  delete root.dataset.vt;
  wakeAll();
}
const beat = (name) => [surface, dialog].forEach((el) => (name ? (el.dataset.crtBeat = name) : delete el.dataset.crtBeat));
function clear() {
  timers.forEach(clearTimeout);
  timers = [];
  beat();
  dialog.open = false;
}

let busy = false;
export async function toPhosphor() {
  if (busy || crt()) return;
  if (calm()) return set("crt");
  busy = true;
  // Only restyle what is on screen; the rest changes behind the transition.
  for (const el of document.querySelectorAll("main > *, header, footer")) {
    const box = el.getBoundingClientRect();
    el.toggleAttribute("data-near", box.bottom > 0 && box.top < innerHeight);
  }
  beat("entrance");
  dialog.open = true; // not show(): that would steal focus
  timers = [
    setTimeout(() => beat("speech"), 450),
    setTimeout(() => beat("panic"), 1700),
    setTimeout(async () => {
      // Tidy up inside the switch, so the broken page never flickers back.
      await change("crt", clear);
      busy = false;
    }, 3500),
  ];
}
export async function toPaper() {
  if (busy || !crt()) return;
  busy = true;
  await change("paper");
  busy = false;
}
export function wireSwitches(breakFloor) {
  show();
  switches.forEach((s) => {
    s.hidden = false;
    s.addEventListener("click", () => (crt() ? toPaper() : breakFloor?.() || toPhosphor()));
  });
}
addEventListener("storage", (event) => {
  if (event.key === "color-theme") root.dataset.theme = event.newValue === "crt" ? "crt" : "paper", show();
});
