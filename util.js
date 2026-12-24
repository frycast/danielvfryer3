// Shared helpers: theme colours, canvas sizing, and a frame loop that only runs
// while its element is on screen.
export const root = document.documentElement;
export const crt = () => root.dataset.theme === "crt";
// Do something when the page is quiet, but not too late.
export const idle = (fn) => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 1200 }) : setTimeout(fn, 60));
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;

const reduced = matchMedia("(prefers-reduced-motion: reduce)");
let paused = reduced.matches;
export const calm = () => reduced.matches;
export const still = () => paused;

const paper = { ink: "#0a0d0b", paper: "#fcfdfc", mid: "#7f8982", faint: "#dfe5e1", hot: "#12d653", glow: "#3dff6e" };
const phosphor = { ink: "#3dff6e", paper: "#030d07", mid: "#259a4a", faint: "#0f3a1e", hot: "#d9ffe2", glow: "#3dff6e" };
export const pal = () => (crt() ? phosphor : paper);

// Sizes a canvas to its box. The box is only measured when it changes.
const sizes = new WeakMap();
const resized = new ResizeObserver((entries) => entries.forEach((e) => { const s = sizes.get(e.target); if (s) (s.w = e.target.clientWidth), (s.h = e.target.clientHeight); }));
export function fit(canvas) {
  let size = sizes.get(canvas);
  if (!size) {
    sizes.set(canvas, (size = { ctx: canvas.getContext("2d"), w: canvas.clientWidth, h: canvas.clientHeight }));
    resized.observe(canvas);
  }
  const { ctx, w, h } = size, d = Math.min(devicePixelRatio || 1, 2), W = Math.round(w * d), H = Math.round(h * d);
  if (canvas.width !== W || canvas.height !== H) (canvas.width = W), (canvas.height = H);
  ctx.setTransform(d, 0, 0, d, 0, 0);
  return [ctx, w, h];
}

// frame(time, dt, ambient) draws once and returns true if it needs another frame.
// `ambient` is false when the visitor prefers reduced motion or has paused things;
// movement the visitor causes still plays.
const loops = new Set();
export function live(el, frame) {
  let id = 0, last = 0, seen = false, faults = 0;
  const tick = (now) => {
    id = 0;
    const dt = Math.min((now - last) / 1000, 0.05) || 0.016;
    last = now;
    let more = false;
    try {
      more = frame(now / 1000, dt, !paused);
      faults = 0;
    } catch (error) {
      // One bad frame should not freeze the picture for good.
      console.error(error);
      more = ++faults < 5;
    }
    if (more) request();
  };
  const request = () => {
    if (!id && seen && !document.hidden) id = requestAnimationFrame(tick);
  };
  const kick = () => {
    if (!id) last = performance.now() - 16;
    request();
  };
  // Look for ourselves rather than trusting what we were last told, and replace
  // a frame that was asked for but never came.
  kick.wake = () => {
    const box = el.getBoundingClientRect();
    seen = box.bottom > 0 && box.top < innerHeight && box.width > 0;
    if (id && performance.now() - last > 400) cancelAnimationFrame(id), (id = 0);
    kick();
  };
  new IntersectionObserver((entries) => {
    seen = entries.at(-1).isIntersecting; // several can arrive at once; the last is current
    if (seen) kick();
    else cancelAnimationFrame(id), (id = 0);
  }).observe(el);
  new ResizeObserver(kick).observe(el);
  loops.add(kick);
  return kick;
}
export const kickAll = () => loops.forEach((kick) => kick());
export const wakeAll = () => loops.forEach((kick) => kick.wake());
for (const type of ["pointerdown", "pageshow", "focus"]) addEventListener(type, wakeAll, { passive: true });
document.addEventListener("visibilitychange", wakeAll);
new MutationObserver(kickAll).observe(root, { attributeFilter: ["data-theme"] });

// One pause control for everything that moves by itself.
const pauseListeners = new Set();
export const onPause = (fn) => pauseListeners.add(fn);
export function setPaused(value) {
  paused = value;
  document.querySelectorAll("[data-pause]").forEach((button) => {
    button.textContent = paused ? "Play motion" : "Pause motion";
    button.hidden = false;
  });
  pauseListeners.forEach((fn) => fn(paused));
  kickAll();
}
reduced.addEventListener("change", () => setPaused(reduced.matches));

// Drag that works for mouse, touch and pen. `start` may return false to decline.
// `grip(event)` says when a finger has hold of something, so the page must not
// scroll instead; without it, a sideways or upward swipe can cancel the drag.
export function drag(el, { start, move, end, grip }) {
  if (grip) el.addEventListener("touchstart", (event) => { if (event.touches.length === 1 && grip(event.touches[0])) event.preventDefault(); }, { passive: false });
  el.addEventListener("pointerdown", (event) => {
    if (event.button) return;
    if (start?.(event) === false) return;
    event.preventDefault();
    const go = (e) => e.pointerId === event.pointerId && move?.(e);
    const stop = (e) => {
      if (e.pointerId !== event.pointerId) return;
      removeEventListener("pointermove", go);
      removeEventListener("pointerup", stop);
      removeEventListener("pointercancel", stop);
      end?.(e);
    };
    addEventListener("pointermove", go);
    addEventListener("pointerup", stop);
    addEventListener("pointercancel", stop);
  });
}

export const local = (event, el) => {
  const box = el.getBoundingClientRect();
  return [event.clientX - box.left, event.clientY - box.top];
};
