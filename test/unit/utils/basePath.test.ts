import { afterEach, describe, expect, it } from 'vitest';
import { withBasePath } from '@/src/utils/basePath';

describe('withBasePath', () => {
  const original = process.env.NEXT_PUBLIC_BASE_PATH;
  afterEach(() => {
    process.env.NEXT_PUBLIC_BASE_PATH = original;
  });

  it('prefixes site-relative paths once', () => {
    process.env.NEXT_PUBLIC_BASE_PATH = '/github-pages';
    expect(withBasePath('/search-index.json')).toBe('/github-pages/search-index.json');
    expect(withBasePath('lab')).toBe('/github-pages/lab');
    expect(withBasePath('/github-pages/lab')).toBe('/github-pages/lab');
  });

  it('leaves absolute URLs and anchors alone', () => {
    process.env.NEXT_PUBLIC_BASE_PATH = '/github-pages';
    expect(withBasePath('https://arxiv.org/abs/1706.03762')).toBe('https://arxiv.org/abs/1706.03762');
    expect(withBasePath('#refs')).toBe('#refs');
  });

  it('works without a basePath', () => {
    process.env.NEXT_PUBLIC_BASE_PATH = '';
    expect(withBasePath('/lab')).toBe('/lab');
  });
});
