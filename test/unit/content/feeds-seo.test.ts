// @vitest-environment node
import path from 'path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { clearContentCache, getAllContent, getPublishedContent, setContentRoot } from '@/lib/content/loader';
import { applyFeedContentBudget, buildAtomFeed, buildRssFeed, createFeed, feedDate, getFeedItems } from '@/lib/content/feeds';
import { buildSitemap } from '@/lib/content/sitemap';
import { getOgCardModel, getOgCardModelFor, getOgImageParams, ogSafeText, ogTitleSize, slugFromOgFile } from '@/lib/content/og';
import { buildEntryMetadata } from '@/lib/content/metadata';
import { getRecord } from '@/lib/content/loader';
import { CONTENT_FEATURES, SITE_URL, absoluteUrl, feedAlternateTypes, ogImagePath } from '@/lib/content/site';
import { LEGACY_OTHER, LEGACY_POSTS, LEGACY_REPORTS } from '@/lib/content/legacy';
import { EMPTY_SECTION_SLUG } from '@/lib/content/routes';
import robots from '@/app/robots';
import { metadata as contentLayoutMetadata } from '@/app/content/layout';
import { GET as rssGET } from '@/app/feed.xml/route';
import { GET as atomGET } from '@/app/atom.xml/route';

const SITE_FIXTURES = path.join(process.cwd(), 'test', 'fixtures', 'content', 'site');

beforeAll(() => {
  clearContentCache();
  setContentRoot(SITE_FIXTURES);
});
afterAll(() => {
  setContentRoot();
  clearContentCache();
});

const DRAFT_URLS = [
  absoluteUrl('/content/posts/fixture-draft-note'),
  absoluteUrl('/content/projects/fixture-project'),
];

describe('feeds', () => {
  it('lists published Markdown records and dated legacy posts, newest first, without drafts', async () => {
    const items = await getFeedItems();
    const links = items.map((i) => i.link);
    expect(links).toContain(absoluteUrl('/content/posts/fixture-linear-programs'));
    expect(links).toContain(absoluteUrl('/content/posts/fixture-series-part-two'));
    expect(links).toContain(absoluteUrl('/content/reports/fixture-report'));
    for (const legacy of LEGACY_POSTS) expect(links).toContain(absoluteUrl(`/content/posts/${legacy.slug}`));
    for (const url of DRAFT_URLS) expect(links).not.toContain(url);
    const dates = items.map((i) => i.date);
    expect([...dates].sort().reverse()).toEqual(dates);
    expect(links.every((l) => l.startsWith(`${SITE_URL}/`))).toBe(true);
  });

  it('renders Markdown content with absolute URLs and the bibliography', async () => {
    const items = await getFeedItems();
    const lp = items.find((i) => i.link.endsWith('/fixture-linear-programs'))!;
    expect(lp.content).toBeTruthy();
    expect(lp.content).not.toMatch(/(href|src)="\/(?!\/)/);
    expect(lp.content).toContain('class="bibliography"');
    expect(lp.image).toBe(absoluteUrl(ogImagePath('posts', 'fixture-linear-programs')));
  });

  it('builds valid RSS 2.0 without drafts', async () => {
    const xml = await buildRssFeed();
    expect(xml.startsWith('<?xml')).toBe(true);
    expect(xml).toContain('<rss version="2.0"');
    expect(xml).toContain('Fixture: Linear Programs and Their Vertices');
    expect(xml).toContain(`<link>${absoluteUrl('/content/posts/fixture-linear-programs')}</link>`);
    expect(xml).toContain(absoluteUrl('/feed.xml'));
    expect(xml).not.toContain('fixture-draft-note');
    expect(xml).not.toContain('A Draft Note');
    expect(xml).not.toContain('fixture-project');
  });

  it('builds a valid Atom feed without drafts', async () => {
    const xml = await buildAtomFeed();
    expect(xml).toContain('<feed xmlns="http://www.w3.org/2005/Atom"');
    expect(xml).toContain(`<id>${absoluteUrl('/content/posts/fixture-series-part-two')}</id>`);
    expect(xml).toContain(absoluteUrl('/atom.xml'));
    expect(xml).not.toContain('fixture-draft-note');
    expect(xml).not.toContain('fixture-project');
  });

  it('is deterministic: the feed date is the newest item date, not the build time', async () => {
    const items = await getFeedItems();
    const newest = items.map((i) => (i.updated && i.updated > i.date ? i.updated : i.date)).sort().pop()!;
    const xml = createFeed(items).atom1();
    expect(xml).toContain(`<updated>${feedDate(newest).toISOString()}</updated>`);
    expect(await buildAtomFeed()).toBe(await buildAtomFeed());
  });

  it('handles an empty site (no Markdown, no legacy posts)', async () => {
    const items = await getFeedItems([], []);
    expect(items).toEqual([]);
    const rss = createFeed(items).rss2();
    expect(rss).toContain('<channel>');
    expect(rss).not.toContain('<item>');
  });

  it('defends against drafts passed in directly and respects the limit', async () => {
    const items = await getFeedItems(getAllContent(), LEGACY_POSTS, 2);
    expect(items).toHaveLength(2);
    expect(items.some((i) => DRAFT_URLS.includes(i.link))).toBe(false);
  });

  it('limits full content to the byte budget, newest first, keeping summaries', async () => {
    const all = await getFeedItems();
    const withContent = all.filter((i) => i.content);
    expect(withContent.length).toBeGreaterThan(0);

    const none = await getFeedItems(undefined, undefined, undefined, 0);
    expect(none).toHaveLength(all.length);
    expect(none.every((i) => !i.content && i.description)).toBe(true);

    const items = [
      { link: 'a', title: 'A', description: 'a', content: 'x'.repeat(10), date: '2026-01-03', category: 'c', tags: [] },
      { link: 'b', title: 'B', description: 'b', content: 'x'.repeat(10), date: '2026-01-02', category: 'c', tags: [] },
      { link: 'c', title: 'C', description: 'c', content: 'x', date: '2026-01-01', category: 'c', tags: [] },
    ];
    expect(applyFeedContentBudget(items, 15).map((i) => Boolean(i.content))).toEqual([true, false, false]);
  });

  it('serves the route handlers with XML content types', async () => {
    const rss = await rssGET();
    expect(rss.headers.get('Content-Type')).toContain('application/rss+xml');
    expect(await rss.text()).toContain('<rss');
    const atom = await atomGET();
    expect(atom.headers.get('Content-Type')).toContain('application/atom+xml');
  });
});

describe('sitemap and robots', () => {
  const urls = () => buildSitemap({ registeredDemoIds: ['simplex-2d' as never] }).map((e) => e.url);

  it('lists published records, legacy pages, sections and registered demos only', () => {
    const list = urls();
    expect(list).toContain(`${SITE_URL}/`);
    expect(list).toContain(absoluteUrl('/content/posts'));
    expect(list).toContain(absoluteUrl('/content/tools'));
    expect(list).toContain(absoluteUrl('/content/posts/fixture-linear-programs'));
    expect(list).toContain(absoluteUrl('/content/reports/fixture-report'));
    for (const item of LEGACY_POSTS) expect(list).toContain(absoluteUrl(`/content/posts/${item.slug}`));
    for (const item of LEGACY_REPORTS) expect(list).toContain(absoluteUrl(`/content/reports/${item.slug}`));
    for (const item of LEGACY_OTHER) expect(list).toContain(absoluteUrl(`/content/other/${item.slug}`));
    expect(list).toContain(absoluteUrl('/lab'));
    expect(list).toContain(absoluteUrl('/lab/simplex-2d'));
    expect(list).not.toContain(absoluteUrl('/lab/branch-and-bound'));
    expect(new Set(list).size).toBe(list.length);
  });

  it('excludes drafts and placeholders', () => {
    const list = urls();
    for (const url of DRAFT_URLS) expect(list).not.toContain(url);
    expect(list.some((u) => u.includes(EMPTY_SECTION_SLUG))).toBe(false);
  });

  it('carries lastModified from updated/date', () => {
    const entry = buildSitemap().find((e) => e.url.endsWith('/fixture-linear-programs'));
    expect(entry?.lastModified).toBe('2026-11-28');
  });

  it('adds tag and series pages only when enabled, from published content', () => {
    const off = buildSitemap({ tagPages: false, seriesPages: false }).map((e) => e.url);
    expect(off.some((u) => u.includes('/tags') || u.includes('/series'))).toBe(false);
    const on = buildSitemap({ tagPages: true, seriesPages: true }).map((e) => e.url);
    expect(on).toContain(absoluteUrl('/tags'));
    expect(on).toContain(absoluteUrl('/tags/linear-programming'));
    expect(on).toContain(absoluteUrl('/tags/vrp'));
    expect(on).toContain(absoluteUrl('/series'));
    expect(on).toContain(absoluteUrl('/series/fixture-series'));
  });

  it('works with no Markdown content at all', () => {
    const list = buildSitemap({ entries: [], legacy: {}, registeredDemoIds: [], tagPages: true, seriesPages: true }).map((e) => e.url);
    expect(list).toContain(`${SITE_URL}/`);
    expect(list).not.toContain(absoluteUrl('/series/fixture-series'));
  });

  it('robots allows everything and points at the sitemap', () => {
    const r = robots();
    expect(r.rules).toEqual([{ userAgent: '*', allow: '/' }]);
    expect(r.sitemap).toBe(`${SITE_URL}/sitemap.xml`);
  });
});

describe('OpenGraph images', () => {
  it('has one route param per record, drafts included, with a .png file name', () => {
    const params = getOgImageParams();
    expect(params).toHaveLength(getAllContent().length);
    for (const entry of getAllContent()) {
      expect(params).toContainEqual({ section: entry.section, file: `${entry.slug}.png` });
      expect(ogImagePath(entry.section, entry.slug)).toBe(`/og/${entry.section}/${entry.slug}.png`);
    }
  });

  it('emits a placeholder param when there is no content', () => {
    expect(getOgImageParams([])).toEqual([{ section: 'posts', file: `${EMPTY_SECTION_SLUG}.png` }]);
  });

  it('parses file names and builds card models', () => {
    expect(slugFromOgFile('abc.png')).toBe('abc');
    expect(slugFromOgFile('abc.jpg')).toBeUndefined();
    expect(slugFromOgFile('.png')).toBeUndefined();
    const card = getOgCardModelFor('posts', 'fixture-linear-programs.png');
    expect(card).toMatchObject({ title: 'Fixture: Linear Programs and Their Vertices', category: 'Optimization', sectionLabel: 'Posts', isDraft: false, date: '2026-11-20' });
    expect(getOgCardModelFor('posts', 'fixture-draft-note.png').isDraft).toBe(true);
    expect(getOgCardModelFor('posts', 'missing.png')).toEqual(getOgCardModel(undefined));
  });

  it('keeps text drawable by the bundled Latin font', () => {
    expect(ogSafeText('Duality: $\\max c^T x$ vs. min')).toBe('Duality: max cT x vs. min');
    expect(ogSafeText('Graphs 🚀 and 図')).toBe('Graphs and');
    expect(ogSafeText('Café – “quoted”')).toBe('Café – “quoted”');
    expect(ogTitleSize('short')).toBeGreaterThan(ogTitleSize('x'.repeat(100)));
  });
});

describe('metadata wiring', () => {
  it('turns on OG images and feeds', () => {
    expect(CONTENT_FEATURES.ogImages).toBe(true);
    expect(CONTENT_FEATURES.feeds).toBe(true);
  });

  it('points og:image at the generated PNG and keeps feed alternates on records', () => {
    const meta = buildEntryMetadata(getRecord('posts', 'fixture-linear-programs')!);
    const images = meta.openGraph?.images as { url: string }[];
    expect(images[0].url).toBe(`${SITE_URL}/og/posts/fixture-linear-programs.png`);
    expect(meta.twitter).toMatchObject({ card: 'summary_large_image' });
    expect(meta.alternates?.types).toEqual(feedAlternateTypes());
  });

  it('advertises RSS and Atom from the content layout', () => {
    expect(contentLayoutMetadata.alternates?.types).toEqual({
      'application/rss+xml': `${SITE_URL}/feed.xml`,
      'application/atom+xml': `${SITE_URL}/atom.xml`,
    });
  });

  it('only published content reaches feeds-facing helpers', () => {
    expect(getPublishedContent().every((e) => !e.isDraft)).toBe(true);
  });
});
