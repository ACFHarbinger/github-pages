/**
 * Standard optimization test surfaces for the `loss-landscape-3d` demo.
 *
 * Pure: no DOM, no three.js, no randomness. Each surface is a named, published
 * test function (see `src/demos/meta/three.ts` for references) with an
 * analytic gradient, a plotting domain, its known minima and per-optimizer
 * default step sizes that show typical behaviour within a few hundred steps.
 */

export type Vec2 = readonly [number, number];

export type SurfaceId = 'quadratic' | 'rosenbrock' | 'himmelblau' | 'rastrigin' | 'beale' | 'monkey-saddle';

export type OptimizerKind = 'gd' | 'momentum' | 'adam';

export interface Domain {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
}

export interface StartOption {
  id: string;
  label: string;
  point: Vec2;
}

export interface Surface {
  id: SurfaceId;
  label: string;
  /** Formula in plain text (screen-reader friendly). */
  formula: string;
  /** One sentence on what makes the surface interesting. */
  note: string;
  f: (x: number, y: number) => number;
  grad: (x: number, y: number) => Vec2;
  domain: Domain;
  /** Known global (or, for the saddle, critical) points. */
  minima: readonly Vec2[];
  /** Value at the known minima (`null` when the surface is unbounded below). */
  minValue: number | null;
  starts: readonly StartOption[];
  /** Default learning rate per optimizer (GD and momentum share one; Adam's step size differs). */
  defaultLr: { gd: number; adam: number };
  /** How heights are compressed for display: `log` for surfaces spanning orders of magnitude. */
  heightScale: 'linear' | 'log';
}

export const SURFACE_IDS: readonly SurfaceId[] = ['quadratic', 'rosenbrock', 'himmelblau', 'rastrigin', 'beale', 'monkey-saddle'];

/** Condition numbers offered for the quadratic bowl. */
export const CONDITION_OPTIONS: readonly number[] = [1, 2, 5, 10, 25, 50];
export const DEFAULT_CONDITION = 10;

const TWO_PI = Math.PI * 2;

/** Quadratic bowl f = (x² + κ·y²) / 2. Its Hessian has eigenvalues 1 and κ, so κ is the condition number. */
export function quadraticSurface(condition = DEFAULT_CONDITION): Surface {
  const k = Number.isFinite(condition) && condition >= 1 ? condition : DEFAULT_CONDITION;
  return {
    id: 'quadratic',
    label: `Quadratic bowl (condition number ${formatCondition(k)})`,
    formula: `f(x, y) = (x² + ${formatCondition(k)}·y²) / 2`,
    note: 'A convex bowl whose curvature differs by the condition number between the two axes; large values make plain gradient descent zig-zag.',
    f: (x, y) => 0.5 * (x * x + k * y * y),
    grad: (x, y) => [x, k * y],
    domain: { xMin: -2, xMax: 2, yMin: -2, yMax: 2 },
    minima: [[0, 0]],
    minValue: 0,
    starts: [
      { id: 'a', label: 'Corner (-1.8, 1.2)', point: [-1.8, 1.2] },
      { id: 'b', label: 'Long axis (1.9, 0.2)', point: [1.9, 0.2] },
      { id: 'c', label: 'Short axis (0.3, -1.8)', point: [0.3, -1.8] },
    ],
    defaultLr: { gd: 0.05, adam: 0.05 },
    heightScale: 'linear',
  };
}

function formatCondition(k: number): string {
  return Number.isInteger(k) ? String(k) : k.toFixed(2);
}

const rosenbrock: Surface = {
  id: 'rosenbrock',
  label: 'Rosenbrock function',
  formula: 'f(x, y) = (1 − x)² + 100·(y − x²)²',
  note: 'A long, curved, flat-bottomed valley: finding the valley is easy, following it to the minimum at (1, 1) is slow.',
  f: (x, y) => (1 - x) ** 2 + 100 * (y - x * x) ** 2,
  grad: (x, y) => [-2 * (1 - x) - 400 * x * (y - x * x), 200 * (y - x * x)],
  domain: { xMin: -2, xMax: 2, yMin: -1, yMax: 3 },
  minima: [[1, 1]],
  minValue: 0,
  starts: [
    { id: 'a', label: 'Classic (-1.2, 1)', point: [-1.2, 1] },
    { id: 'b', label: 'Upper left (-1.5, 2.5)', point: [-1.5, 2.5] },
    { id: 'c', label: 'Right (1.5, 1.5)', point: [1.5, 1.5] },
  ],
  defaultLr: { gd: 0.001, adam: 0.05 },
  heightScale: 'log',
};

const himmelblau: Surface = {
  id: 'himmelblau',
  label: "Himmelblau's function",
  formula: 'f(x, y) = (x² + y − 11)² + (x + y² − 7)²',
  note: 'Four global minima with value 0; which one an optimizer reaches depends on where it starts.',
  f: (x, y) => (x * x + y - 11) ** 2 + (x + y * y - 7) ** 2,
  grad: (x, y) => {
    const a = x * x + y - 11;
    const b = x + y * y - 7;
    return [4 * x * a + 2 * b, 2 * a + 4 * y * b];
  },
  domain: { xMin: -5, xMax: 5, yMin: -5, yMax: 5 },
  minima: [
    [3, 2],
    [-2.805118, 3.131312],
    [-3.77931, -3.283186],
    [3.584428, -1.848126],
  ],
  minValue: 0,
  starts: [
    { id: 'a', label: 'Centre (0, 0)', point: [0, 0] },
    { id: 'b', label: 'Left (-1, 0.5)', point: [-1, 0.5] },
    { id: 'c', label: 'Bottom (0.5, -4)', point: [0.5, -4] },
  ],
  defaultLr: { gd: 0.01, adam: 0.1 },
  heightScale: 'log',
};

const rastrigin: Surface = {
  id: 'rastrigin',
  label: 'Rastrigin function',
  formula: 'f(x, y) = 20 + x² − 10·cos(2πx) + y² − 10·cos(2πy)',
  note: 'A bowl covered in regularly spaced local minima; gradient methods usually stop in the nearest one.',
  f: (x, y) => 20 + x * x - 10 * Math.cos(TWO_PI * x) + y * y - 10 * Math.cos(TWO_PI * y),
  grad: (x, y) => [2 * x + 20 * Math.PI * Math.sin(TWO_PI * x), 2 * y + 20 * Math.PI * Math.sin(TWO_PI * y)],
  domain: { xMin: -5.12, xMax: 5.12, yMin: -5.12, yMax: 5.12 },
  minima: [[0, 0]],
  minValue: 0,
  starts: [
    { id: 'a', label: 'Mid (2.3, -1.6)', point: [2.3, -1.6] },
    { id: 'b', label: 'Near centre (0.4, 0.45)', point: [0.4, 0.45] },
    { id: 'c', label: 'Far corner (-4.4, 4.3)', point: [-4.4, 4.3] },
  ],
  defaultLr: { gd: 0.002, adam: 0.05 },
  heightScale: 'linear',
};

const beale: Surface = {
  id: 'beale',
  label: "Beale's function",
  formula: 'f(x, y) = (1.5 − x + xy)² + (2.25 − x + xy²)² + (2.625 − x + xy³)²',
  note: 'Steep walls and a narrow, flat valley leading to the minimum at (3, 0.5); the gradient scale varies enormously.',
  f: (x, y) => (1.5 - x + x * y) ** 2 + (2.25 - x + x * y * y) ** 2 + (2.625 - x + x * y ** 3) ** 2,
  grad: (x, y) => {
    const a = 1.5 - x + x * y;
    const b = 2.25 - x + x * y * y;
    const c = 2.625 - x + x * y ** 3;
    return [2 * a * (y - 1) + 2 * b * (y * y - 1) + 2 * c * (y ** 3 - 1), 2 * a * x + 4 * b * x * y + 6 * c * x * y * y];
  },
  domain: { xMin: -4.5, xMax: 4.5, yMin: -4.5, yMax: 4.5 },
  minima: [[3, 0.5]],
  minValue: 0,
  starts: [
    { id: 'a', label: 'Centre-left (-1, 1)', point: [-1, 1] },
    { id: 'b', label: 'Right (2, 1.5)', point: [2, 1.5] },
    { id: 'c', label: 'Lower (1, -1)', point: [1, -1] },
  ],
  defaultLr: { gd: 0.001, adam: 0.05 },
  heightScale: 'log',
};

const monkeySaddle: Surface = {
  id: 'monkey-saddle',
  label: 'Monkey saddle',
  formula: 'f(x, y) = x³ − 3xy²',
  note: 'A saddle point at the origin with three downhill directions; the surface has no minimum, so optimizers leave the plotted region.',
  f: (x, y) => x ** 3 - 3 * x * y * y,
  grad: (x, y) => [3 * x * x - 3 * y * y, -6 * x * y],
  domain: { xMin: -1.5, xMax: 1.5, yMin: -1.5, yMax: 1.5 },
  minima: [[0, 0]],
  minValue: null,
  starts: [
    { id: 'a', label: 'Near the saddle (0.3, 0.05)', point: [0.3, 0.05] },
    { id: 'b', label: 'Ridge (0.8, 0.1)', point: [0.8, 0.1] },
    { id: 'c', label: 'Valley edge (-0.2, 0.6)', point: [-0.2, 0.6] },
  ],
  defaultLr: { gd: 0.02, adam: 0.02 },
  heightScale: 'linear',
};

const FIXED: Record<Exclude<SurfaceId, 'quadratic'>, Surface> = {
  rosenbrock,
  himmelblau,
  rastrigin,
  beale,
  'monkey-saddle': monkeySaddle,
};

/** Short names for selects and tables. */
export const SURFACE_NAMES: Readonly<Record<SurfaceId, string>> = {
  quadratic: 'Quadratic bowl',
  rosenbrock: 'Rosenbrock',
  himmelblau: 'Himmelblau',
  rastrigin: 'Rastrigin',
  beale: 'Beale',
  'monkey-saddle': 'Monkey saddle',
};

export function isSurfaceId(value: unknown): value is SurfaceId {
  return typeof value === 'string' && (SURFACE_IDS as readonly string[]).includes(value);
}

export function getSurface(id: SurfaceId, options: { condition?: number } = {}): Surface {
  return id === 'quadratic' ? quadraticSurface(options.condition) : FIXED[id];
}

/** Preset names understood by the demo (`::demo{id="loss-landscape-3d" preset="..."}`). */
export interface LandscapePreset {
  surface: SurfaceId;
  condition?: number;
}

const PRESET_ALIASES: Readonly<Record<string, LandscapePreset>> = {
  bowl: { surface: 'quadratic', condition: 1 },
  'ill-conditioned': { surface: 'quadratic', condition: 25 },
  saddle: { surface: 'monkey-saddle' },
};

/** Resolves a preset name (case-insensitive). Unknown or empty names return `null`. */
export function resolvePreset(preset: string | undefined | null): LandscapePreset | null {
  if (!preset) return null;
  const key = preset.trim().toLowerCase();
  if (isSurfaceId(key)) return { surface: key };
  return PRESET_ALIASES[key] ?? null;
}

export interface SurfaceSample {
  /** Samples per axis. */
  resolution: number;
  /** Row-major values: `values[j * resolution + i]` at x index i, y index j. */
  values: Float64Array;
  min: number;
  max: number;
}

/** x coordinate of grid column `i` (and likewise for y). */
export function gridCoord(min: number, max: number, index: number, resolution: number): number {
  return resolution <= 1 ? min : min + ((max - min) * index) / (resolution - 1);
}

/** Samples the surface on a `resolution × resolution` grid covering its domain. */
export function sampleSurface(surface: Surface, resolution: number): SurfaceSample {
  const n = Math.max(2, Math.floor(resolution));
  const values = new Float64Array(n * n);
  let min = Infinity;
  let max = -Infinity;
  const { xMin, xMax, yMin, yMax } = surface.domain;
  for (let j = 0; j < n; j += 1) {
    const y = gridCoord(yMin, yMax, j, n);
    for (let i = 0; i < n; i += 1) {
      const value = surface.f(gridCoord(xMin, xMax, i, n), y);
      values[j * n + i] = value;
      if (value < min) min = value;
      if (value > max) max = value;
    }
  }
  return { resolution: n, values, min, max };
}

/**
 * Maps a function value to a display height in [0, 1] (values outside the
 * sampled range are clamped). Log-scaled surfaces use log1p(f − min), so
 * valleys stay visible next to walls thousands of times higher. The mesh,
 * the 3D trajectories and the SVG contours all use this same transform.
 */
export function heightTransform(surface: Surface, sample: Pick<SurfaceSample, 'min' | 'max'>): (value: number) => number {
  const { min, max } = sample;
  const span = max - min;
  if (!(span > 0)) return () => 0;
  if (surface.heightScale === 'log') {
    const denom = Math.log1p(span);
    return (value) => {
      if (!Number.isFinite(value)) return value > 0 ? 1 : 0;
      const t = Math.log1p(Math.max(0, value - min)) / denom;
      return Math.min(1, Math.max(0, t));
    };
  }
  return (value) => {
    if (!Number.isFinite(value)) return value > 0 ? 1 : 0;
    return Math.min(1, Math.max(0, (value - min) / span));
  };
}

/** Inverse of `heightTransform` (display height in [0, 1] back to a function value). */
export function inverseHeight(surface: Surface, sample: Pick<SurfaceSample, 'min' | 'max'>, t: number): number {
  const span = sample.max - sample.min;
  const clamped = Math.min(1, Math.max(0, t));
  if (surface.heightScale === 'log') return sample.min + Math.expm1(clamped * Math.log1p(Math.max(0, span)));
  return sample.min + clamped * span;
}

export function inDomain(domain: Domain, point: Vec2): boolean {
  return point[0] >= domain.xMin && point[0] <= domain.xMax && point[1] >= domain.yMin && point[1] <= domain.yMax;
}

/** Linear interpolation between two `#rrggbb` colours, returned as [r, g, b] in [0, 1]. */
export function mixHex(low: string, high: string, t: number): [number, number, number] {
  const a = parseHex(low);
  const b = parseHex(high);
  const u = Math.min(1, Math.max(0, Number.isFinite(t) ? t : 0));
  return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
}

export function toHex(rgb: readonly [number, number, number]): string {
  return `#${rgb
    .map((channel) =>
      Math.round(Math.min(1, Math.max(0, channel)) * 255)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
}

function parseHex(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const value = Number.parseInt(full, 16);
  if (full.length !== 6 || Number.isNaN(value)) return [0, 0, 0];
  return [((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255];
}

export interface SurfaceMeshData {
  /** xyz per vertex (world units, y up). */
  positions: Float32Array;
  /** rgb per vertex in [0, 1]. */
  colors: Float32Array;
  /** Triangle indices (two per grid cell). */
  indices: Uint32Array;
}

/** World-space layout for a surface: the domain maps to a square `size` wide, heights to [0, `height`]. */
export interface WorldLayout {
  size: number;
  height: number;
}

export const DEFAULT_LAYOUT: WorldLayout = { size: 6, height: 2.4 };

/** Domain point and function value to world coordinates (x right, y up, z toward the viewer for low y). */
export function toWorld(
  domain: Domain,
  transform: (value: number) => number,
  point: Vec2,
  value: number,
  layout: WorldLayout = DEFAULT_LAYOUT,
): [number, number, number] {
  const u = (point[0] - domain.xMin) / (domain.xMax - domain.xMin);
  const v = (point[1] - domain.yMin) / (domain.yMax - domain.yMin);
  return [(u - 0.5) * layout.size, transform(value) * layout.height, (0.5 - v) * layout.size];
}

/**
 * Height-mapped mesh buffers for a sampled surface, coloured along a
 * sequential ramp from `low` to `high` by display height.
 */
export function buildSurfaceMesh(
  surface: Surface,
  sample: SurfaceSample,
  colors: { low: string; high: string },
  layout: WorldLayout = DEFAULT_LAYOUT,
): SurfaceMeshData {
  const n = sample.resolution;
  const transform = heightTransform(surface, sample);
  const positions = new Float32Array(n * n * 3);
  const vertexColors = new Float32Array(n * n * 3);
  const { domain } = surface;
  for (let j = 0; j < n; j += 1) {
    const y = gridCoord(domain.yMin, domain.yMax, j, n);
    for (let i = 0; i < n; i += 1) {
      const index = j * n + i;
      const value = sample.values[index];
      const world = toWorld(domain, transform, [gridCoord(domain.xMin, domain.xMax, i, n), y], value, layout);
      positions.set(world, index * 3);
      vertexColors.set(mixHex(colors.low, colors.high, transform(value)), index * 3);
    }
  }
  const indices = new Uint32Array((n - 1) * (n - 1) * 6);
  let k = 0;
  for (let j = 0; j < n - 1; j += 1) {
    for (let i = 0; i < n - 1; i += 1) {
      const a = j * n + i;
      const b = a + 1;
      const c = a + n;
      const d = c + 1;
      // Counter-clockwise when viewed from above (+y), so normals point up.
      indices.set([a, b, c, b, d, c], k);
      k += 6;
    }
  }
  return { positions, colors: vertexColors, indices };
}

/** Evenly spaced levels in display-height space, returned as function values. */
export function contourLevels(surface: Surface, sample: SurfaceSample, count: number): number[] {
  const levels: number[] = [];
  const n = Math.max(1, Math.floor(count));
  for (let i = 1; i <= n; i += 1) levels.push(inverseHeight(surface, sample, i / (n + 1)));
  return levels;
}

export type Segment = readonly [number, number, number, number];

/**
 * Marching squares: line segments (in grid-index coordinates, x = column,
 * y = row) where the sampled field crosses `level`. Saddle cells are
 * resolved with the cell-centre average.
 */
export function contourSegments(sample: SurfaceSample, level: number): Segment[] {
  const n = sample.resolution;
  const v = sample.values;
  const segments: Segment[] = [];
  const lerp = (a: number, b: number) => {
    const d = b - a;
    return d === 0 ? 0.5 : (level - a) / d;
  };
  for (let j = 0; j < n - 1; j += 1) {
    for (let i = 0; i < n - 1; i += 1) {
      const v0 = v[j * n + i]; // (i, j)
      const v1 = v[j * n + i + 1]; // (i+1, j)
      const v2 = v[(j + 1) * n + i + 1]; // (i+1, j+1)
      const v3 = v[(j + 1) * n + i]; // (i, j+1)
      const code = (v0 > level ? 1 : 0) | (v1 > level ? 2 : 0) | (v2 > level ? 4 : 0) | (v3 > level ? 8 : 0);
      if (code === 0 || code === 15) continue;
      // Edge crossing points.
      const bottom = (): [number, number] => [i + lerp(v0, v1), j];
      const right = (): [number, number] => [i + 1, j + lerp(v1, v2)];
      const top = (): [number, number] => [i + lerp(v3, v2), j + 1];
      const left = (): [number, number] => [i, j + lerp(v0, v3)];
      const push = (p: [number, number], q: [number, number]) => segments.push([p[0], p[1], q[0], q[1]]);
      switch (code) {
        case 1:
        case 14:
          push(left(), bottom());
          break;
        case 2:
        case 13:
          push(bottom(), right());
          break;
        case 3:
        case 12:
          push(left(), right());
          break;
        case 4:
        case 11:
          push(right(), top());
          break;
        case 6:
        case 9:
          push(bottom(), top());
          break;
        case 7:
        case 8:
          push(left(), top());
          break;
        case 5:
        case 10: {
          const centre = (v0 + v1 + v2 + v3) / 4 > level;
          // code 5: corners 0 and 2 above. If the centre is above too, they connect.
          if ((code === 5) === centre) {
            push(left(), top());
            push(bottom(), right());
          } else {
            push(left(), bottom());
            push(right(), top());
          }
          break;
        }
        default:
          break;
      }
    }
  }
  return segments;
}
