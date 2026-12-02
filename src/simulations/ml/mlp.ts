/**
 * A tiny multilayer perceptron with hand-written backpropagation (no autodiff).
 *
 * Hidden layers share one activation; the output layer is linear and its
 * outputs are logits for softmax cross-entropy. Parameters are plain nested
 * arrays, so a model can live in React state, be compared in tests, or cross
 * a worker boundary unchanged. Every function is pure: training returns a new
 * model and never mutates its input.
 *
 * Shapes: layer `l` maps sizes[l] -> sizes[l+1]; `weights` is
 * (sizes[l+1] x sizes[l]) so `z = W a + b`.
 */
import {
  argmax,
  axpyMat,
  axpy,
  matTVec,
  matVec,
  outer,
  scaleMat,
  scale,
  zeros,
  zerosMatrix,
  type Mat,
  type ReadonlyVec,
  type Vec,
} from './linalg';
import { activate, activationDerivative, softmax, softmaxCrossEntropy, type Activation } from './nn';
import { createRng, type Rng } from './rng';

export interface DenseLayer {
  weights: Mat;
  bias: Vec;
}

export interface MLP {
  sizes: readonly number[];
  activation: Activation;
  layers: DenseLayer[];
}

export type InitScheme = 'xavier' | 'he';

export interface MLPOptions {
  /** Layer widths including input and output, e.g. `[2, 16, 16, 3]`. */
  sizes: readonly number[];
  /** Hidden-layer activation (default `tanh`). */
  activation?: Activation;
  /** Seed for the weight initialisation (default 1). */
  seed?: number;
  /** `xavier` (Glorot normal, default) or `he` (better for ReLU). */
  init?: InitScheme;
}

export function createMLP({ sizes, activation = 'tanh', seed = 1, init = 'xavier' }: MLPOptions): MLP {
  if (sizes.length < 2) throw new RangeError('createMLP: sizes needs at least an input and an output width');
  if (sizes.some((n) => !Number.isInteger(n) || n < 1)) throw new RangeError(`createMLP: invalid sizes ${sizes.join(',')}`);
  const rng = createRng(seed);
  const layers: DenseLayer[] = [];
  for (let l = 0; l < sizes.length - 1; l += 1) {
    const fanIn = sizes[l];
    const fanOut = sizes[l + 1];
    const std = init === 'he' ? Math.sqrt(2 / fanIn) : Math.sqrt(2 / (fanIn + fanOut));
    layers.push({
      weights: Array.from({ length: fanOut }, () => Array.from({ length: fanIn }, () => rng.gaussian(0, std))),
      bias: zeros(fanOut),
    });
  }
  return { sizes: sizes.slice(), activation, layers };
}

export function cloneMLP(mlp: MLP): MLP {
  return {
    sizes: mlp.sizes.slice(),
    activation: mlp.activation,
    layers: mlp.layers.map((layer) => ({ weights: layer.weights.map((row) => row.slice()), bias: layer.bias.slice() })),
  };
}

export function parameterCount(mlp: MLP): number {
  return mlp.layers.reduce((n, layer) => n + layer.bias.length * (1 + (layer.weights[0]?.length ?? 0)), 0);
}

// ---------------------------------------------------------------- forward

export interface ForwardCache {
  /** Pre-activations `z` per layer (length = number of layers). */
  preActivations: Vec[];
  /** Activations per depth: `[0]` is the input, last is the logits. */
  activations: Vec[];
  logits: Vec;
}

function isOutputLayer(mlp: MLP, index: number): boolean {
  return index === mlp.layers.length - 1;
}

export function forward(mlp: MLP, input: ReadonlyVec): ForwardCache {
  if (input.length !== mlp.sizes[0]) throw new RangeError(`forward: input length ${input.length}, expected ${mlp.sizes[0]}`);
  const preActivations: Vec[] = [];
  const activations: Vec[] = [input.slice()];
  let a: Vec = input.slice();
  mlp.layers.forEach((layer, l) => {
    const z = axpy(matVec(layer.weights, a), 1, layer.bias);
    preActivations.push(z);
    a = isOutputLayer(mlp, l) ? z.slice() : z.map((x) => activate(mlp.activation, x));
    activations.push(a);
  });
  return { preActivations, activations, logits: a };
}

export function predictLogits(mlp: MLP, input: ReadonlyVec): Vec {
  return forward(mlp, input).logits;
}

export function predictProba(mlp: MLP, input: ReadonlyVec): Vec {
  return softmax(predictLogits(mlp, input));
}

export function predictClass(mlp: MLP, input: ReadonlyVec): number {
  return argmax(predictLogits(mlp, input));
}

// ---------------------------------------------------------------- backward

export interface LayerGradient {
  weights: Mat;
  bias: Vec;
}

export interface MLPGradients {
  layers: LayerGradient[];
  /** dLoss/dInput: what FGSM and PGD follow. */
  input: Vec;
}

/** Backpropagate `dLogits` (dLoss/dLogits) through a cached forward pass. */
export function backward(mlp: MLP, cache: ForwardCache, dLogits: ReadonlyVec): MLPGradients {
  const L = mlp.layers.length;
  const layers: LayerGradient[] = new Array(L);
  let delta: Vec = dLogits.slice(); // dLoss/dz for the current layer
  for (let l = L - 1; l >= 0; l -= 1) {
    const aPrev = cache.activations[l];
    layers[l] = { weights: outer(delta, aPrev), bias: delta.slice() };
    const dPrev = matTVec(mlp.layers[l].weights, delta); // dLoss/da_{l}
    if (l === 0) {
      delta = dPrev;
    } else {
      const zPrev = cache.preActivations[l - 1];
      delta = dPrev.map((g, i) => g * activationDerivative(mlp.activation, zPrev[i], aPrev[i]));
    }
  }
  return { layers, input: delta };
}

export function zeroGradients(mlp: MLP): MLPGradients {
  return {
    layers: mlp.layers.map((layer) => ({
      weights: zerosMatrix(layer.weights.length, layer.weights[0]?.length ?? 0),
      bias: zeros(layer.bias.length),
    })),
    input: zeros(mlp.sizes[0]),
  };
}

export interface LossOptions {
  /** L2 weight decay on weights (not biases): adds `0.5 * l2 * ||W||^2`. */
  l2?: number;
}

export interface BatchResult {
  /** Mean cross-entropy (+ L2 penalty). */
  loss: number;
  accuracy: number;
  /** Gradients averaged over the batch. `input` is the batch mean too. */
  gradients: MLPGradients;
}

/** Mean softmax cross-entropy and its gradients over a batch. */
export function lossAndGradients(
  mlp: MLP,
  inputs: readonly ReadonlyVec[],
  labels: readonly number[],
  { l2 = 0 }: LossOptions = {},
): BatchResult {
  if (inputs.length === 0) throw new RangeError('lossAndGradients: empty batch');
  if (inputs.length !== labels.length) throw new RangeError(`lossAndGradients: ${inputs.length} inputs vs ${labels.length} labels`);
  const acc = zeroGradients(mlp);
  let loss = 0;
  let hits = 0;
  const k = 1 / inputs.length;
  inputs.forEach((x, i) => {
    const cache = forward(mlp, x);
    const ce = softmaxCrossEntropy(cache.logits, labels[i]);
    loss += ce.loss;
    if (argmax(cache.logits) === labels[i]) hits += 1;
    const g = backward(mlp, cache, ce.grad);
    g.layers.forEach((layer, l) => {
      acc.layers[l].weights = axpyMat(acc.layers[l].weights, k, layer.weights);
      acc.layers[l].bias = axpy(acc.layers[l].bias, k, layer.bias);
    });
    acc.input = axpy(acc.input, k, g.input);
  });
  loss *= k;
  if (l2 > 0) {
    mlp.layers.forEach((layer, l) => {
      for (const row of layer.weights) for (const w of row) loss += 0.5 * l2 * w * w;
      acc.layers[l].weights = axpyMat(acc.layers[l].weights, l2, layer.weights);
    });
  }
  return { loss, accuracy: hits / inputs.length, gradients: acc };
}

export interface InputGradient {
  loss: number;
  probs: Vec;
  /** dLoss/dInput for the cross-entropy of `label`. */
  gradient: Vec;
}

/** Gradient of the cross-entropy loss with respect to one input (for FGSM/PGD). */
export function inputGradient(mlp: MLP, input: ReadonlyVec, label: number): InputGradient {
  const cache = forward(mlp, input);
  const ce = softmaxCrossEntropy(cache.logits, label);
  return { loss: ce.loss, probs: ce.probs, gradient: backward(mlp, cache, ce.grad).input };
}

/** Plain gradient-descent update; returns a new model. */
export function applyGradients(mlp: MLP, gradients: MLPGradients, learningRate: number): MLP {
  return {
    sizes: mlp.sizes.slice(),
    activation: mlp.activation,
    layers: mlp.layers.map((layer, l) => ({
      weights: axpyMat(layer.weights, -learningRate, gradients.layers[l].weights),
      bias: axpy(layer.bias, -learningRate, gradients.layers[l].bias),
    })),
  };
}

export interface TrainOptions extends LossOptions {
  learningRate: number;
}

export interface TrainResult {
  mlp: MLP;
  /** Loss and accuracy measured before the update. */
  loss: number;
  accuracy: number;
}

/** One full-batch gradient step. */
export function trainStep(
  mlp: MLP,
  inputs: readonly ReadonlyVec[],
  labels: readonly number[],
  { learningRate, l2 }: TrainOptions,
): TrainResult {
  const { loss, accuracy, gradients } = lossAndGradients(mlp, inputs, labels, { l2 });
  return { mlp: applyGradients(mlp, gradients, learningRate), loss, accuracy };
}

export interface EpochOptions extends TrainOptions {
  batchSize: number;
  /** Shuffles the data each epoch; pass a seeded generator for reproducibility. */
  rng: Rng;
}

/** One epoch of shuffled mini-batch SGD. Reports the mean pre-update batch loss/accuracy. */
export function trainEpoch(
  mlp: MLP,
  inputs: readonly ReadonlyVec[],
  labels: readonly number[],
  { learningRate, l2, batchSize, rng }: EpochOptions,
): TrainResult {
  const order = rng.shuffle(inputs.map((_, i) => i));
  const size = Math.max(1, Math.floor(batchSize));
  let model = mlp;
  let lossSum = 0;
  let accSum = 0;
  let seen = 0;
  for (let start = 0; start < order.length; start += size) {
    const idx = order.slice(start, start + size);
    const result = trainStep(model, idx.map((i) => inputs[i]), idx.map((i) => labels[i]), { learningRate, l2 });
    model = result.mlp;
    lossSum += result.loss * idx.length;
    accSum += result.accuracy * idx.length;
    seen += idx.length;
  }
  return { mlp: model, loss: seen ? lossSum / seen : NaN, accuracy: seen ? accSum / seen : NaN };
}

/** Mean cross-entropy and accuracy without gradients. */
export function evaluate(mlp: MLP, inputs: readonly ReadonlyVec[], labels: readonly number[]): { loss: number; accuracy: number } {
  if (inputs.length === 0) return { loss: NaN, accuracy: NaN };
  let loss = 0;
  let hits = 0;
  inputs.forEach((x, i) => {
    const logits = predictLogits(mlp, x);
    loss += softmaxCrossEntropy(logits, labels[i]).loss;
    if (argmax(logits) === labels[i]) hits += 1;
  });
  return { loss: loss / inputs.length, accuracy: hits / inputs.length };
}

// ---------------------------------------------------------------- flat views

/**
 * All parameters as one vector (per layer: weights row-major, then bias), so
 * a generic optimizer (momentum, Adam, ...) can update the model.
 */
export function flattenParameters(mlp: MLP): Vec {
  const out: Vec = [];
  for (const layer of mlp.layers) {
    for (const row of layer.weights) for (const w of row) out.push(w);
    for (const b of layer.bias) out.push(b);
  }
  return out;
}

/** Gradients in the same order as `flattenParameters`. */
export function flattenGradients(gradients: MLPGradients): Vec {
  const out: Vec = [];
  for (const layer of gradients.layers) {
    for (const row of layer.weights) for (const w of row) out.push(w);
    for (const b of layer.bias) out.push(b);
  }
  return out;
}

/** Inverse of `flattenParameters`, using `template` for the shapes. */
export function unflattenParameters(template: MLP, flat: ReadonlyVec): MLP {
  if (flat.length !== parameterCount(template)) {
    throw new RangeError(`unflattenParameters: ${flat.length} values, model has ${parameterCount(template)}`);
  }
  let i = 0;
  const layers = template.layers.map((layer) => {
    const weights = layer.weights.map((row) => row.map(() => flat[i++]));
    const bias = layer.bias.map(() => flat[i++]);
    return { weights, bias };
  });
  return { sizes: template.sizes.slice(), activation: template.activation, layers };
}

/** Scale every gradient (e.g. for clipping). */
export function scaleGradients(gradients: MLPGradients, k: number): MLPGradients {
  return {
    layers: gradients.layers.map((layer) => ({ weights: scaleMat(layer.weights, k), bias: scale(layer.bias, k) })),
    input: scale(gradients.input, k),
  };
}
