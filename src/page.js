// Every page on the site as HTML. Runs at build time only.
import { marked } from "marked";

const esc = (s = "") => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const md = (s = "") => marked.parse(s);
const each = (list = [], fn) => list.map(fn).join("");
const link = ({ name, url }) => `<a href="${esc(url)}">${esc(name)}</a>`;
const month = (d) => new Date(d).toLocaleDateString("en-AU", { year: "numeric", month: "long", timeZone: "UTC" });
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export function pages(data) {
  const { site, profile, motto, biography, skills, explore, experience, honors, papers, base, mascot } = data;
  const place = `${site.address.city}, ${site.address.country}`;
  const socials = each(profile.social, link);

  function layout(title, url, body, description = profile.tagline, { home = false } = {}) {
    const full = title === site.title ? title : `${title} | ${site.title}`;
    return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(full)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${base}${url}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:type" content="website">
<meta property="og:url" content="${base}${url}">
<meta property="og:image" content="${base}/media/portrait.jpg">
<meta property="og:image:alt" content="Portrait of Dr. Danny Fryer">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/media/icon.png">
<link rel="preload" href="/fonts/dm-sans.woff2" as="font" type="font/woff2" crossorigin>
<script src="/theme.js"></script>
<link rel="stylesheet" href="/style.css">
<script type="module" src="/site.js"></script>${home ? ["util", "scene", "pterodactyls", "hero", "floor", "fracture", "deep", "puzzle", "ride", "wave"].map((m) => `
<link rel="modulepreload" href="/${m}.js">`).join("") : ""}
</head>
<body${home ? ' class="home"' : ""}>
<div class="page-surface">
<a class="skip" href="#main">Skip to content</a>
<header class="wrap site-header">
  <a class="brand" href="/">Danny Fryer<span class="brand-dot" aria-hidden="true"></span></a>
  <nav aria-label="Main navigation"><a href="/#about">About</a><a href="/#explore">Explore</a><a href="/experience/">Experience</a><a href="/#featured">Research</a><a href="/#recognition">Awards</a><a href="/#contact">Contact</a><a href="${esc(profile.cv)}">CV</a></nav>
  <button class="switch" type="button" role="switch" aria-checked="false" data-phosphor hidden><span>Phosphor</span><i aria-hidden="true"></i></button>
</header>
<main id="main">
${body}
</main>
<footer class="wrap site-footer"><p>© ${new Date().getFullYear()} ${esc(site.title)}</p><button type="button" class="quiet" data-pause hidden>Pause motion</button><a href="#main">Back to top</a></footer>
</div>
<dialog class="crt-scene" aria-label="The page is breaking"><div class="crt-actor"><p class="crt-bubble"><span>Oh no, what's happening?!</span></p>${mascot}</div></dialog>
</body>
</html>
`;
  }

  const name = "Danny<br>Fryer.";
  const crack = `<svg class="name-crack" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><defs><path id="name-fissure" d="M57 -2V11H52V18H46V29H54V35H49V42H42V55H50V61H45V68H36V81H44V87H38V94H32V103 M46 29H38V24H32 M49 42H58V37H65V31 M36 81H26V75H20"/></defs><use href="#name-fissure" stroke="#0a0d0b" stroke-width="4"/><use href="#name-fissure" stroke="#3dff6e" stroke-width="1.5"/><path class="name-chips" fill="currentColor" d="M39 25h3v3h-3zM54 36h5v2h-5zM46 58h4v4h-4zM31 77h3v2h-3zM39 90h5v3h-5z"/></svg>`;
  const hero = `<section class="hero" data-hero>
  <canvas class="hero-canvas" aria-hidden="true"></canvas>
  <div class="wrap hero-grid">
    <div class="hero-copy">
      <p class="hello">Hi there, I’m</p>
      <h1><span class="name-solid">${name}</span><span class="name-shard" aria-hidden="true">${name}</span>${crack}</h1>
      <p class="tagline">${esc(profile.tagline)}</p>
      <p class="role">${esc(profile.role)}</p>
      <div class="actions"><a class="button" href="#explore">${esc(explore.title)}</a><a href="${esc(profile.cv)}">Download CV</a></div>
    </div>
    <div class="hero-play">
      <button class="quiet" type="button" data-clear hidden>Clear</button>
      <div class="stage"></div>
      <div class="bench on-paper"><p><span data-floor-status aria-live="polite">Go on, try to break it.</span></p><div class="tray" role="group" aria-label="Things that break research systems"></div></div>
      <div class="bench on-phosphor"><div class="guide">${mascot.replace(/crt-(dots|raster|bust)/g, "guide-$1")}<p data-guide aria-live="polite">Let’s rebuild it stronger. Can I have a hand?</p></div><div class="dials" data-dials></div><div class="actions"><button class="button" type="button" data-fix>Just fix it</button><button class="quiet" type="button" data-pause>Pause motion</button></div><div class="parts" data-parts role="group" aria-label="Pieces to fit"></div></div>
    </div>
  </div>
</section>`;

  const about = `<section class="wrap section about" id="about">
  <div class="portrait-side">
    <figure class="portrait" data-portrait>
      <div class="portrait-frame"><img src="/media/portrait.jpg" alt="Portrait of Dr. Danny Fryer" width="980" height="1214"><canvas aria-hidden="true"></canvas></div>
      <div class="sampler"><output>The whole photo</output><input type="range" min="0" max="100" step="0.5" value="100" aria-label="How much of the photo to sample"></div>
      <figcaption>${esc(motto)}</figcaption>
    </figure>
    <p class="muted">${esc(place)}</p>
  </div>
  <div class="bio" id="biography">
    <h2>A bit about me</h2>
    <p class="lead">Engineering, research and making things simpler.</p>
    <div class="prose" data-biography>${md(biography)}</div>
    <div class="facts">
      <div><h3>Education</h3><ul>${each(profile.education, (e) => `<li><strong>${esc(e.course)}</strong><br>${esc(e.institution)}<br><span class="muted">${esc(e.year)}</span></li>`)}</ul></div>
      <div><h3>What I’m interested in</h3><ul>${each(profile.interests, (i) => `<li>${esc(i)}</li>`)}</ul>
      <h3>Languages</h3><ul>${each(profile.languages, (l) => `<li>${esc(l.name)}, <span class="muted">${esc(l.proficiency)}</span></li>`)}</ul></div>
    </div>
  </div>
</section>
<section class="wrap affiliations" aria-label="Affiliations">${each(profile.organizations, (o) => (o.url ? link(o) : `<span>${esc(o.name)}</span>`))}</section>`;

  const shelf = `<section class="wrap section" id="explore" data-shelf>
  <div class="heading"><h2>${esc(explore.title)}</h2><p class="lead">${esc(explore.intro)} Everything on the shelf works. Play with it.</p></div>
  <ul class="shelf">${each(explore.items, (item) => `<li class="object">${item.toy ? `<div class="play" hidden>${item.hint ? `<p class="hint"><b>Try it</b> ${esc(item.hint)}</p>` : ""}<div class="toy" data-toy="${esc(item.toy)}"></div></div>` : ""}<div class="plaque"><h3><a href="${esc(item.url)}">${esc(item.title)}</a></h3><p>${esc(item.description)}</p><p class="more"><a href="${esc(item.url)}" aria-label="${esc(item.action)}: ${esc(item.title)}">${esc(item.action)}</a> <span class="muted">${esc(item.kind)}</span></p></div></li>`)}</ul>
</section>`;

  const demo = `<div data-loan hidden>
  <div class="warmup"><p class="hint"><b>Try it</b> Can you get Sam a loan?</p><div class="loan"></div></div>
  <p class="lead warmup-note">You might be wondering why on earth the bank would want to know whether or not Sam has a cat. Well, I made up the bank, so I can tell you exactly what I did with this information. Nothing whatsoever. I used the other two answers to calculate Sam’s score.</p>
  <p class="lead warmup-note">Now, suppose I hadn’t told you that. I’ve used a method called SHAP to explain Sam’s original score of 50. It’s given me an importance of zero for each of the three variables. How would you go about working out, from the three zeros, which variable I didn’t use? In <a href="https://doi.org/10.14264/d1371e1">my PhD thesis</a> I show how to construct examples of this sort for any number of yes-or-no questions.</p>
</div>`;

  function resources(p) {
    const files = each(p.files.filter((f) => /\.(pdf|bib)$/i.test(f)).sort().reverse(), (f) => `<a href="${p.url}${esc(f)}"${f.endsWith(".bib") ? " download" : ""}>${f.endsWith(".bib") ? "Download citation" : "Read paper"}</a>`);
    return `<p class="links">${files}${each(p.links, link)}</p>`;
  }
  const figure = (p) => p.files.find((f) => /^featured\.(png|jpe?g|webp)$/.test(f));
  const paperList = `<div class="papers">${each(papers, (p) => `<article class="paper" data-paper data-search="${esc(`${p.title} ${p.authors.join(" ")} ${p.summary}`.toLowerCase())}">${figure(p) ? `<div class="paper-figure"><img src="${p.url}${figure(p)}" alt="${esc(p.image?.caption || p.title)}" loading="lazy"></div>` : ""}<div><h3><a href="${p.url}">${esc(p.title)}</a></h3><p class="muted">${esc(p.authors.join(", "))}<br>${month(p.date)}</p><p>${esc(p.summary)}</p>${resources(p)}</div></article>`)}</div><p data-no-results hidden>No papers match your search. Try “Shapley” or clear the search.</p>`;

  const work = `<section class="wrap section" id="experience">
  <div class="heading"><h2>Current work</h2><p class="lead">Data infrastructure, teaching and technical leadership. <a href="/experience/">See my full experience</a></p></div>
  <div class="jobs">${each(experience.filter((e) => e.featured), (e) => `<article class="job"><h3>${esc(e.role)}</h3><p class="org">${esc(e.organization)}</p><p class="muted">${esc(e.start)} – ${esc(e.end)}</p><p>${esc(e.summary)}</p></article>`)}</div>
  <h3 class="skills-title" id="skills">Skills &amp; disciplines</h3>
  <ul class="skills">${each(skills, (s) => `<li>${esc(s)}</li>`)}</ul>
</section>`;

  const awards = `<section class="wrap section" id="recognition">
  <div class="heading"><h2>Honors &amp; awards</h2><p class="lead">${honors.length} drawers. Open one.</p></div>
  <ul class="cabinet">${each(honors, (h) => `<li class="drawer${h.featured ? " large" : ""}"><details name="award"><summary><span class="label"><strong>${esc(h.name)}</strong><span>${esc(h.organization)}, ${esc(h.date || h.year)}</span></span><i aria-hidden="true"></i></summary><div class="card">${h.association ? `<p class="muted">Associated with ${esc(h.association)}</p>` : ""}${md(h.description)}${each(h.links, (l) => `<p>${link(l)}</p>`)}</div></details></li>`)}</ul>
</section>`;

  const contact = `<section class="contact" id="contact"><div class="wrap contact-grid">
  <div><h2>Let’s get in touch.</h2><p class="lead">Fill out the form if you’d like to get in touch.</p><p><a class="email" href="mailto:${esc(site.email)}">${esc(site.email)}</a></p><p class="muted">${esc(place)}</p><p class="links"><a href="${esc(site.appointment_url)}">Book an appointment</a>${each(site.contact_links, link)}</p><h3>Find me online</h3><p class="links">${socials}</p></div>
  <form name="contact" method="POST" data-netlify="true" netlify-honeypot="bot-field" action="/thank-you/"><input type="hidden" name="form-name" value="contact"><p hidden><label>Leave this empty<input name="bot-field" tabindex="-1" autocomplete="off"></label></p><label>Your name<input id="name" name="name" autocomplete="name" required maxlength="200"></label><label>Email address<input id="email" type="email" name="email" autocomplete="email" required maxlength="254"></label><label>Message<textarea id="message" name="message" rows="5" required maxlength="10000"></textarea></label><p class="form-status" data-form-status role="alert" hidden>Your message could not be sent. Please try again or <a href="mailto:${esc(site.email)}">email ${esc(site.email)}</a>.</p><button class="button" type="submit">Send message</button></form>
</div></section>`;

  // Experience page: every role to scale on one timeline, then in full.
  const when = (s) => (s === "Present" ? new Date() : new Date(`1 ${s} UTC`)).getTime();
  const roles = experience.map((e) => ({ ...e, id: slug(`${e.organization} ${e.role}`), from: when(e.start), to: when(e.end) }));
  const first = new Date(Math.min(...roles.map((r) => r.from))).getUTCFullYear(), last = new Date().getUTCFullYear() + 1;
  const at = (t) => ((t - Date.UTC(first)) / (Date.UTC(last) - Date.UTC(first))) * 100;
  const timeline = `<div class="timeline"><ol class="years" aria-hidden="true">${Array.from({ length: last - first }, (_, k) => `<li style="left:${at(Date.UTC(first + k)).toFixed(2)}%">${first + k}</li>`).join("")}</ol><ul>${each([...roles].sort((a, b) => b.from - a.from), (r) => {
    const left = at(r.from), width = Math.max(at(r.to) - left, 0.8);
    return `<li><a href="#${r.id}" class="${left > 45 ? "before" : ""}${r.end === "Present" ? " now" : ""}" style="--left:${left.toFixed(2)}%;--width:${width.toFixed(2)}%"><i></i><span>${esc(r.role)}<span class="muted"> ${esc(r.organization)}</span></span></a></li>`;
  })}</ul></div>`;
  const history = each([...new Set(roles.map((r) => r.organization))], (o) => `<section class="career"><h2>${esc(o)}</h2><div>${each(roles.filter((r) => r.organization === o), (r) => `<article class="career-entry" id="${r.id}"><h3>${esc(r.role)}</h3><p class="muted">${esc(r.start)} – ${esc(r.end)}${r.location ? `<br>${esc(r.location)}` : ""}</p>${r.description ? `<div class="prose">${md(r.description)}</div>` : ""}${r.links ? `<p class="links">${each(r.links, link)}</p>` : ""}</article>`)}</div></section>`);

  const title = (text, lead, extra = "") => `<div class="heading"><h1 class="page-title">${text}</h1>${lead ? `<p class="lead">${lead}</p>` : ""}${extra}</div>`;
  const message = (h, p) => `<section class="wrap section message">${title(h, p)}<a class="button" href="/">Return home</a></section>`;
  const search = `<label class="search">Find a publication<input id="search" type="search" data-paper-search placeholder="Title, author or topic" autocomplete="off"></label><p class="sr-only" data-search-status role="status"></p>`;

  const out = {
    "/": layout(site.title, "/", [hero, about, shelf, work, `<section class="wrap section" id="featured"><div class="heading"><h2>Research &amp; publications</h2><p class="lead">Explainable AI, Shapley values and uncertainty. <a href="/publication/">See all publications</a></p></div>${demo}${paperList}</section>`, awards, contact].join("\n"), undefined, { home: true }),
    "/experience/": layout("Experience", "/experience/", `<section class="wrap section">${title("Experience", `Data infrastructure, statistics, research software and education. <a href="${esc(profile.cv)}">Download CV</a>`)}${timeline}${history}</section>`),
    "/publication/": layout("Publications", "/publication/", `<section class="wrap section">${title("Publications", `Research by ${esc(profile.name)} and collaborators.`, search)}${paperList}</section>`),
  };
  for (const p of papers) out[p.url] = layout(p.title, p.url, `<article class="wrap section detail"><p><a href="/publication/">All publications</a></p><h1 class="page-title">${esc(p.title)}</h1><p class="muted">${esc(p.authors.join(", "))}<br>${month(p.date)}</p>${resources(p)}${figure(p) ? `<figure class="detail-figure"><img src="${p.url}${figure(p)}" alt="${esc(p.image?.caption || p.title)}"><figcaption>${esc(p.image?.caption || "")}</figcaption></figure>` : ""}<div class="prose"><h2>Abstract</h2>${md(p.abstract)}${md(p.body)}</div></article>`, p.summary);
  const routes = Object.keys(out);
  out["/thank-you/"] = layout("Message sent", "/thank-you/", message("Thanks for getting in touch.", "Your message has been sent."));
  out["/404.html"] = layout("Page not found", "/404.html", message("This page fell through the floor.", "It may have moved. You can find my research and contact details on the home page."));
  out["/sitemap.xml"] = `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${each(routes, (r) => `<url><loc>${esc(base + r)}</loc></url>`)}</urlset>`;
  out["/robots.txt"] = `User-agent: *\nAllow: /\nSitemap: ${base}/sitemap.xml\n`;
  out["/index.xml"] = `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>${esc(site.title)}</title><link>${base}</link><description>Research and publications</description>${each(papers, (p) => `<item><title>${esc(p.title)}</title><link>${base}${p.url}</link><guid>${base}${p.url}</guid><description>${esc(p.summary)}</description></item>`)}</channel></rss>`;
  return out;
}
