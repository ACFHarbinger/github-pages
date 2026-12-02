'use client';

import React, { useEffect, useState } from 'react';

type Wrapper = React.ComponentType<{ children: React.ReactNode }>;

/*
 * Route transitions that cost nothing in initial JS:
 * - The first page a visitor lands on is never animated, so its server HTML is
 *   visible without JS and nothing from framer-motion is in the initial load.
 * - After that page has mounted, the framer-motion wrapper (MotionPage) is
 *   fetched when the browser is idle. Later client navigations remount this
 *   component (app/template.tsx) and use it if it has arrived.
 * - Under prefers-reduced-motion the wrapper is never fetched or used.
 */
let hasMountedOnce = false;
let MotionWrapper: Wrapper | null = null;
let loading: Promise<void> | null = null;

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function loadMotionWrapper(): Promise<void> {
  if (!loading) {
    loading = import('./MotionPage')
      .then((module) => {
        MotionWrapper = module.default;
      })
      .catch(() => {
        loading = null;
      });
  }
  return loading;
}

/** Test helper. */
export function resetPageTransitionState(): void {
  hasMountedOnce = false;
  MotionWrapper = null;
  loading = null;
}

export default function PageTransition({ children }: { children: React.ReactNode }) {
  // Decided once per mount; the first mount (hydration) is always static.
  const [Wrapper] = useState<Wrapper | null>(() => (hasMountedOnce && !prefersReducedMotion() ? MotionWrapper : null));

  useEffect(() => {
    hasMountedOnce = true;
    if (MotionWrapper || prefersReducedMotion()) return;
    const idle = (window as Window & { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number }).requestIdleCallback;
    if (idle) {
      const handle = idle(() => void loadMotionWrapper(), { timeout: 4000 });
      return () => window.cancelIdleCallback?.(handle);
    }
    const timer = window.setTimeout(() => void loadMotionWrapper(), 2000);
    return () => window.clearTimeout(timer);
  }, []);

  return Wrapper ? <Wrapper>{children}</Wrapper> : <>{children}</>;
}
