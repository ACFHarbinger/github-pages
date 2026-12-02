import MiniSearch from 'minisearch';
import { SEARCH_INDEX_PATH, SEARCH_INDEX_VERSION } from '../../../../interfaces/search';
import type { SearchDoc, SearchDocType, SearchIndexFile } from '../../../../interfaces/search';
import { withBasePath } from '../../../../utils/basePath';

/**
 * Client-side search over `/search-index.json` for the command palette.
 * This module (and MiniSearch) is only loaded when the palette first opens.
 */

export type SearchHit = Pick<SearchDoc, 'id' | 'type' | 'title' | 'url' | 'excerpt' | 'tags' | 'status' | 'date' | 'category'>;

export interface SearchGroup {
  type: SearchDocType;
  label: string;
  hits: SearchHit[];
}

export interface LoadedSearchIndex {
  size: number;
  /** Grouped results for a query; an empty query returns the section pages. */
  search: (query: string) => SearchGroup[];
}

export const TYPE_LABELS: Record<SearchDocType, string> = {
  page: 'Pages',
  post: 'Posts',
  report: 'Reports',
  project: 'Projects',
  demo: 'Lab demos',
  tool: 'Tools',
  media: 'Media',
  about: 'About',
  other: 'Other',
  tag: 'Tags',
  series: 'Series',
};

const MAX_RESULTS = 40;
const MAX_PER_GROUP = 6;

function toHit(doc: SearchDoc): SearchHit {
  return {
    id: doc.id,
    type: doc.type,
    title: doc.title,
    url: doc.url,
    excerpt: doc.excerpt,
    tags: doc.tags ?? [],
    status: doc.status,
    date: doc.date,
    category: doc.category,
  };
}

/** Groups hits by type, ordering groups by their best-ranked hit. */
export function groupHits(hits: SearchHit[], perGroup = MAX_PER_GROUP): SearchGroup[] {
  const groups = new Map<SearchDocType, SearchGroup>();
  for (const hit of hits) {
    let group = groups.get(hit.type);
    if (!group) {
      group = { type: hit.type, label: TYPE_LABELS[hit.type] ?? hit.type, hits: [] };
      groups.set(hit.type, group);
    }
    if (group.hits.length < perGroup) group.hits.push(hit);
  }
  return Array.from(groups.values());
}

function isIndexFile(value: unknown): value is SearchIndexFile {
  if (!value || typeof value !== 'object') return false;
  const file = value as Partial<SearchIndexFile>;
  return file.version === SEARCH_INDEX_VERSION && Array.isArray(file.docs);
}

/** Builds the MiniSearch index: prefix + fuzzy over title, excerpt, tags and body. */
export function buildSearchIndex(docs: SearchDoc[]): LoadedSearchIndex {
  const unique = new Map<string, SearchDoc>();
  for (const doc of docs) {
    if (doc && typeof doc.id === 'string' && typeof doc.url === 'string' && !unique.has(doc.id)) unique.set(doc.id, doc);
  }
  const all = Array.from(unique.values());

  const mini = new MiniSearch<SearchDoc>({
    idField: 'id',
    fields: ['title', 'excerpt', 'tags', 'body', 'category'],
    storeFields: ['id'],
    extractField: (doc, field) => {
      const value = (doc as unknown as Record<string, unknown>)[field];
      if (Array.isArray(value)) return value.join(' ');
      return typeof value === 'string' ? value : '';
    },
    searchOptions: {
      prefix: true,
      fuzzy: 0.2,
      combineWith: 'AND',
      boost: { title: 4, tags: 2.5, category: 1.5, excerpt: 1.5, body: 1 },
    },
  });
  mini.addAll(all);

  const byId = new Map(all.map((doc) => [doc.id, doc]));
  const pages = all.filter((doc) => doc.type === 'page');

  return {
    size: all.length,
    search(query: string) {
      const trimmed = query.trim();
      if (!trimmed) return groupHits(pages.map(toHit), pages.length);
      const hits = mini
        .search(trimmed)
        .slice(0, MAX_RESULTS)
        .map((result) => byId.get(String(result.id)))
        .filter((doc): doc is SearchDoc => Boolean(doc))
        .map(toHit);
      return groupHits(hits);
    },
  };
}

let cached: Promise<LoadedSearchIndex> | null = null;

/** The URL the palette fetches: `${basePath}/search-index.json`, absolute. */
export function searchIndexUrl(): string {
  const path = withBasePath(SEARCH_INDEX_PATH);
  if (typeof window === 'undefined') return path;
  return new URL(path, window.location.href).toString();
}

/**
 * Fetches and indexes `/search-index.json` once per page session. A failed
 * load is not cached, so "Try again" re-fetches.
 */
export function loadSearchIndex(): Promise<LoadedSearchIndex> {
  if (!cached) {
    cached = fetch(searchIndexUrl(), { headers: { Accept: 'application/json' } })
      .then((response) => {
        if (!response.ok) throw new Error(`Search index request failed with status ${response.status}`);
        return response.json() as Promise<unknown>;
      })
      .then((data) => {
        if (!isIndexFile(data)) throw new Error('Search index has an unexpected format');
        return buildSearchIndex(data.docs);
      })
      .catch((error: unknown) => {
        cached = null;
        throw error;
      });
  }
  return cached;
}

/** Test helper: forget the cached index. */
export function resetSearchIndexCache(): void {
  cached = null;
}
