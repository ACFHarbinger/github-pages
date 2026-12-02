/**
 * How each optimizer is drawn, so identity never rests on colour alone:
 * colour slot + line dash + marker shape, the same in 3D and in the SVG
 * fallback. LIGHT: plain data.
 */

import type { OptimizerKind } from '../../../../../simulations/three/surfaces';

export interface OptimizerEncoding {
  /** Index into `ScenePalette.series`. */
  series: 0 | 1 | 2;
  /** SVG `stroke-dasharray` (empty = solid). */
  dash: string;
  /** Marker shape name used in both renderers. */
  marker: 'circle' | 'square' | 'diamond';
  /** Words for the legend and the screen-reader description. */
  style: string;
}

export const OPTIMIZER_ENCODING: Readonly<Record<OptimizerKind, OptimizerEncoding>> = {
  gd: { series: 0, dash: '', marker: 'circle', style: 'solid line, round marker' },
  momentum: { series: 1, dash: '7 4', marker: 'square', style: 'dashed line, square marker' },
  adam: { series: 2, dash: '2 3', marker: 'diamond', style: 'dotted line, diamond marker' },
};

const numberFormat = new Intl.NumberFormat('en-US', { maximumSignificantDigits: 3 });
const coordFormat = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Compact number for values that span many orders of magnitude. */
export function formatValue(value: number): string {
  if (!Number.isFinite(value)) return 'not finite';
  if (value === 0) return '0';
  const abs = Math.abs(value);
  if (abs < 1e-3 || abs >= 1e5) {
    const [mantissa, exponent] = value.toExponential(2).split('e');
    return `${mantissa} × 10^${Number(exponent)}`;
  }
  return numberFormat.format(value);
}

export function formatCoord(value: number): string {
  // Avoid "-0.00".
  const text = coordFormat.format(value);
  return text === '-0.00' ? '0.00' : text;
}

export function formatPoint(point: readonly [number, number]): string {
  return `(${formatCoord(point[0])}, ${formatCoord(point[1])})`;
}

export function formatRate(value: number): string {
  return String(value);
}
