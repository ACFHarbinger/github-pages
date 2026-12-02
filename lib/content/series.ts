import type { ContentEntry } from './loader';
import { getAllContent } from './loader';
import { seriesHref } from './site';

/**
 * Series: records sharing a `series` slug, ordered by `seriesOrder`.
 * Drafts are included (they are built pages) and flagged, so a reader can see
 * that a part is pending review.
 */

export interface SeriesInfo {
  slug: string;
  title: string;
  /** URL (no basePath) of the series page. */
  url: string;
  /** Parts ordered by `seriesOrder`, then date. */
  entries: ContentEntry[];
  /** Number of published parts. */
  publishedCount: number;
}

export interface SeriesNavigation {
  series: SeriesInfo;
  /** 0-based index of the current entry. */
  index: number;
  total: number;
  prev?: ContentEntry;
  next?: ContentEntry;
}

/** Acronyms kept upper-case when a series slug is turned into a title. */
const ACRONYMS = new Set(['rl', 'ml', 'dl', 'or', 'lp', 'ip', 'mip', 'milp', 'nlp', 'nlu', 'gnn', 'gnns', 'vrp', 'tsp', 'cv', 'llm', 'llms', 'gan', 'gans', 'vae', 'mdp', 'mdps', 'ppo', 'dqn', 'sgd', 'pca', 'svm', 'kkt', 'ai', 'gpu', 'cuda', 'api']);
const LOWER_WORDS = new Set(['a', 'an', 'and', 'as', 'at', 'by', 'for', 'from', 'in', 'of', 'on', 'or', 'the', 'to', 'vs', 'with']);

/** Optional display titles for series whose slug doesn't humanize well. */
export const SERIES_TITLES: Record<string, string> = {};

/** "rl-foundations" -> "RL Foundations"; "2d-and-3d-vision" -> "2D and 3D Vision". */
export function seriesTitle(slug: string): string {
  if (SERIES_TITLES[slug]) return SERIES_TITLES[slug];
  return slug
    .split('-')
    .map((word, i) => {
      if (/^\d+d$/.test(word)) return word.toUpperCase();
      if (ACRONYMS.has(word) && !(word === 'or' && i > 0)) return word.toUpperCase();
      if (i > 0 && LOWER_WORDS.has(word)) return word;
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(' ');
}

function bySeriesOrder(a: ContentEntry, b: ContentEntry): number {
  const ao = a.frontmatter.seriesOrder ?? Number.MAX_SAFE_INTEGER;
  const bo = b.frontmatter.seriesOrder ?? Number.MAX_SAFE_INTEGER;
  if (ao !== bo) return ao - bo;
  return a.date.localeCompare(b.date);
}

/** Every series with at least one record, alphabetically by title. */
export function getAllSeries(entries: readonly ContentEntry[] = getAllContent()): SeriesInfo[] {
  const groups = new Map<string, ContentEntry[]>();
  for (const entry of entries) {
    const slug = entry.frontmatter.series;
    if (!slug) continue;
    const list = groups.get(slug) ?? [];
    list.push(entry);
    groups.set(slug, list);
  }
  return [...groups.entries()]
    .map(([slug, list]) => {
      const sorted = [...list].sort(bySeriesOrder);
      return { slug, title: seriesTitle(slug), url: seriesHref(slug), entries: sorted, publishedCount: sorted.filter((e) => !e.isDraft).length };
    })
    .sort((a, b) => a.title.localeCompare(b.title));
}

export function getSeries(slug: string, entries?: readonly ContentEntry[]): SeriesInfo | undefined {
  return getAllSeries(entries).find((series) => series.slug === slug);
}

/** Position of `entry` in its series with previous/next parts, or `undefined`. */
export function getSeriesNavigation(entry: ContentEntry, entries?: readonly ContentEntry[]): SeriesNavigation | undefined {
  const slug = entry.frontmatter.series;
  if (!slug) return undefined;
  const series = getSeries(slug, entries);
  if (!series) return undefined;
  const index = series.entries.findIndex((e) => e.section === entry.section && e.slug === entry.slug);
  if (index < 0) return undefined;
  return {
    series,
    index,
    total: series.entries.length,
    prev: index > 0 ? series.entries[index - 1] : undefined,
    next: index < series.entries.length - 1 ? series.entries[index + 1] : undefined,
  };
}
