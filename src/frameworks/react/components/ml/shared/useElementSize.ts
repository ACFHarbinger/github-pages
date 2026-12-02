'use client';

import { useEffect, useState, type RefObject } from 'react';

export interface ElementSize {
  width: number;
  height: number;
}

/**
 * Content-box size of `ref`, tracked with ResizeObserver. Returns `fallback`
 * until measured, and keeps it where ResizeObserver is missing (jsdom).
 */
export function useElementSize<T extends HTMLElement>(ref: RefObject<T>, fallback: ElementSize = { width: 480, height: 300 }): ElementSize {
  const [size, setSize] = useState<ElementSize>(fallback);

  useEffect(() => {
    const node = ref.current;
    if (!node || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver((entries) => {
      const box = entries[0]?.contentRect;
      if (!box || box.width === 0) return;
      setSize((prev) =>
        Math.round(prev.width) === Math.round(box.width) && Math.round(prev.height) === Math.round(box.height)
          ? prev
          : { width: box.width, height: box.height },
      );
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [ref]);

  return size;
}
