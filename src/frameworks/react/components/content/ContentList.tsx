import React from 'react';
import type { ContentCardItem } from '@/lib/content/listing';
import ContentCard from './ContentCard';

export interface ContentListProps {
  items: readonly ContentCardItem[];
  headingLevel?: 2 | 3 | 4;
  showSection?: boolean;
  /** Rendered when `items` is empty. */
  empty?: React.ReactNode;
  className?: string;
}

/** A vertical list of `ContentCard`s (section indexes, tag and series pages). */
export default function ContentList({ items, headingLevel = 3, showSection = false, empty = null, className = 'grid gap-6' }: ContentListProps) {
  if (items.length === 0) return <>{empty}</>;
  return (
    <ul className={className} role="list">
      {items.map((item) => (
        <li key={item.key}>
          <ContentCard item={item} headingLevel={headingLevel} showSection={showSection} />
        </li>
      ))}
    </ul>
  );
}
