'use client';

import { useCallback, useEffect, useState } from 'react';

export interface UseInViewOptions {
  /** IntersectionObserver root margin (default `'200px'`, i.e. "about to be visible"). */
  rootMargin?: string;
  /** Value used when IntersectionObserver is unavailable (default `true`). */
  fallback?: boolean;
}

/**
 * Tracks whether an element is in (or near) the viewport. Returns a callback
 * ref and the current visibility. LIGHT: no three.js import.
 *
 * `SceneShell` uses it to create the WebGL context only once the scene is
 * near the viewport and to stop rendering (`frameloop="never"`) off-screen.
 * Don't use it to decide whether to *load* a 3D bundle on the home page;
 * that must wait for explicit intent.
 */
export function useInView<T extends Element>(options: UseInViewOptions = {}): [(node: T | null) => void, boolean] {
  const { rootMargin = '200px', fallback = true } = options;
  const [node, setNode] = useState<T | null>(null);
  const [inView, setInView] = useState(false);

  useEffect(() => {
    if (!node) return;
    if (typeof IntersectionObserver === 'undefined') {
      setInView(fallback);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[entries.length - 1];
        if (entry) setInView(entry.isIntersecting);
      },
      { rootMargin },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [node, rootMargin, fallback]);

  const ref = useCallback((element: T | null) => setNode(element), []);
  return [ref, inView];
}
