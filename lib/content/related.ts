import type { ContentEntry } from './loader';
import { getAllContent } from './loader';

/**
 * Related records for the "Related" block under an article.
 *
 * Baseline scoring (the discovery unit may refine it, e.g. with TF-IDF over
 * bodies or legacy items): shared tags weigh 3 each, the same category 2, the
 * same series 1. Published records rank above drafts at equal score; then
 * newer first. Records with a zero score are never returned.
 */

export interface RelatedOptions {
  limit?: number;
  /** Include drafts as candidates (default `true`; they still rank below published ones). */
  includeDrafts?: boolean;
}

export function relatedScore(a: ContentEntry, b: ContentEntry): number {
  const tags = new Set(a.tags.map((t) => t.toLowerCase()));
  const shared = b.tags.filter((t) => tags.has(t.toLowerCase())).length;
  let score = shared * 3;
  if (a.category.toLowerCase() === b.category.toLowerCase()) score += 2;
  if (a.frontmatter.series && a.frontmatter.series === b.frontmatter.series) score += 1;
  return score;
}

export function getRelatedContent(entry: ContentEntry, options: RelatedOptions = {}, candidates: readonly ContentEntry[] = getAllContent()): ContentEntry[] {
  const { limit = 3, includeDrafts = true } = options;
  return candidates
    .filter((c) => !(c.section === entry.section && c.slug === entry.slug))
    .filter((c) => includeDrafts || !c.isDraft)
    .map((c) => ({ c, score: relatedScore(entry, c) }))
    .filter(({ score }) => score > 0)
    .sort((x, y) => y.score - x.score || Number(x.c.isDraft) - Number(y.c.isDraft) || (x.c.date < y.c.date ? 1 : x.c.date > y.c.date ? -1 : 0))
    .slice(0, limit)
    .map(({ c }) => c);
}
