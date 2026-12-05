'use client';

import React, { useEffect, useRef, useState } from 'react';

interface LazyIslandProps {
  /** The real island, usually a `next/dynamic` component with `ssr: false`. */
  children: React.ReactNode;
  /** Static stand-in of the same size, rendered on the server and until visible. */
  placeholder: React.ReactNode;
  /** How far ahead of the viewport to start loading. */
  rootMargin?: string;
  className?: string;
}

/**
 * Renders `placeholder` until the slot nears the viewport, then mounts
 * `children`. Combined with `next/dynamic`, the island's code is requested
 * only after visibility, keeping it out of the page's initial JS. Without
 * IntersectionObserver the island mounts immediately.
 */
export default function LazyIsland({ children, placeholder, rootMargin = '300px 0px', className }: LazyIslandProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (visible) return;
    const element = ref.current;
    if (!element || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [visible, rootMargin]);

  return (
    <div ref={ref} className={className} data-island={visible ? 'mounted' : 'pending'}>
      {visible ? children : placeholder}
    </div>
  );
}

interface IslandPlaceholderProps {
  title: string;
  description: string;
  /** Heading level the real island uses, so the outline is the same without JS. */
  headingLevel?: 2 | 3;
  /** Classes for a media box that reserves the island's visual area (e.g. `aspect-video`). */
  media?: string;
  className?: string;
  minHeight?: string;
}

/** Static, same-size stand-in for a lazily loaded island. */
export function IslandPlaceholder({ title, description, headingLevel = 3, media, className = '', minHeight }: IslandPlaceholderProps) {
  const Heading = headingLevel === 2 ? 'h2' : 'h3';
  return (
    <div className={`island-placeholder p-5 ${className}`} style={minHeight ? { minHeight } : undefined}>
      <Heading className="text-lg font-semibold text-ink">{title}</Heading>
      <p className="mt-1 text-sm">{description}</p>
      {media ? <div aria-hidden="true" className={`mt-4 w-full rounded-lg border border-line bg-sunken/60 ${media}`} /> : null}
    </div>
  );
}
