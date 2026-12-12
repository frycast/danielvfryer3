import { chromium, expect } from "@playwright/test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import YAML from "yaml";

const sharksEnabled =
  YAML.parse(await fs.readFile("data/site.yaml", "utf8")).background_sharks ===
  true;
const browser = await chromium.launch({ channel: "chrome", headless: true });
const failures = [];
const background = (page) =>
  page.locator("body").evaluate((el) => getComputedStyle(el).backgroundColor);
async function verifyThemes(page, width) {
  const picker = page.getByLabel("Color theme");
  await expect(picker).toHaveValue("automatic");
  const light = await background(page);
  await expect(picker.locator("option")).toHaveText(["Automatic", "Light", "Dark", "CRT Terminal"]);
  const reduced = width === 320;
  await page.emulateMedia({ reducedMotion: reduced ? "reduce" : "no-preference" });
  const warning = page.getByRole("button", { name: "[ 🦖 Click here, I dare you ]", exact: true });
  await expect(warning).toBeVisible();
  if (width === 1440 || reduced) {
    await warning.click();
    const dialog = page.getByRole("dialog", { name: "CRT terminal startup" });
    const surface = page.locator(".page-surface");
    await expect(page.locator(".crt-warning")).toBeDisabled();
    await expect(surface).toHaveAttribute("data-crt-beat", "entrance");
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(warning).toBeEnabled();
    await warning.click();
    await page.locator(".crt-warning").evaluate(button => button.click());
    await expect(surface).toHaveAttribute("data-crt-beat", "speech");
    await expect(dialog.getByRole("status")).toHaveText("Oh no, what's happening?!");
    await expect(surface.locator("h1")).toHaveCSS("font-family", /monospace/);
    await expect(surface).toHaveAttribute("data-crt-beat", "panic");
    await expect(dialog.locator(".crt-alarm")).toBeVisible();
    await expect(surface).toHaveCSS("filter", /grayscale/);
    await expect(picker).toHaveValue("automatic");
    await expect(dialog).toBeHidden();
    await expect(surface).not.toHaveAttribute("data-crt-beat", /.+/);
  } else {
    await picker.selectOption("crt");
  }
  await expect(picker).toHaveValue("crt");
  const phosphorBackground = "rgb(5, 17, 8)";
  await expect.poll(() => background(page)).toBe(phosphorBackground);
  const flock = page.locator(".pterosaur");
  if (sharksEnabled) {
    const toggle = page.locator("[data-sharks-toggle]");
    const sharks = page.locator("[data-sharks]");
    if (reduced) {
      await expect(toggle).toHaveText("Play creatures");
      await expect(sharks).toBeHidden();
      await expect(flock).toHaveCount(0);
    } else {
      await expect(toggle).toHaveText("Pause creatures");
      await expect(flock).toHaveCount(3);
      await expect(sharks).toBeVisible();
      const pixels = () => sharks.evaluate(canvas => canvas.toDataURL());
      const initialPixels = await pixels();
      await expect.poll(pixels).not.toBe(initialPixels);
      const bird = flock.last();
      const position = () => bird.evaluate(el => el.getBoundingClientRect().x);
      const initial = await position();
      await expect.poll(position).not.toBe(initial);
      await expect.poll(() => bird.evaluate(el => {
        const box = el.getBoundingClientRect();
        return el.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2));
      })).toBe(true);
      const box = await bird.boundingBox();
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await expect(bird.getByText("*SKREE!*")).toBeVisible();
      await toggle.click();
      await expect(bird).toBeHidden();
      await expect(sharks).toBeHidden();
      await toggle.click();
      await expect(bird).toBeVisible();
      await expect(sharks).toHaveAttribute("data-state", "swimming");
    }
  }
  await expect(warning).toBeHidden();
  await expect(page.locator(".brand-dot")).toHaveCSS("animation-name", reduced ? "none" : "cursor-blink");
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    `CRT home overflows at ${width}`);
  await page.reload();
  await expect(picker).toHaveValue("crt");
  assert.equal(await background(page), phosphorBackground);
  const restore = page.getByRole("button", { name: "[ ⚠️ SYSTEM OVERLOAD: Click to restore! ]", exact: true });
  await restore.click();
  await expect(picker).toHaveValue("automatic");
  await expect(flock.first()).toBeHidden();
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await picker.selectOption("dark");
  await picker.selectOption("crt");
  await expect(restore).toBeVisible();
  await page.reload();
  await restore.click();
  await expect(picker).toHaveValue("dark");
  await expect(warning).toBeEnabled();
  await expect(warning).toBeVisible();
  await expect.poll(() => background(page)).not.toBe(light);
  const dark = await background(page);
  await page.emulateMedia({ colorScheme: "light" });
  assert.equal(await background(page), dark, "Explicit dark overrides the OS");
  await page.reload();
  await expect(picker).toHaveValue("dark");
  assert.equal(await background(page), dark, "Dark persists after reload");
  await page.locator('nav a[href="/experience/"]').click();
  await expect(page).toHaveURL("http://127.0.0.1:4321/experience/");
  await expect(picker).toHaveValue("dark");
  assert.equal(await background(page), dark, "Dark persists across pages");
  await page.goto("http://127.0.0.1:4321/");
  await page.evaluate(() => document.fonts.ready);
  if (width === 1440 || width === 390)
    await page.screenshot({ path: `test-results/hero-dark-${width}.png` });
  await page.emulateMedia({ colorScheme: "dark" });
  await picker.selectOption("light");
  assert.equal(
    await background(page),
    light,
    "Explicit light overrides the OS",
  );
  await page.reload();
  await expect(picker).toHaveValue("light");
  assert.equal(await background(page), light);
  await picker.selectOption("automatic");
  assert.equal(
    await background(page),
    dark,
    "Automatic uses the OS dark theme",
  );
  await page.emulateMedia({ colorScheme: "light" });
  await expect.poll(() => background(page)).toBe(light);
  await page.emulateMedia({ colorScheme: "dark" });
  await expect.poll(() => background(page)).toBe(dark);
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    `Dark home overflows at ${width}`,
  );
  await page.emulateMedia({ colorScheme: "light" });
}
async function verifySharks(page) {
  const canvas = page.locator("[data-sharks]");
  const toggle = page.locator("[data-sharks-toggle]");
  if (!sharksEnabled) {
    await expect(canvas).toHaveCount(0);
    await expect(toggle).toHaveCount(0);
    return;
  }
  const pixels = () => canvas.evaluate((el) => el.toDataURL());
  await expect(canvas).toHaveAttribute("data-state", "swimming");
  await expect(canvas).toHaveAttribute("aria-hidden", "true");
  assert.equal(
    await canvas.evaluate((el) => getComputedStyle(el).pointerEvents),
    "none",
  );
  const initial = await pixels();
  await expect.poll(pixels).not.toBe(initial);
  await toggle.click();
  await expect(canvas).toHaveAttribute("data-state", "paused");
  await expect(canvas).toBeHidden();
  const still = await pixels();
  await page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  );
  assert.equal(await pixels(), still, "Paused sharks stop rendering");
  await page.reload();
  await expect(toggle).toHaveText("Play sharks");
  await expect(canvas).toHaveAttribute("data-state", "paused");
  await toggle.click();
  await expect(canvas).toHaveAttribute("data-state", "swimming");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(canvas).toHaveAttribute("data-state", "paused");
  await page.reload();
  await expect(canvas).toHaveAttribute("data-state", "paused");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await toggle.click();
  await expect(canvas).toHaveAttribute("data-state", "swimming");
  await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
}
try {
  await fs.mkdir("test-results", { recursive: true });
  for (const width of [1440, 768, 390, 320]) {
    const page = await browser.newPage({
      viewport: { width, height: 1000 },
      deviceScaleFactor: 1,
      colorScheme: "light",
    });
    page.on("pageerror", (e) => failures.push(e.message));
    page.on("response", (r) => {
      if (r.status() >= 400 && r.request().method() !== "POST")
        failures.push(`${r.status()} ${r.url()}`);
    });
    await page.goto("http://127.0.0.1:4321/");
    await page.evaluate(() => document.fonts.ready);
    await verifyThemes(page, width);
    await verifySharks(page);
    assert.deepEqual(
      await page
        .locator(".affiliations")
        .locator(":scope > *")
        .allTextContents(),
      [
        "The Social Research Centre",
        "The University of Queensland",
        "La Trobe University",
      ],
    );
    await expect(page.locator(".honors-list > li")).toHaveCount(17);
    const futureAward = page.locator(".honors-list > li").filter({
      has: page.getByRole("heading", {
        name: "Future Superstar Award, Faculty of Science",
        exact: true,
      }),
    });
    await futureAward.locator("summary").click();
    await expect(futureAward.locator("blockquote")).toContainText(
      "300 page textbook",
    );
    await expect(
      futureAward.getByRole("link", {
        name: "Faculty of Science award announcement",
      }),
    ).toHaveAttribute(
      "href",
      "https://science.uq.edu.au/article/2021/04/2020-faculty-science-awards-announced",
    );
    if (width === 1440 || width === 390)
      await page
        .locator("#recognition")
        .screenshot({ path: `test-results/awards-${width}.png` });
    await futureAward.locator("summary").click();
    await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
    const expectedBio = await fs.readFile(
      "tests/fixtures/linkedin-about.txt",
      "utf8",
    );
    assert.equal(
      (await page.locator("[data-biography]").innerText()).replace(/\s/g, ""),
      expectedBio.replace(/\s/g, ""),
    );
    assert.equal(await page.locator(".current-work .career-entry").count(), 3);
    assert.equal(await page.locator(".education").count(), 3);
    if (width === 1440 || width === 390)
      await page.screenshot({ path: `test-results/hero-${width}.png` });
    assert.equal(await page.locator("h1").innerText(), "Danny\nFryer.");
    assert.equal(await page.locator(".paper").count(), 3);
    const exploreButton = page.getByRole("link", {
      name: "Explore and learn",
      exact: true,
    });
    await expect(exploreButton).toHaveAttribute("href", "#explore");
    await exploreButton.click();
    await expect(page.locator("#explore-title")).toBeInViewport();
    for (const [name, href] of [
      [
        "View course materials: Introduction to SQL",
        "https://github.com/frycast/SQL_course",
      ],
      [
        "Play the game: Night Shift at Shackleton",
        "https://night-shift-at-shackleton.netlify.app",
      ],
      [
        "Play the game: NAND to Kernel",
        "https://nand-to-kernel.netlify.app/",
      ],
      ["Start the course: Maxwell’s Equations", "/maxwell-course.html"],
      ["View the package: rcosmo", "https://github.com/frycast/rcosmo"],
    ]) {
      await expect(
        page.getByRole("link", { name, exact: true }),
      ).toHaveAttribute("href", href);
    }
    if (width === 1440 || width === 390) {
      await page
        .locator("#explore")
        .screenshot({ path: `test-results/explore-${width}.png` });
      await page.getByLabel("Color theme").selectOption("dark");
      await page
        .locator("#explore")
        .screenshot({ path: `test-results/explore-dark-${width}.png` });
      await page.getByLabel("Color theme").selectOption("automatic");
    }
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      `Home overflows at ${width}`,
    );
    for (const img of await page.locator("img").all()) {
      await img.scrollIntoViewIfNeeded();
      await expect(img).toHaveJSProperty("complete", true);
      assert.ok(
        await img.evaluate((i) => i.naturalWidth > 0),
        await img.getAttribute("src"),
      );
    }
    await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
    await page.screenshot({
      path: `test-results/home-${width}.png`,
      fullPage: true,
    });
    await page.locator('nav a[href="/#contact"]').click();
    await page.locator('input[name="name"]').fill("Preview test");
    await page.locator('input[name="email"]').fill("preview@example.com");
    await page
      .locator('textarea[name="message"]')
      .fill("A locally validated form, not submitted.");
    assert.ok(
      await page.locator("form").evaluate((form) => form.checkValidity()),
    );
    // Exercise Netlify responses locally; never send a real message.
    let formAttempts = 0;
    await page.route("http://127.0.0.1:4321/", async (route) => {
      if (route.request().method() !== "POST") return route.continue();
      formAttempts++;
      const fields = new URLSearchParams(route.request().postData());
      assert.equal(fields.get("form-name"), "contact");
      assert.equal(fields.get("email"), "preview@example.com");
      assert.equal(fields.get("bot-field"), "");
      if (formAttempts === 1)
        return route.fulfill({ status: 404, body: "Form not registered" });
      if (formAttempts === 2) return route.abort("failed");
      return route.fulfill({ status: 200, body: "Accepted" });
    });
    const send = page.getByRole("button", {
      name: "Send message",
      exact: true,
    });
    for (let attempt = 1; attempt <= 2; attempt++) {
      await send.click();
      await expect(page.locator("[data-form-status]")).toBeVisible();
      await expect(send).toBeEnabled();
      await expect(page.locator('textarea[name="message"]')).toHaveValue(
        "A locally validated form, not submitted.",
      );
      assert.equal(new URL(page.url()).pathname, "/");
    }
    await send.click();
    await expect(page).toHaveURL("http://127.0.0.1:4321/thank-you/");
    await expect(page.locator("h1")).toHaveText("Thanks for getting in touch.");
    assert.equal(formAttempts, 3);
    await page.goto("http://127.0.0.1:4321/publication/");
    await page.locator("[data-paper-search]").fill("non-linear");
    assert.equal(await page.locator("[data-paper]:visible").count(), 1);
    await page.locator("[data-paper-search]").fill("no-such-paper");
    await expect(page.locator("[data-no-results]")).toBeVisible();
    await page.locator("[data-paper-search]").fill("");
    assert.equal(await page.locator("[data-paper]:visible").count(), 3);
    await page.locator(".paper h3 a").first().click();
    await expect(
      page.locator("h2").filter({ hasText: "Abstract" }),
    ).toBeVisible();
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      `Paper overflows at ${width}`,
    );
    await page.screenshot({
      path: `test-results/publication-${width}.png`,
      fullPage: true,
    });
    await page.getByLabel("Color theme").selectOption("dark");
    assert.equal(
      await page
        .locator(".detail-figure")
        .evaluate((el) => getComputedStyle(el).backgroundColor),
      "rgb(255, 255, 255)",
      "Research figures keep a white background",
    );
    await page.screenshot({
      path: `test-results/publication-dark-${width}.png`,
      fullPage: true,
    });
    await page.locator('nav a[href="/experience/"]').click();
    await expect(page).toHaveURL("http://127.0.0.1:4321/experience/");
    await expect(page.locator(".career-entry")).toHaveCount(15);
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      `Experience overflows at ${width}`,
    );
    await page.screenshot({
      path: `test-results/experience-${width}.png`,
      fullPage: true,
    });
    await page.close();
  }
  const noJS = await browser.newPage({ javaScriptEnabled: false });
  await noJS.goto("http://127.0.0.1:4321/");
  assert.equal(await noJS.getByLabel("Color theme").isVisible(), false);
  await noJS.emulateMedia({ colorScheme: "light" });
  const noJSLight = await background(noJS);
  await noJS.emulateMedia({ colorScheme: "dark" });
  await expect.poll(() => background(noJS)).not.toBe(noJSLight);
  assert.equal(await noJS.locator(".paper").count(), 3);
  assert.ok(await noJS.locator("form").isVisible());
  await expect(noJS.locator("[data-sharks-toggle]")).toBeHidden();
  const noJSAward = noJS.locator(".honors-list details").first();
  await noJSAward.locator("summary").click();
  await expect(noJSAward).toHaveAttribute("open", "");
  await noJS.locator('nav a[href="/experience/"]').click();
  await expect(noJS).toHaveURL("http://127.0.0.1:4321/experience/");
  await expect(noJS.locator(".career-entry")).toHaveCount(15);
  await noJS.close();
  const restricted = await browser.newPage();
  restricted.on("pageerror", (e) => failures.push(e.message));
  await restricted.addInitScript(() => {
    for (const method of ["getItem", "setItem"])
      Object.defineProperty(Storage.prototype, method, {
        value() {
          throw new DOMException("Storage blocked", "SecurityError");
        },
      });
  });
  await restricted.goto("http://127.0.0.1:4321/");
  await restricted.getByLabel("Color theme").selectOption("dark");
  await expect(restricted.locator("html")).toHaveAttribute(
    "data-theme",
    "dark",
  );
  if (sharksEnabled) {
    await restricted.locator("[data-sharks-toggle]").click();
    await expect(restricted.locator("[data-sharks]")).toHaveAttribute(
      "data-state",
      "paused",
    );
  }
  await restricted.close();
  const noCanvas = await browser.newPage();
  noCanvas.on("pageerror", (e) => failures.push(e.message));
  await noCanvas.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await noCanvas.goto("http://127.0.0.1:4321/");
  await expect(noCanvas.locator("[data-sharks-toggle]")).toHaveCount(0);
  await expect(
    noCanvas.getByRole("link", { name: "Explore and learn", exact: true }),
  ).toBeVisible();
  await noCanvas.close();
  assert.deepEqual(failures, []);
  console.log(
    `Browser QA passed at 1440, 768, 390, and 320px: sharks ${sharksEnabled ? "animate, pause, persist, respect reduced motion and tolerate unavailable canvas/storage" : "are disabled"}; all 17 awards and affiliations; Explore and learn, themes, profile, images, navigation, search, form failure/retry/success, and no-JS content. No live messages sent.`,
  );
} finally {
  await browser.close();
}
