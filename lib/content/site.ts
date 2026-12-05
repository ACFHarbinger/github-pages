import type { ContentSection } from '@/src/interfaces/content';

/**
 * Site-wide constants for the content engine: absolute URLs (feeds, sitemap,
 * canonical links, OpenGraph), section labels and URL builders. Plain data and
 * pure functions only, so it is safe to import from server components, route
 * handlers and client components alike.
 */

/** Deployment basePath (matches `basePath` in `stack/next/next.config.js`). */
export const BASE_PATH = '/github-pages';

/** Origin of the deployed site (no trailing slash). */
export const SITE_ORIGIN = 'https://acfharbinger.github.io';

/** Absolute URL of the site root, including basePath (no trailing slash). */
export const SITE_URL = `${SITE_ORIGIN}${BASE_PATH}`;

export const SITE_NAME = 'ACF Harbinger';
export const SITE_TITLE = 'ACF Harbinger: research notes and interactive lab';
export const SITE_DESCRIPTION =
  'Notes, derivations and interactive demos on machine learning, deep and reinforcement learning, operations research and mathematical optimization.';
export const SITE_AUTHOR = 'ACFHarbinger';
export const SITE_LOCALE = 'en_US';
export const SITE_LANGUAGE = 'en';

/**
 * Feature switches the worker units flip when their routes exist, so the
 * foundation never links to a page that has not been built yet:
 * - `ogImages` (feeds-seo): `app/og/[section]/[file]/route.tsx` emits
 *   `/og/<section>/<slug>.png` for every record; enables `og:image`.
 * - `feeds` (feeds-seo): `/feed.xml` and `/atom.xml` exist; enables
 *   feed links in the article footer.
 * - `tagPages` (discovery): `/tags` and `/tags/<tagSlug>` exist; tags become links.
 * - `seriesPages` (discovery): `/series` and `/series/<slug>` exist; the series
 *   name in the article header becomes a link.
 */
export const CONTENT_FEATURES = {
  ogImages: true,
  feeds: true,
  tagPages: true,
  seriesPages: true,
} as const;

/** @deprecated use `CONTENT_FEATURES.ogImages`. */
export const OG_IMAGES_ENABLED: boolean = CONTENT_FEATURES.ogImages;
export const OG_IMAGE_SIZE = { width: 1200, height: 630 } as const;

export interface SectionInfo {
  section: ContentSection;
  /** Plural label for indexes and breadcrumbs ("Posts"). */
  label: string;
  /** Singular noun for one record ("post"). */
  singular: string;
  /** Index URL without basePath. */
  href: string;
  description: string;
}

export const SECTION_INFO: Record<ContentSection, SectionInfo> = {
  posts: { section: 'posts', label: 'Posts', singular: 'post', href: '/content/posts', description: 'Technical notes, explainers and derivations.' },
  reports: { section: 'reports', label: 'Reports', singular: 'report', href: '/content/reports', description: 'Long-form research reports.' },
  projects: { section: 'projects', label: 'Projects', singular: 'project', href: '/content/projects', description: 'Project write-ups.' },
  tools: { section: 'tools', label: 'Tools', singular: 'tool note', href: '/content/tools', description: 'Tool and workflow notes.' },
  media: { section: 'media', label: 'Media', singular: 'media note', href: '/content/media', description: 'Anime, film and television notes.' },
  about: { section: 'about', label: 'About', singular: 'page', href: '/content/about', description: 'About the author.' },
  other: { section: 'other', label: 'Other', singular: 'page', href: '/content/other', description: 'Miscellaneous essays.' },
};

/** Site-relative URL (without basePath) of a Markdown record. */
export function contentHref(section: ContentSection, slug: string): string {
  return `/content/${section}/${slug}`;
}

/**
 * Absolute URL for a site-relative path written WITHOUT basePath
 * (`/content/posts/x` -> `https://acfharbinger.github.io/github-pages/content/posts/x`).
 * Absolute URLs are returned unchanged.
 */
export function absoluteUrl(path = '/'): string {
  if (/^[a-z][a-z0-9+.-]*:/i.test(path) || path.startsWith('//')) return path;
  const normalized = path.startsWith('/') ? path : `/${path}`;
  if (normalized === '/') return `${SITE_URL}/`;
  if (normalized === BASE_PATH || normalized.startsWith(`${BASE_PATH}/`)) return `${SITE_ORIGIN}${normalized}`;
  return `${SITE_URL}${normalized}`;
}

/** Site-relative path (no basePath) of a record's OG image. */
export function ogImagePath(section: ContentSection, slug: string): string {
  return `/og/${section}/${slug}.png`;
}

/** Feed URLs (no basePath). */
export const FEED_PATHS = { rss: '/feed.xml', atom: '/atom.xml' } as const;

/**
 * `alternates.types` for feed autodiscovery (`<link rel="alternate">`), with
 * absolute URLs. Used by `app/content/layout.tsx` and by record metadata
 * (a page's own `alternates` replaces the layout's, so records repeat it).
 */
export function feedAlternateTypes(): Record<string, string> {
  return {
    'application/rss+xml': absoluteUrl(FEED_PATHS.rss),
    'application/atom+xml': absoluteUrl(FEED_PATHS.atom),
  };
}

/**
 * Kebab-case slug for a tag ("Reinforcement Learning" -> "reinforcement-learning",
 * "C++" -> "c-plus-plus", "3D" -> "3d"). Tag pages live at `/tags/<tagSlug>`.
 */
export function tagSlug(tag: string): string {
  return tag
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\+/g, ' plus ')
    .replace(/#/g, ' sharp ')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** URL (no basePath) of a tag page. */
export function tagHref(tag: string): string {
  return `/tags/${tagSlug(tag)}`;
}

/** URL (no basePath) of a series page. Series slugs are already kebab-case. */
export function seriesHref(series: string): string {
  return `/series/${series}`;
}
