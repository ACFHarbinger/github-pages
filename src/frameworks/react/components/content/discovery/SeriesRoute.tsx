import React from 'react';
import Link from 'next/link';
import type { SeriesPart } from '@/lib/content/taxonomy';
import { DraftBadge } from '../DraftBanner';

export interface SeriesRouteProps {
  parts: readonly SeriesPart[];
}

function formatDate(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

/** Parts of a series in reading order, drawn as numbered stops on a line. */
export default function SeriesRoute({ parts }: SeriesRouteProps) {
  if (parts.length === 0) return <p className="text-slate-600 dark:text-slate-400">This series has no parts yet.</p>;
  return (
    <ol className="series-route" aria-label="Parts in reading order">
      {parts.map(({ position, item }) => (
        <li key={item.key} className="series-route__part" data-status={item.isDraft ? 'draft' : 'published'}>
          <span className="series-route__stop" aria-hidden="true">
            {position}
          </span>
          <div className="min-w-0 pt-1">
            <h2 className="font-display text-lg font-bold leading-snug text-slate-900 dark:text-white">
              <span className="sr-only">{`Part ${position}: `}</span>
              <Link href={item.href} className="underline-offset-4 hover:underline focus-visible:rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600">
                {item.title}
              </Link>
            </h2>
            <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-500 dark:text-slate-400">
              {item.date ? <time dateTime={item.date}>{formatDate(item.date)}</time> : null}
              {item.readingTimeMinutes ? <span>{item.readingTimeMinutes} min read</span> : null}
              {item.isDraft ? <DraftBadge /> : null}
            </p>
            <p className="mt-2 max-w-prose text-slate-600 dark:text-slate-300">{item.excerpt}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}
