(() => {
  const storageKey = "color-theme";
  const restoreKey = "color-theme-before-crt";
  const valid = (value) => ["automatic", "light", "dark", "crt"].includes(value);
  const readPreference = (key = storageKey) => {
    try {
      const saved = localStorage.getItem(key);
      return valid(saved) ? saved : "automatic";
    } catch {
      return "automatic";
    }
  };
  let previousTheme = readPreference(restoreKey);
  const apply = (mode) => {
    if (mode !== "crt") previousTheme = mode;
    document.documentElement.dataset.theme = mode;
    document.querySelectorAll("[data-theme-select]").forEach((select) => {
      select.value = mode;
    });
    document.querySelector(".crt-warning")?.setAttribute("aria-haspopup", mode === "crt" ? "false" : "dialog");
  };
  const save = (mode) => {
    apply(mode);
    try {
      if (mode === "crt") localStorage.setItem(restoreKey, previousTheme);
      localStorage.setItem(storageKey, mode);
    } catch {
      // The current page still works when browser storage is unavailable.
    }
  };
  const chooseTheme = (mode) => {
    if (mode === "crt" && document.startViewTransition &&
        matchMedia("(prefers-reduced-motion: no-preference)").matches) {
      return document.startViewTransition(() => save(mode)).finished;
    }
    save(mode);
  };

  // Run in the head so a remembered choice takes effect before first paint.
  apply(readPreference());
  document.addEventListener("DOMContentLoaded", () => {
    apply(readPreference());
    document.querySelectorAll("[data-theme-select]").forEach((select) => {
      const control = select.closest(".theme-control");
      control.hidden = false;
      const warning = document.querySelector(".crt-warning");
      warning.closest(".warning-row").hidden = false;
      const dialog = document.querySelector(".crt-scene");
      const surface = document.querySelector(".page-surface");
      let timers = [];
      const setBeat = (beat) => {
        surface.dataset.crtBeat = beat;
        dialog.dataset.crtBeat = beat;
      };
      const clearScene = () => {
        timers.forEach(clearTimeout);
        timers = [];
        delete surface.dataset.crtBeat;
        delete dialog.dataset.crtBeat;
        dialog.close();
      };
      const unlock = () => {
        warning.disabled = false;
        warning.focus({ preventScroll: true });
      };
      warning.addEventListener("click", () => {
        if (warning.disabled) return;
        if (select.value === "crt") {
          chooseTheme(previousTheme === "crt" ? "automatic" : previousTheme);
          return;
        }
        warning.disabled = true;
        setBeat("entrance");
        dialog.showModal();
        timers = [
          setTimeout(() => setBeat("speech"), 450),
          setTimeout(() => setBeat("panic"), 1300),
          setTimeout(async () => {
            clearScene();
            try {
              await chooseTheme("crt");
            } finally {
              unlock();
            }
          }, 2700),
        ];
      });
      dialog.addEventListener("cancel", (event) => {
        event.preventDefault();
        clearScene();
        unlock();
      });
      select.addEventListener("change", () => {
        const mode = valid(select.value) ? select.value : "automatic";
        chooseTheme(mode);
      });
    });
  });
  window.addEventListener("storage", (event) => {
    if (event.key === restoreKey) previousTheme = readPreference(restoreKey);
    if (event.key === storageKey || event.key === null) apply(readPreference());
  });
})();
