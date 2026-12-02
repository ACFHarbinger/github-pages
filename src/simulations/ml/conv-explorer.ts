/**
 * 2D convolution arithmetic for the convolution explorer.
 *
 * Like deep-learning libraries, "convolution" here is cross-correlation: the
 * kernel is not flipped. Output position (i, j) reads input
 * (i·s − p + a·d, j·s − p + b·d) for kernel offsets (a, b), with zero padding.
 * Output size per axis (Dumoulin & Visin 2016):
 *   o = floor((n + 2p − d(k − 1) − 1) / s) + 1
 *
 * Pure and deterministic (seeded noise via createRng), no React or DOM.
 */
import { createRng } from './rng';

export type Grid = number[][];
export type ReadonlyGrid = readonly (readonly number[])[];

export interface ConvOptions {
  padding: number;
  stride: number;
  dilation: number;
}

export const DEFAULT_CONV_OPTIONS: ConvOptions = { padding: 1, stride: 1, dilation: 1 };

/** Output length along one axis; may be <= 0 when the dilated kernel does not fit. */
export function convOutputSize(n: number, k: number, { padding, stride, dilation }: ConvOptions): number {
  return Math.floor((n + 2 * padding - dilation * (k - 1) - 1) / stride) + 1;
}

export type ConvResult = { ok: true; output: Grid } | { ok: false; error: string };

function validate(input: ReadonlyGrid, kernel: ReadonlyGrid, opts: ConvOptions): string | null {
  if (input.length === 0 || input[0].length === 0) return 'The input image is empty.';
  if (kernel.length === 0 || kernel[0].length === 0) return 'The kernel is empty.';
  if (input.some((row) => row.length !== input[0].length)) return 'Input rows must all have the same length.';
  if (kernel.some((row) => row.length !== kernel[0].length)) return 'Kernel rows must all have the same length.';
  if (!Number.isInteger(opts.stride) || opts.stride < 1) return 'Stride must be a whole number of at least 1.';
  if (!Number.isInteger(opts.dilation) || opts.dilation < 1) return 'Dilation must be a whole number of at least 1.';
  if (!Number.isInteger(opts.padding) || opts.padding < 0) return 'Padding must be a whole number of at least 0.';
  if (kernel.some((row) => row.some((v) => !Number.isFinite(v)))) return 'Every kernel weight must be a finite number.';
  return null;
}

/** Zero-padded cross-correlation of `input` with `kernel`. Returns an error result instead of throwing. */
export function convolve2d(input: ReadonlyGrid, kernel: ReadonlyGrid, opts: ConvOptions = DEFAULT_CONV_OPTIONS): ConvResult {
  const problem = validate(input, kernel, opts);
  if (problem) return { ok: false, error: problem };
  const H = input.length;
  const W = input[0].length;
  const kh = kernel.length;
  const kw = kernel[0].length;
  const oh = convOutputSize(H, kh, opts);
  const ow = convOutputSize(W, kw, opts);
  if (oh <= 0 || ow <= 0) {
    return {
      ok: false,
      error: `The dilated kernel (${opts.dilation * (kh - 1) + 1}×${opts.dilation * (kw - 1) + 1}) is larger than the padded input (${H + 2 * opts.padding}×${W + 2 * opts.padding}), so the output would be empty.`,
    };
  }
  const { padding: p, stride: s, dilation: d } = opts;
  const output: Grid = [];
  for (let i = 0; i < oh; i += 1) {
    const row: number[] = [];
    for (let j = 0; j < ow; j += 1) {
      let acc = 0;
      for (let a = 0; a < kh; a += 1) {
        const r = i * s - p + a * d;
        if (r < 0 || r >= H) continue;
        for (let b = 0; b < kw; b += 1) {
          const c = j * s - p + b * d;
          if (c < 0 || c >= W) continue;
          acc += input[r][c] * kernel[a][b];
        }
      }
      row.push(acc);
    }
    output.push(row);
  }
  return { ok: true, output };
}

export interface ReceptiveTap {
  /** Input coordinates (may fall in the zero padding, i.e. outside the image). */
  row: number;
  col: number;
  /** Kernel offset that reads this input. */
  kRow: number;
  kCol: number;
  inBounds: boolean;
}

/** The input positions that output cell (outRow, outCol) reads, one per kernel weight. */
export function receptiveField(
  outRow: number,
  outCol: number,
  kernelSize: readonly [number, number],
  inputSize: readonly [number, number],
  { padding, stride, dilation }: ConvOptions,
): ReceptiveTap[] {
  const taps: ReceptiveTap[] = [];
  for (let a = 0; a < kernelSize[0]; a += 1) {
    for (let b = 0; b < kernelSize[1]; b += 1) {
      const row = outRow * stride - padding + a * dilation;
      const col = outCol * stride - padding + b * dilation;
      taps.push({ row, col, kRow: a, kCol: b, inBounds: row >= 0 && row < inputSize[0] && col >= 0 && col < inputSize[1] });
    }
  }
  return taps;
}

/* ---------------------------------------------------------------- kernels */

export type KernelId = 'identity' | 'box' | 'gaussian' | 'sharpen' | 'sobel-x' | 'sobel-y' | 'laplacian' | 'emboss' | 'custom';

export interface KernelPreset {
  id: KernelId;
  label: string;
  weights: Grid;
  description: string;
}

const ninth = 1 / 9;

export const KERNELS: readonly KernelPreset[] = [
  { id: 'identity', label: 'Identity', weights: [[0, 0, 0], [0, 1, 0], [0, 0, 0]], description: 'Copies the centre pixel.' },
  { id: 'box', label: 'Box blur', weights: [[ninth, ninth, ninth], [ninth, ninth, ninth], [ninth, ninth, ninth]], description: 'Average of the 3×3 neighbourhood.' },
  {
    id: 'gaussian',
    label: 'Gaussian blur',
    weights: [[1 / 16, 2 / 16, 1 / 16], [2 / 16, 4 / 16, 2 / 16], [1 / 16, 2 / 16, 1 / 16]],
    description: 'Weighted average that favours the centre (binomial approximation of a Gaussian).',
  },
  { id: 'sharpen', label: 'Sharpen', weights: [[0, -1, 0], [-1, 5, -1], [0, -1, 0]], description: 'Boosts the centre against its four neighbours.' },
  {
    id: 'sobel-x',
    label: 'Sobel x',
    weights: [[-1, 0, 1], [-2, 0, 2], [-1, 0, 1]],
    description: 'Horizontal gradient: positive where brightness increases to the right.',
  },
  {
    id: 'sobel-y',
    label: 'Sobel y',
    weights: [[-1, -2, -1], [0, 0, 0], [1, 2, 1]],
    description: 'Vertical gradient: positive where brightness increases downward.',
  },
  { id: 'laplacian', label: 'Laplacian', weights: [[0, 1, 0], [1, -4, 1], [0, 1, 0]], description: 'Second derivative: responds to edges and spots, zero on flat areas and ramps.' },
  { id: 'emboss', label: 'Emboss', weights: [[-2, -1, 0], [-1, 1, 1], [0, 1, 2]], description: 'Directional relief effect along the diagonal.' },
];

export function kernelById(id: KernelId): KernelPreset | undefined {
  return KERNELS.find((k) => k.id === id);
}

export function isKernelId(value: string | undefined): value is KernelId {
  return value === 'custom' || KERNELS.some((k) => k.id === value);
}

/* --------------------------------------------------------------- patterns */

export type PatternId = 'shapes' | 'checker' | 'ring' | 'stripes' | 'gradient' | 'noise' | 'blank';

export const PATTERNS: readonly { id: PatternId; label: string }[] = [
  { id: 'shapes', label: 'Square and bar' },
  { id: 'ring', label: 'Ring' },
  { id: 'checker', label: 'Checkerboard' },
  { id: 'stripes', label: 'Diagonal stripes' },
  { id: 'gradient', label: 'Gradient' },
  { id: 'noise', label: 'Noise (seeded)' },
  { id: 'blank', label: 'Blank (paint your own)' },
];

export function isPatternId(value: string | undefined): value is PatternId {
  return PATTERNS.some((p) => p.id === value);
}

/** A size×size grayscale image with values in [0, 1]. */
export function makePattern(id: PatternId, size = 28, seed = 7): Grid {
  const rng = createRng(seed);
  const c = (size - 1) / 2;
  const img: Grid = [];
  for (let r = 0; r < size; r += 1) {
    const row: number[] = [];
    for (let col = 0; col < size; col += 1) {
      let v = 0;
      switch (id) {
        case 'shapes': {
          const inSquare = r >= Math.round(size * 0.18) && r < Math.round(size * 0.5) && col >= Math.round(size * 0.14) && col < Math.round(size * 0.46);
          const inBar = col >= Math.round(size * 0.64) && col < Math.round(size * 0.78) && r >= Math.round(size * 0.14) && r < Math.round(size * 0.86);
          const inBase = r >= Math.round(size * 0.68) && r < Math.round(size * 0.8) && col >= Math.round(size * 0.1) && col < Math.round(size * 0.54);
          v = inSquare || inBar || inBase ? 1 : 0;
          break;
        }
        case 'ring': {
          const dist = Math.hypot(r - c, col - c);
          v = dist >= size * 0.22 && dist <= size * 0.36 ? 1 : 0;
          break;
        }
        case 'checker':
          v = (Math.floor(r / 4) + Math.floor(col / 4)) % 2 === 0 ? 1 : 0;
          break;
        case 'stripes':
          v = Math.floor((r + col) / 3) % 2 === 0 ? 1 : 0;
          break;
        case 'gradient':
          v = col / (size - 1);
          break;
        case 'noise':
          v = rng.next();
          break;
        case 'blank':
        default:
          v = 0;
      }
      row.push(v);
    }
    img.push(row);
  }
  return img;
}

/** Set one pixel, returning a new image. */
export function paintPixel(img: ReadonlyGrid, row: number, col: number, value: number): Grid {
  return img.map((r, i) => (i === row ? r.map((v, j) => (j === col ? value : v)) : [...r]));
}

/** [min, max] over a grid (0, 0 for an empty grid). */
export function gridExtent(grid: ReadonlyGrid): [number, number] {
  let lo = Infinity;
  let hi = -Infinity;
  for (const row of grid) for (const v of row) {
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  return lo === Infinity ? [0, 0] : [lo, hi];
}
