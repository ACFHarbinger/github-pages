import { Feed } from 'feed';
import type { ContentEntry } from './loader';
import { getPublishedContent } from './loader';
import type { LegacyItem } from './legacy';
import { LEGACY_POSTS } from './legacy';
import { renderEntry } from './render';
import { EMPTY_SECTION_SLUG } from './routes';
import {
  CONTENT_FEATURES,
  FEED_PATHS,
  SITE_AUTHOR,
  SITE_DESCRIPTION,
  SITE_LANGUAGE,
  SITE_NAME,
  SITE_TITLE,
  SITE_URL,
  absoluteUrl,
  contentHref,
  ogImagePath,
} from './site';

/**
 * RSS 2.0 and Atom 1.0 feeds (build time only). Items are published Markdown
 * records (drafts never appear) plus the dated legacy HTML posts, newest first.
 * Every link is absolute under `SITE_URL`; the feed `updated` date is the
 * newest item date, so builds are reproducible.
 */

/** Maximum number of items per feed. */
export const FEED_ITEM_LIMIT = 50;

export interface FeedItemData {
  /** Absolute permalink, also used as the item id / guid. */
  link: string;
  title: string;
  description: string;
  /** Full HTML content (Markdown records only). */
  content?: string;
  /** `YYYY-MM-DD` publication date. */
  date: string;
  /** `YYYY-MM-DD` last update, when set. */
  updated?: string;
  category: string;
  tags: string[];
  /** Absolute URL of the OG image, when generated. */
  image?: string;
}

/** `YYYY-MM-DD` -> Date at 00:00 UTC (deterministic across time zones). */
export function feedDate(day: string): Date {
  const date = new Date(`${day}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? new Date(0) : date;
}

function compareFeedItems(a: FeedItemData, b: FeedItemData): number {
  if (a.date !== b.date) return a.date < b.date ? 1 : -1;
  return a.title.localeCompare(b.title);
}

/** Feed item for a published Markdown record, with its rendered HTML (absolute URLs) and bibliography. */
export async function entryToFeedItem(entry: ContentEntry): Promise<FeedItemData> {
  const rendered = await renderEntry(entry, { absoluteUrls: true });
  const content = rendered.bibliographyHtml ? `${rendered.html}\n<h2>References</h2>\n${rendered.bibliographyHtml}` : rendered.html;
  return {
    link: absoluteUrl(entry.url),
    title: entry.title,
    description: entry.excerpt,
    content,
    date: entry.date,
    ...(entry.updated ? { updated: entry.updated } : {}),
    category: entry.category,
    tags: entry.tags,
    ...(CONTENT_FEATURES.ogImages ? { image: absoluteUrl(ogImagePath(entry.section, entry.slug)) } : {}),
  };
}

/** Feed item for a dated legacy HTML post (summary only); `undefined` when it has no date. */
export function legacyPostToFeedItem(item: LegacyItem): FeedItemData | undefined {
  if (!item.date) return undefined;
  return {
    link: absoluteUrl(contentHref('posts', item.slug)),
    title: item.title,
    description: item.excerpt,
    date: item.date,
    category: item.category,
    tags: item.tags,
  };
}

/**
 * Items for the feeds: published Markdown records (never drafts) and dated
 * legacy posts, newest first, capped at `limit`.
 */
export async function getFeedItems(
  entries: readonly ContentEntry[] = getPublishedContent(),
  legacy: readonly LegacyItem[] = LEGACY_POSTS,
  limit = FEED_ITEM_LIMIT,
): Promise<FeedItemData[]> {
  const published = entries.filter((entry) => !entry.isDraft && entry.status === 'published' && entry.slug !== EMPTY_SECTION_SLUG);
  const markdown = await Promise.all(published.map(entryToFeedItem));
  const markdownLinks = new Set(markdown.map((item) => item.link));
  const legacyItems = legacy
    .map(legacyPostToFeedItem)
    .filter((item): item is FeedItemData => Boolean(item) && !markdownLinks.has(item!.link));
  return [...markdown, ...legacyItems].sort(compareFeedItems).slice(0, limit);
}

/** A `feed` instance for the given items (RSS and Atom share it). */
export function createFeed(items: readonly FeedItemData[]): Feed {
  const newest = items.reduce<string | undefined>((max, item) => {
    const day = item.updated && item.updated > item.date ? item.updated : item.date;
    return !max || day > max ? day : max;
  }, undefined);
  const author = { name: SITE_AUTHOR, link: SITE_URL };
  const feed = new Feed({
    id: `${SITE_URL}/`,
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    link: `${SITE_URL}/`,
    language: SITE_LANGUAGE,
    favicon: absoluteUrl('/favicon.ico'),
    updated: feedDate(newest ?? '1970-01-01'),
    generator: SITE_NAME,
    copyright: `Copyright ${SITE_AUTHOR}`,
    feedLinks: { rss: absoluteUrl(FEED_PATHS.rss), atom: absoluteUrl(FEED_PATHS.atom) },
    author,
  });
  for (const item of items) {
    feed.addItem({
      title: item.title,
      id: item.link,
      guid: item.link,
      link: item.link,
      description: item.description,
      ...(item.content ? { content: item.content } : {}),
      date: feedDate(item.updated ?? item.date),
      published: feedDate(item.date),
      category: [item.category, ...item.tags.filter((tag) => tag !== item.category)].map((name) => ({ name, term: name })),
      author: [author],
      ...(item.image ? { image: { url: item.image, type: 'image/png' } } : {}),
    });
  }
  return feed;
}

export async function buildRssFeed(): Promise<string> {
  return createFeed(await getFeedItems()).rss2();
}

export async function buildAtomFeed(): Promise<string> {
  return createFeed(await getFeedItems()).atom1();
}
