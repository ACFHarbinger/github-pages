import type { Metadata } from 'next';
import type { ContentSection } from '@/src/interfaces/content';
import type { ContentEntry } from './loader';
import { getRecord } from './loader';
import { CONTENT_FEATURES, OG_IMAGE_SIZE, SITE_AUTHOR, SITE_LOCALE, SITE_NAME, absoluteUrl, feedAlternateTypes, ogImagePath } from './site';

/**
 * Next.js metadata for Markdown records: title, description, canonical URL,
 * `noindex` for drafts, OpenGraph article data and a Twitter card.
 */

export function buildEntryMetadata(entry: ContentEntry): Metadata {
  const url = absoluteUrl(entry.url);
  const title = entry.isDraft ? `Draft: ${entry.title}` : entry.title;
  const images = CONTENT_FEATURES.ogImages
    ? [{ url: absoluteUrl(ogImagePath(entry.section, entry.slug)), width: OG_IMAGE_SIZE.width, height: OG_IMAGE_SIZE.height, alt: entry.title }]
    : undefined;
  return {
    title: { absolute: `${title} · ${SITE_NAME}` },
    description: entry.excerpt,
    keywords: entry.tags,
    authors: [{ name: SITE_AUTHOR }],
    alternates: { canonical: url, ...(CONTENT_FEATURES.feeds ? { types: feedAlternateTypes() } : {}) },
    robots: entry.isDraft ? { index: false, follow: true, googleBot: { index: false, follow: true } } : { index: true, follow: true },
    openGraph: {
      type: 'article',
      url,
      title: entry.title,
      description: entry.excerpt,
      siteName: SITE_NAME,
      locale: SITE_LOCALE,
      publishedTime: entry.date,
      ...(entry.updated ? { modifiedTime: entry.updated } : {}),
      section: entry.category,
      tags: entry.tags,
      authors: [SITE_AUTHOR],
      ...(images ? { images } : {}),
    },
    twitter: {
      card: images ? 'summary_large_image' : 'summary',
      title: entry.title,
      description: entry.excerpt,
      ...(images ? { images: images.map((i) => i.url) } : {}),
    },
  };
}

/** Metadata for `app/content/<section>/[slug]` when the slug is a Markdown record; `{}` otherwise. */
export function getContentMetadata(section: ContentSection, slug: string): Metadata {
  const entry = getRecord(section, slug);
  return entry ? buildEntryMetadata(entry) : {};
}
