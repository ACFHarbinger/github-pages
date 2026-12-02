import type { ContentSection } from '@/src/interfaces/content';
import { LEGACY_SLUGS } from './legacy';
import { getSectionSlugs } from './loader';

/**
 * `generateStaticParams` helpers for the `app/content/<section>/[slug]` routes.
 *
 * `output: "export"` refuses a dynamic route whose `generateStaticParams`
 * returns nothing, so a section without any page yet emits one placeholder
 * param (`EMPTY_SECTION_SLUG`) whose page calls `notFound()`. Feeds, sitemap
 * and indexes never list it.
 */
export const EMPTY_SECTION_SLUG = '__empty__';

export interface SlugParam {
  slug: string;
}

/** Legacy (pre-rendered HTML) slugs of a section, if it has any. */
export function getLegacySlugs(section: ContentSection): string[] {
  const legacy = (LEGACY_SLUGS as Partial<Record<ContentSection, ReadonlySet<string>>>)[section];
  return legacy ? [...legacy] : [];
}

export function isLegacySlug(section: ContentSection, slug: string): boolean {
  const legacy = (LEGACY_SLUGS as Partial<Record<ContentSection, ReadonlySet<string>>>)[section];
  return Boolean(legacy?.has(slug));
}

/**
 * Static params for a section route: the given legacy slugs (defaults to
 * `lib/content/legacy.ts`) followed by every Markdown slug (drafts included).
 * Never empty: returns `[{ slug: EMPTY_SECTION_SLUG }]` when there is nothing.
 */
export function getSectionStaticParams(section: ContentSection, legacySlugs: readonly string[] = getLegacySlugs(section)): SlugParam[] {
  const slugs = [...new Set([...legacySlugs, ...getSectionSlugs(section)])];
  if (slugs.length === 0) return [{ slug: EMPTY_SECTION_SLUG }];
  return slugs.map((slug) => ({ slug }));
}
