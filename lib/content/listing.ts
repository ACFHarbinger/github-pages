import type { ContentSection } from '@/src/interfaces/content';
import type { ContentEntry } from './loader';
import { getSectionContent } from './loader';
import type { LegacyItem } from './legacy';
import { LEGACY_OTHER, LEGACY_POSTS, LEGACY_REPORTS } from './legacy';
import { SECTION_INFO, contentHref } from './site';

/**
 * Plain, serializable card data for listing content (section indexes, tag and
 * series pages, related posts). Markdown records and legacy HTML items map to
 * the same shape so a list can mix them. Safe to pass to client components.
 */
export interface ContentCardItem {
  /** Stable key, e.g. `posts/my-slug`. */
  key: string;
  section: ContentSection;
  slug: string;
  /** Site-relative URL without basePath. */
  href: string;
  title: string;
  excerpt: string;
  category: string;
  tags: string[];
  /** `YYYY-MM-DD` when known (legacy reports have no date). */
  date?: string;
  updated?: string;
  isDraft: boolean;
  /** `true` for pre-rendered legacy HTML items. */
  isLegacy: boolean;
  readingTimeMinutes?: number;
  series?: string;
  seriesOrder?: number;
  /** Singular section noun ("post"), handy for mixed lists. */
  sectionLabel: string;
}

export function toCardItem(entry: ContentEntry): ContentCardItem {
  return {
    key: `${entry.section}/${entry.slug}`,
    section: entry.section,
    slug: entry.slug,
    href: entry.url,
    title: entry.title,
    excerpt: entry.excerpt,
    category: entry.category,
    tags: entry.tags,
    date: entry.date,
    ...(entry.updated ? { updated: entry.updated } : {}),
    isDraft: entry.isDraft,
    isLegacy: false,
    readingTimeMinutes: entry.readingTimeMinutes,
    ...(entry.frontmatter.series ? { series: entry.frontmatter.series, seriesOrder: entry.frontmatter.seriesOrder } : {}),
    sectionLabel: SECTION_INFO[entry.section].singular,
  };
}

export function legacyToCardItem(section: ContentSection, item: LegacyItem): ContentCardItem {
  return {
    key: `${section}/${item.slug}`,
    section,
    slug: item.slug,
    href: contentHref(section, item.slug),
    title: item.title,
    excerpt: item.excerpt,
    category: item.category,
    tags: item.tags,
    ...(item.date ? { date: item.date } : {}),
    isDraft: false,
    isLegacy: true,
    sectionLabel: SECTION_INFO[section].singular,
  };
}

/** Legacy items of a section as card data. */
export function getLegacyCardItems(section: ContentSection): ContentCardItem[] {
  const items: Partial<Record<ContentSection, LegacyItem[]>> = { posts: LEGACY_POSTS, reports: LEGACY_REPORTS, other: LEGACY_OTHER };
  return (items[section] ?? []).map((item) => legacyToCardItem(section, item));
}

/** Newest first; undated items last (stable by title). */
export function compareCardItems(a: ContentCardItem, b: ContentCardItem): number {
  if (a.date && b.date && a.date !== b.date) return a.date < b.date ? 1 : -1;
  if (a.date && !b.date) return -1;
  if (!a.date && b.date) return 1;
  return a.title.localeCompare(b.title);
}

/** Markdown records of a section (drafts included) as card data, newest first. */
export function getSectionCardItems(section: ContentSection): ContentCardItem[] {
  return getSectionContent(section).map(toCardItem);
}

/** Every legacy item across sections (posts, reports, other). */
export function getAllLegacyCardItems(): ContentCardItem[] {
  return [...getLegacyCardItems('posts'), ...getLegacyCardItems('reports'), ...getLegacyCardItems('other')];
}
