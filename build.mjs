// Builds the site into dist/. `node build.mjs --serve` also previews it and
// rebuilds when you save.
import fs from "node:fs";
import path from "node:path";
import { createServer } from "node:http";
import YAML from "yaml";
import { pages } from "./src/page.js";

const OUT = "dist";
function build() {
  const content = YAML.parse(fs.readFileSync("content/site.yaml", "utf8"));
  const papers = fs.readdirSync("content/papers", { withFileTypes: true }).filter((d) => d.isDirectory()).map(({ name }) => {
    const folder = `content/papers/${name}`;
    const source = fs.readFileSync(`${folder}/index.md`, "utf8").replace(/\r\n/g, "\n");
    const [, matter, body] = source.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
    return { ...YAML.parse(matter), body, folder, url: `/publication/${name}/`, files: fs.readdirSync(folder).filter((f) => f !== "index.md") };
  }).filter((p) => !p.draft).sort((a, b) => new Date(b.date) - new Date(a.date));

  // Netlify previews get their own address in canonical links.
  const preview = process.env.CONTEXT && process.env.CONTEXT !== "production" && process.env.DEPLOY_PRIME_URL;
  const base = (preview || content.site.url).replace(/\/$/, "");
  const mascot = fs.readFileSync("src/mini-danny.svg", "utf8");

  fs.rmSync(OUT, { recursive: true, force: true });
  fs.cpSync("public", OUT, { recursive: true });
  for (const file of fs.readdirSync("src")) if (/\.(js|css)$/.test(file) && file !== "page.js") fs.cpSync(`src/${file}`, `${OUT}/${file}`);
  for (const p of papers) for (const file of p.files) fs.cpSync(`${p.folder}/${file}`, `${OUT}${p.url}${file}`);
  const written = pages({ ...content, papers, base, mascot });
  for (const [url, html] of Object.entries(written)) {
    const file = OUT + (url.endsWith("/") ? `${url}index.html` : url);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, html);
  }
  console.log(`Built ${Object.keys(written).length} files in ${OUT}/.`);
}
build();

if (process.argv.includes("--serve")) {
  const types = { html: "text/html; charset=utf-8", css: "text/css", js: "text/javascript", png: "image/png", jpg: "image/jpeg", pdf: "application/pdf", woff2: "font/woff2", xml: "application/xml", bib: "text/plain" };
  let timer;
  for (const folder of ["content", "src", "public"]) fs.watch(folder, { recursive: true }, () => {
    clearTimeout(timer);
    timer = setTimeout(() => { try { build(); } catch (error) { console.error(error.message); } }, 80);
  });
  createServer((req, res) => {
    const root = path.resolve(OUT), url = decodeURIComponent(new URL(req.url, "http://x").pathname);
    const file = path.resolve(root, `.${url}${url.endsWith("/") ? "index.html" : ""}`);
    const found = req.method === "GET" && file.startsWith(root + path.sep) && fs.existsSync(file) && fs.statSync(file).isFile();
    res.writeHead(found ? 200 : req.method === "GET" ? 404 : 405, { "Content-Type": found ? types[path.extname(file).slice(1)] || "application/octet-stream" : types.html, "Cache-Control": "no-store" });
    res.end(fs.readFileSync(found ? file : `${OUT}/404.html`));
  }).listen(4321, "127.0.0.1", () => console.log("Preview: http://127.0.0.1:4321"));
}
