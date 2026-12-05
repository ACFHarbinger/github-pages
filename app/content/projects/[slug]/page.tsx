import React from 'react';
import type { Metadata } from 'next';
import { getContentMetadata } from '@/lib/content/metadata';
import { getSectionStaticParams } from '@/lib/content/routes';
import ContentArticlePage from '@/src/frameworks/react/components/content/ContentArticlePage';

interface PageProps {
  params: Promise<{ slug: string }>;
}

export const dynamicParams = false;

// Markdown records in app/content/projects/*.md (a placeholder param when there are none).
export function generateStaticParams() {
  return getSectionStaticParams('projects');
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  return getContentMetadata('projects', slug);
}

export default async function Page({ params }: PageProps) {
  const { slug } = await params;
  return <ContentArticlePage section="projects" slug={slug} />;
}
