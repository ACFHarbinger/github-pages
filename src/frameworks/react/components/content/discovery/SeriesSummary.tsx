import React from 'react';
import Link from 'next/link';
import type { SeriesOverview } from '@/lib/content/taxonomy';
import { DraftBadge } from '../DraftBanner';
import SeriesProgress from './SeriesProgress';

export interface SeriesSummaryProps {
  series: SeriesOverview;
}

/** One series on the `/series` index: title, progress and its parts in order. */
export default function SeriesSummary({ series }: SeriesSummaryProps) {
  const headingId = `series-${series.info.slug}`;
  return (
    <section aria-labelledby={headingId} className="border-t border-slate-200 pt-6 dark:border-slate-700">
      <h2 id={headingId} className="font-display text-2xl font-bold text-slate-900 dark:text-white">
        <Link href={series.info.url} className="underline-offset-4 hover:underline">
          {series.info.title}
        </Link>
      </h2>
      <SeriesProgress parts={series.parts.map((p) => p.item)} className="mt-3" />
      <ol className="mt-4 list-decimal space-y-1 pl-6 text-slate-700 marker:text-slate-400 dark:text-slate-300">
        {series.parts.map(({ item }) => (
          <li key={item.key}>
            <Link href={item.href} className="text-blue-700 underline-offset-4 hover:underline dark:text-blue-300">
              {item.title}
            </Link>
            {item.isDraft ? (
              <>
                {' '}
                <DraftBadge />
              </>
            ) : null}
          </li>
        ))}
      </ol>
    </section>
  );
}
