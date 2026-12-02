'use client';

/**
 * LIGHT 2D fallback for `point-cloud-3d`: the cloud drawn from the top, the
 * front and the side as three orthographic SVG scatter plots. No three.js.
 * Each class is a single `<path>` of tiny squares, which keeps a few thousand
 * points cheap to render.
 */

import type { Vec3 } from '../../../../../simulations/three/vec3';
import { scenePalette } from '../shared/palette';
import { scenePanelClass, sceneHintClass } from '../shared/sceneUi';
import { useIsDarkMode } from '../shared/useIsDarkMode';

type Axis = 0 | 1 | 2;
const AXIS_NAMES = ['x', 'y', 'z'] as const;

export const PROJECTIONS: ReadonlyArray<{ id: string; title: string; h: Axis; v: Axis }> = [
  { id: 'front', title: 'Front (x, y)', h: 0, v: 1 },
  { id: 'top', title: 'Top (x, z)', h: 0, v: 2 },
  { id: 'side', title: 'Side (z, y)', h: 2, v: 1 },
];

const SIZE = 160;
const PAD = 8;

/** SVG path of 1.6px squares for the given points, projected onto axes (h, v). Exported for tests. */
export function projectionPath(points: readonly Vec3[], h: Axis, v: Axis, extent: number, indices?: readonly number[]): string {
  const span = extent > 0 ? extent : 1;
  const scale = (SIZE / 2 - PAD) / span;
  const mid = SIZE / 2;
  const parts: string[] = [];
  const list = indices ?? points.map((_, i) => i);
  for (const i of list) {
    const p = points[i];
    // SVG y grows downward, so flip the vertical axis.
    const x = mid + p[h] * scale - 0.8;
    const y = mid - p[v] * scale - 0.8;
    parts.push(`M${x.toFixed(1)} ${y.toFixed(1)}h1.6v1.6h-1.6z`);
  }
  return parts.join('');
}

interface PointCloudProjectionsProps {
  points: readonly Vec3[];
  /** Two-class labels (two moons) or null. */
  labels: readonly number[] | null;
  shapeLabel: string;
}

export function PointCloudProjections({ points, labels, shapeLabel }: PointCloudProjectionsProps) {
  const palette = scenePalette(useIsDarkMode());
  let extent = 0;
  for (const p of points) extent = Math.max(extent, Math.abs(p[0]), Math.abs(p[1]), Math.abs(p[2]));
  const groups: Array<{ key: string; color: string; indices: number[]; name: string }> = labels
    ? [0, 1].map((label) => ({
        key: `class-${label}`,
        color: palette.series[label],
        name: label === 0 ? 'upper moon' : 'lower moon',
        indices: labels.flatMap((l, i) => (l === label ? [i] : [])),
      }))
    : [{ key: 'all', color: palette.series[0], name: 'points', indices: points.map((_, i) => i) }];

  return (
    <figure className={`${scenePanelClass} px-3 py-3`} data-testid="point-cloud-projections">
      <figcaption className={`${sceneHintClass} mb-2`}>
        {shapeLabel}: {points.length.toLocaleString('en-US')} points seen from three sides (orthographic projections).
        {labels ? ' Blue is the upper moon, orange the lower moon.' : ''}
      </figcaption>
      {points.length === 0 ? (
        <p className={sceneHintClass}>No points to draw.</p>
      ) : (
        <div className="grid grid-cols-3 gap-2">
          {PROJECTIONS.map((projection) => (
            <div key={projection.id} className="flex min-w-0 flex-col items-center gap-1">
              <svg
                viewBox={`0 0 ${SIZE} ${SIZE}`}
                className="h-auto w-full max-w-[200px]"
                role="img"
                aria-label={`${projection.title} view of ${points.length} points: ${AXIS_NAMES[projection.h]} across, ${AXIS_NAMES[projection.v]} up.`}
              >
                <rect x={0.5} y={0.5} width={SIZE - 1} height={SIZE - 1} rx={6} fill="none" stroke={palette.muted} />
                <line x1={SIZE / 2} y1={PAD} x2={SIZE / 2} y2={SIZE - PAD} stroke={palette.muted} strokeDasharray="2 3" />
                <line x1={PAD} y1={SIZE / 2} x2={SIZE - PAD} y2={SIZE / 2} stroke={palette.muted} strokeDasharray="2 3" />
                {groups.map((group) => (
                  <path key={group.key} d={projectionPath(points, projection.h, projection.v, extent, group.indices)} fill={group.color} />
                ))}
              </svg>
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">{projection.title}</span>
            </div>
          ))}
        </div>
      )}
    </figure>
  );
}

export default PointCloudProjections;
