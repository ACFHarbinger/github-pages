// @vitest-environment node
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { collectRoutes } from '../../../scripts/quality/routes.mjs';

const NEXT_RUNTIME = '<script src="/github-pages/_next/static/chunks/webpack-abc123.js"></script>';
const page = (body: string, next = true) => `<!DOCTYPE html><html><head>${next ? NEXT_RUNTIME : ''}</head><body>${body}</body></html>`;

let outDir = '';

beforeAll(() => {
  outDir = mkdtempSync(join(tmpdir(), 'routes-'));
  mkdirSync(join(outDir, 'lab'));
  mkdirSync(join(outDir, 'reports'));
  writeFileSync(join(outDir, 'index.html'), page('<h1>Home</h1>'));
  writeFileSync(join(outDir, '404.html'), page('<h1>Not found</h1>'));
  writeFileSync(join(outDir, 'lab.html'), page('<h1>Lab</h1>'));
  writeFileSync(join(outDir, 'lab', 'bandit-rl.html'), page('<figure class="demo-embed" data-demo-id="bandit-rl"></figure>'));
  // A non-demo page under /lab (the notebook index) must not count as a demo.
  writeFileSync(join(outDir, 'lab', 'notebooks.html'), page('<h1>Notebooks</h1>'));
  // A page that merely mentions another demo id is not that demo's page.
  writeFileSync(join(outDir, 'lab', 'other.html'), page('<figure class="demo-embed" data-demo-id="bandit-rl"></figure>'));
  writeFileSync(join(outDir, 'reports', 'legacy.html'), page('<h1>Legacy</h1>', false));
});

afterAll(() => {
  rmSync(outDir, { recursive: true, force: true });
});

describe('collectRoutes', () => {
  it('splits Next routes from static documents and skips 404.html', () => {
    const result = collectRoutes(outDir);
    expect(result.routes.map((route) => route.path)).toEqual(['/', '/lab', '/lab/bandit-rl', '/lab/notebooks', '/lab/other']);
    expect(result.static.map((route) => route.path)).toEqual(['/reports/legacy']);
  });

  it('lists only /lab/<id> pages that prerender the demo figure for that id', () => {
    expect(collectRoutes(outDir).labDemos).toEqual(['bandit-rl']);
  });
});
