'use client';

import React, { useLayoutEffect, useRef, useState, type CanvasHTMLAttributes, type ReactNode } from 'react';

export interface CanvasSize {
  /** CSS pixels. Draw in these units; the context is already scaled by `dpr`. */
  width: number;
  height: number;
  dpr: number;
}

export interface CanvasLayerProps extends Omit<CanvasHTMLAttributes<HTMLCanvasElement>, 'width' | 'height' | 'children'> {
  width: number;
  height: number;
  /**
   * Paint the whole frame. Called after mount and whenever `draw`, `width` or
   * `height` change, so memoise it (`useCallback`) on the data it reads.
   */
  draw: (ctx: CanvasRenderingContext2D, size: CanvasSize) => void;
  /** Accessible name. Without it the canvas is decorative (`aria-hidden`); give the data a text path elsewhere. */
  label?: string;
  /** Rendered instead of the canvas when a 2D context is unavailable. */
  fallback?: ReactNode;
  /** Cap on device pixel ratio (default 2) to bound memory on dense screens. */
  maxDpr?: number;
}

/**
 * HiDPI-aware Canvas 2D layer for dense rasters (decision boundaries, image
 * convolutions, large grids). Event-driven: it repaints only when inputs
 * change, never in a loop of its own.
 */
export default function CanvasLayer({ width, height, draw, label, fallback = null, maxDpr = 2, style, ...rest }: CanvasLayerProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [unsupported, setUnsupported] = useState(false);

  // Layout, not a passive effect: a missing 2D context must swap in the
  // fallback before paint so the empty canvas does not flash.
  useLayoutEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx = canvas.getContext('2d');
    } catch {
      ctx = null;
    }
    if (!ctx) {
      setUnsupported(true);
      return;
    }
    const dpr = Math.min(maxDpr, typeof window !== 'undefined' && window.devicePixelRatio > 0 ? window.devicePixelRatio : 1);
    const pxW = Math.max(1, Math.round(width * dpr));
    const pxH = Math.max(1, Math.round(height * dpr));
    if (canvas.width !== pxW) canvas.width = pxW;
    if (canvas.height !== pxH) canvas.height = pxH;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    draw(ctx, { width, height, dpr });
  }, [draw, width, height, maxDpr]);

  if (unsupported) return <>{fallback}</>;

  return (
    <canvas
      ref={ref}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      style={{ width, height, display: 'block', ...style }}
      {...rest}
    />
  );
}
