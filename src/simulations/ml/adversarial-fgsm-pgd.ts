/**
 * Adversarial robustness evaluation on a tiny, locally trained classifier.
 *
 * FGSM (Goodfellow, Shlens & Szegedy 2015): x' = x + eps * sign(grad_x L).
 * PGD (Madry et al. 2018): from a random start inside the L-infinity ball,
 * repeat x <- Proj_{B(x0, eps)}(x + alpha * sign(grad_x L)).
 * Adversarial training replaces part of each mini-batch with PGD examples.
 *
 * Educational and defensive: the only model ever attacked is the small MLP
 * trained here on synthetic data. Pure and deterministic (seeded); no React,
 * no DOM, no Math.random, so it runs in a Web Worker and in tests.
 */
import { clampVec, sign, type ReadonlyVec, type Vec } from './linalg';
import { createMLP, evaluate, inputGradient, predictClass, predictProba, trainStep, type MLP } from './mlp';
import { makeDataset2D } from './datasets';
import { createRng, type Rng } from './rng';

export type AdvDatasetKind = 'moons' | 'circles' | 'glyphs';
export const ADV_DATASET_KINDS: readonly AdvDatasetKind[] = ['moons', 'circles', 'glyphs'];

export interface AdvDataset {
  kind: AdvDatasetKind;
  inputs: Vec[];
  labels: number[];
  classes: number;
  classNames: string[];
  /** Input dimension (2 for the 2D sets, 64 for 8x8 glyphs). */
  dim: number;
  /** Valid input range (pixels in [0, 1]); null means unbounded. */
  bounds: [number, number] | null;
}

export const GLYPH_SIZE = 8;
export const GLYPH_CLASSES = ['vertical bar', 'horizontal bar', 'plus', 'square ring'];

/** One procedurally drawn 8x8 glyph (row-major, values in [0, 1]). */
export function drawGlyph(cls: number, rng: Rng, noise = 0.12): Vec {
  const s = GLYPH_SIZE;
  const img = new Array<number>(s * s).fill(0);
  const set = (r: number, c: number) => {
    if (r >= 0 && r < s && c >= 0 && c < s) img[r * s + c] = 1;
  };
  const a = rng.intBetween(2, 5);
  const lo = rng.intBetween(0, 1);
  const hi = rng.intBetween(6, 7);
  switch (cls) {
    case 0:
      for (let r = lo; r <= hi; r += 1) set(r, a);
      break;
    case 1:
      for (let c = lo; c <= hi; c += 1) set(a, c);
      break;
    case 2: {
      const b = rng.intBetween(2, 5);
      for (let i = 1; i <= 6; i += 1) {
        set(i, b);
        set(a, i);
      }
      break;
    }
    default: {
      const top = rng.intBetween(0, 2);
      const left = rng.intBetween(0, 2);
      const size = rng.intBetween(4, 6);
      const bottom = Math.min(s - 1, top + size - 1);
      const right = Math.min(s - 1, left + size - 1);
      for (let c = left; c <= right; c += 1) {
        set(top, c);
        set(bottom, c);
      }
      for (let r = top; r <= bottom; r += 1) {
        set(r, left);
        set(r, right);
      }
    }
  }
  return img.map((v) => Math.min(1, Math.max(0, v * rng.uniform(0.75, 1) + rng.gaussian(0, noise))));
}

export function makeGlyphs({ n = 200, seed = 1, noise = 0.12 } = {}): AdvDataset {
  const rng = createRng(seed);
  const inputs: Vec[] = [];
  const labels: number[] = [];
  for (let i = 0; i < n; i += 1) {
    const cls = i % GLYPH_CLASSES.length;
    inputs.push(drawGlyph(cls, rng, noise));
    labels.push(cls);
  }
  return { kind: 'glyphs', inputs, labels, classes: GLYPH_CLASSES.length, classNames: GLYPH_CLASSES.slice(), dim: GLYPH_SIZE * GLYPH_SIZE, bounds: [0, 1] };
}

export function makeAdvDataset(kind: AdvDatasetKind, seed = 1): AdvDataset {
  if (kind === 'glyphs') return makeGlyphs({ n: 200, seed });
  const data = makeDataset2D(kind, { n: 240, seed });
  return {
    kind,
    inputs: data.points,
    labels: data.labels,
    classes: 2,
    classNames: kind === 'moons' ? ['upper moon', 'lower moon'] : ['outer ring', 'inner ring'],
    dim: 2,
    bounds: null,
  };
}

/** Deterministic split: the last `testFraction` of a seeded permutation is the test set. */
export function splitDataset(data: AdvDataset, testFraction = 0.25, seed = 7): { train: AdvDataset; test: AdvDataset } {
  const order = createRng(seed).shuffle(data.inputs.map((_, i) => i));
  const nTest = Math.max(1, Math.round(order.length * testFraction));
  const pick = (idx: number[]): AdvDataset => ({ ...data, inputs: idx.map((i) => data.inputs[i]), labels: idx.map((i) => data.labels[i]) });
  return { train: pick(order.slice(nTest)), test: pick(order.slice(0, nTest)) };
}

// ------------------------------------------------------------------ attacks

function clipToBounds(x: ReadonlyVec, bounds: readonly [number, number] | null | undefined): Vec {
  return bounds ? clampVec(x, bounds[0], bounds[1]) : x.slice();
}

/** Project onto the L-infinity ball of radius eps around x0, then onto the valid input range. */
export function projectLinf(x: ReadonlyVec, x0: ReadonlyVec, eps: number, bounds?: readonly [number, number] | null): Vec {
  const lo = x0.map((v) => v - eps);
  const hi = x0.map((v) => v + eps);
  return clipToBounds(clampVec(x, lo, hi), bounds);
}

export function linfDistance(a: ReadonlyVec, b: ReadonlyVec): number {
  let m = 0;
  for (let i = 0; i < a.length; i += 1) m = Math.max(m, Math.abs(a[i] - b[i]));
  return m;
}

export interface AttackResult {
  /** Final adversarial input. */
  x: Vec;
  /** Iterates: path[0] is the clean input, the last entry is `x`. */
  path: Vec[];
  /** Loss of the true label at each iterate. */
  losses: number[];
}

/** Fast Gradient Sign Method: one step of size eps along sign(grad_x loss). */
export function fgsm(mlp: MLP, x: ReadonlyVec, label: number, eps: number, bounds?: readonly [number, number] | null): AttackResult {
  if (!(eps >= 0)) throw new RangeError(`fgsm: eps must be >= 0, got ${eps}`);
  const g = inputGradient(mlp, x, label);
  const s = sign(g.gradient);
  const adv = clipToBounds(
    x.map((v, i) => v + eps * s[i]),
    bounds,
  );
  return { x: adv, path: [x.slice(), adv], losses: [g.loss, inputGradient(mlp, adv, label).loss] };
}

export interface PgdOptions {
  eps: number;
  /** Number of gradient steps (default 10). */
  steps?: number;
  /** Step size; default 2.5 * eps / steps (Madry et al.). */
  alpha?: number;
  /** Start from a uniform random point in the ball (default true). */
  randomStart?: boolean;
  /** Seed for the random start. */
  seed?: number;
  bounds?: readonly [number, number] | null;
}

/** Projected Gradient Descent (ascent on the loss) inside the L-infinity ball. */
export function pgd(mlp: MLP, x: ReadonlyVec, label: number, options: PgdOptions): AttackResult {
  const { eps, steps = 10, randomStart = true, seed = 1, bounds = null } = options;
  if (!(eps >= 0)) throw new RangeError(`pgd: eps must be >= 0, got ${eps}`);
  const k = Math.max(1, Math.floor(steps));
  const alpha = options.alpha ?? (2.5 * eps) / k;
  const rng = createRng(seed);
  const x0 = x.slice();
  const path: Vec[] = [x0];
  const losses: number[] = [inputGradient(mlp, x0, label).loss];
  let cur = x0;
  if (randomStart && eps > 0) {
    cur = projectLinf(
      x0.map((v) => v + rng.uniform(-eps, eps)),
      x0,
      eps,
      bounds,
    );
    path.push(cur);
    losses.push(inputGradient(mlp, cur, label).loss);
  }
  for (let t = 0; t < k; t += 1) {
    const g = inputGradient(mlp, cur, label).gradient;
    const s = sign(g);
    cur = projectLinf(
      cur.map((v, i) => v + alpha * s[i]),
      x0,
      eps,
      bounds,
    );
    path.push(cur);
    losses.push(inputGradient(mlp, cur, label).loss);
  }
  return { x: cur, path, losses };
}

export type AttackKind = 'fgsm' | 'pgd';

export function attack(
  mlp: MLP,
  x: ReadonlyVec,
  label: number,
  kind: AttackKind,
  { eps, steps = 10, seed = 1, bounds = null }: { eps: number; steps?: number; seed?: number; bounds?: readonly [number, number] | null },
): AttackResult {
  return kind === 'fgsm' ? fgsm(mlp, x, label, eps, bounds) : pgd(mlp, x, label, { eps, steps, seed, bounds });
}

/** Fraction of points still classified correctly after the attack (clean errors count as failures). */
export function robustAccuracy(
  mlp: MLP,
  inputs: readonly ReadonlyVec[],
  labels: readonly number[],
  kind: AttackKind,
  { eps, steps = 10, seed = 1, bounds = null }: { eps: number; steps?: number; seed?: number; bounds?: readonly [number, number] | null },
): number {
  if (inputs.length === 0) return NaN;
  let hits = 0;
  inputs.forEach((x, i) => {
    const adv = eps === 0 ? x : attack(mlp, x, labels[i], kind, { eps, steps, seed: seed * 7919 + i, bounds }).x;
    if (predictClass(mlp, adv) === labels[i]) hits += 1;
  });
  return hits / inputs.length;
}

// ----------------------------------------------------------------- training

export interface TrainConfig {
  hidden: number[];
  epochs: number;
  learningRate: number;
  batchSize: number;
}

export function trainConfig(kind: AdvDatasetKind): TrainConfig {
  return kind === 'glyphs'
    ? { hidden: [16], epochs: 30, learningRate: 0.3, batchSize: 20 }
    : { hidden: [16, 16], epochs: 120, learningRate: 0.5, batchSize: 24 };
}

/** Default epsilon grid for the robustness curve. */
export function epsGrid(kind: AdvDatasetKind): number[] {
  const max = kind === 'glyphs' ? 0.25 : 0.5;
  return Array.from({ length: 11 }, (_, i) => Number(((max * i) / 10).toFixed(4)));
}

export interface ProgressContext {
  progress?(fraction: number): void;
  isCancelled?(): boolean;
}

export interface TrainOptions {
  seed?: number;
  /** When set, each mini-batch is augmented with PGD examples at this radius. */
  adversarial?: { eps: number; steps: number } | null;
  /** Overrides for tests. */
  epochs?: number;
}

export interface TrainHistoryPoint {
  epoch: number;
  loss: number;
  accuracy: number;
}

/** Train a fresh MLP with shuffled mini-batch SGD (optionally PGD adversarial training). */
export function trainClassifier(
  train: AdvDataset,
  { seed = 1, adversarial = null, epochs }: TrainOptions = {},
  ctx: ProgressContext = {},
  progressSpan: [number, number] = [0, 1],
): { mlp: MLP; history: TrainHistoryPoint[] } | null {
  const cfg = trainConfig(train.kind);
  const nEpochs = epochs ?? cfg.epochs;
  let mlp = createMLP({ sizes: [train.dim, ...cfg.hidden, train.classes], activation: 'tanh', seed });
  const rng = createRng(seed).fork('batches');
  const history: TrainHistoryPoint[] = [];
  for (let epoch = 0; epoch < nEpochs; epoch += 1) {
    if (ctx.isCancelled?.()) return null;
    const order = rng.shuffle(train.inputs.map((_, i) => i));
    let lossSum = 0;
    let accSum = 0;
    for (let start = 0; start < order.length; start += cfg.batchSize) {
      const idx = order.slice(start, start + cfg.batchSize);
      let xs = idx.map((i) => train.inputs[i]);
      let ys = idx.map((i) => train.labels[i]);
      if (adversarial && adversarial.eps > 0) {
        const model = mlp;
        const advXs = idx.map((i, b) =>
          pgd(model, train.inputs[i], train.labels[i], { eps: adversarial.eps, steps: adversarial.steps, seed: epoch * 100003 + start + b, bounds: train.bounds }).x,
        );
        xs = [...xs, ...advXs];
        ys = [...ys, ...ys];
      }
      const step = trainStep(mlp, xs, ys, { learningRate: cfg.learningRate });
      mlp = step.mlp;
      lossSum += step.loss * idx.length;
      accSum += step.accuracy * idx.length;
    }
    history.push({ epoch: epoch + 1, loss: lossSum / order.length, accuracy: accSum / order.length });
    ctx.progress?.(progressSpan[0] + ((epoch + 1) / nEpochs) * (progressSpan[1] - progressSpan[0]));
  }
  return { mlp, history };
}

// --------------------------------------------------------------- experiment

export interface ExperimentInput {
  kind: AdvDatasetKind;
  seed: number;
  /** Also train a PGD adversarially trained model. */
  adversarialTraining: boolean;
  /** Radius used during adversarial training. */
  trainEps: number;
  /** PGD steps used inside adversarial training (keep small; default 3). */
  trainSteps?: number;
  /** PGD steps used for the robustness curve (default 10). */
  evalSteps?: number;
  /** Override epochs (tests). */
  epochs?: number;
}

export interface CurvePoint {
  eps: number;
  fgsm: number;
  pgd: number;
}

export interface ModelReport {
  mlp: MLP;
  cleanAccuracy: number;
  trainHistory: TrainHistoryPoint[];
  curve: CurvePoint[];
}

export interface ExperimentResult {
  kind: AdvDatasetKind;
  test: AdvDataset;
  standard: ModelReport;
  adversarial: ModelReport | null;
  evalSteps: number;
}

function report(mlp: MLP, history: TrainHistoryPoint[], test: AdvDataset, grid: number[], evalSteps: number, seed: number): ModelReport {
  const curve = grid.map((eps) => ({
    eps,
    fgsm: robustAccuracy(mlp, test.inputs, test.labels, 'fgsm', { eps, bounds: test.bounds }),
    pgd: robustAccuracy(mlp, test.inputs, test.labels, 'pgd', { eps, steps: evalSteps, seed, bounds: test.bounds }),
  }));
  return { mlp, cleanAccuracy: evaluate(mlp, test.inputs, test.labels).accuracy, trainHistory: history, curve };
}

/**
 * Train a standard model (and optionally an adversarially trained one) and
 * measure robust accuracy versus epsilon on the held-out split. Plain-data
 * input and output so it can run in a Web Worker.
 */
export function runExperiment(input: ExperimentInput, ctx: ProgressContext = {}): ExperimentResult | null {
  const { kind, seed, adversarialTraining, trainEps, trainSteps = 3, evalSteps = 10, epochs } = input;
  const data = makeAdvDataset(kind, seed);
  const { train, test } = splitDataset(data, 0.25, seed + 1);
  const grid = epsGrid(kind);
  const share = adversarialTraining ? 0.3 : 0.8;
  const std = trainClassifier(train, { seed, epochs }, ctx, [0, share]);
  if (!std) return null;
  const standard = report(std.mlp, std.history, test, grid, evalSteps, seed);
  let adversarial: ModelReport | null = null;
  if (adversarialTraining) {
    const adv = trainClassifier(train, { seed, epochs, adversarial: { eps: trainEps, steps: trainSteps } }, ctx, [0.35, 0.9]);
    if (!adv) return null;
    adversarial = report(adv.mlp, adv.history, test, grid, evalSteps, seed);
  }
  ctx.progress?.(1);
  return { kind, test, standard, adversarial, evalSteps };
}

/** Class probabilities, for readouts. */
export function probabilities(mlp: MLP, x: ReadonlyVec): Vec {
  return predictProba(mlp, x);
}
