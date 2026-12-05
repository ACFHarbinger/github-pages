'use client';

import React from 'react';
import type { BoundaryLine2, Bounds2, FeasibleRegion2, Point2 } from '@/src/simulations/optimization/lp/geometry2d';
import { clipLine } from '@/src/simulations/optimization/lp/geometry2d';
import type { PlotScales } from '../shared/plot';
import { pathFromPoints } from '../shared/plot';
import { OR_COLORS } from '../shared/ui';

/**
 * Shared SVG layers for the 2-variable LP demos in this unit (simplex,
 * branch and bound, duality): the feasible polygon and one labelled line per
 * constraint. Draw inside a `Plot2D` child function.
 */
export interface RegionLayersProps {
  scales: PlotScales;
  bounds: Bounds2;
  region: FeasibleRegion2 | null;
  lines: readonly BoundaryLine2[];
  /** Constraint indices to emphasize (e.g. binding rows). */
  highlight?: ReadonlySet<number>;
  /** Show the short line labels (default true). */
  labels?: boolean;
}

export function RegionLayers({ scales, bounds, region, lines, highlight, labels = true }: RegionLayersProps) {
  return (
    <g>
      {region && region.vertices.length >= 3 ? (
        <path d={pathFromPoints(region.vertices, scales, true)} fill={OR_COLORS.feasible} stroke={OR_COLORS.feasibleEdge} strokeWidth={2} strokeLinejoin="round">
          <title>Feasible region</title>
        </path>
      ) : null}
      {region && region.vertices.length === 2 ? (
        <path d={pathFromPoints(region.vertices, scales)} stroke={OR_COLORS.feasibleEdge} strokeWidth={4}>
          <title>Feasible region (a segment)</title>
        </path>
      ) : null}
      {lines.map((line, k) => {
        if (line.source.kind !== 'constraint') return null;
        const seg = clipLine(line, bounds);
        if (!seg) return null;
        const hot = highlight?.has(line.source.index) ?? false;
        const [p0, p1] = seg.map((p) => scales.toPx(p));
        // Label near the end that is further right / higher, nudged inside the view.
        const end = p1[0] > p0[0] || (p1[0] === p0[0] && p1[1] < p0[1]) ? p1 : p0;
        const lx = Math.min(Math.max(end[0], 4), scales.innerWidth - 4);
        const ly = Math.min(Math.max(end[1], 12), scales.innerHeight - 4);
        const anchor = lx > scales.innerWidth * 0.6 ? 'end' : 'start';
        return (
          <g key={`line-${k}`}>
            <line
              x1={p0[0]}
              y1={p0[1]}
              x2={p1[0]}
              y2={p1[1]}
              stroke={hot ? OR_COLORS.ink : OR_COLORS.axis}
              strokeWidth={hot ? 2 : 1.25}
              strokeDasharray={hot ? undefined : '5 4'}
            >
              <title>{line.label}</title>
            </line>
            {labels ? (
              <text x={lx} y={ly} dy={anchor === 'end' ? -4 : -4} textAnchor={anchor} fontSize={11} style={{ fill: OR_COLORS.ink2 }} aria-hidden="true">
                {line.label}
              </text>
            ) : null}
          </g>
        );
      })}
    </g>
  );
}

/** Arrow from `from` along `direction` (data units), drawn with a small head. */
export function Arrow({
  scales,
  from,
  direction,
  length,
  color,
  label,
  dashed = false,
}: {
  scales: PlotScales;
  from: Point2;
  direction: readonly number[];
  /** Arrow length in pixels. */
  length: number;
  color: string;
  label?: string;
  dashed?: boolean;
}) {
  const [x0, y0] = scales.toPx(from);
  // Direction in pixel space (y flips).
  const dx = scales.x(from.x + direction[0]) - x0;
  const dy = scales.y(from.y + direction[1]) - y0;
  const norm = Math.hypot(dx, dy);
  if (!Number.isFinite(norm) || norm < 1e-9) return null;
  const ux = dx / norm;
  const uy = dy / norm;
  const x1 = x0 + ux * length;
  const y1 = y0 + uy * length;
  const head = 8;
  const hx = x1 - ux * head;
  const hy = y1 - uy * head;
  const px = -uy * (head / 2);
  const py = ux * (head / 2);
  return (
    <g>
      <line x1={x0} y1={y0} x2={hx} y2={hy} stroke={color} strokeWidth={2} strokeDasharray={dashed ? '6 4' : undefined} />
      <path d={`M${x1},${y1}L${hx + px},${hy + py}L${hx - px},${hy - py}Z`} fill={color} />
      {label ? <title>{label}</title> : null}
    </g>
  );
}
