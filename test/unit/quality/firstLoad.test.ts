// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  entryForPath,
  entryToRoute,
  formatDelta,
  formatKb,
  layoutChain,
  measureEntry,
  routeMatches,
  sharedChunks,
} from '../../../scripts/quality/lib/first-load.mjs';

const app = {
  pages: {
    '/layout': ['static/chunks/webpack.js', 'static/css/app.css', 'static/chunks/layout.js'],
    '/page': ['static/chunks/webpack.js', 'static/chunks/home.js'],
    '/lab/page': ['static/chunks/webpack.js', 'static/chunks/lab.js'],
    '/lab/[id]/page': ['static/chunks/webpack.js', 'static/chunks/lab-id.js'],
    '/content/layout': ['static/chunks/content-layout.js'],
    '/content/(md)/posts/[slug]/page': ['static/chunks/webpack.js', 'static/chunks/post.js'],
    '/docs/[[...path]]/page': ['static/chunks/docs.js'],
    '/search-index.json/route': [],
  },
};

/** Deterministic fake sizes: 1000 bytes per chunk, 10 per stylesheet. */
const sizer = { gzip: (file: string) => (file.endsWith('.css') ? 10 : 1000), raw: () => 0 };

describe('route mapping', () => {
  it('turns manifest entries into routes', () => {
    expect(entryToRoute('/page')).toBe('/');
    expect(entryToRoute('/lab/[id]/page')).toBe('/lab/[id]');
    expect(entryToRoute('/content/(md)/posts/[slug]/page')).toBe('/content/posts/[slug]');
  });

  it('matches dynamic, catch-all and optional catch-all segments', () => {
    expect(routeMatches('/lab/[id]', '/lab/bandit-rl')).toBe(true);
    expect(routeMatches('/lab/[id]', '/lab')).toBe(false);
    expect(routeMatches('/lab/[id]', '/lab/a/b')).toBe(false);
    expect(routeMatches('/a/[...rest]', '/a/b/c')).toBe(true);
    expect(routeMatches('/a/[...rest]', '/a')).toBe(false);
    expect(routeMatches('/docs/[[...path]]', '/docs')).toBe(true);
    expect(routeMatches('/', '/')).toBe(true);
  });

  it('prefers a static route over a dynamic one and ignores route handlers', () => {
    expect(entryForPath('/lab', app)).toBe('/lab/page');
    expect(entryForPath('/lab/bandit-rl/', app)).toBe('/lab/[id]/page');
    expect(entryForPath('/content/posts/x', app)).toBe('/content/(md)/posts/[slug]/page');
    expect(entryForPath('/search-index.json', app)).toBeUndefined();
    expect(entryForPath('/nope', app)).toBeUndefined();
  });

  it('collects every ancestor layout that exists, outermost first', () => {
    expect(layoutChain('/lab/[id]/page', app)).toEqual(['/layout']);
    expect(layoutChain('/content/(md)/posts/[slug]/page', app)).toEqual(['/layout', '/content/layout']);
  });
});

describe('measureEntry', () => {
  it('reports the Next-printed size and the layout-inclusive first load', () => {
    const result = measureEntry('/content/(md)/posts/[slug]/page', { app }, sizer);
    // next: webpack + post; first load adds layout.js and content-layout.js (webpack deduplicated).
    expect(result.nextBytes).toBe(2000);
    expect(result.firstLoadBytes).toBe(4000);
    expect(result.cssBytes).toBe(10);
    expect(result.route).toBe('/content/posts/[slug]');
  });

  it('lists chunks shared by several routes, largest first', () => {
    const measurements = ['/page', '/lab/page'].map((entry) => measureEntry(entry, { app }, sizer));
    expect(sharedChunks(measurements, sizer).map((chunk: { file: string; routes: number }) => [chunk.file, chunk.routes])).toEqual([
      ['static/chunks/layout.js', 2],
      ['static/chunks/webpack.js', 2],
    ]);
  });
});

describe('formatting', () => {
  it('uses base-1000 kB like next build', () => {
    expect(formatKb(101_700)).toBe('101.7 kB');
  });

  it('formats signed deltas and handles a missing baseline', () => {
    expect(formatDelta(105_000, 100_000)).toBe('+5.0 kB (+5.0%)');
    expect(formatDelta(95_000, 100_000)).toBe('−5.0 kB (−5.0%)');
    expect(formatDelta(100_000, undefined)).toBe('—');
  });
});
