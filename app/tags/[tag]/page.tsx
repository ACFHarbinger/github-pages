import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { absoluteUrl } from '@/lib/content/site';
import { EMPTY_TAXONOMY_PARAM, getTag, getTagStaticParams } from '@/lib/content/taxonomy';
import ContentList from '@/src/frameworks/react/components/content/ContentList';
import '@/src/frameworks/react/components/content/discovery/discovery.css';

interface PageProps {
  params: Promise<{ tag: string }>;
}

export const dynamicParams = false;

// Every tag slug across Markdown records and legacy items (a placeholder when there are none).
export function generateStaticParams() {
  return getTagStaticParams();
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { tag: tagSlug } = await params;
  const tag = tagSlug === EMPTY_TAXONOMY_PARAM ? undefined : getTag(tagSlug);
  if (!tag) return { robots: { index: false, follow: true } };
  return {
    title: `Tagged ${tag.name}`,
    description: `${tag.count} ${tag.count === 1 ? 'page' : 'pages'} tagged ${tag.name}.`,
    alternates: { canonical: absoluteUrl(tag.url) },
    // A tag that only lists drafts should not be indexed.
    ...(tag.publishedCount === 0 ? { robots: { index: false, follow: true } } : {}),
  };
}

export default async function TagPage({ params }: PageProps) {
  const { tag: tagSlug } = await params;
  const tag = tagSlug === EMPTY_TAXONOMY_PARAM ? undefined : getTag(tagSlug);
  if (!tag) notFound();
  return (
    <div className="discovery mx-auto max-w-3xl space-y-8 pb-16">
      <header>
        <p className="text-sm">
          <Link href="/tags" className="text-blue-700 underline-offset-4 hover:underline dark:text-blue-300">
            All tags
          </Link>
        </p>
        <h1 className="mt-2 font-display text-4xl font-bold text-slate-900 dark:text-white">{tag.name}</h1>
        <p className="mt-2 text-slate-600 dark:text-slate-400">
          {tag.count} {tag.count === 1 ? 'page' : 'pages'}, newest first
          {tag.draftCount > 0 ? `; ${tag.draftCount} ${tag.draftCount === 1 ? 'is a draft' : 'are drafts'} pending author review` : ''}.
        </p>
      </header>
      <ContentList items={tag.items} headingLevel={2} showSection />
    </div>
  );
}
