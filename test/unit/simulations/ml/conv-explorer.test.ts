import { describe, expect, it } from 'vitest';
import {
  KERNELS,
  PATTERNS,
  convOutputSize,
  convolve2d,
  gridExtent,
  isKernelId,
  kernelById,
  makePattern,
  paintPixel,
  receptiveField,
  type Grid,
} from '@/src/simulations/ml/conv-explorer';

const opts = (padding: number, stride: number, dilation: number) => ({ padding, stride, dilation });

describe('convOutputSize', () => {
  it.each([
    [28, 3, opts(1, 1, 1), 28],
    [28, 3, opts(0, 1, 1), 26],
    [28, 3, opts(1, 2, 1), 14],
    [28, 3, opts(0, 1, 2), 24],
    [5, 3, opts(0, 2, 1), 2],
    [7, 3, opts(1, 3, 2), 2],
    [4, 3, opts(0, 1, 3), -2],
  ])('n=%i k=%i %o -> %i', (n, k, o, expected) => {
    expect(convOutputSize(n, k, o)).toBe(expected);
  });
});

const ramp4: Grid = [
  [1, 2, 3, 4],
  [5, 6, 7, 8],
  [9, 10, 11, 12],
  [13, 14, 15, 16],
];
const ones3: Grid = [
  [1, 1, 1],
  [1, 1, 1],
  [1, 1, 1],
];

describe('convolve2d', () => {
  it('sums 3x3 windows without padding', () => {
    const res = convolve2d(ramp4, ones3, opts(0, 1, 1));
    expect(res).toEqual({ ok: true, output: [[54, 63], [90, 99]] });
  });

  it('zero-pads and strides', () => {
    const res = convolve2d(ramp4, ones3, opts(1, 2, 1));
    // Windows centred on (0,0), (0,2), (2,0), (2,2).
    expect(res).toEqual({ ok: true, output: [[14, 30], [57, 99]] });
  });

  it('is cross-correlation (no kernel flip): Sobel x is positive on a dark-to-bright edge', () => {
    const edge: Grid = Array.from({ length: 4 }, () => [0, 0, 1, 1]);
    const sobelX = kernelById('sobel-x')!.weights;
    const valid = convolve2d(edge, sobelX, opts(0, 1, 1));
    expect(valid).toEqual({ ok: true, output: [[4, 4], [4, 4]] });
    const padded = convolve2d(edge, sobelX, opts(1, 1, 1));
    if (!padded.ok) throw new Error(padded.error);
    expect(padded.output[0][0]).toBe(0);
    // Right border: the padding reads as zero, so the "edge" goes bright-to-dark.
    expect(padded.output[0][3]).toBe(-3);
    expect(padded.output[1][3]).toBe(-4);
  });

  it('identity with padding 1 returns the image', () => {
    const res = convolve2d(ramp4, kernelById('identity')!.weights, opts(1, 1, 1));
    expect(res).toEqual({ ok: true, output: ramp4 });
  });

  it('dilation spaces the kernel taps', () => {
    const delta: Grid = Array.from({ length: 5 }, (_, r) => Array.from({ length: 5 }, (_, c) => (r === 2 && c === 2 ? 1 : 0)));
    const topLeft: Grid = [
      [1, 0, 0],
      [0, 0, 0],
      [0, 0, 0],
    ];
    const res = convolve2d(delta, topLeft, opts(2, 1, 2));
    if (!res.ok) throw new Error(res.error);
    expect(res.output.length).toBe(5);
    // out(i, j) reads input(i - 2, j - 2) through the top-left tap.
    expect(res.output[4][4]).toBe(1);
    expect(res.output.flat().reduce((a, b) => a + b, 0)).toBe(1);
  });

  it('returns errors instead of throwing', () => {
    expect(convolve2d(ramp4, ones3, opts(0, 1, 3))).toMatchObject({ ok: false, error: expect.stringContaining('empty') });
    expect(convolve2d([], ones3)).toMatchObject({ ok: false });
    expect(convolve2d(ramp4, [[1, Number.NaN, 1]])).toMatchObject({ ok: false, error: expect.stringContaining('finite') });
    expect(convolve2d(ramp4, ones3, opts(0, 0, 1))).toMatchObject({ ok: false, error: expect.stringContaining('Stride') });
  });

  it('box and gaussian kernels sum to one; Laplacian and Sobel sum to zero', () => {
    const total = (id: Parameters<typeof kernelById>[0]) => kernelById(id)!.weights.flat().reduce((a, b) => a + b, 0);
    expect(total('box')).toBeCloseTo(1, 12);
    expect(total('gaussian')).toBeCloseTo(1, 12);
    expect(total('laplacian')).toBe(0);
    expect(total('sobel-x')).toBe(0);
    expect(total('sobel-y')).toBe(0);
    expect(KERNELS.every((k) => k.weights.length === 3)).toBe(true);
  });
});

describe('receptiveField', () => {
  it('maps an output cell to dilated, strided input taps', () => {
    const taps = receptiveField(1, 2, [3, 3], [6, 6], opts(1, 2, 2));
    expect(taps.map((t) => [t.row, t.col])).toEqual([
      [1, 3], [1, 5], [1, 7],
      [3, 3], [3, 5], [3, 7],
      [5, 3], [5, 5], [5, 7],
    ]);
    expect(taps.filter((t) => !t.inBounds).map((t) => t.col)).toEqual([7, 7, 7]);
  });

  it('marks padding taps as out of bounds', () => {
    const taps = receptiveField(0, 0, [3, 3], [4, 4], opts(1, 1, 1));
    expect(taps.filter((t) => t.inBounds)).toHaveLength(4);
  });
});

describe('patterns', () => {
  it('builds 28x28 images in [0, 1], deterministically', () => {
    for (const { id } of PATTERNS) {
      const img = makePattern(id);
      expect(img).toHaveLength(28);
      expect(img.every((r) => r.length === 28)).toBe(true);
      const [lo, hi] = gridExtent(img);
      expect(lo).toBeGreaterThanOrEqual(0);
      expect(hi).toBeLessThanOrEqual(1);
    }
    expect(makePattern('noise', 28, 3)).toEqual(makePattern('noise', 28, 3));
    expect(makePattern('noise', 28, 3)).not.toEqual(makePattern('noise', 28, 4));
    expect(gridExtent(makePattern('blank'))).toEqual([0, 0]);
  });

  it('paints immutably', () => {
    const img = makePattern('blank', 4);
    const next = paintPixel(img, 1, 2, 1);
    expect(next[1][2]).toBe(1);
    expect(img[1][2]).toBe(0);
    expect(isKernelId('custom')).toBe(true);
    expect(isKernelId('blur')).toBe(false);
  });
});
