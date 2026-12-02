import type { PointerEvent as ReactPointerEvent } from 'react';
import type { Margin } from './types';

/** Pointer position relative to the SVG's top-left, corrected for CSS scaling. */
export function localPoint(event: ReactPointerEvent<SVGSVGElement>, width: number, height: number): { x: number; y: number } {
  const svg = event.currentTarget;
  const rect = svg.getBoundingClientRect();
  const sx = rect.width > 0 ? width / rect.width : 1;
  const sy = rect.height > 0 ? height / rect.height : 1;
  return { x: (event.clientX - rect.left) * sx, y: (event.clientY - rect.top) * sy };
}

/** Index of the value in an ascending array nearest to `target` (binary search). */
export function nearestIndex(sorted: ReadonlyArray<number>, target: number): number {
  if (sorted.length === 0) return -1;
  let lo = 0;
  let hi = sorted.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (sorted[mid] <= target) lo = mid;
    else hi = mid;
  }
  return Math.abs(sorted[lo] - target) <= Math.abs(sorted[hi] - target) ? lo : hi;
}

/** Approximate tick count for an axis of `length` px (≈ one tick per `spacing` px). */
export function tickCount(length: number, spacing: number): number {
  return Math.max(2, Math.min(10, Math.floor(length / spacing)));
}

export function innerSize(width: number, height: number, margin: Margin): { innerWidth: number; innerHeight: number } {
  return {
    innerWidth: Math.max(10, width - margin.left - margin.right),
    innerHeight: Math.max(10, height - margin.top - margin.bottom),
  };
}

/** `[min, max]` over finite numbers, padded when degenerate, optionally including zero. */
export function paddedExtent(values: Iterable<number>, includeZero = false): [number, number] {
  let lo = Infinity;
  let hi = -Infinity;
  for (const v of values) {
    if (!Number.isFinite(v)) continue;
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  if (!Number.isFinite(lo)) return [0, 1];
  if (includeZero) {
    lo = Math.min(lo, 0);
    hi = Math.max(hi, 0);
  }
  if (lo === hi) {
    const pad = Math.abs(lo) > 0 ? Math.abs(lo) * 0.1 : 1;
    return [lo - pad, hi + pad];
  }
  return [lo, hi];
}

/**
 * SVG path for a bar with a rounded data end (radius r) and a square end at
 * the baseline. `end` is the side that holds the data value.
 */
export function barPath(x: number, y: number, w: number, h: number, r: number, end: 'top' | 'bottom' | 'left' | 'right'): string {
  const width = Math.max(0, w);
  const height = Math.max(0, h);
  const rr = Math.max(0, Math.min(r, width / 2, height / 2));
  if (rr === 0 || width === 0 || height === 0) return `M${x},${y}h${width}v${height}h${-width}Z`;
  switch (end) {
    case 'top':
      return `M${x},${y + height}V${y + rr}Q${x},${y} ${x + rr},${y}H${x + width - rr}Q${x + width},${y} ${x + width},${y + rr}V${y + height}Z`;
    case 'bottom':
      return `M${x},${y}H${x + width}V${y + height - rr}Q${x + width},${y + height} ${x + width - rr},${y + height}H${x + rr}Q${x},${y + height} ${x},${y + height - rr}Z`;
    case 'right':
      return `M${x},${y}H${x + width - rr}Q${x + width},${y} ${x + width},${y + rr}V${y + height - rr}Q${x + width},${y + height} ${x + width - rr},${y + height}H${x}Z`;
    case 'left':
    default:
      return `M${x + width},${y}V${y + height}H${x + rr}Q${x},${y + height} ${x},${y + height - rr}V${y + rr}Q${x},${y} ${x + rr},${y}Z`;
  }
}
