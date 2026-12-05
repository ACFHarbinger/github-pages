/**
 * Textbook neural-network architectures for the `nn-architecture-3d` demo:
 * shape propagation and parameter counts, computed (not hard-coded) from
 * small layer specs. Pure: no DOM, no three.js, no randomness.
 *
 * The three models are generic teaching shapes, not trained networks:
 * - an MLP for 28×28 inputs (784 → 256 → 128 → 10),
 * - a LeNet-like CNN for 1×32×32 inputs (after LeCun et al. 1998, but with a
 *   fully connected C3 layer and a plain linear output, so its parameter
 *   count differs from the paper's LeNet-5),
 * - one post-LN Transformer encoder block (Vaswani et al. 2017) at the
 *   paper's base sizes d_model = 512, h = 8, d_ff = 2048, over 16 tokens.
 */

export type ArchitectureId = 'mlp' | 'cnn' | 'transformer';

export const ARCHITECTURE_IDS: readonly ArchitectureId[] = ['mlp', 'cnn', 'transformer'];

/** Visual/semantic family of a layer (colour and shape in the scene, text in the table). */
export type LayerFamily = 'input' | 'weights' | 'attention' | 'norm' | 'reshape';

export const LAYER_FAMILY_LABELS: Readonly<Record<LayerFamily, string>> = {
  input: 'Input',
  weights: 'Learned weights',
  attention: 'Attention',
  norm: 'Residual and normalization',
  reshape: 'No parameters',
};

export type Shape = readonly number[];

export interface Layer {
  /** Stable id within the architecture, e.g. `conv1`. */
  id: string;
  name: string;
  /** Kind in words, e.g. "Convolution 5×5". */
  kind: string;
  family: LayerFamily;
  /** Output tensor shape (no batch dimension). */
  shape: Shape;
  /** Shape dimension names, e.g. ['channels', 'height', 'width']. */
  axes: readonly string[];
  params: number;
  /** How `params` is computed, in words (empty when there are none). */
  formula: string;
}

export interface Architecture {
  id: ArchitectureId;
  title: string;
  description: string;
  layers: Layer[];
  totalParams: number;
}

// ---------------------------------------------------------------------------
// Parameter and shape formulas

export function denseParams(inputs: number, outputs: number, bias = true): number {
  return inputs * outputs + (bias ? outputs : 0);
}

export function conv2dParams(inChannels: number, outChannels: number, kernel: number, bias = true): number {
  return outChannels * (inChannels * kernel * kernel + (bias ? 1 : 0));
}

/** Output size of a convolution or pooling window: ⌊(n + 2p − k) / s⌋ + 1. */
export function convOutputSize(size: number, kernel: number, stride = 1, padding = 0): number {
  const out = Math.floor((size + 2 * padding - kernel) / stride) + 1;
  if (!Number.isFinite(out) || out < 1) throw new RangeError(`Window ${kernel} (stride ${stride}, padding ${padding}) does not fit size ${size}.`);
  return out;
}

/**
 * Multi-head self-attention with model width `d` and `heads` heads of width
 * d / heads: Q, K, V and output projections are each d×d plus a bias, so
 * the count is 4(d² + d) whatever the number of heads.
 */
export function attentionParams(d: number, heads: number): number {
  if (heads < 1 || d % heads !== 0) throw new RangeError(`Model width ${d} is not divisible by ${heads} heads.`);
  return 4 * (d * d + d);
}

/** LayerNorm over `d` features: a scale and a shift per feature. */
export function layerNormParams(d: number): number {
  return 2 * d;
}

export function shapeSize(shape: Shape): number {
  return shape.reduce((product, dim) => product * dim, 1);
}

const fmt = new Intl.NumberFormat('en-US');
export function formatCount(value: number): string {
  return fmt.format(value);
}

export function formatShape(shape: Shape): string {
  return shape.join(' × ');
}

// ---------------------------------------------------------------------------
// Builders

export interface MlpConfig {
  inputs: number;
  hidden: readonly number[];
  outputs: number;
}

export const DEFAULT_MLP: MlpConfig = { inputs: 784, hidden: [256, 128], outputs: 10 };

export function buildMlp(config: MlpConfig = DEFAULT_MLP): Architecture {
  const layers: Layer[] = [
    {
      id: 'input',
      name: 'Input',
      kind: `Flattened ${Math.round(Math.sqrt(config.inputs)) ** 2 === config.inputs ? `${Math.sqrt(config.inputs)}×${Math.sqrt(config.inputs)} image` : 'vector'}`,
      family: 'input',
      shape: [config.inputs],
      axes: ['features'],
      params: 0,
      formula: '',
    },
  ];
  let width = config.inputs;
  const widths = [...config.hidden, config.outputs];
  widths.forEach((outputs, index) => {
    const last = index === widths.length - 1;
    layers.push({
      id: last ? 'output' : `dense${index + 1}`,
      name: last ? 'Output' : `Hidden ${index + 1}`,
      kind: last ? 'Dense (logits)' : 'Dense + ReLU',
      family: 'weights',
      shape: [outputs],
      axes: ['features'],
      params: denseParams(width, outputs),
      formula: `${formatCount(width)} × ${formatCount(outputs)} weights + ${formatCount(outputs)} biases`,
    });
    width = outputs;
  });
  return finish('mlp', 'Multilayer perceptron', 'A fully connected network for 28×28 images: every unit sees every unit of the previous layer.', layers);
}

export interface CnnConfig {
  channels: number;
  size: number;
  conv1: number;
  conv2: number;
  kernel: number;
  dense: readonly number[];
  outputs: number;
}

export const DEFAULT_CNN: CnnConfig = { channels: 1, size: 32, conv1: 6, conv2: 16, kernel: 5, dense: [120, 84], outputs: 10 };

export function buildCnn(config: CnnConfig = DEFAULT_CNN): Architecture {
  const { channels, size, conv1, conv2, kernel } = config;
  const c1 = convOutputSize(size, kernel);
  const p1 = convOutputSize(c1, 2, 2);
  const c2 = convOutputSize(p1, kernel);
  const p2 = convOutputSize(c2, 2, 2);
  const flat = conv2 * p2 * p2;
  const k = `${kernel}×${kernel}`;
  const spatial = ['channels', 'height', 'width'] as const;
  const layers: Layer[] = [
    { id: 'input', name: 'Input', kind: 'Greyscale image', family: 'input', shape: [channels, size, size], axes: spatial, params: 0, formula: '' },
    {
      id: 'conv1',
      name: 'Conv 1',
      kind: `Convolution ${k} + ReLU`,
      family: 'weights',
      shape: [conv1, c1, c1],
      axes: spatial,
      params: conv2dParams(channels, conv1, kernel),
      formula: `${conv1} filters × (${channels} × ${k} weights + 1 bias)`,
    },
    { id: 'pool1', name: 'Pool 1', kind: 'Average pooling 2×2, stride 2', family: 'reshape', shape: [conv1, p1, p1], axes: spatial, params: 0, formula: '' },
    {
      id: 'conv2',
      name: 'Conv 2',
      kind: `Convolution ${k} + ReLU`,
      family: 'weights',
      shape: [conv2, c2, c2],
      axes: spatial,
      params: conv2dParams(conv1, conv2, kernel),
      formula: `${conv2} filters × (${conv1} × ${k} weights + 1 bias)`,
    },
    { id: 'pool2', name: 'Pool 2', kind: 'Average pooling 2×2, stride 2', family: 'reshape', shape: [conv2, p2, p2], axes: spatial, params: 0, formula: '' },
    { id: 'flatten', name: 'Flatten', kind: 'Reshape to a vector', family: 'reshape', shape: [flat], axes: ['features'], params: 0, formula: '' },
  ];
  let width = flat;
  const widths = [...config.dense, config.outputs];
  widths.forEach((outputs, index) => {
    const last = index === widths.length - 1;
    layers.push({
      id: last ? 'output' : `fc${index + 1}`,
      name: last ? 'Output' : `Dense ${index + 1}`,
      kind: last ? 'Dense (logits)' : 'Dense + ReLU',
      family: 'weights',
      shape: [outputs],
      axes: ['features'],
      params: denseParams(width, outputs),
      formula: `${formatCount(width)} × ${formatCount(outputs)} weights + ${formatCount(outputs)} biases`,
    });
    width = outputs;
  });
  return finish(
    'cnn',
    'LeNet-like convolutional network',
    'Two convolution and pooling stages shrink a 32×32 image into 16 small feature maps, then dense layers classify them. Modelled on LeNet-5 but with full connectivity in the second convolution, so the counts differ from the 1998 paper.',
    layers,
  );
}

export interface TransformerConfig {
  tokens: number;
  dModel: number;
  heads: number;
  dFF: number;
}

export const DEFAULT_TRANSFORMER: TransformerConfig = { tokens: 16, dModel: 512, heads: 8, dFF: 2048 };

export function buildTransformer(config: TransformerConfig = DEFAULT_TRANSFORMER): Architecture {
  const { tokens: n, dModel: d, heads: h, dFF } = config;
  const seq = ['tokens', 'features'] as const;
  const layers: Layer[] = [
    { id: 'input', name: 'Input', kind: 'Token embeddings + positions', family: 'input', shape: [n, d], axes: seq, params: 0, formula: '' },
    {
      id: 'qkv',
      name: 'Q, K, V',
      kind: `Linear projections, split into ${h} heads`,
      family: 'attention',
      shape: [3, h, n, d / h],
      axes: ['Q/K/V', 'heads', 'tokens', 'head width'],
      params: 3 * denseParams(d, d),
      formula: `3 × (${formatCount(d)} × ${formatCount(d)} weights + ${formatCount(d)} biases)`,
    },
    {
      id: 'scores',
      name: 'Attention weights',
      kind: 'softmax(QKᵀ / √d_k) per head',
      family: 'attention',
      shape: [h, n, n],
      axes: ['heads', 'queries', 'keys'],
      params: 0,
      formula: '',
    },
    {
      id: 'attn-out',
      name: 'Attention output',
      kind: 'Concatenate heads + linear projection',
      family: 'attention',
      shape: [n, d],
      axes: seq,
      params: denseParams(d, d),
      formula: `${formatCount(d)} × ${formatCount(d)} weights + ${formatCount(d)} biases`,
    },
    {
      id: 'norm1',
      name: 'Add & norm 1',
      kind: 'Residual add + LayerNorm',
      family: 'norm',
      shape: [n, d],
      axes: seq,
      params: layerNormParams(d),
      formula: `${formatCount(d)} scales + ${formatCount(d)} shifts`,
    },
    {
      id: 'ffn1',
      name: 'Feed-forward 1',
      kind: 'Dense + ReLU',
      family: 'weights',
      shape: [n, dFF],
      axes: seq,
      params: denseParams(d, dFF),
      formula: `${formatCount(d)} × ${formatCount(dFF)} weights + ${formatCount(dFF)} biases`,
    },
    {
      id: 'ffn2',
      name: 'Feed-forward 2',
      kind: 'Dense',
      family: 'weights',
      shape: [n, d],
      axes: seq,
      params: denseParams(dFF, d),
      formula: `${formatCount(dFF)} × ${formatCount(d)} weights + ${formatCount(d)} biases`,
    },
    {
      id: 'norm2',
      name: 'Add & norm 2',
      kind: 'Residual add + LayerNorm',
      family: 'norm',
      shape: [n, d],
      axes: seq,
      params: layerNormParams(d),
      formula: `${formatCount(d)} scales + ${formatCount(d)} shifts`,
    },
  ];
  // Cross-check: the Q, K, V and output projections together match attentionParams().
  const projections = layers[1].params + layers[3].params;
  if (projections !== attentionParams(d, h)) throw new Error('Attention parameter mismatch.');
  return finish(
    'transformer',
    'Transformer encoder block',
    `One post-norm encoder layer at the base sizes of Vaswani et al. (d_model = ${d}, ${h} heads, d_ff = ${formatCount(dFF)}), applied to ${n} tokens. Embeddings are not counted.`,
    layers,
  );
}

function finish(id: ArchitectureId, title: string, description: string, layers: Layer[]): Architecture {
  return { id, title, description, layers, totalParams: layers.reduce((sum, layer) => sum + layer.params, 0) };
}

export function buildArchitecture(id: ArchitectureId): Architecture {
  switch (id) {
    case 'cnn':
      return buildCnn();
    case 'transformer':
      return buildTransformer();
    default:
      return buildMlp();
  }
}

export function isArchitectureId(value: unknown): value is ArchitectureId {
  return typeof value === 'string' && (ARCHITECTURE_IDS as readonly string[]).includes(value);
}

/** Resolves a preset name (case-insensitive; `lenet` and `attention` are aliases). Unknown names return `null`. */
export function resolveArchitecturePreset(preset: string | null | undefined): ArchitectureId | null {
  if (!preset) return null;
  const key = preset.trim().toLowerCase();
  if (isArchitectureId(key)) return key;
  if (key === 'lenet' || key === 'convnet') return 'cnn';
  if (key === 'attention' || key === 'encoder') return 'transformer';
  return null;
}

/** Parameters up to and including layer `index`. */
export function cumulativeParams(architecture: Architecture, index: number): number {
  return architecture.layers.slice(0, Math.max(0, index) + 1).reduce((sum, layer) => sum + layer.params, 0);
}

// ---------------------------------------------------------------------------
// Scene sizing

export interface BlockDims {
  /** Along the network axis (x). */
  depth: number;
  /** Vertical (y). */
  height: number;
  /** Horizontal across the view (z). */
  width: number;
}

export const BLOCK_MIN = 0.12;
export const BLOCK_MAX = 3.2;

/** Compresses a dimension so 10 vs 2048 both stay visible: grows with log2. */
export function compressDim(size: number): number {
  if (!(size > 0)) return BLOCK_MIN;
  const value = 0.35 * Math.log2(1 + size);
  return Math.min(BLOCK_MAX, Math.max(BLOCK_MIN, value));
}

/**
 * Box size for a tensor shape:
 * - `[n]` (vector): a thin, tall slab whose height grows with n;
 * - `[c, h, w]` (feature maps): h × w face, thickness from the channel count;
 * - `[n, d]` (tokens × features): n tall, d wide;
 * - higher ranks: the last two dimensions form the face and the rest the thickness.
 */
export function blockDims(shape: Shape): BlockDims {
  if (shape.length === 0) return { depth: BLOCK_MIN, height: BLOCK_MIN, width: BLOCK_MIN };
  if (shape.length === 1) return { depth: 0.25, height: compressDim(shape[0]), width: 0.25 };
  if (shape.length === 2) return { depth: 0.3, height: compressDim(shape[0]), width: compressDim(shape[1]) };
  const face = shape.slice(-2);
  const rest = shape.slice(0, -2).reduce((product, dim) => product * dim, 1);
  return {
    depth: Math.min(BLOCK_MAX * 0.5, Math.max(BLOCK_MIN, 0.18 * Math.log2(1 + rest))),
    height: compressDim(face[0]),
    width: compressDim(face[1]),
  };
}

export interface BlockLayout {
  id: string;
  /** Centre x of the block. */
  x: number;
  dims: BlockDims;
}

/** Lays blocks out left to right along x with `gap` between them, centred on 0. */
export function layoutBlocks(layers: readonly Layer[], gap = 0.9): BlockLayout[] {
  const blocks: BlockLayout[] = [];
  let cursor = 0;
  for (const layer of layers) {
    const dims = blockDims(layer.shape);
    blocks.push({ id: layer.id, x: cursor + dims.depth / 2, dims });
    cursor += dims.depth + gap;
  }
  const total = cursor - gap;
  return blocks.map((block) => ({ ...block, x: block.x - total / 2 }));
}
