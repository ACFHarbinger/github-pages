'use client';

/**
 * LIGHT (no three.js): SVG contour plot of a loss surface with the same
 * optimizer trajectories as the 3D view. Used as the `SceneShell` fallback.
 */

import { useId, useMemo } from 'react';
import { OPTIMIZER_LABELS, pointIndexAt } from '../../../../../simulations/three/optimizers';
import type { Trajectory } from '../../../../../simulations/three/optimizers';
import { contourLevels, contourSegments, heightTransform, mixHex, sampleSurface, toHex } from '../../../../../simulations/three/surfaces';
import type { Surface, Vec2 } from '../../../../../simulations/three/surfaces';
import { scenePalette } from '../shared/palette';
import { scenePanelClass, sceneHintClass } from '../shared/sceneUi';
import { useIsDarkMode } from '../shared/useIsDarkMode';
import { formatCoord, OPTIMIZER_ENCODING } from './encoding';

interface LossContourPlotProps {
  surface: Surface;
  trajectories: readonly Trajectory[];
  /** Step shown (each trajectory holds its last point after an early stop). */
  step: number;
  start: Vec2;
}

const SIZE = 300;
const PAD = { left: 34, right: 10, top: 10, bottom: 30 };
const PLOT = SIZE - PAD.left - PAD.right;
const LEVELS = 12;

export function MarkerShape({ marker, x, y, r, fill, stroke }: { marker: 'circle' | 'square' | 'diamond'; x: number; y: number; r: number; fill: string; stroke: string }) {
  if (marker === 'circle') return <circle cx={x} cy={y} r={r} fill={fill} stroke={stroke} strokeWidth={2} />;
  if (marker === 'square') return <rect x={x - r} y={y - r} width={2 * r} height={2 * r} rx={1} fill={fill} stroke={stroke} strokeWidth={2} />;
  const d = r * 1.3;
  return <path d={`M${x} ${y - d}L${x + d} ${y}L${x} ${y + d}L${x - d} ${y}Z`} fill={fill} stroke={stroke} strokeWidth={2} />;
}

export function LossContourPlot({ surface, trajectories, step, start }: LossContourPlotProps) {
  const dark = useIsDarkMode();
  const palette = scenePalette(dark);
  const titleId = useId();
  const { domain } = surface;
  const resolution = surface.id === 'rastrigin' ? 112 : 72;

  const sx = (x: number) => PAD.left + ((x - domain.xMin) / (domain.xMax - domain.xMin)) * PLOT;
  const sy = (y: number) => PAD.top + (1 - (y - domain.yMin) / (domain.yMax - domain.yMin)) * PLOT;

  const contours = useMemo(() => {
    const sample = sampleSurface(surface, resolution);
    const transform = heightTransform(surface, sample);
    const cell = PLOT / (sample.resolution - 1);
    return contourLevels(surface, sample, LEVELS).map((level) => {
      const segments = contourSegments(sample, level);
      let d = '';
      for (const [x1, y1, x2, y2] of segments) {
        // Grid row 0 is yMin, drawn at the bottom.
        d += `M${(PAD.left + x1 * cell).toFixed(1)} ${(PAD.top + PLOT - y1 * cell).toFixed(1)}L${(PAD.left + x2 * cell).toFixed(1)} ${(PAD.top + PLOT - y2 * cell).toFixed(1)}`;
      }
      return { level, d, t: transform(level) };
    });
  }, [surface, resolution]);

  const ink = dark ? '#e2e8f0' : '#1e293b';
  const surfaceBg = dark ? '#0f172a' : '#ffffff';
  const axisInk = dark ? '#94a3b8' : '#64748b';

  const shown = trajectories.map((trajectory) => {
    const last = pointIndexAt(trajectory, step);
    const points = trajectory.points.slice(0, last + 1);
    return { trajectory, points, end: points[points.length - 1] };
  });

  const description = `Contour lines of the ${surface.label} over x from ${domain.xMin} to ${domain.xMax} and y from ${domain.yMin} to ${domain.yMax}, darker lines for higher values. ${
    shown.length ? shown.map(({ trajectory }) => `${OPTIMIZER_LABELS[trajectory.kind]}: ${OPTIMIZER_ENCODING[trajectory.kind].style}`).join('; ') : 'No optimizer is shown'
  }. Crosses mark the known minima${surface.minValue === null ? ' (here, the saddle point)' : ''}.`;

  return (
    <figure className={`${scenePanelClass} flex flex-col items-center gap-2 p-3`} data-testid="loss-contour-plot">
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="h-auto w-full max-w-[22rem]" role="img" aria-labelledby={titleId}>
        <title id={titleId}>{description}</title>
        <rect x={PAD.left} y={PAD.top} width={PLOT} height={PLOT} fill={surfaceBg} stroke={axisInk} strokeWidth={0.5} />
        <g fill="none" strokeWidth={1}>
          {contours.map(({ level, d, t }) => (
            <path key={level} d={d} stroke={toHex(mixHex(palette.surfaceLow, palette.surfaceHigh, 0.3 + 0.7 * t))} />
          ))}
        </g>
        {surface.minima.map(([mx, my]) => (
          <g key={`${mx},${my}`} stroke={ink} strokeWidth={1.5} aria-hidden="true">
            <line x1={sx(mx) - 4} y1={sy(my) - 4} x2={sx(mx) + 4} y2={sy(my) + 4} />
            <line x1={sx(mx) - 4} y1={sy(my) + 4} x2={sx(mx) + 4} y2={sy(my) - 4} />
          </g>
        ))}
        <circle cx={sx(start[0])} cy={sy(start[1])} r={5} fill="none" stroke={ink} strokeWidth={1.5} />
        {shown.map(({ trajectory, points, end }) => {
          const encoding = OPTIMIZER_ENCODING[trajectory.kind];
          const color = palette.series[encoding.series];
          return (
            <g key={trajectory.kind} data-optimizer={trajectory.kind}>
              <polyline
                points={points.map(([x, y]) => `${sx(x).toFixed(1)},${sy(y).toFixed(1)}`).join(' ')}
                fill="none"
                stroke={color}
                strokeWidth={2}
                strokeDasharray={encoding.dash || undefined}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
              <MarkerShape marker={encoding.marker} x={sx(end[0])} y={sy(end[1])} r={4.5} fill={color} stroke={surfaceBg} />
            </g>
          );
        })}
        <g fill={axisInk} fontSize={10} aria-hidden="true">
          <text x={PAD.left} y={SIZE - 14} textAnchor="start">
            {formatCoord(domain.xMin)}
          </text>
          <text x={PAD.left + PLOT} y={SIZE - 14} textAnchor="end">
            {formatCoord(domain.xMax)}
          </text>
          <text x={PAD.left + PLOT / 2} y={SIZE - 4} textAnchor="middle">
            x
          </text>
          <text x={PAD.left - 4} y={PAD.top + PLOT} textAnchor="end" dominantBaseline="auto">
            {formatCoord(domain.yMin)}
          </text>
          <text x={PAD.left - 4} y={PAD.top + 8} textAnchor="end">
            {formatCoord(domain.yMax)}
          </text>
          <text x={10} y={PAD.top + PLOT / 2} textAnchor="middle">
            y
          </text>
        </g>
      </svg>
      <figcaption className={`${sceneHintClass} text-center`}>
        Contour plot (top view). The ring marks the start, crosses the known {surface.minValue === null ? 'saddle point' : 'minima'}.
      </figcaption>
    </figure>
  );
}

/** Legend swatch: the optimizer's line style and marker, for HTML legends. */
export function OptimizerSwatch({ kind, color }: { kind: keyof typeof OPTIMIZER_ENCODING; color: string }) {
  const encoding = OPTIMIZER_ENCODING[kind];
  return (
    <svg width={30} height={12} viewBox="0 0 30 12" aria-hidden="true" className="shrink-0">
      <line x1={1} y1={6} x2={22} y2={6} stroke={color} strokeWidth={2} strokeDasharray={encoding.dash || undefined} strokeLinecap="round" />
      <MarkerShape marker={encoding.marker} x={24} y={6} r={3.5} fill={color} stroke="transparent" />
    </svg>
  );
}

export default LossContourPlot;
