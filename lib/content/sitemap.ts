import type { MetadataRoute } from 'next';
import type { ContentSection } from '@/src/interfaces/content';
import { DEMO_IDS } from '@/src/demos/catalog';
import type { DemoId } from '@/src/demos/types';
import type { ContentEntry } from './loader';
import { getAllContent } from './loader';
import type { LegacyItem } from './legacy';
import { LEGACY_OTHER, LEGACY_POSTS, LEGACY_REPORTS } from './legacy';
import { EMPTY_SECTION_SLUG } from './routes';
import { getAllSeries } from './series';
import { CONTENT_FEATURES, SECTION_INFO, absoluteUrl, contentHref, seriesHref, tagHref, tagSlug } from './site';

/**
 * Sitemap entries (build time only): home, section indexes, published
 * Markdown records, legacy HTML pages, the Lab and every registered demo page,
 * plus tag and series pages once those routes exist (`CONTENT_FEATURES`).
 * Drafts, unregistered demos and the `__empty__` placeholder are never listed.
 */

export type SitemapEntry = MetadataRoute.Sitemap[number];

export interface SitemapOptions {
  /** All Markdown records (drafts are filtered out here). */
  entries?: readonly ContentEntry[];
  /** Demo ids with a registered implementation (their `/lab/<id>` page is indexable). */
  registeredDemoIds?: readonly DemoId[];
  legacy?: Partial<Record<ContentSection, readonly LegacyItem[]>>;
  /** Include tag pages (defaults to `CONTENT_FEATURES.tagPages`). */
  tagPages?: boolean;
  /** Include series pages (defaults to `CONTENT_FEATURES.seriesPages`). */
  seriesPages?: boolean;
}

const DEFAULT_LEGACY: Partial<Record<ContentSection, readonly LegacyItem[]>> = {
  posts: LEGACY_POSTS,
  reports: LEGACY_REPORTS,
  other: LEGACY_OTHER,
};

function isPublished(entry: ContentEntry): boolean {
  return !entry.isDraft && entry.status === 'published' && entry.slug !== EMPTY_SECTION_SLUG;
}

function lastModified(entry: { date?: string; updated?: string }): string | undefined {
  return entry.updated ?? entry.date;
}

export function buildSitemap(options: SitemapOptions = {}): MetadataRoute.Sitemap {
  const all = options.entries ?? getAllContent();
  const published = all.filter(isPublished);
  const legacy = options.legacy ?? DEFAULT_LEGACY;
  const registered = new Set(options.registeredDemoIds ?? []);
  const tagPages = options.tagPages ?? CONTENT_FEATURES.tagPages;
  const seriesPages = options.seriesPages ?? CONTENT_FEATURES.seriesPages;

  const out: SitemapEntry[] = [];
  const seen = new Set<string>();
  const add = (path: string, extra: Omit<SitemapEntry, 'url'> = {}) => {
    const url = absoluteUrl(path);
    if (seen.has(url)) return;
    seen.add(url);
    out.push({ url, ...extra });
  };

  add('/', { changeFrequency: 'weekly', priority: 1 });
  for (const info of Object.values(SECTION_INFO)) add(info.href, { changeFrequency: 'weekly', priority: 0.7 });

  for (const entry of published) {
    const modified = lastModified(entry);
    add(entry.url, { ...(modified ? { lastModified: modified } : {}), changeFrequency: 'monthly', priority: 0.8 });
  }

  for (const [section, items] of Object.entries(legacy) as [ContentSection, readonly LegacyItem[]][]) {
    for (const item of items) {
      if (item.slug === EMPTY_SECTION_SLUG) continue;
      add(contentHref(section, item.slug), { ...(item.date ? { lastModified: item.date } : {}), changeFrequency: 'yearly', priority: 0.6 });
    }
  }

  add('/lab', { changeFrequency: 'weekly', priority: 0.7 });
  for (const id of DEMO_IDS) {
    if (registered.has(id)) add(`/lab/${id}`, { changeFrequency: 'monthly', priority: 0.6 });
  }

  if (tagPages) {
    add('/tags', { changeFrequency: 'weekly', priority: 0.4 });
    const legacyTags = Object.values(legacy).flatMap((items) => (items ?? []).flatMap((item) => item.tags));
    const tags = [...published.flatMap((entry) => entry.tags), ...legacyTags];
    const bySlug = new Map<string, string>();
    for (const tag of tags) if (tagSlug(tag) && !bySlug.has(tagSlug(tag))) bySlug.set(tagSlug(tag), tag);
    for (const tag of [...bySlug.values()].sort((a, b) => tagSlug(a).localeCompare(tagSlug(b)))) {
      add(tagHref(tag), { changeFrequency: 'weekly', priority: 0.3 });
    }
  }

  if (seriesPages) {
    add('/series', { changeFrequency: 'weekly', priority: 0.4 });
    const series = getAllSeries(all).filter((s) => s.publishedCount > 0);
    for (const s of series) {
      const modified = s.entries
        .filter(isPublished)
        .map((e) => lastModified(e))
        .filter((d): d is string => Boolean(d))
        .sort()
        .pop();
      add(seriesHref(s.slug), { ...(modified ? { lastModified: modified } : {}), changeFrequency: 'monthly', priority: 0.5 });
    }
  }

  return out;
}
