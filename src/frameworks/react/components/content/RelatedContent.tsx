import React from 'react';
import Link from 'next/link';
import type { ContentEntry } from '@/lib/content/loader';
import { getRelatedContent } from '@/lib/content/related';
import { DraftBadge } from './DraftBanner';

export interface RelatedContentProps {
  entry: ContentEntry;
  limit?: number;
}

/**
 * "Related reading" block under an article. Uses `getRelatedContent`
 * (lib/content/related.ts); the discovery unit owns both files and may refine
 * the scoring. Renders nothing when there is no related record.
 */
export default function RelatedContent({ entry, limit = 3 }: RelatedContentProps) {
  const related = getRelatedContent(entry, { limit });
  if (related.length === 0) return null;
  const headingId = `related-${entry.slug}`;
  return (
    <section className="related" aria-labelledby={headingId}>
      <h2 id={headingId} className="mb-3 font-display text-lg font-bold">
        Related reading
      </h2>
      <ul className="grid gap-3">
        {related.map((item) => (
          <li key={item.url} className="rounded-lg border border-slate-200 p-3 dark:border-slate-700">
            <Link href={item.url} className="font-medium text-blue-700 underline-offset-4 hover:underline dark:text-blue-300">
              {item.title}
            </Link>{' '}
            {item.isDraft ? <DraftBadge /> : null}
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{item.excerpt}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
