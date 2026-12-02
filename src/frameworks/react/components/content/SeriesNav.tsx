import React from 'react';
import Link from 'next/link';
import type { SeriesNavigation } from '@/lib/content/series';
import { CONTENT_FEATURES } from '@/lib/content/site';
import { DraftBadge } from './DraftBanner';

export interface SeriesNavProps {
  nav: SeriesNavigation;
}

/** Series box under an article: every part, with previous/next links. */
export default function SeriesNav({ nav }: SeriesNavProps) {
  const { series, index, total, prev, next } = nav;
  const headingId = `series-${series.slug}-title`;
  return (
    <nav className="series-nav" aria-labelledby={headingId}>
      <p className="series-nav__heading" id={headingId}>
        Part {index + 1} of {total} in{' '}
        {CONTENT_FEATURES.seriesPages ? <Link href={series.url}>{series.title}</Link> : series.title}
      </p>
      <ol className="series-nav__parts">
        {series.entries.map((entry, i) => (
          <li key={entry.url}>
            {i === index ? (
              <span aria-current="page">{entry.title}</span>
            ) : (
              <Link href={entry.url}>{entry.title}</Link>
            )}
            {entry.isDraft ? (
              <>
                {' '}
                <DraftBadge />
              </>
            ) : null}
          </li>
        ))}
      </ol>
      {prev || next ? (
        <div className="series-nav__pager">
          {prev ? (
            <Link href={prev.url} className="series-nav__link series-nav__link--prev" rel="prev">
              <span className="series-nav__dir">Previous part</span>
              {prev.title}
            </Link>
          ) : null}
          {next ? (
            <Link href={next.url} className="series-nav__link series-nav__link--next" rel="next">
              <span className="series-nav__dir">Next part</span>
              {next.title}
            </Link>
          ) : null}
        </div>
      ) : null}
    </nav>
  );
}
