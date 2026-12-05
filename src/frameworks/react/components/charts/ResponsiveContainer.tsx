'use client';

import React, { useEffect, useRef, useState } from 'react';
import type { ReactNode, RefObject } from 'react';

export interface ContainerSize {
  width: number;
  height: number;
}

/**
 * Observes an element's content width with ResizeObserver. Falls back to a
 * one-off measurement (or `initialWidth` when layout reports 0, as in jsdom).
 * The observer is disconnected on unmount.
 */
export function useElementWidth(ref: RefObject<HTMLElement | null>, initialWidth = 640): number {
  const [width, setWidth] = useState(initialWidth);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const measured = Math.floor(node.getBoundingClientRect().width);
    if (measured > 0) setWidth(measured);
    if (typeof ResizeObserver === 'undefined') return;
    let frame = 0;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const next = Math.floor(entry.contentRect.width);
      if (next <= 0) return;
      // Coalesce bursts of resize notifications into one render per frame.
      if (typeof requestAnimationFrame === 'function') {
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(() => setWidth((w) => (Math.abs(w - next) >= 1 ? next : w)));
      } else {
        setWidth((w) => (Math.abs(w - next) >= 1 ? next : w));
      }
    });
    observer.observe(node);
    return () => {
      if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [ref]);

  return width;
}

export interface ResponsiveContainerProps {
  /** Render prop receiving the measured size. */
  children: (size: ContainerSize) => ReactNode;
  /** Fixed height in px. If omitted, height = width / aspectRatio. */
  height?: number;
  /** Width / height ratio used when `height` is not given (default 16/9). */
  aspectRatio?: number;
  minHeight?: number;
  maxHeight?: number;
  /** Narrowest width charts lay out for (default 240); narrower containers scroll horizontally. */
  minWidth?: number;
  /** Width used before measurement and in environments without layout (default 640). */
  initialWidth?: number;
  className?: string;
}

/** Measures its own width and renders `children({ width, height })`. */
export function ResponsiveContainer({
  children,
  height,
  aspectRatio = 16 / 9,
  minHeight = 160,
  maxHeight = 640,
  minWidth = 240,
  initialWidth = 640,
  className = '',
}: ResponsiveContainerProps) {
  const ref = useRef<HTMLDivElement>(null);
  const measured = useElementWidth(ref, initialWidth);
  const width = Math.max(minWidth, measured);
  const h = height ?? Math.min(maxHeight, Math.max(minHeight, Math.round(width / aspectRatio)));
  return (
    <div ref={ref} className={`relative w-full min-w-0 ${width > measured ? 'overflow-x-auto' : ''} ${className}`}>
      {children({ width, height: h })}
    </div>
  );
}
