# Daniel Fryer's website

A static site with two worlds: paper on top, a phosphor machine underneath. Put enough trouble on the hero floor and you fall through; help mini Danny rebuild it and it comes back stronger.

```sh
npm ci
npm run dev     # preview at http://127.0.0.1:4321, rebuilds when you save
npm run build   # writes dist/
npm test        # checks links, content, papers and the contact form
```

Needs Node 22 or later. Netlify runs `npm run build` and publishes `dist/` when `master` changes.

## Where things are

```text
content/site.yaml     all text: bio, skills, Explore items, jobs, awards, contact
content/papers/       one folder per paper: index.md, PDF, citation, picture
src/page.js           the HTML of every page (runs at build time only)
src/style.css         the design; colours for both worlds are at the top
src/*.js              one file per interactive
public/               copied as is: fonts, photo, Micro Drift, Maxwell's Equations
build.mjs             the build and the preview server
```

| File | What it does |
| --- | --- |
| `hero.js`, `floor.js` | The floor and its blocks. `SKINS` lists the blocks; `limit` in `step()` sets how much it takes, and `level` rises with each rebuild |
| `fracture.js` | How it breaks: the jagged cracks, falling pieces and the cavern below |
| `puzzle.js`, `ride.js`, `wave.js` | The three games that rebuild the floor, in order. `ROUNDS` in `hero.js` lists them with what mini Danny says; `IDEAS` in `ride.js` are the engineering ideas and what each one does |
| `deep.js` | The plesiosaur and sharks |
| `scene.js`, `mini-danny.svg` | The change into phosphor mode and back |
| `portrait.js` | The photo built from samples |
| `shelf.js` | The working models under Explore |
| `loan.js` | The loan game above the papers: a decision whose SHAP values are all zero |
| `pterodactyls.js` | The pterodactyls |

## Common edits

- **Add something to Explore:** add an entry under `explore.items` in `content/site.yaml`. `toy` picks a model from `src/shelf.js`; leave it out for a text-only entry.
- **Make an award a wide drawer:** add `featured: true` to it.
- **Add a paper:** copy a folder in `content/papers/`. The folder name becomes `/publication/<name>/`.
- **Change the photo:** replace `public/media/portrait.jpg`.

Everything is readable without JavaScript, and motion that plays by itself stops for visitors who prefer reduced motion. The contact form relies on Netlify Forms being enabled for the site.

Fonts are DM Sans and DM Mono, under the SIL Open Font License (see `public/fonts/`).
