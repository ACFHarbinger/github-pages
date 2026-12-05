import React from 'react';
import type { TocItem } from '@/lib/content/plugins/rehypeContent';

export interface TableOfContentsProps {
  items: readonly TocItem[];
  /** Distinguishes the two instances (sidebar and mobile) for `aria-labelledby`. */
  idPrefix: string;
  title?: string;
}

/**
 * Static table of contents (no JS). `item.html` is trusted build-time output
 * of the renderer (heading content with KaTeX, links stripped).
 */
export default function TableOfContents({ items, idPrefix, title = 'On this page' }: TableOfContentsProps) {
  if (items.length === 0) return null;
  const headingId = `${idPrefix}-toc-title`;
  return (
    <nav className="toc" aria-labelledby={headingId}>
      <p className="toc__title" id={headingId}>
        {title}
      </p>
      <ol>
        {items.map((item) => (
          <li key={item.id} className={`toc__item--${item.depth}`}>
            <a href={`#${item.id}`} dangerouslySetInnerHTML={{ __html: item.html }} />
          </li>
        ))}
      </ol>
    </nav>
  );
}
