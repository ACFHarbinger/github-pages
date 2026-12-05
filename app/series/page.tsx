import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { absoluteUrl } from '@/lib/content/site';
import { getAllSeriesOverviews } from '@/lib/content/taxonomy';
import SeriesSummary from '@/src/frameworks/react/components/content/discovery/SeriesSummary';
import '@/src/frameworks/react/components/content/discovery/discovery.css';

export const metadata: Metadata = {
  title: 'Series',
  description: 'Multi-part article series, listed in reading order.',
  alternates: { canonical: absoluteUrl('/series') },
};

export default function SeriesIndexPage() {
  const series = getAllSeriesOverviews();
  return (
    <div className="discovery mx-auto max-w-3xl space-y-8 pb-16">
      <header>
        <h1 className="font-display text-4xl font-bold text-slate-900 dark:text-white">Series</h1>
        <p className="mt-2 text-slate-600 dark:text-slate-400">Articles meant to be read in order. Dashed segments are parts still in draft.</p>
      </header>
      {series.length === 0 ? (
        <p className="text-slate-600 dark:text-slate-400">
          No series yet. Multi-part articles will be grouped here; in the meantime, browse the{' '}
          <Link href="/content/posts" className="text-blue-700 underline-offset-4 hover:underline dark:text-blue-300">
            posts
          </Link>
          .
        </p>
      ) : (
        series.map((s) => <SeriesSummary key={s.info.slug} series={s} />)
      )}
    </div>
  );
}
