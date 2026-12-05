import type { ReactNode } from 'react';
import type { ScaleBand, ScaleContinuousNumeric } from 'd3';
import type { ChartTheme } from './theme';

/** Props every chart in the kit accepts. */
export interface ChartCommonProps {
  /** Short name of the chart; becomes the SVG's accessible name and the visible caption. */
  title: string;
  /** Optional visible one-line claim/subtitle under the title. */
  description?: ReactNode;
  /** Visually hide the title (still read by screen readers), e.g. when the demo already has a heading. */
  hideTitle?: boolean;
  /** Override the auto-generated visible text summary. */
  summary?: string;
  /** Plot height in px including axes (each chart has a sensible default). */
  height?: number;
  className?: string;
  /** Prefix for generated element ids. */
  idPrefix?: string;
  /** Caption for the data-table equivalent (default: "Data for <title>"). */
  tableCaption?: string;
  /** Extra content under the chart (source line, notes). */
  footer?: ReactNode;
  /** Text shown when there is nothing to plot. */
  emptyMessage?: string;
}

export interface Margin {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/** Horizontal (`axis: 'y'`, at a y value) or vertical (`axis: 'x'`) annotation line. */
export interface ReferenceLine {
  axis: 'x' | 'y';
  value: number;
  label: string;
}

/**
 * Passed to `overlay` render props so callers can draw extra SVG (fit lines,
 * biplot arrows, annotations) in data coordinates. Render inside the plot
 * area's `<g>` (already translated by the margins).
 */
export interface PlotContext {
  xScale: ScaleContinuousNumeric<number, number>;
  yScale: ScaleContinuousNumeric<number, number>;
  innerWidth: number;
  innerHeight: number;
  theme: ChartTheme;
}

export type BandScale = ScaleBand<string>;
