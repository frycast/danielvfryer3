import { calm, crt, onPause, root, setPaused, still } from "./util.js";
import { toPaper, toPhosphor, wireSwitches } from "./scene.js";
import { createPterodactyls } from "./pterodactyls.js";

const $ = (selector) => document.querySelector(selector);
const load = async (selector, file, start) => {
  const el = $(selector);
  if (!el) return;
  try {
    return await start(await file(), el);
  } catch (error) {
    // An interactive must never stop the page from being read.
    console.error(error);
  }
};

const stage = await load("[data-hero]", () => import("./hero.js"), (m, el) => m.hero(el, toPhosphor, toPaper));
wireSwitches(() => stage?.breakNow());
load("[data-portrait]", () => import("./portrait.js"), (m, el) => m.portrait(el));
load("[data-shelf]", () => import("./shelf.js"), (m, el) => m.shelf(el));
load("[data-shapley]", () => import("./shapley.js"), (m, el) => m.shapley(el));

// Pterodactyls walk along the furniture, but only in phosphor mode.
let flock;
const wander = () => {
  const active = crt() && !still();
  if (active) flock ??= createPterodactyls();
  flock?.setActive(active);
};
new MutationObserver(wander).observe(root, { attributeFilter: ["data-theme"] });
onPause(wander);
document.querySelectorAll("[data-pause]").forEach((b) => b.addEventListener("click", () => setPaused(!still())));
setPaused(calm());

// Cards in the right-hand column open towards the left so they stay on screen.
document.querySelectorAll(".drawer details").forEach((d) => d.addEventListener("toggle", () => {
  const drawer = d.parentElement;
  drawer.classList.toggle("right", drawer.offsetLeft > drawer.parentElement.clientWidth / 3);
}));

// Award cards: one open at a time; click away or press Escape to close.
document.addEventListener("click", (event) => {
  document.querySelectorAll(".drawer details[open]").forEach((d) => !d.contains(event.target) && (d.open = false));
});
document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  const open = $(".drawer details[open]");
  if (open) (open.open = false), open.querySelector("summary").focus();
});

const search = $("[data-paper-search]");
search?.addEventListener("input", () => {
  const query = search.value.trim().toLowerCase();
  let count = 0;
  document.querySelectorAll("[data-paper]").forEach((paper) => {
    paper.hidden = !paper.dataset.search.includes(query);
    if (!paper.hidden) count++;
  });
  $("[data-no-results]").hidden = count !== 0;
  $("[data-search-status]").textContent = `${count} publication${count === 1 ? "" : "s"} found`;
});

const form = $('form[name="contact"]');
form?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = form.querySelector('button[type="submit"]');
  const status = form.querySelector("[data-form-status]");
  if (button.disabled) return;
  status.hidden = true;
  button.disabled = true;
  button.textContent = "Sending…";
  try {
    const response = await fetch("/", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams(new FormData(form)).toString(),
    });
    if (!response.ok) throw new Error(`Form submission returned ${response.status}`);
    location.assign(form.action);
  } catch {
    status.hidden = false;
    button.disabled = false;
    button.textContent = "Send message";
  }
});
