// Runs in the head so a remembered choice applies before the first paint.
(() => {
  let saved;
  try {
    saved = localStorage.getItem("color-theme");
  } catch {
    // Storage can be blocked; paper is the default.
  }
  document.documentElement.dataset.theme = saved === "crt" ? "crt" : "paper";
})();
