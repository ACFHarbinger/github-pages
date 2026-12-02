/**
 * Value -> colour functions for heatmaps and canvases, built from the theme's
 * ramps with d3. Sequential = magnitude (one hue, light to dark); diverging =
 * signed values (blue <-> red through a neutral grey at the midpoint).
 */
import { interpolateRgbBasis, scaleDiverging, scaleSequential } from 'd3';
import type { ChartTheme } from '../theme';

export type ColorFn = (value: number) => string;

/** Magnitude scale over `[min, max]`, clamped. NaN maps to the surface colour. */
export function sequentialColor(theme: ChartTheme, domain: readonly [number, number]): ColorFn {
  const [lo, hi] = domain[0] === domain[1] ? [domain[0], domain[0] + 1] : domain;
  const scale = scaleSequential(interpolateRgbBasis(theme.sequential as string[])).domain([lo, hi]).clamp(true);
  return (value) => (Number.isFinite(value) ? scale(value) : theme.ink.surface);
}

/**
 * Signed scale centred on `mid` (default 0) reaching full colour at
 * `mid ± maxAbs`, clamped. Pass the larger absolute extent so equal
 * magnitudes get equal intensity on both arms.
 */
export function divergingColor(theme: ChartTheme, maxAbs: number, mid = 0): ColorFn {
  const span = maxAbs > 0 && Number.isFinite(maxAbs) ? maxAbs : 1;
  const scale = scaleDiverging(interpolateRgbBasis(theme.diverging as string[]))
    .domain([mid - span, mid, mid + span])
    .clamp(true);
  return (value) => (Number.isFinite(value) ? scale(value) : theme.ink.surface);
}

/** Largest absolute finite value in a matrix (0 if none): the natural `maxAbs` for `divergingColor`. */
export function maxAbsOf(values: readonly (readonly number[])[]): number {
  let m = 0;
  for (const row of values) for (const v of row) if (Number.isFinite(v)) m = Math.max(m, Math.abs(v));
  return m;
}
