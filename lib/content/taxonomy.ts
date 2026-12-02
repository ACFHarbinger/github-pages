import { CONTENT_SECTIONS } from '@/src/interfaces/content';
import type { ContentEntry } from './loader';
import type { ContentCardItem } from './listing';
import { compareCardItems, getAllLegacyCardItems, getSectionCardItems, toCardItem } from './listing';
import type { SeriesInfo } from './series';
import { getAllSeries, getSeries } from './series';
import { EMPTY_SECTION_SLUG } from './routes';
import { tagHref, tagSlug } from './site';

/**
 * Taxonomy for the discovery pages: tags (`/tags`, `/tags/<slug>`) and series
 * (`/series`, `/series/<slug>`). Build-time only (reads the content loader).
 *
 * Tags are grouped by `tagSlug` (lib/content/site.ts), so "Reinforcement
 * Learning" and "reinforcement learning" share one page. The display name is
 * the most frequent spelling (ties: alphabetical), which keeps it stable
 * between builds. Markdown records (drafts included, flagged) and legacy HTML
 * items are listed together, newest first.
 */

export { tagHref, tagSlug };

/** Placeholder static param for `[tag]` / `[series]` routes with nothing to build. */
export const EMPTY_TAXONOMY_PARAM = EMPTY_SECTION_SLUG;

export interface TagInfo {
  slug: string;
  /** Display name (most frequent spelling). */
  name: string;
  /** URL (no basePath) of the tag page. */
  url: string;
  /** Every item with this tag, newest first. */
  items: ContentCardItem[];
  count: number;
  publishedCount: number;
  draftCount: number;
}

/** Every listable item: Markdown records of every section plus legacy items. */
export function getAllTaggableItems(): ContentCardItem[] {
  return [...CONTENT_SECTIONS.flatMap((section) => getSectionCardItems(section)), ...getAllLegacyCardItems()];
}

function pickName(spellings: Map<string, number>): string {
  return [...spellings.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0];
}

/**
 * Group items by tag slug. Items are deduplicated by `key`; tags with an empty
 * slug (punctuation only) are skipped. Sorted by count (desc), then name.
 */
export function buildTagIndex(items: readonly ContentCardItem[] = getAllTaggableItems()): TagInfo[] {
  const groups = new Map<string, { spellings: Map<string, number>; items: Map<string, ContentCardItem> }>();
  for (const item of items) {
    for (const raw of item.tags) {
      const tag = raw.trim();
      const slug = tagSlug(tag);
      if (!slug) continue;
      const group = groups.get(slug) ?? { spellings: new Map<string, number>(), items: new Map<string, ContentCardItem>() };
      group.spellings.set(tag, (group.spellings.get(tag) ?? 0) + 1);
      group.items.set(item.key, item);
      groups.set(slug, group);
    }
  }
  return [...groups.entries()]
    .map(([slug, group]) => {
      const list = [...group.items.values()].sort(compareCardItems);
      const draftCount = list.filter((i) => i.isDraft).length;
      return { slug, name: pickName(group.spellings), url: `/tags/${slug}`, items: list, count: list.length, publishedCount: list.length - draftCount, draftCount };
    })
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name) || a.slug.localeCompare(b.slug));
}

export function getAllTags(items?: readonly ContentCardItem[]): TagInfo[] {
  return buildTagIndex(items);
}

export function getTag(slug: string, items?: readonly ContentCardItem[]): TagInfo | undefined {
  return buildTagIndex(items).find((tag) => tag.slug === slug);
}

/** `generateStaticParams` for `app/tags/[tag]`; never empty. */
export function getTagStaticParams(items?: readonly ContentCardItem[]): { tag: string }[] {
  const tags = buildTagIndex(items);
  return tags.length > 0 ? tags.map((t) => ({ tag: t.slug })) : [{ tag: EMPTY_TAXONOMY_PARAM }];
}

/**
 * Relative weight of a tag for the tag cloud, 1..5 (log-scaled by count).
 * Deterministic and independent of rendering.
 */
export function tagWeight(count: number, maxCount: number): 1 | 2 | 3 | 4 | 5 {
  if (maxCount <= 1 || count <= 1) return 1;
  const ratio = Math.log(count) / Math.log(maxCount);
  return (1 + Math.round(ratio * 4)) as 1 | 2 | 3 | 4 | 5;
}

export interface SeriesPart {
  /** 1-based position in reading order. */
  position: number;
  item: ContentCardItem;
}

export interface SeriesOverview {
  info: SeriesInfo;
  parts: SeriesPart[];
  total: number;
  publishedCount: number;
  draftCount: number;
  /** Union of the parts' tags in first-seen order. */
  tags: string[];
  /** Newest date across the parts. */
  latestDate?: string;
}

/** Ordered parts of a series (order from `getAllSeries`: `seriesOrder`, then date). */
export function toSeriesOverview(info: SeriesInfo): SeriesOverview {
  const parts = info.entries.map((entry: ContentEntry, i) => ({ position: i + 1, item: toCardItem(entry) }));
  const tags: string[] = [];
  const seen = new Set<string>();
  for (const entry of info.entries) {
    for (const tag of entry.tags) {
      const slug = tagSlug(tag);
      if (slug && !seen.has(slug)) {
        seen.add(slug);
        tags.push(tag);
      }
    }
  }
  const dates = info.entries.map((e) => e.updated ?? e.date).sort();
  return {
    info,
    parts,
    total: parts.length,
    publishedCount: info.publishedCount,
    draftCount: parts.length - info.publishedCount,
    tags,
    ...(dates.length > 0 ? { latestDate: dates[dates.length - 1] } : {}),
  };
}

export function getAllSeriesOverviews(entries?: readonly ContentEntry[]): SeriesOverview[] {
  return getAllSeries(entries).map(toSeriesOverview);
}

export function getSeriesOverview(slug: string, entries?: readonly ContentEntry[]): SeriesOverview | undefined {
  const info = getSeries(slug, entries);
  return info ? toSeriesOverview(info) : undefined;
}

/** `generateStaticParams` for `app/series/[series]`; never empty. */
export function getSeriesStaticParams(entries?: readonly ContentEntry[]): { series: string }[] {
  const all = getAllSeries(entries);
  return all.length > 0 ? all.map((s) => ({ series: s.slug })) : [{ series: EMPTY_TAXONOMY_PARAM }];
}
