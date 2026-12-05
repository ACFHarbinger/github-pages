import React from 'react';
import type { ScaleBand } from 'd3';
import type { ChartTheme } from './theme';
import { axisTickFormat, truncateLabel } from './format';
import type { NumberFormatter } from './format';
import { tickCount } from './plot';

/** Any d3 continuous scale (linear, log, sqrt, time-as-number). */
export interface ContinuousScaleLike {
  (value: number): number;
  domain(): number[];
  range(): number[];
  ticks(count?: number): number[];
  tickFormat?(count?: number, specifier?: string): (d: number) => string;
}

export type AxisScale = ContinuousScaleLike | ScaleBand<string>;

export function isBandScale(scale: AxisScale): scale is ScaleBand<string> {
  return typeof (scale as ScaleBand<string>).bandwidth === 'function';
}

interface Tick {
  key: string;
  pos: number;
  text: string;
}

function computeTicks(scale: AxisScale, length: number, spacing: number, format?: NumberFormatter, maxChars = 14): Tick[] {
  if (isBandScale(scale)) {
    const half = scale.bandwidth() / 2;
    const domain = scale.domain();
    // Thin band labels on narrow axes: show every k-th label.
    const step = Math.max(1, Math.ceil(domain.length / Math.max(1, Math.floor(length / spacing))));
    return domain
      .map((d, i) => ({ key: `${d}-${i}`, pos: (scale(d) ?? 0) + half, text: i % step === 0 ? truncateLabel(d, maxChars) : '' }))
      .filter((t) => t.text !== '');
  }
  const count = tickCount(length, spacing);
  const fmt = format ?? axisTickFormat(scale, count);
  return scale.ticks(count).map((v, i) => ({ key: `${v}-${i}`, pos: scale(v), text: fmt(v) }));
}

export interface AxisProps {
  scale: AxisScale;
  /** Length of the axis in px (inner width for bottom axes, inner height for left axes). */
  length: number;
  theme: ChartTheme;
  /** Axis title (include units, e.g. "Latency (ms)"). */
  label?: string;
  tickFormat?: NumberFormatter;
  /** Draw the domain line (default true for bottom, false for left). */
  domainLine?: boolean;
  /** Max characters for band labels before truncation (full text stays in the table). */
  maxLabelChars?: number;
}

/** Bottom axis; render inside the plot `<g>` with `transform={translate(0, innerHeight)}` applied by the caller. */
export function AxisBottom({ scale, length, theme, label, tickFormat, domainLine = true, maxLabelChars = 14 }: AxisProps) {
  const ticks = computeTicks(scale, length, 64, tickFormat, maxLabelChars);
  return (
    <g aria-hidden="true" fontSize={11} fill={theme.textMuted} className="chart-axis chart-axis-bottom">
      {domainLine ? <line x1={0} x2={length} y1={0.5} y2={0.5} stroke={theme.axis} strokeWidth={1} /> : null}
      {ticks.map((t) => (
        <g key={t.key} transform={`translate(${t.pos},0)`}>
          <line y1={0} y2={4} stroke={theme.axis} strokeWidth={1} />
          <text y={16} textAnchor="middle" style={{ fontVariantNumeric: 'tabular-nums' }}>
            {t.text}
          </text>
        </g>
      ))}
      {label ? (
        <text x={length / 2} y={34} textAnchor="middle" fill={theme.textMuted} fontSize={12}>
          {label}
        </text>
      ) : null}
    </g>
  );
}

/**
 * Left axis. `labelOffset` is the distance from the axis to the rotated title
 * (use the chart's left margin minus ~12).
 */
export function AxisLeft({
  scale,
  length,
  theme,
  label,
  tickFormat,
  domainLine = false,
  maxLabelChars = 14,
  labelOffset = 40,
}: AxisProps & { labelOffset?: number }) {
  const ticks = computeTicks(scale, length, 40, tickFormat, maxLabelChars);
  return (
    <g aria-hidden="true" fontSize={11} fill={theme.textMuted} className="chart-axis chart-axis-left">
      {domainLine ? <line x1={-0.5} x2={-0.5} y1={0} y2={length} stroke={theme.axis} strokeWidth={1} /> : null}
      {ticks.map((t) => (
        <g key={t.key} transform={`translate(0,${t.pos})`}>
          <text x={-8} dy="0.32em" textAnchor="end" style={{ fontVariantNumeric: 'tabular-nums' }}>
            {t.text}
          </text>
        </g>
      ))}
      {label ? (
        <text transform={`translate(${-labelOffset},${length / 2}) rotate(-90)`} textAnchor="middle" fill={theme.textMuted} fontSize={12}>
          {label}
        </text>
      ) : null}
    </g>
  );
}

export interface GridLinesProps {
  scale: ContinuousScaleLike;
  /** 'horizontal' draws lines at y ticks across `length` = inner width. */
  direction: 'horizontal' | 'vertical';
  /** Extent of each line (inner width for horizontal, inner height for vertical). */
  length: number;
  /** Axis length used to pick the tick count (inner height for horizontal). */
  axisLength: number;
  theme: ChartTheme;
}

/** Hairline, solid, recessive gridlines at the axis ticks. */
export function GridLines({ scale, direction, length, axisLength, theme }: GridLinesProps) {
  const ticks = scale.ticks(tickCount(axisLength, direction === 'horizontal' ? 40 : 64));
  return (
    <g aria-hidden="true" className="chart-grid">
      {ticks.map((v, i) => {
        const p = Math.round(scale(v)) + 0.5;
        return direction === 'horizontal' ? (
          <line key={`${v}-${i}`} x1={0} x2={length} y1={p} y2={p} stroke={theme.grid} strokeWidth={1} />
        ) : (
          <line key={`${v}-${i}`} y1={0} y2={length} x1={p} x2={p} stroke={theme.grid} strokeWidth={1} />
        );
      })}
    </g>
  );
}

/** Left margin wide enough for the longest tick label of a continuous scale (plus room for the axis title). */
export function leftMarginFor(scale: AxisScale, axisLength: number, hasLabel: boolean, format?: NumberFormatter): number {
  const ticks = computeTicks(scale, axisLength, 40, format, 14);
  const longest = ticks.reduce((m, t) => Math.max(m, t.text.length), 1);
  return Math.min(140, Math.ceil(longest * 11 * 0.6) + 14 + (hasLabel ? 20 : 0));
}

export interface ReferenceLinesProps {
  lines: ReadonlyArray<{ axis: 'x' | 'y'; value: number; label: string }>;
  xScale: (v: number) => number;
  yScale: (v: number) => number;
  innerWidth: number;
  innerHeight: number;
  theme: ChartTheme;
}

/** Labelled annotation lines (thresholds, means, baselines) in text ink. */
export function ReferenceLines({ lines, xScale, yScale, innerWidth, innerHeight, theme }: ReferenceLinesProps) {
  return (
    <g aria-hidden="true" className="chart-reference-lines">
      {lines.map((r, i) =>
        r.axis === 'y' ? (
          <g key={`ref-${i}`}>
            <line x1={0} x2={innerWidth} y1={yScale(r.value)} y2={yScale(r.value)} stroke={theme.textMuted} strokeWidth={1} />
            <text x={innerWidth} y={yScale(r.value) - 4} textAnchor="end" fontSize={11} fill={theme.textMuted}>
              {r.label}
            </text>
          </g>
        ) : (
          <g key={`ref-${i}`}>
            <line y1={0} y2={innerHeight} x1={xScale(r.value)} x2={xScale(r.value)} stroke={theme.textMuted} strokeWidth={1} />
            <text x={xScale(r.value) + 4} y={10} fontSize={11} fill={theme.textMuted}>
              {r.label}
            </text>
          </g>
        ),
      )}
    </g>
  );
}
