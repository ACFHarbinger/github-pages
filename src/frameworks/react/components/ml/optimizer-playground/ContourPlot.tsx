'use client';

import React, { useMemo, useRef, type KeyboardEvent, type MouseEvent } from 'react';
import { scaleLinear } from 'd3';
import type { Point2, TestFunction } from '@/src/simulations/ml/optimizer-playground';
import { useElementSize } from '../shared/useElementSize';
import { formatFixed } from '../shared/format';
import { sequentialColor } from '../shared/plot/colorScales';
import type { ChartTheme } from '../shared/theme';
import { buildContours } from './contours';

export interface PlotPath {
  id: string;
  label: string;
  color: string;
  points: readonly Point2[];
  diverged: boolean;
}

export interface ContourPlotProps {
  fn: TestFunction;
  height: number;
  theme: ChartTheme;
  paths: readonly PlotPath[];
  start: Point2;
  onStartChange: (start: Point2) => void;
  /** Enter / Space on the start marker: restart the runs from the current start. */
  onRestart?: () => void;
  /** Grid resolution for the contours (lower in embed mode). */
  resolution?: number;
  hintId: string;
}

/**
 * Contour map of a 2D test function with optimizer trajectories. Click the
 * map, or focus the start marker and use the arrow keys, to move the start.
 */
export default function ContourPlot({ fn, height, theme, paths, start, onStartChange, onRestart, resolution = 64, hintId }: ContourPlotProps) {
  const ref = useRef<HTMLDivElement>(null);
  const { width } = useElementSize(ref, { width: 480, height });
  const bands = useMemo(() => buildContours(fn, resolution), [fn, resolution]);
  const x = scaleLinear().domain(fn.xDomain).range([0, width]);
  const y = scaleLinear().domain(fn.yDomain).range([height, 0]);
  const fill = sequentialColor(theme, [0, Math.max(1, bands.length) * 1.7]);
  const clipId = `${hintId.replace(/[^a-zA-Z0-9_-]/g, "")}-clip`;

  const onClick = (event: MouseEvent<SVGRectElement>) => {
    const svg = event.currentTarget.ownerSVGElement;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const px = event.clientX - rect.left;
    const py = event.clientY - rect.top;
    if (rect.width === 0) return;
    onStartChange([Number(x.invert(px).toFixed(3)), Number(y.invert(py).toFixed(3))]);
  };

  const onKeyDown = (event: KeyboardEvent<SVGGElement>) => {
    const fx = (fn.xDomain[1] - fn.xDomain[0]) * (event.shiftKey ? 0.1 : 0.02);
    const fy = (fn.yDomain[1] - fn.yDomain[0]) * (event.shiftKey ? 0.1 : 0.02);
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onRestart?.();
      return;
    }
    let next: Point2 | null = null;
    if (event.key === 'ArrowLeft') next = [start[0] - fx, start[1]];
    else if (event.key === 'ArrowRight') next = [start[0] + fx, start[1]];
    else if (event.key === 'ArrowUp') next = [start[0], start[1] + fy];
    else if (event.key === 'ArrowDown') next = [start[0], start[1] - fy];
    if (!next) return;
    event.preventDefault();
    onStartChange([Number(next[0].toFixed(3)), Number(next[1].toFixed(3))]);
  };

  const sx = x(start[0]);
  const sy = y(start[1]);

  return (
    <div ref={ref} className="w-full">
      <svg width={width} height={height} className="block max-w-full touch-manipulation rounded-lg" aria-labelledby={`${hintId}-title`}>
        <title id={`${hintId}-title`}>{`Contour map of ${fn.label} with optimizer paths`}</title>
        <defs>
          <clipPath id={clipId}>
            <rect width={width} height={height} rx={8} />
          </clipPath>
        </defs>
        <g clipPath={`url(#${clipId})`}>
          <rect width={width} height={height} fill={theme.ink.surface} />
          <g transform={`scale(${width},${height})`} aria-hidden="true">
            {bands.map((b) => (
              <path
                key={b.level}
                d={b.d}
                fill={fill(b.level + 1)}
                stroke={theme.ink.axis}
                strokeOpacity={0.45}
                strokeWidth={0.75}
                vectorEffect="non-scaling-stroke"
              />
            ))}
          </g>
          {/* Click target for setting the start point. */}
          <rect width={width} height={height} fill="transparent" onClick={onClick} style={{ cursor: 'crosshair' }} data-testid="contour-hit" />
          <g aria-hidden="true" pointerEvents="none">
            {fn.minima.map(([mx, my]) => (
              <path
                key={`${mx},${my}`}
                d={`M${x(mx) - 5},${y(my) - 5}L${x(mx) + 5},${y(my) + 5}M${x(mx) - 5},${y(my) + 5}L${x(mx) + 5},${y(my) - 5}`}
                stroke={theme.ink.primary}
                strokeWidth={2}
              />
            ))}
            {paths.map((p) =>
              p.points.length > 0 ? (
                <g key={p.id} data-path={p.id}>
                  <polyline
                    points={p.points.map(([px, py]) => `${x(px)},${y(py)}`).join(' ')}
                    fill="none"
                    stroke={p.color}
                    strokeWidth={2}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    strokeDasharray={p.diverged ? '4 3' : undefined}
                  />
                  <circle
                    cx={x(p.points[p.points.length - 1][0])}
                    cy={y(p.points[p.points.length - 1][1])}
                    r={4.5}
                    fill={p.color}
                    stroke={theme.ink.surface}
                    strokeWidth={2}
                  />
                </g>
              ) : null,
            )}
          </g>
          <g
            role="button"
            tabIndex={0}
            aria-label={`Start point at x ${formatFixed(start[0])}, y ${formatFixed(start[1])}. Arrow keys move it, Shift for larger steps; Enter restarts the runs.`}
            aria-describedby={hintId}
            onKeyDown={onKeyDown}
            className="cursor-move outline-none [&:focus-visible>circle:first-child]:opacity-100"
          >
            <circle cx={sx} cy={sy} r={11} fill="none" stroke={theme.ink.focus} strokeWidth={2} opacity={0} />
            <circle cx={sx} cy={sy} r={6} fill={theme.ink.surface} stroke={theme.ink.primary} strokeWidth={2} />
          </g>
        </g>
      </svg>
    </div>
  );
}
