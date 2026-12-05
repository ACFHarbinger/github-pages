// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  aggregateExport,
  comparisonRows,
  isAssetException,
  largestAssets,
  payloadDelta,
  loadedReferencesFromHtml,
  referencedBytes,
  referencesFromHtml,
} from '../../../scripts/quality/lib/payload.mjs';

const exceptions = [
  { path: 'docs/thesis.pdf', reason: 'cited original', fallback: 'download link', owner: 'ACFHarbinger' },
];

describe('aggregateExport', () => {
  it('sums javascript and css without counting other files as either', () => {
    const totals = aggregateExport([
      { path: 'a.js', bytes: 100 },
      { path: 'b.css', bytes: 40 },
      { path: 'c.js', bytes: 5 },
      { path: 'photo.webp', bytes: 9 },
    ]);
    expect(totals).toEqual({ files: 4, exportBytes: 154, javascriptBytes: 105, cssBytes: 40 });
  });
});

describe('largestAssets', () => {
  const files = [
    { path: 'docs/thesis.pdf', bytes: 5000 },
    { path: 'hero.webp', bytes: 800 },
    { path: 'page.html', bytes: 1200 },
  ];

  it('reports the biggest file and the biggest file that is not an exception', () => {
    const result = largestAssets(files, exceptions);
    expect(result.largest).toMatchObject({ path: 'docs/thesis.pdf', bytes: 5000, exception: true });
    expect(result.largestCounted).toEqual({ path: 'page.html', bytes: 1200 });
  });

  it('matches exception paths after slash normalization', () => {
    expect(isAssetException('docs\\thesis.pdf', exceptions)).toBe(true);
    expect(isAssetException('hero.webp', exceptions)).toBe(false);
  });

  it('returns null when the export is empty', () => {
    expect(largestAssets([], exceptions)).toEqual({ largest: null, largestCounted: null });
  });
});

describe('payloadDelta', () => {
  it('records the signed change from the baseline', () => {
    const delta = payloadDelta(
      { javascriptBytes: 2_000_000, cssBytes: 100_000, largestAssetBytes: 5_000_000 },
      { javascriptBytes: 1_560_000, cssBytes: 120_000, largestAssetBytes: 20_800_000 },
    );
    expect(delta.javascriptBytes.delta).toBe(440_000);
    expect(delta.cssBytes.delta).toBe(-20_000);
    expect(delta.largestAssetBytes.delta).toBe(-15_800_000);
    expect(delta.largestAssetBytes.ratio).toBeCloseTo(5_000_000 / 20_800_000);
  });
});

describe('loadedReferencesFromHtml', () => {
  it('counts images and scripts and ignores download links', () => {
    const html = '<a href="/github-pages/docs/thesis.pdf">PDF</a><img src="/github-pages/a.webp" srcset="/github-pages/a.webp 640w, /github-pages/b.webp 960w"><script src="/github-pages/app.js"></script><link rel="stylesheet" href="/github-pages/app.css">';
    expect(loadedReferencesFromHtml(html)).toEqual(expect.arrayContaining([
      '/github-pages/a.webp',
      '/github-pages/b.webp',
      '/github-pages/app.js',
      '/github-pages/app.css',
    ]));
    expect(loadedReferencesFromHtml(html).some((url) => url.includes('thesis.pdf'))).toBe(false);
  });

  it('ignores a link that is not a stylesheet', () => {
    expect(loadedReferencesFromHtml('<link rel="preload" href="/github-pages/font.woff2">')).toEqual([]);
  });
});

describe('referencesFromHtml', () => {
  it('collects src, href, and srcset urls once each', () => {
    const html = '<link href="/github-pages/app.css" rel="stylesheet"><img src="/github-pages/a.webp" srcset="/github-pages/a.webp 640w, /github-pages/b.webp 960w"><script src="/github-pages/app.js"></script>';
    const urls = referencesFromHtml(html);
    expect(urls).toEqual(expect.arrayContaining([
      '/github-pages/app.css',
      '/github-pages/a.webp',
      '/github-pages/b.webp',
      '/github-pages/app.js',
    ]));
    expect(urls.filter((url) => url === '/github-pages/a.webp')).toHaveLength(1);
  });

  it('ignores empty attributes', () => {
    expect(referencesFromHtml('<img src="" srcset="">')).toEqual([]);
  });
});

describe('referencedBytes', () => {
  const files = new Map([
    ['app.js', 1000],
    ['app.css', 200],
    ['media/derivatives/hero/640.webp', 50],
    ['media/derivatives/hero/960.webp', 80],
  ]);

  it('sums each referenced file once and skips files that are not in the export', () => {
    const htmlUrls = [
      '/github-pages/app.js',
      '/github-pages/app.css',
      '/github-pages/media/derivatives/hero/640.webp',
      '/github-pages/media/derivatives/hero/960.webp',
      '/github-pages/missing.webp',
    ];
    const totals = referencedBytes(htmlUrls, files, '/github-pages/content/reports');
    expect(totals).toEqual({ javascriptBytes: 1000, cssBytes: 200, mediaBytes: 130, files: 4 });
  });

  it('does not count an external image as export media', () => {
    const totals = referencedBytes(['https://example.com/a.png'], files, '/github-pages/');
    expect(totals.mediaBytes).toBe(0);
  });
});

describe('comparisonRows', () => {
  it('formats the baseline, before, and after columns in decimal units', () => {
    const rows = comparisonRows(
      { javascriptBytes: 3_092_988, cssBytes: 212_874, largestAssetBytes: 20_799_629 },
      { javascriptBytes: 2_000_000, cssBytes: 100_000, largestAssetBytes: 5_859_855 },
      { javascriptBytes: 1_560_000, cssBytes: 120_000, largestAssetBytes: 20_800_000 },
    );
    expect(rows.map((row) => row.label)).toEqual(['JavaScript', 'CSS', 'Largest asset']);
    expect(rows[0]).toMatchObject({ baseline: '1.560 MB', before: '3.093 MB', after: '2.000 MB' });
    expect(rows[1].baseline).toBe('120.0 kB');
    expect(rows[2].before).toBe('20.800 MB');
    expect(rows[2].versusBefore).toBe(5_859_855 - 20_799_629);
  });
});
