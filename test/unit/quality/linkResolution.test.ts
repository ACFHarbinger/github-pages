// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  candidateFiles,
  classifyHref,
  documentUrlPath,
  isImplicitFragment,
  parseSrcset,
} from '../../../scripts/quality/lib/links.mjs';

const BASE = '/github-pages';

describe('documentUrlPath', () => {
  it('maps exported files to the URL GitHub Pages serves them at', () => {
    expect(documentUrlPath('index.html', BASE)).toBe('/github-pages/');
    expect(documentUrlPath('content/posts.html', BASE)).toBe('/github-pages/content/posts');
    expect(documentUrlPath('lab/bandit-rl.html', BASE)).toBe('/github-pages/lab/bandit-rl');
    expect(documentUrlPath('astro-island/index.html', BASE)).toBe('/github-pages/astro-island/');
    expect(documentUrlPath('reports/html/VRP.html', BASE)).toBe('/github-pages/reports/html/VRP');
  });
});

describe('classifyHref', () => {
  const doc = '/github-pages/content/posts';

  it('keeps basePath-prefixed root-relative links internal', () => {
    expect(classifyHref('/github-pages/lab', doc)).toEqual({ kind: 'internal', pathname: '/github-pages/lab', fragment: '' });
    expect(classifyHref('/github-pages', doc)).toMatchObject({ kind: 'internal', pathname: '/github-pages' });
  });

  it('flags root-relative links that lack the basePath', () => {
    expect(classifyHref('/content/other', doc)).toEqual({ kind: 'outside-base', pathname: '/content/other', fragment: '' });
    expect(classifyHref('/', doc)).toMatchObject({ kind: 'outside-base', pathname: '/' });
  });

  it('does not treat the local out/github-pages symlink as part of the site', () => {
    // `/github-pages/github-pages/lab` resolves locally through the symlink but 404s on GitHub Pages.
    expect(candidateFiles('/github-pages/github-pages/lab', BASE)).toEqual([
      'github-pages/lab',
      'github-pages/lab.html',
      'github-pages/lab/index.html',
    ]);
  });

  it('resolves relative links against an extension-less document URL', () => {
    // `/github-pages/content/posts` is a file-like URL, so `x` resolves next to it.
    expect(classifyHref('reports', doc)).toMatchObject({ kind: 'internal', pathname: '/github-pages/content/reports' });
    expect(classifyHref('./posts/a', doc)).toMatchObject({ pathname: '/github-pages/content/posts/a' });
    expect(classifyHref('../images/x.png', '/github-pages/posts/Notes')).toMatchObject({ pathname: '/github-pages/images/x.png' });
  });

  it('resolves relative links against a directory index URL', () => {
    expect(classifyHref('starfield/', '/github-pages/astro-island/')).toMatchObject({ pathname: '/github-pages/astro-island/starfield/' });
  });

  it('marks relative links that climb above the basePath as outside it', () => {
    expect(classifyHref('../../../etc/passwd', '/github-pages/a/b')).toMatchObject({ kind: 'outside-base' });
  });

  it('splits fragments and decodes them', () => {
    expect(classifyHref('#section-2', doc)).toEqual({ kind: 'internal', pathname: doc, fragment: 'section-2' });
    expect(classifyHref('/github-pages/lab#caf%C3%A9', doc)).toMatchObject({ pathname: '/github-pages/lab', fragment: 'café' });
    expect(classifyHref('/github-pages/lab?x=1#y', doc)).toMatchObject({ pathname: '/github-pages/lab', fragment: 'y' });
  });

  it('honours a <base href>', () => {
    expect(classifyHref('x.html', '/github-pages/a/b', { baseHref: '/github-pages/docs/' })).toMatchObject({ pathname: '/github-pages/docs/x.html' });
  });

  it('treats other origins as external and the site origin under basePath as internal', () => {
    expect(classifyHref('https://arxiv.org/abs/1706.03762', doc)).toEqual({ kind: 'external', url: 'https://arxiv.org/abs/1706.03762' });
    expect(classifyHref('//cdn.example.org/a.js', doc)).toMatchObject({ kind: 'external' });
    expect(classifyHref('https://acfharbinger.github.io/github-pages/lab', doc)).toMatchObject({ kind: 'internal', pathname: '/github-pages/lab' });
    expect(classifyHref('https://acfharbinger.github.io/', doc)).toMatchObject({ kind: 'external' });
  });

  it('skips non-navigational schemes and empty values', () => {
    for (const value of ['', '   ', 'mailto:a@b.c', 'tel:+1', 'javascript:void(0)', 'data:image/png;base64,AA==', 'blob:x']) {
      expect(classifyHref(value, doc).kind).toBe('skip');
    }
  });
});

describe('candidateFiles', () => {
  it('tries the exact file, then .html, then a directory index', () => {
    expect(candidateFiles('/github-pages/lab', BASE)).toEqual(['lab', 'lab.html', 'lab/index.html']);
    expect(candidateFiles('/github-pages/_next/static/css/a.css', BASE)[0]).toBe('_next/static/css/a.css');
  });

  it('requires a directory index for trailing-slash URLs', () => {
    expect(candidateFiles('/github-pages/', BASE)).toEqual(['index.html']);
    expect(candidateFiles('/github-pages', BASE)).toEqual(['index.html']);
    expect(candidateFiles('/github-pages/lab/', BASE)).toEqual(['lab/index.html']);
  });

  it('decodes percent-encoded paths', () => {
    expect(candidateFiles('/github-pages/_next/static/chunks/app/lab/%5Bid%5D/page.js', BASE)[0]).toBe('_next/static/chunks/app/lab/[id]/page.js');
  });

  it('returns nothing for paths outside the basePath', () => {
    expect(candidateFiles('/content/posts', BASE)).toEqual([]);
    expect(candidateFiles('/github-pagesX/lab', BASE)).toEqual([]);
  });
});

describe('fragments and srcset', () => {
  it('accepts fragments browsers handle without an id', () => {
    expect(isImplicitFragment('')).toBe(true);
    expect(isImplicitFragment('TOP')).toBe(true);
    expect(isImplicitFragment(':~:text=hello')).toBe(true);
    expect(isImplicitFragment('refs')).toBe(false);
  });

  it('extracts each URL from a srcset', () => {
    expect(parseSrcset('/a.png 1x, /b.png 2x')).toEqual(['/a.png', '/b.png']);
    expect(parseSrcset('/a-480.jpg 480w,/a,b.jpg 800w')).toEqual(['/a-480.jpg', '/a,b.jpg']);
    expect(parseSrcset('/only.png')).toEqual(['/only.png']);
    expect(parseSrcset('/a.png 1x,')).toEqual(['/a.png']);
    expect(parseSrcset('')).toEqual([]);
  });
});
