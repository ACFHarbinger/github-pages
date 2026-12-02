import React from 'react';
import { notFound } from 'next/navigation';
import type { ContentSection } from '@/src/interfaces/content';
import { getRecord } from '@/lib/content/loader';
import { renderEntry } from '@/lib/content/render';
import { getSeriesNavigation } from '@/lib/content/series';
import ArticleLayout from './ArticleLayout';
import RelatedContent from './RelatedContent';

export interface ContentArticlePageProps {
  section: ContentSection;
  slug: string;
  /** Related block; defaults to `<RelatedContent entry={entry} />`. Pass `null` to hide it. */
  related?: React.ReactNode;
  footer?: React.ReactNode;
}

/**
 * Async server component used by every `app/content/<section>/[slug]` route
 * for Markdown records: loads, renders (cached per build) and lays out the
 * record. Calls `notFound()` when there is no Markdown record for the slug.
 */
export default async function ContentArticlePage({ section, slug, related, footer }: ContentArticlePageProps) {
  const entry = getRecord(section, slug);
  if (!entry) notFound();
  const rendered = await renderEntry(entry);
  return <ArticleLayout entry={entry} rendered={rendered} series={getSeriesNavigation(entry)} related={related === undefined ? <RelatedContent entry={entry} /> : related} footer={footer} />;
}
