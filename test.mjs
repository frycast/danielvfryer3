import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import YAML from "yaml";

const read = (f) => fs.readFileSync(f, "utf8");
const all = fs.readdirSync("dist", { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => `${e.parentPath}/${e.name}`.replaceAll("\\", "/"));
const content = YAML.parse(read("content/site.yaml"));
const home = read("dist/index.html");
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

test("every local link, image and #anchor resolves", () => {
  for (const file of all.filter((f) => f.endsWith(".html"))) {
    const markup = read(file).replace(/(<script\b[^>]*>)[\s\S]*?<\/script>/gi, "$1</script>");
    for (const [, raw] of markup.matchAll(/(?:href|src|action)="([^"\s]+)"/g)) {
      if (/^(?:https?:|mailto:|data:)/.test(raw)) continue;
      const [url, hash] = raw.split("#");
      const target = url ? `dist${decodeURIComponent(url)}${url.endsWith("/") ? "index.html" : ""}` : file;
      assert.ok(all.includes(target), `${file}: missing ${raw}`);
      if (hash && !target.includes("maxwell")) assert.ok(read(target).includes(`id="${hash}"`), `${file}: missing anchor ${raw}`);
    }
  }
});

test("papers keep their addresses and files", () => {
  for (const slug of fs.readdirSync("content/papers"))
    for (const f of fs.readdirSync(`content/papers/${slug}`).filter((f) => f !== "index.md"))
      assert.deepEqual(fs.readFileSync(`dist/publication/${slug}/${f}`), fs.readFileSync(`content/papers/${slug}/${f}`));
});

test("every role, award, resource and skill is on the site", () => {
  const experience = read("dist/experience/index.html");
  for (const e of content.experience) assert.ok(experience.includes(esc(e.role)) && experience.includes(esc(e.organization)), e.role);
  assert.equal(experience.match(/class="career-entry"/g).length, content.experience.length);
  for (const h of content.honors) assert.ok(home.includes(esc(h.name)), h.name);
  for (const i of content.explore.items) assert.ok(home.includes(esc(i.title)) && home.includes(esc(i.url)), i.title);
  for (const s of content.skills) assert.ok(home.includes(esc(s)), s);
});

test("the contact form still registers with Netlify", () => {
  assert.match(home, /name="contact" method="POST" data-netlify="true" netlify-honeypot="bot-field" action="\/thank-you\/"/);
  assert.match(home, /name="form-name" value="contact"/);
});
