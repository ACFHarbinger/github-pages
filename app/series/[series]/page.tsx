import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { absoluteUrl } from '@/lib/content/site';
import { EMPTY_TAXONOMY_PARAM, getSeriesOverview, getSeriesStaticParams } from '@/lib/content/taxonomy';
import TagList from '@/src/frameworks/react/components/content/TagList';
import SeriesProgress from '@/src/frameworks/react/components/content/discovery/SeriesProgress';
import SeriesRoute from '@/src/frameworks/react/components/content/discovery/SeriesRoute';
import '@/src/frameworks/react/components/content/discovery/discovery.css';

interface PageProps {
  params: Promise<{ series: string }>;
}

export const dynamicParams = false;

// Every series slug in the Markdown front matter (a placeholder when there are none).
export function generateStaticParams() {
  return getSeriesStaticParams();
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { series: seriesSlug } = await params;
  const series = seriesSlug === EMPTY_TAXONOMY_PARAM ? undefined : getSeriesOverview(seriesSlug);
  if (!series) return { robots: { index: false, follow: true } };
  return {
    title: `${series.info.title} (series)`,
    description: `A ${series.total}-part series: ${series.parts.map((p) => p.item.title).join('; ')}.`,
    alternates: { canonical: absoluteUrl(series.info.url) },
    ...(series.publishedCount === 0 ? { robots: { index: false, follow: true } } : {}),
  };
}

export default async function SeriesPage({ params }: PageProps) {
  const { series: seriesSlug } = await params;
  const series = seriesSlug === EMPTY_TAXONOMY_PARAM ? undefined : getSeriesOverview(seriesSlug);
  if (!series) notFound();
  const first = series.parts[0]?.item;
  return (
    <div className="discovery mx-auto max-w-3xl space-y-8 pb-16">
      <header>
        <p className="text-sm">
          <Link href="/series" className="text-blue-700 underline-offset-4 hover:underline dark:text-blue-300">
            All series
          </Link>
        </p>
        <h1 className="mt-2 font-display text-4xl font-bold text-slate-900 dark:text-white">{series.info.title}</h1>
        <p className="mt-2 text-slate-600 dark:text-slate-400">
          A {series.total}-part series, in reading order.
          {first ? (
            <>
              {' '}
              <Link href={first.href} className="text-blue-700 underline underline-offset-4 hover:decoration-2 dark:text-blue-300">
                Start with part 1
              </Link>
              .
            </>
          ) : null}
        </p>
        <SeriesProgress parts={series.parts.map((p) => p.item)} className="mt-4" />
        {series.tags.length > 0 ? <TagList tags={series.tags} className="mt-4" /> : null}
      </header>
      <SeriesRoute parts={series.parts} />
    </div>
  );
}
