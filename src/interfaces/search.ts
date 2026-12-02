/**
 * Client-side search index contract.
 *
 * The index is emitted at build time as a static file at
 * `${NEXT_PUBLIC_BASE_PATH}/search-index.json` (see `SEARCH_INDEX_PATH`) by
 * `app/search-index.json/route.ts`. The command palette (Cmd-K) and the research
 * map read it; the content engine owns what goes into it.
 */

export const SEARCH_INDEX_PATH = '/search-index.json';
export const SEARCH_INDEX_VERSION = 1;

export type SearchDocType = 'post' | 'report' | 'project' | 'tool' | 'media' | 'about' | 'other' | 'demo' | 'page' | 'tag' | 'series';

export interface SearchDoc {
  /** Stable unique id, e.g. `post:policy-gradients` or `demo:optimizer-playground`. */
  id: string;
  type: SearchDocType;
  title: string;
  /** Site-relative URL WITHOUT basePath, e.g. `/content/posts/policy-gradients`. */
  url: string;
  excerpt: string;
  tags: string[];
  category?: string;
  /** `YYYY-MM-DD` when known. */
  date?: string;
  status?: 'published' | 'draft';
  /** Plain-text body (Markdown stripped, truncated) for full-text search. */
  body?: string;
}

export interface SearchIndexFile {
  version: typeof SEARCH_INDEX_VERSION;
  docs: SearchDoc[];
}
