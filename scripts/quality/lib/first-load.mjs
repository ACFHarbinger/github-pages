// Per-route first-load JavaScript, computed from the Next.js build manifests.
//
// Browserless and deterministic: every size is the gzip -9 length of a file in
// `.next/`, the same measurement `next build` prints. Two numbers are reported
// per app route:
//
// - `nextBytes`: what `next build` prints as "First Load JS" for the route.
//   Next 14 counts only the page entry from `.next/app-build-manifest.json`
//   (runtime + shared chunks + the page chunk). It leaves out layout chunks,
//   so it under-reports what a visitor downloads.
// - `firstLoadBytes`: the page entry plus every ancestor layout entry
//   (`/layout`, `/content/layout`, ...), deduplicated. The HTML of a statically
//   exported page references exactly this set (plus the `nomodule` polyfill that
//   modern browsers skip), so this is the number budgets are enforced on.
//
// Entries are keyed by manifest route (`/lab/[id]/page`), never by chunk hash,
// so results stay comparable across builds.

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

export const BASE_PATH = '/github-pages';

/** Read the manifests `next build` writes. Throws a readable error if the build is missing. */
export function loadManifests(nextDir) {
  const appPath = join(nextDir, 'app-build-manifest.json');
  const buildPath = join(nextDir, 'build-manifest.json');
  if (!existsSync(appPath) || !existsSync(buildPath)) {
    throw new Error(`${appPath} is missing: run \`npm run build\` first (quality scripts never build on their own).`);
  }
  const app = JSON.parse(readFileSync(appPath, 'utf8'));
  const build = JSON.parse(readFileSync(buildPath, 'utf8'));
  return { nextDir, app, build };
}

/** `/content/posts/[slug]/page` -> `/content/posts/[slug]`; `/page` -> `/`. Drops route groups and parallel slots. */
export function entryToRoute(entry) {
  const segments = entry.split('/').filter(Boolean);
  segments.pop(); // page | route | layout
  const visible = segments.filter((segment) => !/^\(.+\)$/.test(segment) && !segment.startsWith('@'));
  return `/${visible.join('/')}`;
}

/** Page entries in the app manifest (route handlers such as `/search-index.json/route` ship no JS). */
export function pageEntries(appManifest) {
  return Object.keys(appManifest.pages)
    .filter((key) => key.endsWith('/page'))
    .sort();
}

/** Layout entries that wrap a page entry, outermost first, limited to those present in the manifest. */
export function layoutChain(entry, appManifest) {
  const segments = entry.split('/').filter(Boolean);
  segments.pop();
  const chain = [];
  for (let depth = 0; depth <= segments.length; depth += 1) {
    const key = `/${[...segments.slice(0, depth), 'layout'].join('/')}`;
    if (appManifest.pages[key]) chain.push(key);
  }
  return chain;
}

/**
 * Does a concrete path (`/lab/bandit-rl`) match a route pattern (`/lab/[id]`)?
 * Supports `[x]`, catch-all `[...x]` and optional catch-all `[[...x]]`.
 */
export function routeMatches(pattern, path) {
  const want = pattern.split('/').filter(Boolean);
  const have = path.split('/').filter(Boolean);
  for (let index = 0; index < want.length; index += 1) {
    const segment = want[index];
    if (/^\[\[\.\.\..+\]\]$/.test(segment)) return true;
    if (/^\[\.\.\..+\]$/.test(segment)) return have.length > index;
    if (index >= have.length) return false;
    if (/^\[.+\]$/.test(segment)) continue;
    if (segment !== have[index]) return false;
  }
  return want.length === have.length;
}

/** Most specific page entry whose route matches a concrete path, or `undefined`. */
export function entryForPath(path, appManifest) {
  const normalized = path === '/' ? '/' : path.replace(/\/+$/, '');
  const candidates = pageEntries(appManifest).filter((entry) => routeMatches(entryToRoute(entry), normalized));
  const dynamicCount = (entry) => (entry.match(/\[/g) ?? []).length;
  return candidates.sort((a, b) => dynamicCount(a) - dynamicCount(b))[0];
}

const unique = (items) => [...new Set(items)];
const isJs = (file) => file.endsWith('.js');
const isCss = (file) => file.endsWith('.css');

/** Memoized gzip -9 size of a file under `.next/` (what `next build` reports). */
export function createSizer(nextDir) {
  const gzip = new Map();
  const raw = new Map();
  const read = (file) => readFileSync(join(nextDir, file));
  return {
    gzip(file) {
      if (!gzip.has(file)) {
        try {
          gzip.set(file, gzipSync(read(file), { level: 9 }).length);
        } catch {
          gzip.set(file, 0);
        }
      }
      return gzip.get(file);
    },
    raw(file) {
      if (!raw.has(file)) {
        try {
          raw.set(file, read(file).length);
        } catch {
          raw.set(file, 0);
        }
      }
      return raw.get(file);
    },
  };
}

/** First-load numbers for one page entry. */
export function measureEntry(entry, manifests, sizer) {
  const { app } = manifests;
  const pageFiles = app.pages[entry] ?? [];
  const layouts = layoutChain(entry, app);
  const layoutFiles = layouts.flatMap((key) => app.pages[key] ?? []);
  const nextFiles = unique(pageFiles.filter(isJs));
  const firstLoadFiles = unique([...pageFiles, ...layoutFiles].filter(isJs));
  const cssFiles = unique([...pageFiles, ...layoutFiles].filter(isCss));
  const sum = (files) => files.reduce((total, file) => total + sizer.gzip(file), 0);
  return {
    entry,
    route: entryToRoute(entry),
    layouts,
    nextBytes: sum(nextFiles),
    firstLoadBytes: sum(firstLoadFiles),
    cssBytes: sum(cssFiles),
    firstLoadFiles,
  };
}

/** Measure every page entry in the build. */
export function measureAll(manifests, sizer = createSizer(manifests.nextDir)) {
  return pageEntries(manifests.app).map((entry) => measureEntry(entry, manifests, sizer));
}

/**
 * Chunks shared by several routes, largest first. `routes` is how many page
 * entries load the chunk on first load (layouts included).
 */
export function sharedChunks(measurements, sizer) {
  const counts = new Map();
  for (const item of measurements) {
    for (const file of item.firstLoadFiles) counts.set(file, (counts.get(file) ?? 0) + 1);
  }
  return [...counts.entries()]
    .filter(([, routes]) => routes > 1)
    .map(([file, routes]) => ({ file, routes, gzipBytes: sizer.gzip(file), rawBytes: sizer.raw(file) }))
    .sort((a, b) => b.gzipBytes - a.gzipBytes || a.file.localeCompare(b.file));
}

/** `102345` -> `102.3 kB` (base 1000, like `next build`). */
export function formatKb(bytes) {
  return `${(bytes / 1000).toFixed(1)} kB`;
}

/** `+1.2 kB (+1.2%)`, or an em dash without a baseline. */
export function formatDelta(current, baseline) {
  if (typeof baseline !== 'number' || baseline <= 0) return '—';
  const diff = current - baseline;
  const sign = diff > 0 ? '+' : diff < 0 ? '−' : '±';
  const percent = ((Math.abs(diff) / baseline) * 100).toFixed(1);
  return `${sign}${(Math.abs(diff) / 1000).toFixed(1)} kB (${sign}${percent}%)`;
}
