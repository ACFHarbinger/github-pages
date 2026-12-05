# Static export payload

The 2026-08-08 root benchmark ([issue #36](https://github.com/ACFHarbinger/github-pages/issues/36)) recorded:

| Metric | 2026-08-08 baseline | Before this change | After this change |
| --- | ---: | ---: | ---: |
| JavaScript | 1.560 MB (1,560,000 B) | 3.093 MB (3,092,988 B) | 3.090 MB (3,090,186 B) |
| CSS | 120.0 kB (120,000 B) | 212.9 kB (212,874 B) | 185.4 kB (185,407 B) |
| Largest asset | 20.800 MB (20,800,000 B) | 20.800 MB (20,799,629 B) | 5.860 MB (5,859,855 B) |

Decimal units match the issue wording: 1.56 MB is 1,560,000 bytes, 120 kB is 120,000 bytes, and 20.8 MB is 20,800,000 bytes. The "before" column is the production export of this repo immediately before the cut (`benchmark/payload-before.json`). The "after" column is the export built for this change. `npm run quality:payload` reprints the live numbers from `out/`.

JavaScript is 2.8 KB under the immediate before measurement and still above the August baseline. The aggregate counts every lazy lab chunk, which grew after that baseline. CSS is 27.5 KB under the before measurement. The largest file is no longer the 20.8 MB hero; it is the dissertation PDF, which stays under the exception process below. The eight licensed originals (27.58 MB) remain in `assets/images` and are not in the export. Their 17 derivatives are 0.49 MB.

JavaScript and CSS are every `.js` and `.css` file in the export, including lazy chunks and the legacy report stylesheets. The largest asset is the single biggest file.

## Route-level report

```bash
npm run build
npm run quality:payload
```

The report walks each HTML file in `out/` and sums the JavaScript, CSS, and media that file references (`src`, `href`, `srcset`), once per route. Shared chunks are counted on every route that loads them. Aggregate totals are a separate whole-export sum, so shared files are not double-counted there. Per-route first-load JS budgets stay in `npm run quality:bundle` and `npm run quality:budgets`.

## Derivatives and lazy loading

Section heroes and the sidebar avatar used to be static imports of files in `assets/images`. Those imports copied the original into the export. The build now reads the originals and writes WebP derivatives at the widths in `scripts/media/sources.json`.

- Originals are never deleted, moved, or rewritten.
- Derivatives live in `public/media/derivatives/<id>/<width>.webp`.
- `ResponsiveImage` emits a plain `<img>` with `srcset`, `sizes`, width, and height. The markup is in the static HTML, so the picture still shows with JavaScript disabled.
- Loading is `lazy` unless the image is marked `priority` (the sidebar avatar, which is in the chrome on every page).
- Below-the-fold islands keep the existing `LazyIsland` plus `next/dynamic` split. The WebGPU experiment stays on that path and is not part of the home page's first load.

`npm run build` runs `scripts/media/derivatives.mjs` before `next build`. Re-running it does not re-encode an image whose bytes and widths have not changed.

KaTeX's stylesheet is rewritten to woff2 only. The woff and ttf faces are not copied into the export. Article pages still render math.

Legacy HTML under `public/reports` and `public/other` keeps its own CSS and JavaScript. Those files are the static fallback for the old reports. Tailwind no longer scans the report HTML into the app stylesheet, because those pages load Tailwind from their own CDN script.

## Exception process

An exported file may exceed the 1 MB largest-asset budget only when `benchmark/asset-exceptions.json` has an entry for its path relative to `out/`. Each entry needs:

1. `path` — the export-relative path.
2. `reason` — why a derivative or a smaller file is not enough.
3. `fallback` — what the visitor gets without downloading it (a static page, a link, or an opt-in control).
4. `owner` — who reconsiders the exception.

`npm run benchmark` still lists the file and marks it as an exception. It does not count the file as a largest-asset regression. Adding an exception is not a substitute for a derivative when the file is a display image. Do not recompress a licensed original to get under the budget; add a derivative and keep the original, or record why the original itself has to be the thing that is downloaded.
