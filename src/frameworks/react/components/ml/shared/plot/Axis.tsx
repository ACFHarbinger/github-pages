import React from 'react';
import type { ScaleBand, ScaleLinear, ScaleLogarithmic } from 'd3';
import type { ChartTheme } from '../theme';
import { formatNumber } from '../format';

export type ContinuousScale = ScaleLinear<number, number> | ScaleLogarithmic<number, number>;

export interface AxisProps {
  /** A d3 continuous scale (linear/log) or a band scale (categories). */
  scale: ContinuousScale | ScaleBand<string>;
  orientation: 'bottom' | 'left';
  theme: ChartTheme;
  /** Approximate tick count for continuous scales (default 5). */
  ticks?: number;
  /** Tick label formatter for continuous scales. */
  format?: (value: number) => string;
  /** Draw hairline gridlines this long across the plot (0 = none). */
  gridLength?: number;
  /** Axis title. */
  label?: string;
  /** Offset of the axis title from the axis line, in px. */
  labelOffset?: number;
  /** SVG transform for the axis group. */
  transform?: string;
}

function isBand(scale: AxisProps['scale']): scale is ScaleBand<string> {
  return typeof (scale as ScaleBand<string>).bandwidth === 'function';
}

/**
 * SVG axis rendered by React (no d3-selection DOM mutation): baseline,
 * ticks, optional gridlines and title, in the theme's recessive inks.
 */
export default function Axis({
  scale,
  orientation,
  theme,
  ticks = 5,
  format = (v) => formatNumber(v),
  gridLength = 0,
  label,
  labelOffset,
  transform,
}: AxisProps) {
  const range = scale.range() as number[];
  const [r0, r1] = [Math.min(range[0], range[range.length - 1]), Math.max(range[0], range[range.length - 1])];
  const entries: { key: string; pos: number; text: string }[] = isBand(scale)
    ? scale.domain().map((d) => ({ key: d, pos: (scale(d) ?? 0) + scale.bandwidth() / 2, text: d }))
    : (isLog(scale) ? thinTicks(scale.ticks(ticks) as number[], ticks) : (scale.ticks(ticks) as number[])).map((t) => ({ key: String(t), pos: scale(t), text: format(t) }));
  const bottom = orientation === 'bottom';
  const textStyle = { fontSize: 11, fontVariantNumeric: 'tabular-nums' as const };

  return (
    <g transform={transform} aria-hidden="true">
      {gridLength > 0
        ? entries.map((e) =>
            bottom ? (
              <line key={`g${e.key}`} x1={e.pos} x2={e.pos} y1={0} y2={-gridLength} stroke={theme.ink.grid} strokeWidth={1} />
            ) : (
              <line key={`g${e.key}`} x1={0} x2={gridLength} y1={e.pos} y2={e.pos} stroke={theme.ink.grid} strokeWidth={1} />
            ),
          )
        : null}
      {bottom ? (
        <line x1={r0} x2={r1} y1={0} y2={0} stroke={theme.ink.axis} strokeWidth={1} />
      ) : (
        <line x1={0} x2={0} y1={r0} y2={r1} stroke={theme.ink.axis} strokeWidth={1} />
      )}
      {entries.map((e) =>
        bottom ? (
          <text key={e.key} x={e.pos} y={16} textAnchor="middle" fill={theme.ink.secondary} style={textStyle}>
            {e.text}
          </text>
        ) : (
          <text key={e.key} x={-6} y={e.pos} dy="0.32em" textAnchor="end" fill={theme.ink.secondary} style={textStyle}>
            {e.text}
          </text>
        ),
      )}
      {label ? (
        bottom ? (
          <text x={(r0 + r1) / 2} y={labelOffset ?? 32} textAnchor="middle" fill={theme.ink.secondary} style={{ fontSize: 11 }}>
            {label}
          </text>
        ) : (
          <text
            transform={`translate(${-(labelOffset ?? 38)}, ${(r0 + r1) / 2}) rotate(-90)`}
            textAnchor="middle"
            fill={theme.ink.secondary}
            style={{ fontSize: 11 }}
          >
            {label}
          </text>
        )
      ) : null}
    </g>
  );
}

/**
 * Log scales return every 1..9 multiple per decade over short spans, which
 * overlaps labels. Keep powers of ten, then 1/2/5 multiples, when there are
 * clearly more ticks than requested; linear ticks pass through unchanged.
 */
export function thinTicks(values: number[], count: number): number[] {
  if (values.length <= count * 2) return values;
  const mantissa = (v: number) => Math.round(Math.abs(v) / 10 ** Math.floor(Math.log10(Math.abs(v))));
  const decades = values.filter((v) => v !== 0 && mantissa(v) === 1);
  if (decades.length >= 2) return decades;
  const nice = values.filter((v) => v !== 0 && [1, 2, 5].includes(mantissa(v)));
  return nice.length >= 2 ? nice : values;
}

function isLog(scale: object): boolean {
  return typeof (scale as { base?: unknown }).base === 'function';
}
