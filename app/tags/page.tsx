import React from 'react';
import type { Metadata } from 'next';
import { absoluteUrl } from '@/lib/content/site';
import { getAllTags } from '@/lib/content/taxonomy';
import TagIndex from '@/src/frameworks/react/components/content/discovery/TagIndex';
import '@/src/frameworks/react/components/content/discovery/discovery.css';

export const metadata: Metadata = {
  title: 'Tags',
  description: 'Every topic tag on the site, with the posts, reports and projects filed under it.',
  alternates: { canonical: absoluteUrl('/tags') },
};

export default function TagsPage() {
  const tags = getAllTags();
  const items = new Set(tags.flatMap((t) => t.items.map((i) => i.key))).size;
  return (
    <div className="discovery mx-auto max-w-3xl space-y-8 pb-16">
      <header>
        <h1 className="font-display text-4xl font-bold text-slate-900 dark:text-white">Tags</h1>
        <p className="mt-2 text-slate-600 dark:text-slate-400">
          {tags.length} {tags.length === 1 ? 'topic' : 'topics'} across {items} {items === 1 ? 'page' : 'pages'}. Larger names have more pages; the
          number is the count.
        </p>
      </header>
      <TagIndex tags={tags} />
    </div>
  );
}
