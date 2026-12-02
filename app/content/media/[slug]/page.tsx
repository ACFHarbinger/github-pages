import React from 'react';
import type { Metadata } from 'next';
import { getContentMetadata } from '@/lib/content/metadata';
import { getSectionStaticParams } from '@/lib/content/routes';
import ContentArticlePage from '@/src/frameworks/react/components/content/ContentArticlePage';

interface PageProps {
  params: { slug: string };
}

export const dynamicParams = false;

// Markdown records in app/content/media/*.md (a placeholder param when there are none).
export function generateStaticParams() {
  return getSectionStaticParams('media');
}

export function generateMetadata({ params }: PageProps): Metadata {
  return getContentMetadata('media', params.slug);
}

export default function Page({ params }: PageProps) {
  return <ContentArticlePage section="media" slug={params.slug} />;
}
