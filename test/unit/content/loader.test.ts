// @vitest-environment node
import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  ContentValidationError,
  clearContentCache,
  getAllContent,
  getContentBySection,
  getPublishedContent,
  getRecord,
  getSectionContent,
  loadContentDirectory,
  setContentRoot,
} from '@/lib/content/loader';
import { getSectionStaticParams, EMPTY_SECTION_SLUG, isLegacySlug } from '@/lib/content/routes';
import { buildEntryMetadata, getContentMetadata } from '@/lib/content/metadata';
import { getAllSeries, getSeriesNavigation, seriesTitle } from '@/lib/content/series';
import { getRelatedContent } from '@/lib/content/related';
import { absoluteUrl, tagSlug } from '@/lib/content/site';

const SITE_FIXTURES = path.join(process.cwd(), 'test', 'fixtures', 'content', 'site');

beforeAll(() => {
  clearContentCache();
  setContentRoot(SITE_FIXTURES);
});
afterAll(() => {
  setContentRoot();
  clearContentCache();
});

describe('content loader', () => {
  it('loads every section, newest first, with normalized fields', () => {
    const all = getAllContent();
    expect(all.map((e) => `${e.section}/${e.slug}`)).toEqual([
      'posts/fixture-draft-note',
      'posts/fixture-series-part-two',
      'posts/fixture-linear-programs',
      'reports/fixture-report',
      'projects/fixture-project',
    ]);
    const lp = getRecord('posts', 'fixture-linear-programs')!;
    expect(lp).toMatchObject({ url: '/content/posts/fixture-linear-programs', date: '2026-11-20', updated: '2026-11-28', status: 'published', isDraft: false });
    expect(lp.body.startsWith('## Standard form')).toBe(true);
    expect(lp.readingTimeMinutes).toBeGreaterThanOrEqual(1);
    expect(getRecord('posts', 'fixture-series-part-two')!.status).toBe('published');
  });

  it('flags drafts and can exclude them', () => {
    expect(getRecord('posts', 'fixture-draft-note')!.isDraft).toBe(true);
    expect(getPublishedContent().some((e) => e.isDraft)).toBe(false);
    expect(getSectionContent('posts', { includeDrafts: false }).map((e) => e.slug)).toEqual(['fixture-series-part-two', 'fixture-linear-programs']);
    expect(getContentBySection().tools).toEqual([]);
  });

  it('memoizes per process', () => {
    expect(getAllContent()).toBe(getAllContent());
  });

  it('returns undefined for unknown records', () => {
    expect(getRecord('posts', 'nope')).toBeUndefined();
  });

  it('fails loudly on invalid files', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'content-'));
    fs.mkdirSync(path.join(dir, 'posts'));
    fs.writeFileSync(path.join(dir, 'posts', 'bad-post.md'), '---\ntitle: x\n---\n# h1\n');
    expect(() => loadContentDirectory(dir)).toThrow(ContentValidationError);
    expect(() => loadContentDirectory(dir)).toThrow(/bad-post\.md/);
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('loads an empty or missing root as no content', () => {
    expect(loadContentDirectory(path.join(os.tmpdir(), 'definitely-missing-root'))).toEqual([]);
  });
});

describe('route params', () => {
  it('unions legacy and Markdown slugs', () => {
    const params = getSectionStaticParams('posts').map((p) => p.slug);
    expect(params).toContain('Notes_on_RL_an_Introduction');
    expect(params).toContain('fixture-linear-programs');
    expect(params).toContain('fixture-draft-note');
    expect(isLegacySlug('reports', 'vrp')).toBe(true);
    expect(getSectionStaticParams('reports').map((p) => p.slug)).toContain('fixture-report');
  });

  it('emits a placeholder for empty sections', () => {
    expect(getSectionStaticParams('tools')).toEqual([{ slug: EMPTY_SECTION_SLUG }]);
    expect(getSectionStaticParams('projects')).toEqual([{ slug: 'fixture-project' }]);
  });
});

describe('metadata', () => {
  it('marks drafts noindex and sets canonical/OpenGraph', () => {
    const draft = buildEntryMetadata(getRecord('posts', 'fixture-draft-note')!);
    expect(draft.robots).toMatchObject({ index: false });
    const pub = getContentMetadata('posts', 'fixture-linear-programs');
    expect(pub.robots).toMatchObject({ index: true });
    expect(pub.alternates?.canonical).toBe('https://acfharbinger.github.io/github-pages/content/posts/fixture-linear-programs');
    expect(pub.openGraph).toMatchObject({ type: 'article', publishedTime: '2026-11-20', modifiedTime: '2026-11-28' });
    expect(getContentMetadata('posts', 'Notes_on_RL_an_Introduction')).toEqual({});
  });
});

describe('series, related and site helpers', () => {
  it('orders series parts and navigates', () => {
    const [series] = getAllSeries();
    expect(series.slug).toBe('fixture-series');
    expect(series.entries.map((e) => e.slug)).toEqual(['fixture-linear-programs', 'fixture-series-part-two']);
    const nav = getSeriesNavigation(getRecord('posts', 'fixture-series-part-two')!)!;
    expect(nav.index).toBe(1);
    expect(nav.prev?.slug).toBe('fixture-linear-programs');
    expect(nav.next).toBeUndefined();
    expect(seriesTitle('rl-foundations')).toBe('RL Foundations');
    expect(seriesTitle('2d-and-3d-vision')).toBe('2D and 3D Vision');
  });

  it('ranks related records by shared tags, published first', () => {
    const related = getRelatedContent(getRecord('posts', 'fixture-linear-programs')!);
    expect(related.map((e) => e.slug)).toContain('fixture-series-part-two');
    expect(getRelatedContent(getRecord('posts', 'fixture-linear-programs')!, { includeDrafts: false })[0].slug).toBe('fixture-series-part-two');
    expect(related.map((e) => e.slug)).not.toContain('fixture-linear-programs');
  });

  it('builds absolute URLs and tag slugs', () => {
    expect(absoluteUrl('/content/posts/x')).toBe('https://acfharbinger.github.io/github-pages/content/posts/x');
    expect(absoluteUrl('/')).toBe('https://acfharbinger.github.io/github-pages/');
    expect(absoluteUrl('https://x.org/a')).toBe('https://x.org/a');
    expect(tagSlug('Reinforcement Learning')).toBe('reinforcement-learning');
    expect(tagSlug('C++')).toBe('c-plus-plus');
  });
});
