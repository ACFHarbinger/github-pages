// @vitest-environment node
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const DEAD = [
  'https://lovasoa.github.io/highs-js',
  'https://threejs.org/manual/en/fundamentals.html',
  'https://arxiv.org/pdf/2604.02344',
  'https://nitroide.com/blog/wasm-simd-128-bit-vector-processing-browser.html',
  'https://github.com/nuxt-community/apollo-module/issues/288',
  'https://github.com/Next-js-App-Router',
  'https://github.com/rust-or/good\\_',
  'https://www.jendrikillner.com/article\\_',
  'https://threejs.org/examples/webgl\\_',
  'https://wjarr.com/sites/default/files/fulltext\\_',
  'https://docs.pytorch.org/tutorials/beginner/onnx/export\\_',
];

function markdownFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...markdownFiles(full));
    else if (entry.endsWith('.md')) out.push(full);
  }
  return out;
}

describe('docs link check inputs', () => {
  const docs = markdownFiles(path.join(process.cwd(), 'docs')).map((file) => readFileSync(file, 'utf8')).join('\n');
  const config = readFileSync(path.join(process.cwd(), 'lychee.toml'), 'utf8');

  it('no longer cites the URLs lychee reported as 404', () => {
    for (const url of DEAD) {
      expect(docs, url).not.toContain(url);
    }
  });

  it('does not escape underscores inside URLs, which truncated them for lychee', () => {
    expect(docs).not.toMatch(/https?:\/\/[^\s)>]*\\_/);
  });

  it('excludes localhost and hosts that block the checker', () => {
    for (const host of ['localhost', 'reddit', 'medium', 'stackoverflow', 'researchgate', 'awwwards', 'dokumen']) {
      expect(config).toContain(host);
    }
  });
});
