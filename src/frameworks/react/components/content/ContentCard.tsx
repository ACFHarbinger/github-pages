import React from 'react';
import Link from 'next/link';
import type { ContentCardItem } from '@/lib/content/listing';
import { DraftBadge } from './DraftBanner';

export interface ContentCardProps {
  item: ContentCardItem;
  /** Heading level of the title inside the card (default 3). */
  headingLevel?: 2 | 3 | 4;
  /** Show the section noun ("post", "report") for mixed lists such as tag pages. */
  showSection?: boolean;
}

function formatDate(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

/**
 * List card for a Markdown record or a legacy item. Server-renderable, no
 * client JS. The whole card is one link target via the title link.
 */
export default function ContentCard({ item, headingLevel = 3, showSection = false }: ContentCardProps) {
  const Heading = `h${headingLevel}` as 'h2' | 'h3' | 'h4';
  return (
    <article
      className="group relative rounded-xl border border-white/50 bg-white/70 p-6 shadow-sm transition-colors hover:border-blue-500/40 focus-within:border-blue-500/60 dark:border-white/10 dark:bg-slate-800/70"
      data-content-card={item.key}
      data-status={item.isDraft ? 'draft' : 'published'}
    >
      <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-500 dark:text-slate-400">
        {item.date ? <time dateTime={item.date}>{formatDate(item.date)}</time> : null}
        <span className="font-medium text-blue-700 dark:text-blue-300">{item.category}</span>
        {showSection ? <span className="capitalize">{item.sectionLabel}</span> : null}
        {item.readingTimeMinutes ? <span>{item.readingTimeMinutes} min read</span> : null}
        {item.isDraft ? <DraftBadge /> : null}
      </div>
      <Heading className="mb-2 font-display text-xl font-bold text-slate-900 dark:text-white">
        <Link
          href={item.href}
          className="underline-offset-4 after:absolute after:inset-0 after:rounded-xl hover:underline focus-visible:outline-none"
        >
          {item.title}
        </Link>
      </Heading>
      <p className="mb-4 text-slate-600 dark:text-slate-300">{item.excerpt}</p>
      {item.tags.length > 0 ? (
        <ul className="flex flex-wrap gap-2" aria-label="Tags">
          {item.tags.map((tag) => (
            <li
              key={tag}
              className="rounded-full border border-slate-300 px-3 py-0.5 text-xs text-slate-600 dark:border-slate-600 dark:text-slate-300"
            >
              {tag}
            </li>
          ))}
        </ul>
      ) : null}
    </article>
  );
}
