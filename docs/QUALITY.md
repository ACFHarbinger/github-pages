# Quality harness

Tools that check the static export (`out/`) and the Next build (`.next/`) for size, link, accessibility, smoke and Lighthouse regressions. Everything runs locally against a production build, with no hosted service, account or telemetry.

| Command | What it checks | Browser? | Fails the run when |
| --- | --- | --- | --- |
| `npm run quality` | Runs `quality:budgets`, then `quality:links`, then `quality:bundle` | no | Either of the first two fails |
| `npm run quality:budgets` | Per-route first-load JS budgets (`benchmark/budgets.mjs`) | no | A route is over budget |
| `npm run quality:links` | Internal links, assets and `#fragments` in `out/**/*.html` (`scripts/quality/check-links.mjs`) | no | A broken internal reference is not in the allowlist |
| `npm run quality:bundle` | Markdown bundle-size report (`scripts/quality/bundle-report.mjs`) | no | Never (report only) |
| `npm run quality:payload` | Aggregate JS/CSS/largest asset versus the 2026-08-08 baseline, plus per-route referenced media (`scripts/quality/payload-report.mjs`) | no | Never (report only) |
| `npm run quality:routes` | Regenerates `test/cypress/fixtures/routes.json` from `out/` | no | `out/` is missing |
| `npm run quality:smoke` | Cypress smoke suite (`test/cypress/smoke/`) | Electron | A spec fails |
| `npm run quality:a11y` | Cypress and axe-core accessibility suite (`test/cypress/a11y/`) | Electron | A serious or critical violation is not in the allowlist |
| `npm run quality:features` | Cypress feature specs (`test/cypress/features/`): lab demos, Markdown post, tags/series, command palette, drafts, feeds | Electron | A spec fails |
| `npm run quality:e2e` | The older Cypress e2e specs (`test/cypress/e2e/`) | Electron | A spec fails |
| `npm run quality:lighthouse` | Lighthouse category scores (`scripts/quality/lighthouse.mjs`) | Chromium | A score is below its threshold |
| `npm run quality:serve` | Serves `out/` the way GitHub Pages would (port 4309) | no | — |
| `npm run benchmark` | Asset-level transfer benchmark (`benchmark/measure.mjs`, unchanged) | no | — |

Every command expects a fresh `npm run build`. Generated reports go to `benchmark/results/`, which Git ignores.

## Typical loop

```bash
npm run build
npm run quality              # budgets + links + bundle report: browserless, ~10 s
npm run quality:smoke        # ~1.5 min (232 tests)
npm run quality:features     # ~30 s (33 tests)
npm run quality:e2e          # ~10 s
npm run quality:a11y         # ~4.5 min (177 tests)
npm run quality:lighthouse   # ~2 min for 6 routes
```

`npm test` (Vitest) runs only `test/unit/**` and `test/integration/**`. The unit tests for the quality tools are in `test/unit/quality/`. Cypress specs are never picked up by Vitest.

## First-load JS budgets (`quality:budgets`)

- **Source of numbers:** `.next/app-build-manifest.json` and `.next/build-manifest.json`. Each chunk is gzipped with gzip -9, the same way `next build` measures it, so results don't depend on a server or a browser and are the same on every run.
- **Two numbers per route:**
  - *Next* is the page entry only. This is the figure `next build` prints.
  - *First load* also counts the ancestor layouts (`app/layout`, `app/content/layout`, ...), which is what the exported HTML actually loads.
- **Cross-check:** the *HTML* column sums the `<script src>` chunks in the exported page. It can be slightly lower than *First load*, because a page that is purely a server component skips its page chunk.
- **Budgets** are in `benchmark/route-budgets.json`:
  - **Home `/`:** first load must stay within baseline + 5%. This applies to both the *Next* and the *First load* figures.
  - **Other routes:** must stay at or under 200 kB first load. A warning is printed when a route grows more than 10% over the baseline.
  - **`auto:markdown-post`:** resolves to the first Markdown post under `app/content/posts/`. It shows N/A when there is none, as on baseline.
- **Baseline:** `benchmark/baseline.json`. It contains a copy of the swarm's baseline artifact benchmark, plus a `firstLoad` key measured on `agent/claude-baseline` (b286655). Refresh it deliberately with `node benchmark/budgets.mjs --write-baseline`, and only after a reviewed change.

## Link checker (`quality:links`)

- **What it scans:** crawls `out/**/*.html`. It skips the `out/github-pages -> .` symlink, which exists only so that `npx serve out` works under the base path.
- **What it checks:** `href`, `src`, `srcset`, `poster` and `og:image`. Each target is resolved as GitHub Pages would serve it under `/github-pages`:
  - extension-less URLs map to `.html` files
  - directory URLs map to their `index.html`
  - a `#fragment` must match an `id` or `name` in the target document
- **External links:** checked only with `--external`. The checker sends a HEAD request, then falls back to GET on 403, 405 or 501, with `--timeout` (default 10 s). Default runs make no network requests.
- **Allowlist:** pre-existing breakage is in `scripts/quality/links-allowlist.json`. Each entry gives a source document, a URL, a reason, a justification and an owner. Entries that no longer match are printed as `STALE`.
- **Tests:** URL resolution is unit-tested in `test/unit/quality/linkResolution.test.ts` and `checkLinks.test.ts`.

## Bundle report (`quality:bundle`)

- Prints per-route first-load JS for every app route.
- Lists the largest chunks shared between routes.
- Lists the largest lazy chunks (dynamic imports such as 3D and demo bundles).
- Shows deltas against `benchmark/baseline.json`.
- Writes `benchmark/results/bundle.{md,json}`. Add `--top N` for a longer list and `--json` for machine output.

## Cypress (`quality:smoke`, `quality:features`, `quality:a11y`, `quality:e2e`)

### How a run works

`scripts/quality/run-cypress.mjs`:

1. Regenerates the route list (`test/cypress/fixtures/routes.json`):
   - *routes* are pages rendered by Next.
   - *static* are raw `public/` HTML pages.
   - *labDemos* are the `/lab/<id>` pages that prerender `figure[data-demo-id=<id>]` (so `/lab/notebooks` is a route, not a demo).
2. Starts `scripts/quality/lib/static-server.mjs` on `QUALITY_PORT` or `--port` (default 4309). This server behaves like GitHub Pages:
   - extension-less URLs
   - `404.html` for unknown paths
   - gzip
   - it never serves through the symlink
3. Runs `cypress run --browser electron` headless.

To test another server instead, for example `npm run dev`, set `CYPRESS_BASE_URL`. The default in `test/cypress/cypress.config.js` is `http://localhost:3000/github-pages`. The interactive `npm run cypress:open` still works.

### Specs

- **`smoke/routes.cy.js`:** every Next route returns 200 and has a non-empty `<h1>`, without uncaught exceptions. Every static document returns 200. Unknown paths return 404.
- **`smoke/lab.cy.js`:**
  - `/lab` lists only demo pages that were exported.
  - Every `/lab/<id>` has the static fallback (`figure.demo-embed[data-demo-id] .demo-embed__fallback`, with an `aria-label`) in its prerendered HTML.
  - A hydrated demo page keeps its title, figure and back link.
  - Unknown ids return 404.
  - It holds both before and after the demos are integrated.
- **`smoke/search-index.cy.js`:** `/search-index.json` matches `SearchIndexFile` (`src/interfaces/search.ts`):
  - unique ids, known types, ISO dates
  - URLs without the base path
  - it lists every exported demo, and every URL in it returns 200
- **`features/lab-demos.cy.js`:** `/lab` links every catalog demo to an exported page. One demo per demo lane: `bandit-rl` (ML), `knapsack-dp` (OR), `benchmark-table` (dataviz) and `point-cloud-3d` (3D). For each one it checks three things:
  - the static fallback is in the prerendered HTML
  - after `cy.visit`, the interactive component replaces the fallback inside the same figure
  - a keyboard action changes the demo's `aria-live` summary: Space on a focused button, typing in the search box, or ArrowDown on a focused `<select>`

  For the 3D demo, the WebGL canvas and the 2D projections view both count as mounted.
- **`features/markdown-post.cy.js`** (`resnet-paper-notes`):
  - KaTeX renders with MathML.
  - Shiki `<pre>` blocks have `tabindex="0"` and a language.
  - Every TOC `#hash` resolves to an element with that id.
  - Every citation link resolves to an entry in `ol.bibliography`.
  - TOC links are focusable and set the hash.
- **`features/discovery.cy.js`:** `/tags`, then a tag page, and `/series`, then a series page, then part 1. Every listed link must be an exported route.
- **`features/command-palette.cy.js`:**
  - Ctrl-K and Cmd-K open the modal dialog with focus in the combobox. Escape closes it.
  - Space on the Search button opens it.
  - Typing "knapsack" then Enter navigates to the active result, and the new page's `<h1>` equals that result's title.
  - The arrow keys move `aria-selected` and `aria-activedescendant`, and the result count is announced.
- **`features/drafts.cy.js`:** every `status: "draft"` doc in `search-index.json` has `noindex`, `article[data-status=draft]` and a visible draft banner. No draft URL appears in `feed.xml`, `atom.xml` or `sitemap.xml`.
- **`features/feeds.cy.js`:**
  - `feed.xml` is RSS 2.0, `atom.xml` is Atom in its namespace, and `sitemap.xml` is a `urlset`. All three are well-formed according to `DOMParser`.
  - Every item, entry and `<loc>` URL is rewritten from `https://acfharbinger.github.io/github-pages` to the local server and returns 200.
  - The sitemap has no duplicate URLs, and `robots.txt` points at it.
  - Pages advertise both feeds.
- **Keyboard in Cypress:** `cy.press` sends native key events. Space activates a focused button (the browser clicks on keyup) and ArrowDown changes a focused `<select>`. Cypress's synthetic Enter carries no character, so it activates neither buttons nor links. The specs therefore never claim Enter activation except where the app handles `keydown` itself, as the palette's Enter does.
- **`a11y/a11y.cy.js`:** axe-core through cypress-axe on every Next route in the default (dark) theme, plus five key routes in the light theme. It fails on **serious** and **critical** violations that are not in `test/cypress/fixtures/a11y-allowlist.json`.

### Allowlists

- **a11y allowlist:** an entry matches `{ route, rule, target?, theme? }`. `route` may end in `*`. `target` is omitted only where the axe selector is positional (`pre:nth-child(188)`), so that the allowlist doesn't churn. Entries that match nothing are logged after the run; phase B removed the 9 that the redesigned footer and header fixed. The math-curriculum tab contrast entry is reported only intermittently, because axe marks the node *incomplete* while an entrance transition is still running. Entries marked `"phase": "B"` cover legacy raw HTML only; they are remaining failures, not fixes. Never add new code here.
- **`test/cypress/fixtures/known-runtime-errors.json`:** handled by `support/e2e.js`. It ignores an uncaught application error only when **both** the route and the message match an entry. It is empty. The home-page entry was removed at integration, and the site-wide #418/#423 found in phase B was fixed at its root (see below). Any uncaught error fails the test.

## Lighthouse (`quality:lighthouse`)

### How it runs

`scripts/quality/lighthouse.mjs`:

- Serves `out/` with the same static server. Set `LIGHTHOUSE_BASE_URL` to audit another server.
- Launches Chromium from `CHROME_PATH`, or from the cached Playwright build at `~/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome` if that is unset. Flags: `--headless=new --no-sandbox`.
- Uses the Lighthouse mobile preset by default.

Options:

- `--preset desktop` switches to the desktop preset.
- `--routes /,/lab` overrides the route list.
- `--runs 3` uses the median score per category.

Thresholds are in `benchmark/lighthouse-budgets.json`: `defaults` plus per-route overrides, each with a note. Results go to `benchmark/results/lighthouse.{json,md}`.

The static server deliberately sends no `cache-control: no-store`. With that header, Chromium never finishes the 404 response of Next's RSC prefetch (`/github-pages.txt?_rsc=...`), so "network idle" never arrives and both Lighthouse and Playwright stall.

## Current results (phase B: agent/claude-quality after merging agent/claude-integration)

Measured on 2026-12-02 on the final phase B build (after 79fb352). The a11y, smoke, features, e2e, budgets and links runs were repeated on that build. The build has 171 Next routes, 16 static documents and 26 lab demos.

| Check | Result |
| --- | --- |
| `npx tsc --noEmit` | PASS |
| `npm run lint` | PASS. 0 errors; 9 warnings, all pre-existing `no-img-element` |
| `npm test` | PASS. 137 files, 1202 tests |
| `npm run build` | PASS. `/` is 99.9 kB (Next), `/lab` 98.4 kB |
| `quality:budgets` | PASS. Home is 117.5 kB first load against a limit of 122.4 kB (+0.9 kB, +0.8% vs baseline). The Markdown post is 114.1 kB. Other routes are 108.9–114.1 kB against a 200 kB limit. |
| `quality:links` | PASS. 188 documents and 14,720 internal references; 8 allowlisted pre-existing problems; 821 external URLs not checked. |
| `quality:bundle` | Report only. 69 lazy chunks, 642.9 kB gzip, none in any route's first load. |
| `quality:smoke` | PASS. 232 tests in 5 specs. 0 React #418/#423/#329 errors. |
| `quality:features` | PASS. 33 tests in 6 specs (new in phase B). |
| `quality:e2e` | PASS. 10 tests in 8 specs. |
| `quality:a11y` | PASS. 177 tests: a route-list sanity test, 171 routes in the default (dark) theme, and 5 key routes in the light theme. The allowlist has 19 entries: 11 baseline-era and 8 phase B legacy-HTML entries, marked `"phase": "B"`. |
| `quality:lighthouse` (mobile, 1 run) | PASS. See below. |
| `npm run benchmark` (`measure.mjs`) | `homepage` and `routes` pass. `initialJs`, `initialCss` and `largest` fail as before: they are whole-export sums and the 20.8 MB JPG. Total raw JS in `out/` is 3.09 MB (all lazy demo chunks counted); CSS is 212.8 kB. |

| Route | Perf | A11y | Best practices | SEO | LCP | TBT | CLS |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `/` | 80 (100 on the previous run) | 95 | 96 | 90 | 1.2 s | 20–830 ms | 0 |
| `/content/posts` | 89–95 | 100 | 96 | 100 | 2.9–3.7 s | 0–10 ms | 0 |
| `/content/posts/Notes_on_RL_an_Introduction` | 76–82 | 96 | 96 | 100 | 1.7 s | 0.7–1.0 s | 0–0.059 |
| `/lab` | 100 | 100 | 96 | 100 | 1.1 s | 0–10 ms | 0 |
| `/lab/optimizer-playground` | 99 (80 before the CLS fix) | 100 | 96 | 100 | 1.1 s | 0–130 ms | 0 (0.473 before) |
| `/content/posts/kernel-methods-and-svms` (new: largest Markdown post, 1.6 MB HTML) | 98 | 100 | 96 | 100 | 2.0 s | 10–30 ms | 0 |

Best practices is 96 everywhere because of `errors-in-console`: the 404 from Next's RSC prefetch (`/github-pages.txt?_rsc=…`), which GitHub Pages also returns.

### Regressions found and fixed in phase B

1. **Site-wide hydration failure (React #418/#423)**
   - **Symptom:** it failed 162 of 171 smoke routes in Cypress.
   - **Cause:** `app/layout.tsx` rendered the theme-init `<script>` as an explicit child of `<head>`. Anything that injects into `<head>` before hydration shifts React's `<head>` children, so React threw away the whole document and client-rendered it. This includes the Cypress proxy and browser extensions. The cause was confirmed with `next dev`: "Expected server HTML to contain a matching `<script>` in `<head>`".
   - **Fix:** the script is now the first child of `<body>`. It still blocks and still runs before any content paints, so there is no theme flash.
2. **Serious axe violations from new shared code**
   - **Search button:** `label-content-name-mismatch` on every page.
   - **Markdown articles:** colour-only citation and meta links (`link-in-text-block`, 1,686 nodes on 52 posts); github-dark comment grey at 3.9:1; and, in the light theme, muted text at 4.39:1, callout labels, the accent colour on callout tints (`#2563eb` changed to `#1d4ed8`), and the Shiki keyword red and orange.
   - **Other pages:** series, about, reports/other index, home cards, reading shelf, hero kicker, research-map caption, tokenizer ids, constellation names and purple project links.
   - **Fix:** style changes only, with no copy changes. After the fixes, a full axe sweep of all 171 routes in the dark theme shows only legacy raw HTML and the allowlisted home legend.
3. **Layout shift on every `/lab/<id>` page**
   - **Measured:** CLS 0.18–0.65, so `/lab/optimizer-playground` scored 80 for performance. The full-mode demo replaces a short fallback and pushes the copy below it.
   - **Fix:** `.lab-demo .demo-embed--full { min-height: 100svh }`. 25 of the 26 pages are now under 0.1 CLS.
4. **Harness bugs**
   - **`/lab/notebooks`:** it was treated as a demo; `routes.mjs` now requires the prerendered demo figure, and there is a Vitest test for it.
   - **Navigation e2e:** it used a selector from before the base path existed.
   - **`other` e2e:** it raced the legacy page script.

### Remaining failures and known issues (documented, not fixed)

- **Legacy raw HTML: allowlisted, phase B (8 entries).**
  - **Where:**
    - the reports `pcvrp`, `timeseries`, `gen-arch`, `anime-gen`, `local-ai` and `waste-logistics-architecture`
    - the RL-notes post code colours
    - the `#careerBtn` on math-curriculum
  - **What fails:** colour contrast in the author's own hard-coded palettes.
  - **Why it stays:** the markup is unchanged since baseline (`git diff agent/claude-baseline -- public/reports public/posts public/other` is empty), but phase A did not report it. Fixing it means restyling author content, so it is left for the owner.
- **Light theme, legacy reports:** these pages are styled for dark only. The light sweep finds black-on-slate and sky-on-grey text, for example on `vrp`, `semantic`, `strategic`, `local-ai` and `audio-signal-proc`. The Cypress light pass audits only 5 key routes, so these are not gated.
- **Light theme, routes not gated by Cypress:**
  - Tailwind `slate-500` text is 4.39:1 on the light canvas (`#f4f6f9`). This shows on lab demo help text (3D scenes, chart-kit, notebooks), tag counts on `/tags` and some about-page lines.
  - A systemic fix would be one token in the design system: darker muted text, or a lighter canvas. That is a design-lane decision.
- **Third-party runtime requests (hard-rule violation, present on baseline):** `ReportWrapper` loads these scripts at runtime on the legacy pages:
  - `/content/other/*`: `cdn.jsdelivr.net/npm/chart.js` and `cdn.tailwindcss.com`
  - `/content/reports/*`: Chart.js only
  - both: MathJax (`cdn.jsdelivr.net/npm/mathjax@3`), which `ReportWrapper` injects

  Until these load, inline `onclick` handlers such as math-curriculum's `navigate()` are undefined. `e2e/other.cy.js` waits up to 30 s for `window.navigate`, so that spec needs network access and fails offline. Owner decision: self-host these scripts or drop them.
- **`tokenizer-playground` CLS 0.244:** an internal block of the demo moves after mount. ML lane.
- **Article HTML size:** Markdown posts export 1.3–1.6 MB of HTML each, with KaTeX and Shiki inlined. Lighthouse still scores the largest one at 98, but it is a lot of bytes to transfer on mobile.
- **Baseline-era issues still standing:**
  - `benchmark/measure.mjs` whole-export budgets
  - the 20.8 MB JPG on `/content/reports`
  - the math-curriculum tab contrast, which is intermittent
- **Fixed after phase B (mechanical, no palette restyle):**
  - Home legend `aria-hidden-focus`: legend buttons are no longer inside `aria-hidden`. The visible title stays hidden from assistive tech because the fieldset legend already names the group.
  - Legacy report `<select>`s on `local-ai` and `semantic` now have a `<label for>` matching their id. The anime model list, created in script, uses `aria-labelledby` on the existing "Select Model" text.
  - Legacy post code blocks get `tabindex="0"` in `PostWrapper` before injection, matching the Markdown rehype path.
  - The RL notes chapter 8 link now targets `#chapter-8-planning-and-learning-with-tabular-methods`.
