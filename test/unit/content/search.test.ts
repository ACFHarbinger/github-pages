// @vitest-environment node
import path from 'path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { clearContentCache, getAllContent, setContentRoot } from '@/lib/content/loader';
import { LEGACY_OTHER, LEGACY_POSTS, LEGACY_REPORTS } from '@/lib/content/legacy';
import { SEARCH_BODY_MAX_CHARS, buildSearchIndex, registeredDemoIds } from '@/lib/content/search';
import { CONTENT_SECTIONS } from '@/src/interfaces/content';
import { SEARCH_INDEX_VERSION } from '@/src/interfaces/search';
import type { SearchDoc, SearchDocType } from '@/src/interfaces/search';
import { DEMO_IDS } from '@/src/demos/catalog';
import { DEMO_LOADERS } from '@/src/demos/registry';
import { GET } from '@/app/search-index.json/route';
import { syntheticEntry } from './helpers/syntheticEntry';

const DOC_TYPES: SearchDocType[] = ['post', 'report', 'project', 'tool', 'media', 'about', 'other', 'demo', 'page', 'tag', 'series'];

beforeAll(() => {
  clearContentCache();
  setContentRoot(path.join(process.cwd(), 'test', 'fixtures', 'content', 'site'));
});
afterAll(() => {
  setContentRoot();
  clearContentCache();
});

function byId(docs: SearchDoc[]): Map<string, SearchDoc> {
  return new Map(docs.map((d) => [d.id, d]));
}

describe('search index', () => {
  it('keeps the SearchIndexFile shape with unique ids and valid docs', () => {
    const index = buildSearchIndex();
    expect(index.version).toBe(SEARCH_INDEX_VERSION);
    const ids = index.docs.map((d) => d.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const doc of index.docs) {
      expect(DOC_TYPES).toContain(doc.type);
      expect(doc.id.startsWith(`${doc.type}:`)).toBe(true);
      expect(doc.title.length).toBeGreaterThan(0);
      expect(doc.url.startsWith('/')).toBe(true);
      expect(doc.url.startsWith('/github-pages')).toBe(false);
      expect(doc.url).not.toContain('__empty__');
      expect(Array.isArray(doc.tags)).toBe(true);
    }
  });

  it('keeps the baseline section pages and legacy docs', () => {
    const docs = byId(buildSearchIndex().docs);
    for (const id of ['page:home', 'page:posts', 'page:lab', 'page:tags', 'page:series']) expect(docs.has(id)).toBe(true);
    for (const item of LEGACY_POSTS) expect(docs.get(`post:${item.slug}`)?.date).toBe(item.date);
    for (const item of LEGACY_REPORTS) expect(docs.get(`report:${item.slug}`)?.status).toBe('published');
    for (const item of LEGACY_OTHER) expect(docs.has(`other:${item.slug}`)).toBe(true);
  });

  it('adds every Markdown record, drafts flagged, with a clean plain-text body', () => {
    const docs = byId(buildSearchIndex().docs);
    for (const entry of getAllContent()) {
      const type = { posts: 'post', reports: 'report', projects: 'project', tools: 'tool', media: 'media', about: 'about', other: 'other' }[entry.section];
      const doc = docs.get(`${type}:${entry.slug}`);
      expect(doc, entry.url).toBeDefined();
      expect(doc!.type).toBe(type);
      expect(doc!.url).toBe(entry.url);
      expect(doc!.status).toBe(entry.isDraft ? 'draft' : 'published');
      expect(doc!.date).toBe(entry.date);
      expect(doc!.body!.length).toBeLessThanOrEqual(SEARCH_BODY_MAX_CHARS + 1);
      expect(doc!.body).not.toMatch(/```|\$\$|::demo|\[@/);
    }
    expect(docs.get('post:fixture-draft-note')!.status).toBe('draft');
    expect(docs.get('project:fixture-project')!.status).toBe('draft');
    expect(docs.get('post:fixture-linear-programs')!.status).toBe('published');
    expect(docs.get('post:fixture-linear-programs')!.body).toMatch(/linear program/i);
    expect(CONTENT_SECTIONS.length).toBe(7);
  });

  it('truncates long bodies to about 6000 characters', () => {
    const long = syntheticEntry('posts', 'long', { body: 'word '.repeat(5000) });
    const doc = buildSearchIndex({ entries: [long] }).docs.find((d) => d.id === 'post:long')!;
    expect(doc.body!.length).toBeLessThanOrEqual(SEARCH_BODY_MAX_CHARS + 1);
    expect(doc.body!.length).toBeGreaterThan(SEARCH_BODY_MAX_CHARS * 0.9);
  });

  it('adds tag and series docs', () => {
    const docs = buildSearchIndex().docs;
    const tag = docs.find((d) => d.id === 'tag:optimization')!;
    expect(tag.type).toBe('tag');
    expect(tag.url).toBe('/tags/optimization');
    const series = docs.find((d) => d.id === 'series:fixture-series')!;
    expect(series.url).toBe('/series/fixture-series');
    expect(series.excerpt).toMatch(/2-part series/);
  });

  it('only includes registered demos', () => {
    const none = buildSearchIndex().docs.filter((d) => d.type === 'demo');
    expect(none).toEqual([]);
    const some = buildSearchIndex({ registeredDemoIds: registeredDemoIds({ [DEMO_IDS[0]]: () => null }) }).docs.filter((d) => d.type === 'demo');
    expect(some.map((d) => d.id)).toEqual([`demo:${DEMO_IDS[0]}`]);
    expect(some[0].url).toBe(`/lab/${DEMO_IDS[0]}`);
    expect(registeredDemoIds(DEMO_LOADERS).every((id) => Boolean(DEMO_LOADERS[id]))).toBe(true);
  });

  it('route emits JSON under 1.5 MB', async () => {
    const res = GET();
    expect(res.headers.get('Content-Type')).toBe('application/json');
    const text = await res.text();
    const bytes = Buffer.byteLength(text, 'utf8');
    console.log(`[search-index] ${JSON.parse(text).docs.length} docs, ${bytes} bytes (${(bytes / 1024).toFixed(1)} KiB)`);
    expect(bytes).toBeLessThan(1.5 * 1024 * 1024);
    // Projection for ~60 Markdown records at the 6000-char cap stays well under the limit.
    expect(bytes + 60 * (SEARCH_BODY_MAX_CHARS + 600)).toBeLessThan(1.5 * 1024 * 1024);
  });
});
