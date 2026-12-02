# Quality harness

Tools that check the static export (`out/`) and the Next build (`.next/`) for size, link, accessibility, smoke and Lighthouse regressions. Everything runs locally against a production build, with no hosted service, account or telemetry.

| Command | What it checks | Browser? | Fails the run when |
| --- | --- | --- | --- |
| `npm run quality` | Runs `quality:budgets`, then `quality:links`, then `quality:bundle` | no | Either of the first two fails |
| `npm run quality:budgets` | Per-route first-load JS budgets (`benchmark/budgets.mjs`) | no | A route is over budget |
| `npm run quality:links` | Internal links, assets and `#fragments` in `out/**/*.html` (`scripts/quality/check-links.mjs`) | no | A broken internal reference is not in the allowlist |
| `npm run quality:bundle` | Markdown bundle-size report (`scripts/quality/bundle-report.mjs`) | no | Never (report only) |
| `npm run quality:routes` | Regenerates `test/cypress/fixtures/routes.json` from `out/` | no | `out/` is missing |
| `npm run quality:smoke` | Cypress smoke suite (`test/cypress/smoke/`) | Electron | A spec fails |
| `npm run quality:a11y` | Cypress and axe-core accessibility suite (`test/cypress/a11y/`) | Electron | A serious or critical violation is not in the allowlist |
| `npm run quality:e2e` | The older Cypress e2e specs (`test/cypress/e2e/`) | Electron | A spec fails |
| `npm run quality:lighthouse` | Lighthouse category scores (`scripts/quality/lighthouse.mjs`) | Chromium | A score is below its threshold |
| `npm run quality:serve` | Serves `out/` the way GitHub Pages would (port 4309) | no | — |
| `npm run benchmark` | Asset-level transfer benchmark (`benchmark/measure.mjs`, unchanged) | no | — |

Every command expects a fresh `npm run build`. Generated reports go to `benchmark/results/`, which Git ignores.

## Typical loop

```bash
npm run build
npm run quality              # budgets + links + bundle report: browserless, ~10 s
npm run quality:smoke        # ~3 min
npm run quality:a11y         # ~2 min
npm run quality:lighthouse   # ~2 min for 5 routes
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

## Cypress (`quality:smoke`, `quality:a11y`, `quality:e2e`)

### How a run works

`scripts/quality/run-cypress.mjs`:

1. Regenerates the route list (`test/cypress/fixtures/routes.json`):
   - *routes* are pages rendered by Next.
   - *static* are raw `public/` HTML pages.
   - *labDemos* are the `/lab/<id>` pages.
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
- **`a11y/a11y.cy.js`:** axe-core through cypress-axe on every Next route in the default (dark) theme, plus five key routes in the light theme. It fails on **serious** and **critical** violations that are not in `test/cypress/fixtures/a11y-allowlist.json`.

### Allowlists

- **a11y allowlist:** an entry matches `{ route, rule, target?, theme? }`. `route` may end in `*`. `target` is omitted only where the axe selector is positional (`pre:nth-child(188)`), so that the allowlist doesn't churn. Entries that match nothing are logged after the run. Three of them (header wordmark contrast, math-curriculum tab contrast, posts-index contrast) are reported only intermittently, because axe marks the nodes *incomplete* while an entrance transition is still running.
- **`test/cypress/fixtures/known-runtime-errors.json`:** handled by `support/e2e.js`. It ignores an uncaught application error only when **both** the route and the message match an entry. It currently has one entry: the home-page hydration mismatch (React #418/#423), which is present on baseline. Any other uncaught error still fails the test.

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

## Current results (agent/claude-quality, feature code = baseline b286655)

| Check | Result |
| --- | --- |
| `quality:budgets` | PASS. Home 101.7 kB (Next) / 116.6 kB first load, against a limit of 122.4 kB. Other routes are 104–107 kB, against a limit of 200 kB. No Markdown post yet (N/A). |
| `quality:links` | PASS. 66 documents and 1766 internal references checked; 11 allowlisted pre-existing problems; 110 external URLs not checked. |
| `quality:smoke` | PASS. 110 tests across 5 specs (49 Next routes, 16 static documents, 26 lab demos). |
| `quality:a11y` | PASS. 55 tests, with 20 allowlisted pre-existing violations. |
| `quality:lighthouse` (mobile) | PASS. See the table below. |

| Route | Perf | A11y | Best practices | SEO | Threshold notes |
| --- | ---: | ---: | ---: | ---: | --- |
| `/` | 67–72 | 96 | 96 | 91 | Performance ≥ 60. Total blocking time was 2.9–7.4 s across runs, from the home page's many client islands. |
| `/content/posts` | 97–98 | 95 | 96 | 91 | Defaults: 85 / 90 / 90 / 90 |
| `/content/posts/Notes_on_RL_an_Introduction` | 70–71 | 100 | 96 | 100 | Performance ≥ 60. This is a large legacy KaTeX post. |
| `/lab` | 100 | 95 | 96 | 100 | Defaults |
| `/lab/optimizer-playground` | 100 | 95 | 96 | 60 | SEO is reported only. Unregistered demos are `noindex` by design (`app/lab/[id]/page.tsx`); set the threshold back to 90 once the demo is registered. |
| `/content/reports` (not in the default list) | 75 | 95 | 96 | 100 | LCP is 105 s because of the 20.8 MB JPG. |

### Known pre-existing issues (not regressions)

- **`benchmark/measure.mjs` budgets fail on baseline:**
  - Its "initial JS" check sums every chunk in `out/`, including lazy demo chunks: 1791.6 kB against 200 kB.
  - Total CSS is 125.2 kB against 80 kB.
  - The largest asset is a 20.8 MB JPG (`_next/static/media/Jinx-League-of-Legends-...jpg`), against a 1 MB limit. It is imported by `/content/reports`.

  The per-route budgets above are the real gate for initial JS.
- **Documented asset exception:** `public/wasm/highs/highs.wasm` (about 3.9 MB, the HiGHS solver for `/lab/lp-solver-wasm`) is listed in `assetExceptions` in `benchmark/measure.mjs`. It is fetched only after the visitor clicks "Load solver and solve", never on first load, so it does not count against the `largest` budget. Whether to keep shipping it is an open owner decision.
- **Fixed at integration:** the home-page hydration mismatch (React #418/#423, caused by `WebGPUExperiment` reading `navigator.gpu` during render) and the three missing `MediaMosaic` images (now labelled placeholders).
- **Legacy content issues:**
  - a TOC fragment typo in the RL notes post
  - legacy report `<select>`s without labels
  - legacy post `<pre>` blocks that cannot be reached by keyboard
- **Contrast failures:** the footer on `/lab` pages, and the header wordmark in the light theme.
