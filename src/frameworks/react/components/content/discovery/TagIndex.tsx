import React from 'react';
import Link from 'next/link';
import type { TagInfo } from '@/lib/content/taxonomy';
import { tagWeight } from '@/lib/content/taxonomy';

export interface TagIndexProps {
  tags: readonly TagInfo[];
  /** `alpha` (default) or `count`. */
  order?: 'alpha' | 'count';
}

/**
 * Every tag as a link with its item count, sized by a log-scaled weight.
 * The count is visible and also part of the accessible name.
 */
export default function TagIndex({ tags, order = 'alpha' }: TagIndexProps) {
  if (tags.length === 0) {
    return <p className="text-slate-600 dark:text-slate-400">No tags yet. Tags appear here once a post, report or project lists them.</p>;
  }
  const max = Math.max(...tags.map((t) => t.count));
  const sorted = order === 'alpha' ? [...tags].sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' })) : tags;
  return (
    <ul className="tag-index" aria-label="All tags">
      {sorted.map((tag) => (
        <li key={tag.slug}>
          <Link href={tag.url} className="tag-index__link" data-weight={tagWeight(tag.count, max)}>
            <span>{tag.name}</span>
            <span className="tag-index__count">
              {tag.count}
              <span className="sr-only">{tag.count === 1 ? ' item' : ' items'}</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
