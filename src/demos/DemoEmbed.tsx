'use client';

import Link from 'next/link';
import React, { Component, Suspense, lazy, useEffect, useRef, useState } from 'react';
import type { ComponentType, LazyExoticComponent, ReactNode } from 'react';
import { DEMO_CATALOG, isDemoId } from './catalog';
import { DEMO_LOADERS } from './registry';
import type { DemoId, DemoProps } from './types';

const lazyCache = new Map<DemoId, LazyExoticComponent<ComponentType<DemoProps>>>();

function getLazyDemo(id: DemoId): LazyExoticComponent<ComponentType<DemoProps>> | null {
  const loader = DEMO_LOADERS[id];
  if (!loader) return null;
  let cached = lazyCache.get(id);
  if (!cached) {
    cached = lazy(loader);
    lazyCache.set(id, cached);
  }
  return cached;
}

class DemoErrorBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export interface DemoEmbedProps {
  /** Demo id from `DEMO_CATALOG`; unknown ids render a visible notice instead of throwing. */
  id: string;
  mode?: DemoProps['mode'];
  preset?: string;
  params?: Readonly<Record<string, string>>;
}

/**
 * Mounts a catalog demo with a static fallback first: the fallback (title,
 * summary, link to `/lab/<id>`) is what static HTML, crawlers and no-JS
 * visitors get. The interactive component is code-split, never prerendered,
 * and only loaded after mount once the embed scrolls near the viewport
 * (immediately after mount in `full` mode).
 */
export default function DemoEmbed({ id, mode = 'embed', preset, params }: DemoEmbedProps) {
  const ref = useRef<HTMLElement | null>(null);
  // Always start with the static fallback so prerendered HTML never contains
  // (or executes) the interactive demo; demos are client-only by contract.
  const [visible, setVisible] = useState(false);
  const known = isDemoId(id);

  useEffect(() => {
    if (visible || !known) return;
    const node = ref.current;
    if (mode === 'full' || !node || typeof IntersectionObserver === 'undefined') {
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
      { rootMargin: '200px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [visible, known, mode]);

  if (!known) {
    return (
      <aside role="note" className="demo-embed demo-embed--unknown" data-demo-id={id}>
        Unknown demo <code>{id}</code>.
      </aside>
    );
  }

  const entry = DEMO_CATALOG[id];
  const LazyDemo = getLazyDemo(id);
  const fallback = (
    <div className="demo-embed__fallback">
      <p className="demo-embed__summary">{entry.summary}</p>
      {LazyDemo ? null : <p className="demo-embed__status">The interactive version is not available yet.</p>}
      {mode === 'embed' ? (
        <p>
          <Link href={`/lab/${id}`}>Open {entry.title} in the Lab</Link>
        </p>
      ) : null}
    </div>
  );

  return (
    <figure ref={ref} className={`demo-embed demo-embed--${mode}`} data-demo-id={id} aria-label={entry.title}>
      {mode === 'embed' ? <figcaption className="demo-embed__title">{entry.title}</figcaption> : null}
      {LazyDemo && visible ? (
        <DemoErrorBoundary fallback={fallback}>
          <Suspense fallback={fallback}>
            <LazyDemo mode={mode} preset={preset} params={params} />
          </Suspense>
        </DemoErrorBoundary>
      ) : (
        fallback
      )}
    </figure>
  );
}
