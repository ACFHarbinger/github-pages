// @vitest-environment node
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { crawlLinks } from '../../../scripts/quality/check-links.mjs';

/** A tiny export tree with the same quirks as out/: `lab.html` next to a `lab/` directory, and the basePath symlink. */
let outDir = '';

const page = (body: string) => `<!DOCTYPE html><html><head><title>t</title></head><body>${body}</body></html>`;

beforeAll(() => {
  outDir = mkdtempSync(join(tmpdir(), 'links-'));
  mkdirSync(join(outDir, 'lab'));
  mkdirSync(join(outDir, 'images'));
  writeFileSync(join(outDir, 'images', 'ok.png'), 'png');
  writeFileSync(join(outDir, 'lab.html'), page('<h1 id="demo">Lab</h1>'));
  writeFileSync(join(outDir, 'lab', 'bandit.html'), page('<a href="../images/ok.png">relative up</a><a href="/github-pages/lab">back</a>'));
  writeFileSync(
    join(outDir, 'index.html'),
    page(`
      <a href="/github-pages/lab">ok: extension-less</a>
      <a href="/github-pages/lab#demo">ok: fragment</a>
      <a href="#top">ok: implicit fragment</a>
      <a href="mailto:someone@example.org">skipped</a>
      <a href="https://example.org/paper">external</a>
      <img src="/github-pages/images/ok.png" srcset="/github-pages/images/ok.png 1x, /github-pages/images/missing@2x.png 2x" alt="">
      <a href="/github-pages/lab/">broken: trailing slash needs lab/index.html</a>
      <a href="/content/other">broken: no basePath</a>
      <a href="/github-pages/github-pages/lab">broken: only resolves through the local symlink</a>
      <a href="/github-pages/lab#nope">broken: fragment</a>
      <a href="#also-missing">broken: same-page fragment</a>
    `),
  );
  symlinkSync('.', join(outDir, 'github-pages'));
});

afterAll(() => {
  rmSync(outDir, { recursive: true, force: true });
});

describe('crawlLinks', () => {
  it('reports exactly the references GitHub Pages would break', () => {
    const result = crawlLinks({ outDir, basePath: '/github-pages', siteOrigin: 'https://acfharbinger.github.io' });
    const broken = result.problems.map((problem: { source: string; url: string; reason: string }) => `${problem.source} ${problem.reason} ${problem.url}`).sort();
    expect(broken).toEqual([
      'index.html missing-file /github-pages/github-pages/lab',
      'index.html missing-file /github-pages/images/missing@2x.png',
      'index.html missing-file /github-pages/lab/',
      'index.html missing-fragment #also-missing',
      'index.html missing-fragment /github-pages/lab#nope',
      'index.html outside-base /content/other',
    ]);
  });

  it('does not crawl through the basePath symlink and collects external URLs without fetching them', () => {
    const result = crawlLinks({ outDir });
    expect(result.documents).toBe(3);
    expect([...result.external.keys()]).toEqual(['https://example.org/paper']);
  });
});
