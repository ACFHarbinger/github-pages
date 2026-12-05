'use client';

import React, { useId } from 'react';
import type { ColorFn } from './colorScales';
import { formatNumber } from '../format';

export interface ColorLegendProps {
  /** The same function the heatmap uses. */
  color: ColorFn;
  /** `[min, max]`, or `[min, mid, max]` for a diverging scale. */
  domain: readonly number[];
  /** What the colour encodes, e.g. "Attention weight". */
  label: string;
  format?: (value: number) => string;
  width?: number;
}

/** Gradient bar with end (and midpoint) labels for a continuous colour scale. */
export default function ColorLegend({ color, domain, label, format = (v) => formatNumber(v), width = 160 }: ColorLegendProps) {
  const gradientId = `${useId().replace(/:/g, '')}-ramp`;
  const lo = domain[0];
  const hi = domain[domain.length - 1];
  const stops = Array.from({ length: 11 }, (_, i) => lo + ((hi - lo) * i) / 10);
  const ticks = domain.length >= 3 ? [lo, domain[1], hi] : [lo, hi];
  const height = 8;

  return (
    <figure className="inline-flex flex-col gap-1 text-xs text-slate-600 dark:text-slate-300">
      <figcaption>{label}</figcaption>
      <svg width={width} height={height + 16} role="img" aria-label={`${label}: colour scale from ${format(lo)} to ${format(hi)}`}>
        <defs>
          <linearGradient id={gradientId} x1="0" x2="1" y1="0" y2="0">
            {stops.map((v, i) => (
              <stop key={i} offset={`${i * 10}%`} stopColor={color(v)} />
            ))}
          </linearGradient>
        </defs>
        <rect x={0} y={0} width={width} height={height} rx={2} fill={`url(#${gradientId})`} />
        {ticks.map((t, i) => {
          const x = hi === lo ? 0 : ((t - lo) / (hi - lo)) * width;
          const anchor = i === 0 ? 'start' : i === ticks.length - 1 ? 'end' : 'middle';
          return (
            <text key={i} x={x} y={height + 12} textAnchor={anchor} fill="currentColor" style={{ fontSize: 10, fontVariantNumeric: 'tabular-nums' }}>
              {format(t)}
            </text>
          );
        })}
      </svg>
    </figure>
  );
}
