import React from 'react';
import type { ChartTheme } from '../theme';
import { seriesColor } from '../theme';

export interface LegendEntry {
  id: string;
  label: string;
  /** Categorical slot (0-7) or an explicit colour. */
  color: number | string;
  /** Key shape: a short line for line charts, a square for bars/areas/points. */
  shape?: 'line' | 'square' | 'dot';
  dashed?: boolean;
}

export interface SeriesLegendProps {
  entries: readonly LegendEntry[];
  theme: ChartTheme;
  /** Accessible name for the list. */
  label?: string;
}

/** Legend for two or more series. Text stays in text colours; the key carries the hue. */
export default function SeriesLegend({ entries, theme, label = 'Legend' }: SeriesLegendProps) {
  if (entries.length === 0) return null;
  return (
    <ul aria-label={label} className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
      {entries.map((entry) => {
        const color = typeof entry.color === 'number' ? seriesColor(theme, entry.color) : entry.color;
        return (
          <li key={entry.id} className="inline-flex items-center gap-1.5">
            <svg width={16} height={10} aria-hidden="true">
              {entry.shape === 'square' ? (
                <rect x={3} y={0} width={10} height={10} rx={2} fill={color} />
              ) : entry.shape === 'dot' ? (
                <circle cx={8} cy={5} r={4} fill={color} />
              ) : (
                <line x1={0} x2={16} y1={5} y2={5} stroke={color} strokeWidth={2} strokeLinecap="round" strokeDasharray={entry.dashed ? '4 3' : undefined} />
              )}
            </svg>
            {entry.label}
          </li>
        );
      })}
    </ul>
  );
}
