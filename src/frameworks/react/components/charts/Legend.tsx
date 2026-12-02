import React from 'react';
import type { ChartTheme } from './theme';
import { seriesColor } from './theme';
import { SeriesSymbol, symbolForSlot } from './symbols';

export type LegendKey = 'line' | 'rect' | 'symbol';

export interface LegendItem {
  id: string;
  label: string;
  /** Categorical slot (stable per entity; never its rank among visible series). */
  slot: number;
}

export interface ChartLegendProps {
  items: ReadonlyArray<LegendItem>;
  theme: ChartTheme;
  /** Mirror the mark: line for lines, rect for bars/areas, symbol for dots. */
  keyShape?: LegendKey;
  /** If given, items become toggle buttons (aria-pressed) that show/hide series. */
  hidden?: ReadonlySet<string>;
  onToggle?: (id: string) => void;
  className?: string;
  /** Accessible name for the legend list. */
  ariaLabel?: string;
}

function LegendSwatch({ slot, theme, keyShape }: { slot: number; theme: ChartTheme; keyShape: LegendKey }) {
  const fill = seriesColor(theme, slot);
  return (
    <svg width={18} height={12} viewBox="0 0 18 12" aria-hidden="true" className="shrink-0">
      {keyShape === 'line' ? (
        <>
          <line x1={1} x2={17} y1={6} y2={6} stroke={fill} strokeWidth={2} strokeLinecap="round" />
          <SeriesSymbol name={symbolForSlot(slot)} x={9} y={6} size={8} fill={fill} stroke={theme.surface} strokeWidth={1.5} />
        </>
      ) : keyShape === 'rect' ? (
        <rect x={3} y={0} width={12} height={12} rx={2} fill={fill} />
      ) : (
        <SeriesSymbol name={symbolForSlot(slot)} x={9} y={6} size={10} fill={fill} />
      )}
    </svg>
  );
}

/**
 * HTML legend (wraps on narrow screens). Text uses text inks; identity comes
 * from the swatch, which repeats the series' marker shape so color is never
 * the only cue.
 */
export function ChartLegend({ items, theme, keyShape = 'line', hidden, onToggle, className = '', ariaLabel = 'Legend' }: ChartLegendProps) {
  if (items.length === 0) return null;
  return (
    <ul aria-label={ariaLabel} className={`flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-700 dark:text-slate-300 ${className}`}>
      {items.map((item) => {
        const isHidden = hidden?.has(item.id) ?? false;
        const content = (
          <>
            <LegendSwatch slot={item.slot} theme={theme} keyShape={keyShape} />
            <span className={isHidden ? 'line-through opacity-60' : undefined}>{item.label}</span>
          </>
        );
        return (
          <li key={item.id} className="flex items-center">
            {onToggle ? (
              <button
                type="button"
                aria-pressed={!isHidden}
                onClick={() => onToggle(item.id)}
                className="flex min-h-[24px] items-center gap-1.5 rounded px-1 hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-500 dark:hover:bg-slate-800"
              >
                {content}
                <span className="sr-only">{isHidden ? ' (hidden)' : ' (shown)'}</span>
              </button>
            ) : (
              <span className="flex items-center gap-1.5">{content}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export interface ColorRampLegendProps {
  /** Color for t ∈ [0, 1]. */
  interpolator: (t: number) => string;
  domain: readonly [number, number] | readonly [number, number, number];
  format: (v: number) => string;
  label?: string;
  width?: number;
  idPrefix: string;
}

/** Continuous color legend (sequential or diverging) with min/mid/max labels. */
export function ColorRampLegend({ interpolator, domain, format, label, width = 180, idPrefix }: ColorRampLegendProps) {
  const stops = Array.from({ length: 11 }, (_, i) => i / 10);
  const gradientId = `${idPrefix}-ramp`;
  const lo = domain[0];
  const hi = domain[domain.length - 1];
  const mid = domain.length === 3 ? domain[1] : undefined;
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-700 dark:text-slate-300" aria-hidden="true">
      {label ? <span>{label}</span> : null}
      <span className="tabular-nums">{format(lo)}</span>
      <svg width={width} height={10} viewBox={`0 0 ${width} 10`}>
        <defs>
          <linearGradient id={gradientId} x1="0" x2="1" y1="0" y2="0">
            {stops.map((t) => (
              <stop key={t} offset={`${t * 100}%`} stopColor={interpolator(t)} />
            ))}
          </linearGradient>
        </defs>
        <rect x={0} y={0} width={width} height={10} rx={2} fill={`url(#${gradientId})`} />
        {mid !== undefined ? <line x1={width / 2} x2={width / 2} y1={0} y2={10} stroke="currentColor" strokeWidth={1} opacity={0.5} /> : null}
      </svg>
      <span className="tabular-nums">{format(hi)}</span>
      {mid !== undefined ? <span className="text-slate-500 dark:text-slate-400">(midpoint {format(mid)})</span> : null}
    </div>
  );
}
