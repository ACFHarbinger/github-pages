import React from 'react';
import Link from 'next/link';
import { CONTENT_FEATURES, tagHref } from '@/lib/content/site';

export interface TagListProps {
  tags: readonly string[];
  /** Link tags to `/tags/<slug>`; defaults to `CONTENT_FEATURES.tagPages`. */
  linked?: boolean;
  className?: string;
}

/** Tags of a record; links to tag pages once they exist. */
export default function TagList({ tags, linked = CONTENT_FEATURES.tagPages, className = '' }: TagListProps) {
  if (tags.length === 0) return null;
  return (
    <ul className={`tag-list ${className}`.trim()} aria-label="Tags">
      {tags.map((tag) => (
        <li key={tag}>
          {linked ? (
            <Link href={tagHref(tag)} className="tag-list__tag">
              {tag}
            </Link>
          ) : (
            <span className="tag-list__tag">{tag}</span>
          )}
        </li>
      ))}
    </ul>
  );
}
