import type { ContentSection } from '@/src/interfaces/content';
import type { ContentEntry } from '@/lib/content/loader';

/** Build an in-memory ContentEntry for discovery tests (no files on disk). */
export function syntheticEntry(
  section: ContentSection,
  slug: string,
  fields: Partial<Pick<ContentEntry, 'title' | 'excerpt' | 'category' | 'tags' | 'date' | 'body'>> & {
    draft?: boolean;
    series?: string;
    seriesOrder?: number;
  } = {},
): ContentEntry {
  const { draft = false, series, seriesOrder, ...rest } = fields;
  const title = rest.title ?? slug;
  const base = {
    section,
    slug,
    url: `/content/${section}/${slug}`,
    title,
    excerpt: rest.excerpt ?? `Excerpt of ${title}.`,
    category: rest.category ?? 'General',
    tags: rest.tags ?? ['General'],
    date: rest.date ?? '2026-01-01',
    body: rest.body ?? '',
    status: draft ? 'draft' : 'published',
    isDraft: draft,
    readingTimeMinutes: 1,
    wordCount: 10,
    frontmatter: {
      title,
      date: rest.date ?? '2026-01-01',
      category: rest.category ?? 'General',
      tags: rest.tags ?? ['General'],
      excerpt: rest.excerpt ?? `Excerpt of ${title}.`,
      status: draft ? 'draft' : 'published',
      ...(series ? { series } : {}),
      ...(seriesOrder !== undefined ? { seriesOrder } : {}),
    },
  };
  return base as unknown as ContentEntry;
}
