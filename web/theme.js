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
      const dialog = document.querySelector(".crt-countdown");
      const status = dialog.querySelector('[role="status"]');
      const beats = ["OH-OH...", "NOW YOU'VE...", "DONE IT...", "3...", "2...", "1..."];
      let timer;
      warning.addEventListener("click", () => {
        if (warning.disabled) return;
        if (select.value === "crt") {
          chooseTheme(previousTheme === "crt" ? "automatic" : previousTheme);
          return;
        }
        warning.disabled = true;
        dialog.showModal();
        let index = 0;
        const nextBeat = async () => {
          if (index === beats.length) {
            dialog.close();
            try {
              await chooseTheme("crt");
            } finally {
              warning.disabled = false;
              warning.focus({ preventScroll: true });
            }
            return;
          }
          const message = beats[index++];
          dialog.classList.toggle("vortex", message === "DONE IT...");
          const interval = Math.min(110, 540 / message.length);
          const letters = Array.from(message, (character, position) => {
            const letter = document.createElement("span");
            letter.textContent = character;
            letter.style.animationDelay = `${position * interval}ms`;
            return letter;
          });
          status.replaceChildren(...letters);
          timer = setTimeout(nextBeat, 900);
        };
        nextBeat();
      });
      dialog.addEventListener("cancel", () => {
        clearTimeout(timer);
        warning.disabled = false;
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
