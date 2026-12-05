import type { ContentSection } from '@/src/interfaces/content';
import { SEARCH_INDEX_VERSION } from '@/src/interfaces/search';
import type { SearchDoc, SearchDocType, SearchIndexFile } from '@/src/interfaces/search';
import { DEMO_CATALOG, DEMO_IDS } from '@/src/demos/catalog';
import type { DemoId } from '@/src/demos/types';
import { LEGACY_OTHER, LEGACY_POSTS, LEGACY_REPORTS } from './legacy';
import type { ContentEntry } from './loader';
import { getAllContent } from './loader';
import { EMPTY_SECTION_SLUG } from './routes';
import { seriesTitle } from './series';
import { getAllSeriesOverviews, getAllTags } from './taxonomy';
import { markdownToPlainText } from './text';
import { assembleProjectCatalog } from '@/src/projects/catalog';
import { withProjectDiscovery } from '@/src/projects/searchDocs';

/**
 * Builds the client-side search index (`/search-index.json`, shape
 * `SearchIndexFile` from src/interfaces/search.ts). Build-time only.
 *
 * Contents: section pages, legacy HTML items, every Markdown record (drafts
 * included with `status: 'draft'`) with a plain-text body, tag and series
 * pages, the demos that are registered (have a loader), showcase projects
 * that have no Markdown file, and one page per project category and technology
 * so the command palette can open a filtered explorer.
 */

/** Max characters of plain-text body per Markdown record. */
export const SEARCH_BODY_MAX_CHARS = 6000;

export const SECTION_DOC_TYPE: Record<ContentSection, SearchDocType> = {
  posts: 'post',
  reports: 'report',
  projects: 'project',
  tools: 'tool',
  media: 'media',
  about: 'about',
  other: 'other',
};

export const SECTION_PAGES: SearchDoc[] = [
  { id: 'page:home', type: 'page', title: 'Home', url: '/', excerpt: 'Research observatory home page.', tags: [] },
  { id: 'page:about', type: 'page', title: 'About', url: '/content/about', excerpt: 'Biography and contact.', tags: [] },
  { id: 'page:projects', type: 'page', title: 'Projects', url: '/content/projects', excerpt: 'Project case studies.', tags: [] },
  { id: 'page:reports', type: 'page', title: 'Reports', url: '/content/reports', excerpt: 'Long-form research reports.', tags: [] },
  { id: 'page:posts', type: 'page', title: 'Posts', url: '/content/posts', excerpt: 'Technical notes and articles.', tags: [] },
  { id: 'page:tools', type: 'page', title: 'Tools', url: '/content/tools', excerpt: 'Tool and workflow notes.', tags: [] },
  { id: 'page:media', type: 'page', title: 'Media', url: '/content/media', excerpt: 'Anime, film and television notes.', tags: [] },
  { id: 'page:other', type: 'page', title: 'Other', url: '/content/other', excerpt: 'Miscellaneous essays.', tags: [] },
  { id: 'page:lab', type: 'page', title: 'Lab', url: '/lab', excerpt: 'Interactive in-browser demos.', tags: [] },
  { id: 'page:tags', type: 'page', title: 'Tags', url: '/tags', excerpt: 'Every topic tag with its posts, reports and projects.', tags: [] },
  { id: 'page:series', type: 'page', title: 'Series', url: '/series', excerpt: 'Multi-part article series in reading order.', tags: [] },
];

function legacyDocs(): SearchDoc[] {
  return [
    ...LEGACY_POSTS.map<SearchDoc>((item) => ({
      id: `post:${item.slug}`,
      type: 'post',
      title: item.title,
      url: `/content/posts/${item.slug}`,
      excerpt: item.excerpt,
      tags: item.tags,
      category: item.category,
      ...(item.date ? { date: item.date } : {}),
      status: 'published',
    })),
    ...LEGACY_REPORTS.map<SearchDoc>((item) => ({
      id: `report:${item.slug}`,
      type: 'report',
      title: item.title,
      url: `/content/reports/${item.slug}`,
      excerpt: item.excerpt,
      tags: item.tags,
      category: item.category,
      status: 'published',
    })),
    ...LEGACY_OTHER.map<SearchDoc>((item) => ({
      id: `other:${item.slug}`,
      type: 'other',
      title: item.title,
      url: `/content/other/${item.slug}`,
      excerpt: item.excerpt,
      tags: item.tags,
      category: item.category,
      status: 'published',
    })),
  ];
}

/** Search doc for one Markdown record. */
export function entryToSearchDoc(entry: ContentEntry): SearchDoc {
  return {
    id: `${SECTION_DOC_TYPE[entry.section]}:${entry.slug}`,
    type: SECTION_DOC_TYPE[entry.section],
    title: entry.title,
    url: entry.url,
    excerpt: entry.excerpt,
    tags: [...entry.tags],
    category: entry.category,
    date: entry.date,
    status: entry.status,
    body: markdownToPlainText(entry.body, SEARCH_BODY_MAX_CHARS),
  };
}

function tagDocs(): SearchDoc[] {
  return getAllTags().map<SearchDoc>((tag) => ({
    id: `tag:${tag.slug}`,
    type: 'tag',
    title: `Tag: ${tag.name}`,
    url: tag.url,
    excerpt: `${tag.count} ${tag.count === 1 ? 'item' : 'items'} tagged ${tag.name}.`,
    tags: [tag.name],
  }));
}

function seriesDocs(entries: readonly ContentEntry[]): SearchDoc[] {
  return getAllSeriesOverviews(entries).map<SearchDoc>((series) => ({
    id: `series:${series.info.slug}`,
    type: 'series',
    title: `Series: ${series.info.title || seriesTitle(series.info.slug)}`,
    url: series.info.url,
    excerpt: `${series.total}-part series: ${series.parts.map((p) => p.item.title).join('; ')}.`,
    tags: series.tags,
    ...(series.latestDate ? { date: series.latestDate } : {}),
    status: series.publishedCount > 0 ? 'published' : 'draft',
  }));
}

function demoDocs(registered: readonly DemoId[]): SearchDoc[] {
  return registered.map<SearchDoc>((id) => ({
    id: `demo:${id}`,
    type: 'demo',
    title: DEMO_CATALOG[id].title,
    url: `/lab/${id}`,
    excerpt: DEMO_CATALOG[id].summary,
    tags: [...DEMO_CATALOG[id].tags],
  }));
}

export interface BuildSearchIndexOptions {
  /** Markdown records to index (default: every record, drafts included). */
  entries?: readonly ContentEntry[];
  /** Demo ids with a registered loader (default: none; the route passes `DEMO_LOADERS` keys). */
  registeredDemoIds?: readonly DemoId[];
}

/** Ids from `DEMO_LOADERS`-like maps, in catalog order. */
export function registeredDemoIds(loaders: Partial<Record<DemoId, unknown>>): DemoId[] {
  return DEMO_IDS.filter((id) => Boolean(loaders[id]));
}

/** The full index; ids are unique (first occurrence wins) and placeholder slugs are skipped. */
export function buildSearchIndex(options: BuildSearchIndexOptions = {}): SearchIndexFile {
  const entries = (options.entries ?? getAllContent()).filter((e) => e.slug !== EMPTY_SECTION_SLUG);
  const candidates: SearchDoc[] = [
    ...SECTION_PAGES,
    ...legacyDocs(),
    ...entries.map(entryToSearchDoc),
    ...tagDocs(),
    ...seriesDocs(entries),
    ...demoDocs(options.registeredDemoIds ?? []),
  ];
  const seen = new Set<string>();
  const docs = candidates.filter((doc) => {
    if (seen.has(doc.id) || doc.url.includes(EMPTY_SECTION_SLUG)) return false;
    seen.add(doc.id);
    return true;
  });
  const projectSlugs = new Set(entries.filter((entry) => entry.section === 'projects').map((entry) => entry.slug));
  return { version: SEARCH_INDEX_VERSION, docs: withProjectDiscovery(docs, assembleProjectCatalog(projectSlugs)) };
}
