'use client';

import React, { forwardRef, useId } from 'react';
import type { ReactNode, SVGProps } from 'react';
import { scaleLinear } from 'd3';
import type { ScaleLinear } from 'd3';
import { OR_COLORS } from './ui';

export interface Margin {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export const DEFAULT_MARGIN: Margin = { top: 12, right: 16, bottom: 36, left: 44 };

export interface PlotScaleOptions {
  /** viewBox width in px (the SVG scales to its container width). */
  width: number;
  height: number;
  margin?: Partial<Margin>;
  xDomain: readonly [number, number];
  yDomain: readonly [number, number];
  /**
   * Make one data unit the same length on both axes (needed for honest LP
   * geometry: angles and normals look right). The tighter domain is widened
   * symmetrically; the returned scales report the final domains.
   */
  equalAspect?: boolean;
  /** Round domains outward to nice tick values (default false; ignored with equalAspect). */
  nice?: boolean;
}

export interface PlotScales {
  x: ScaleLinear<number, number>;
  /** Maps data y to pixels, increasing upward (range is [innerHeight, 0]). */
  y: ScaleLinear<number, number>;
  width: number;
  height: number;
  innerWidth: number;
  innerHeight: number;
  margin: Margin;
  /** Data point -> pixel point inside the inner (translated) group. */
  toPx(point: { x: number; y: number }): [number, number];
  /** Inner-group pixel -> data point. */
  toData(px: number, py: number): { x: number; y: number };
}

/** Pure scale factory (testable without rendering). */
export function createPlotScales(options: PlotScaleOptions): PlotScales {
  const margin: Margin = { ...DEFAULT_MARGIN, ...options.margin };
  const innerWidth = Math.max(1, options.width - margin.left - margin.right);
  const innerHeight = Math.max(1, options.height - margin.top - margin.bottom);
  let [x0, x1] = options.xDomain;
  let [y0, y1] = options.yDomain;
  if (x1 - x0 <= 0) [x0, x1] = [x0 - 1, x0 + 1];
  if (y1 - y0 <= 0) [y0, y1] = [y0 - 1, y0 + 1];
  if (options.equalAspect) {
    const unitsPerPx = Math.max((x1 - x0) / innerWidth, (y1 - y0) / innerHeight);
    const xPad = (unitsPerPx * innerWidth - (x1 - x0)) / 2;
    const yPad = (unitsPerPx * innerHeight - (y1 - y0)) / 2;
    x0 -= xPad;
    x1 += xPad;
    y0 -= yPad;
    y1 += yPad;
  }
  const x = scaleLinear().domain([x0, x1]).range([0, innerWidth]);
  const y = scaleLinear().domain([y0, y1]).range([innerHeight, 0]);
  if (options.nice && !options.equalAspect) {
    x.nice();
    y.nice();
  }
  return {
    x,
    y,
    width: options.width,
    height: options.height,
    innerWidth,
    innerHeight,
    margin,
    toPx: (p) => [x(p.x), y(p.y)],
    toData: (px, py) => ({ x: x.invert(px), y: y.invert(py) }),
  };
}

/** SVG path for a polyline / polygon given in data coordinates. */
export function pathFromPoints(points: ReadonlyArray<{ x: number; y: number }>, scales: Pick<PlotScales, 'toPx'>, closed = false): string {
  if (points.length === 0) return '';
  const d = points.map((p, i) => {
    const [px, py] = scales.toPx(p);
    return `${i === 0 ? 'M' : 'L'}${px.toFixed(2)},${py.toFixed(2)}`;
  });
  return `${d.join('')}${closed ? 'Z' : ''}`;
}

/**
 * Convert a pointer position to viewBox coordinates of `svg` (handles CSS
 * scaling). Subtract `margin.left/top` and use `scales.toData` for data units.
 */
export function svgPointFromClient(svg: SVGSVGElement, clientX: number, clientY: number): { x: number; y: number } {
  const ctm = svg.getScreenCTM?.();
  if (ctm && typeof DOMPoint !== 'undefined') {
    const p = new DOMPoint(clientX, clientY).matrixTransform(ctm.inverse());
    return { x: p.x, y: p.y };
  }
  const rect = svg.getBoundingClientRect();
  const vb = svg.viewBox?.baseVal;
  const sx = vb && rect.width ? vb.width / rect.width : 1;
  const sy = vb && rect.height ? vb.height / rect.height : 1;
  return { x: (clientX - rect.left) * sx, y: (clientY - rect.top) * sy };
}

export interface PlotSvgProps extends Omit<SVGProps<SVGSVGElement>, 'children' | 'title' | 'width' | 'height' | 'ref'> {
  width: number;
  height: number;
  /** Accessible name (rendered as <title>). */
  title: string;
  /** Longer accessible description (rendered as <desc>); keep the full detail in the visible summary. */
  description?: string;
  children: ReactNode;
}

/** Responsive SVG (viewBox, width 100%) with <title>/<desc> wired to aria. */
export const PlotSvg = forwardRef<SVGSVGElement, PlotSvgProps>(function PlotSvg(
  { width, height, title, description, children, className, ...rest },
  ref,
) {
  const uid = useId();
  const titleId = `${uid}-t`;
  const descId = `${uid}-d`;
  return (
    <svg
      ref={ref}
      viewBox={`0 0 ${width} ${height}`}
      width="100%"
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-labelledby={description ? `${titleId} ${descId}` : titleId}
      className={['block h-auto w-full select-none', className ?? ''].join(' ')}
      {...rest}
    >
      <title id={titleId}>{title}</title>
      {description ? <desc id={descId}>{description}</desc> : null}
      {children}
    </svg>
  );
});

export interface AxesProps {
  scales: PlotScales;
  xLabel?: string;
  yLabel?: string;
  /** Approximate tick count per axis (default 6). */
  ticks?: number;
  format?: (value: number) => string;
  /** Draw recessive grid lines (default true). */
  grid?: boolean;
  /** Emphasize the x = 0 and y = 0 lines when they are in view (default true). */
  zeroLines?: boolean;
}

const defaultFormat = (v: number) => (Math.abs(v) < 1e-12 ? '0' : String(Number(v.toFixed(6))));

/** Grid, zero lines, ticks and axis labels for a `PlotScales` (draw inside the inner group). */
export function Axes({ scales, xLabel, yLabel, ticks = 6, format = defaultFormat, grid = true, zeroLines = true }: AxesProps) {
  const { x, y, innerWidth, innerHeight, margin } = scales;
  const xTicks = x.ticks(ticks);
  const yTicks = y.ticks(Math.max(2, Math.round((ticks * innerHeight) / innerWidth)));
  const [xd0, xd1] = x.domain();
  const [yd0, yd1] = y.domain();
  return (
    <g aria-hidden="true">
      {grid ? (
        <g stroke={OR_COLORS.grid} strokeWidth={1}>
          {xTicks.map((t) => (
            <line key={`gx${t}`} x1={x(t)} x2={x(t)} y1={0} y2={innerHeight} />
          ))}
          {yTicks.map((t) => (
            <line key={`gy${t}`} x1={0} x2={innerWidth} y1={y(t)} y2={y(t)} />
          ))}
        </g>
      ) : null}
      {zeroLines ? (
        <g stroke={OR_COLORS.axis} strokeWidth={1.25}>
          {xd0 <= 0 && xd1 >= 0 ? <line x1={x(0)} x2={x(0)} y1={0} y2={innerHeight} /> : null}
          {yd0 <= 0 && yd1 >= 0 ? <line x1={0} x2={innerWidth} y1={y(0)} y2={y(0)} /> : null}
        </g>
      ) : null}
      <g>
        {xTicks.map((t) => (
          <text key={`tx${t}`} x={x(t)} y={innerHeight + 14} textAnchor="middle">
            {format(t)}
          </text>
        ))}
        {yTicks.map((t) => (
          <text key={`ty${t}`} x={-6} y={y(t)} dy="0.32em" textAnchor="end">
            {format(t)}
          </text>
        ))}
      </g>
      {xLabel ? (
        <text x={innerWidth / 2} y={innerHeight + margin.bottom - 6} textAnchor="middle" style={{ fill: OR_COLORS.ink }}>
          {xLabel}
        </text>
      ) : null}
      {yLabel ? (
        <text transform={`translate(${-margin.left + 12},${innerHeight / 2}) rotate(-90)`} textAnchor="middle" style={{ fill: OR_COLORS.ink }}>
          {yLabel}
        </text>
      ) : null}
    </g>
  );
}

export interface Plot2DProps extends Omit<PlotScaleOptions, 'width' | 'height'> {
  /** viewBox size; defaults 480 x 360. */
  width?: number;
  height?: number;
  title: string;
  description?: string;
  xLabel?: string;
  yLabel?: string;
  ticks?: number;
  format?: (value: number) => string;
  grid?: boolean;
  /** Clip children to the inner plotting area (default true). */
  clip?: boolean;
  /** Content drawn in data space; receives the scales. */
  children: (scales: PlotScales) => ReactNode;
  /** Drawn above the clip (labels that may overhang), same scales. */
  overlay?: (scales: PlotScales) => ReactNode;
  svgProps?: Omit<SVGProps<SVGSVGElement>, 'children' | 'ref' | 'width' | 'height' | 'title'>;
}

/**
 * Cartesian plot: responsive SVG + linear scales + axes + clip path. Children
 * draw in inner-group pixel coordinates via `scales.x(...)`, `scales.toPx`,
 * or `pathFromPoints(points, scales)`.
 *
 * ```tsx
 * <Plot2D title="Feasible region" xDomain={[0, 5]} yDomain={[0, 4]} equalAspect xLabel="x" yLabel="y">
 *   {(s) => <path d={pathFromPoints(region.vertices, s, true)} fill={OR_COLORS.feasible} />}
 * </Plot2D>
 * ```
 */
export const Plot2D = forwardRef<SVGSVGElement, Plot2DProps>(function Plot2D(
  { width = 480, height = 360, title, description, xLabel, yLabel, ticks, format, grid, clip = true, children, overlay, svgProps, ...scaleOptions },
  ref,
) {
  const uid = useId().replace(/[^A-Za-z0-9_-]/g, '');
  const clipId = `or-clip-${uid}`;
  const scales = createPlotScales({ width, height, ...scaleOptions });
  return (
    <PlotSvg ref={ref} width={width} height={height} title={title} description={description} {...svgProps}>
      <defs>
        <clipPath id={clipId}>
          <rect x={0} y={0} width={scales.innerWidth} height={scales.innerHeight} />
        </clipPath>
      </defs>
      <g transform={`translate(${scales.margin.left},${scales.margin.top})`}>
        <Axes scales={scales} xLabel={xLabel} yLabel={yLabel} ticks={ticks} format={format} grid={grid} />
        <g clipPath={clip ? `url(#${clipId})` : undefined}>{children(scales)}</g>
        {overlay ? overlay(scales) : null}
      </g>
    </PlotSvg>
  );
});
