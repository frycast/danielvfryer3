// The photo as an estimate: each sample paints one dot of colour, and later dots
// are smaller, so the picture gets better the more of it you have seen.
import { calm, clamp } from "./util.js";

const MIN = 3, MAX = 14; // powers of two
export async function portrait(box) {
  const image = box.querySelector("img"), canvas = box.querySelector("canvas");
  const slider = box.querySelector("input"), label = box.querySelector("output");
  image.loading = "eager";
  await image.decode();
  const W = (canvas.width = 720), H = (canvas.height = Math.round((720 * image.naturalHeight) / image.naturalWidth));
  const ctx = canvas.getContext("2d");
  const small = new OffscreenCanvas(240, Math.round((240 * H) / W)), s = small.getContext("2d", { willReadFrequently: true });
  s.drawImage(image, 0, 0, small.width, small.height);
  const { data } = s.getImageData(0, 0, small.width, small.height);
  let drawn = 0;
  // Snapshots along the way, so sliding back never starts from nothing.
  const marks = [1024, 4096, 9000].map((n) => ({ n, copy: null })), shades = [];
  function paint(n) {
    if (n < drawn) {
      const mark = marks.findLast((m) => m.copy && m.n <= n);
      drawn = mark ? mark.n : 0;
      if (mark) ctx.drawImage(mark.copy, 0, 0);
    }
    if (!drawn) { ctx.fillStyle = "#cfd6d1"; ctx.fillRect(0, 0, W, H); }
    for (let i = drawn; i < n; i++) {
      const mark = marks.find((m) => m.n === i && !m.copy);
      if (mark) (mark.copy = new OffscreenCanvas(W, H)).getContext("2d").drawImage(canvas, 0, 0);
      // An R2 sequence spreads the samples evenly at every size.
      const u = (0.5 + (i + 1) * 0.7548776662466927) % 1, v = (0.5 + (i + 1) * 0.5698402909980532) % 1;
      if (!shades[i]) { const k = 4 * (Math.floor(v * small.height) * small.width + Math.floor(u * small.width)); shades[i] = `rgb(${data[k]} ${data[k + 1]} ${data[k + 2]})`; }
      ctx.fillStyle = shades[i];
      ctx.beginPath();
      ctx.arc(u * W, v * H, 0.78 * Math.sqrt((W * H) / (i + 5)), 0, 7);
      ctx.fill();
    }
    drawn = n;
  }
  function set(value) {
    const whole = value >= 100;
    const n = Math.round(2 ** (MIN + (clamp(value, 0, 100) / 100) * (MAX - MIN)));
    paint(n);
    if (+slider.value !== value) slider.value = value;
    box.classList.toggle("whole", whole);
    label.textContent = whole ? "The whole photo" : `${n.toLocaleString("en-AU")} samples`;
    slider.setAttribute("aria-valuetext", label.textContent);
  }
  let run = 0;
  slider.addEventListener("input", () => { cancelAnimationFrame(run); run = requestAnimationFrame(() => set(+slider.value)); });
  box.classList.add("ready");
  if (calm()) return set(100);
  set(0);
  new IntersectionObserver(([entry], watch) => {
    if (!entry.isIntersecting) return;
    watch.disconnect();
    let start;
    run = requestAnimationFrame(function tick(now) {
      start ??= now;
      const t = clamp((now - start) / 5200, 0, 1);
      set(t * 100);
      if (t < 1) run = requestAnimationFrame(tick);
    });
  }, { threshold: 0.3 }).observe(canvas);
}
