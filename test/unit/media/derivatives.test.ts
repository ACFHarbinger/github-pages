// @vitest-environment node
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  assertSafeDerivative,
  derivativeFile,
  derivativePublicPath,
  derivativeSavings,
  selectFallback,
  widthsFor,
} from '../../../scripts/media/lib/derivatives.mjs';
import { woff2OnlyCss } from '../../../scripts/media/lib/katex-css.mjs';

const root = path.resolve(__dirname, '../../..');

describe('assertSafeDerivative', () => {
  const derivatives = path.join(root, 'public', 'media', 'derivatives');

  it('rejects writing the derivative onto the original path', () => {
    const source = path.join(root, 'assets', 'images', 'photo.jpg');
    expect(() => assertSafeDerivative(source, source, derivatives)).toThrow(/licensed original/);
  });

  it('rejects a destination outside the derivatives directory', () => {
    const source = path.join(root, 'assets', 'images', 'photo.jpg');
    const dest = path.join(root, 'assets', 'images', 'photo.webp');
    expect(() => assertSafeDerivative(source, dest, derivatives)).toThrow(/must be created under/);
  });

  it('rejects using a derivative as the source', () => {
    const source = path.join(derivatives, 'reports-hero', '640.webp');
    const dest = path.join(derivatives, 'reports-hero', '960.webp');
    expect(() => assertSafeDerivative(source, dest, derivatives)).toThrow(/derivatives, not originals/);
  });

  it('accepts a derivative written under public/media/derivatives', () => {
    const source = path.join(root, 'assets', 'images', 'photo.jpg');
    const dest = path.join(derivatives, 'reports-hero', '640.webp');
    expect(() => assertSafeDerivative(source, dest, derivatives)).not.toThrow();
  });
});

describe('widthsFor', () => {
  it('drops widths that would upscale and keeps smaller ones', () => {
    expect(widthsFor(1000, [640, 960, 1440])).toEqual([640, 960]);
  });

  it('emits the original width when every request is larger', () => {
    expect(widthsFor(400, [640, 960])).toEqual([400]);
  });

  it('rejects an empty width list', () => {
    expect(() => widthsFor(400, [])).toThrow(/positive width/);
  });
});

describe('derivative paths', () => {
  it('keeps ids and public paths inside the derivatives tree', () => {
    expect(derivativePublicPath('reports-hero', 640)).toBe('/media/derivatives/reports-hero/640.webp');
    expect(derivativeFile('reports-hero', 640)).toBe(path.join('public', 'media', 'derivatives', 'reports-hero', '640.webp'));
  });

  it('rejects ids that could escape the directory', () => {
    expect(() => derivativePublicPath('../assets', 640)).toThrow(/Image id/);
  });
});

describe('selectFallback', () => {
  it('picks the variant closest to 960px', () => {
    const variants = [
      { width: 640, height: 360, src: '/a', bytes: 1 },
      { width: 960, height: 540, src: '/b', bytes: 2 },
      { width: 1440, height: 810, src: '/c', bytes: 3 },
    ];
    expect(selectFallback(variants).src).toBe('/b');
  });

  it('fails when an image has no derivatives', () => {
    expect(() => selectFallback([])).toThrow(/at least one derivative/);
  });
});

describe('sources manifest', () => {
  const sources = JSON.parse(readFileSync(path.join(root, 'scripts', 'media', 'sources.json'), 'utf8'));

  it('does not statically import licensed originals into routes', () => {
    const files = [
      'app/content/about/page.tsx',
      'app/content/media/page.tsx',
      'app/content/other/page.tsx',
      'app/content/posts/page.tsx',
      'app/content/projects/page.tsx',
      'app/content/reports/page.tsx',
      'app/content/tools/page.tsx',
      'src/frameworks/react/components/layout/Sidebar.tsx',
    ];
    for (const file of files) {
      const text = readFileSync(path.join(root, file), 'utf8');
      expect(text.includes('@/assets/images/'), file).toBe(false);
    }
  });

  it('lists every hero original outside the derivatives directory', () => {
    expect(sources.images.length).toBeGreaterThan(0);
    for (const image of sources.images) {
      expect(image.src.startsWith('assets/images/')).toBe(true);
      expect(image.src.includes('public/media/derivatives')).toBe(false);
      expect(['owned', 'third-party']).toContain(image.license);
    }
  });

  it('sums derivative bytes against untouched originals', () => {
    const totals = derivativeSavings([
      { sourceBytes: 1000, variants: [{ bytes: 100 }, { bytes: 200 }] },
      { sourceBytes: 50, variants: [{ bytes: 40 }] },
    ]);
    expect(totals).toEqual({ images: 2, originalBytes: 1050, derivativeBytes: 340 });
  });
});

describe('woff2OnlyCss', () => {
  it('drops woff and ttf faces and rewrites the woff2 url', () => {
    const css = '@font-face{font-family:KaTeX_Main;src:url(fonts/KaTeX_Main-Regular.woff2) format("woff2"),url(fonts/KaTeX_Main-Regular.woff) format("woff"),url(fonts/KaTeX_Main-Regular.ttf) format("truetype")}.katex{font-size:1em}';
    const next = woff2OnlyCss(css, '../../node_modules/katex/dist/fonts/');
    expect(next).toContain('url(../../node_modules/katex/dist/fonts/KaTeX_Main-Regular.woff2)');
    expect(next).not.toContain('.woff)');
    expect(next).not.toContain('.ttf)');
    expect(next).toContain('.katex{font-size:1em}');
  });

  it('rejects a stylesheet with no font faces', () => {
    expect(() => woff2OnlyCss('.katex{}', 'fonts/')).toThrow(/no @font-face/);
  });
});
