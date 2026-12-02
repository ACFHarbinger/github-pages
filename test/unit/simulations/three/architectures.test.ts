import { describe, expect, it } from 'vitest';
import {
  attentionParams,
  blockDims,
  BLOCK_MAX,
  BLOCK_MIN,
  buildArchitecture,
  buildCnn,
  buildMlp,
  buildTransformer,
  compressDim,
  conv2dParams,
  convOutputSize,
  cumulativeParams,
  denseParams,
  formatShape,
  layerNormParams,
  layoutBlocks,
  resolveArchitecturePreset,
  shapeSize,
} from '../../../../src/simulations/three/architectures';

describe('parameter formulas', () => {
  it('dense, conv, attention and LayerNorm counts', () => {
    expect(denseParams(784, 256)).toBe(200_960);
    expect(denseParams(10, 5, false)).toBe(50);
    expect(conv2dParams(1, 6, 5)).toBe(156);
    expect(conv2dParams(6, 16, 5)).toBe(2_416);
    expect(conv2dParams(3, 8, 3, false)).toBe(216);
    expect(attentionParams(512, 8)).toBe(1_050_624);
    expect(attentionParams(512, 1)).toBe(attentionParams(512, 8));
    expect(() => attentionParams(512, 7)).toThrow(RangeError);
    expect(layerNormParams(512)).toBe(1_024);
  });

  it('convolution output size: floor((n + 2p - k) / s) + 1', () => {
    expect(convOutputSize(32, 5)).toBe(28);
    expect(convOutputSize(28, 2, 2)).toBe(14);
    expect(convOutputSize(28, 3, 1, 1)).toBe(28);
    expect(convOutputSize(7, 3, 2)).toBe(3);
    expect(() => convOutputSize(3, 5)).toThrow(RangeError);
  });

  it('shape helpers', () => {
    expect(shapeSize([16, 5, 5])).toBe(400);
    expect(shapeSize([])).toBe(1);
    expect(formatShape([6, 28, 28])).toBe('6 × 28 × 28');
  });
});

describe('architectures', () => {
  it('MLP 784 → 256 → 128 → 10 has 235,146 parameters', () => {
    const mlp = buildMlp();
    expect(mlp.layers.map((layer) => layer.shape)).toEqual([[784], [256], [128], [10]]);
    expect(mlp.layers.map((layer) => layer.params)).toEqual([0, 200_960, 32_896, 1_290]);
    expect(mlp.totalParams).toBe(235_146);
    expect(mlp.layers[0].kind).toContain('28×28');
  });

  it('LeNet-like CNN propagates shapes and totals 61,706 parameters', () => {
    const cnn = buildCnn();
    expect(cnn.layers.map((layer) => [layer.id, layer.shape])).toEqual([
      ['input', [1, 32, 32]],
      ['conv1', [6, 28, 28]],
      ['pool1', [6, 14, 14]],
      ['conv2', [16, 10, 10]],
      ['pool2', [16, 5, 5]],
      ['flatten', [400]],
      ['fc1', [120]],
      ['fc2', [84]],
      ['output', [10]],
    ]);
    expect(cnn.layers.map((layer) => layer.params)).toEqual([0, 156, 0, 2_416, 0, 0, 48_120, 10_164, 850]);
    expect(cnn.totalParams).toBe(61_706);
    expect(cnn.description).toMatch(/differ/);
  });

  it('Transformer encoder block at base sizes totals 3,152,384 parameters', () => {
    const block = buildTransformer();
    const byId = Object.fromEntries(block.layers.map((layer) => [layer.id, layer]));
    expect(byId.qkv.params + byId['attn-out'].params).toBe(1_050_624);
    expect(byId.ffn1.params + byId.ffn2.params).toBe(2_099_712);
    expect(byId.norm1.params + byId.norm2.params).toBe(2_048);
    expect(block.totalParams).toBe(3_152_384);
    expect(byId.scores.shape).toEqual([8, 16, 16]);
    expect(byId.qkv.shape).toEqual([3, 8, 16, 64]);
    expect(byId.ffn1.shape).toEqual([16, 2048]);
    expect(byId.norm2.shape).toEqual([16, 512]);
  });

  it('builders respond to their config', () => {
    expect(buildMlp({ inputs: 3, hidden: [], outputs: 2 }).totalParams).toBe(8);
    expect(buildTransformer({ tokens: 4, dModel: 8, heads: 2, dFF: 16 }).totalParams).toBe(4 * 72 + 2 * 16 + 8 * 16 + 16 + 16 * 8 + 8);
  });

  it('every layer has a formula exactly when it has parameters', () => {
    for (const id of ['mlp', 'cnn', 'transformer'] as const) {
      const arch = buildArchitecture(id);
      for (const layer of arch.layers) expect(layer.formula.length > 0).toBe(layer.params > 0);
      expect(cumulativeParams(arch, arch.layers.length - 1)).toBe(arch.totalParams);
      expect(cumulativeParams(arch, 0)).toBe(0);
      expect(new Set(arch.layers.map((layer) => layer.id)).size).toBe(arch.layers.length);
    }
  });

  it('resolves presets and aliases; unknown names give null', () => {
    expect(resolveArchitecturePreset('CNN')).toBe('cnn');
    expect(resolveArchitecturePreset('lenet')).toBe('cnn');
    expect(resolveArchitecturePreset('transformer')).toBe('transformer');
    expect(resolveArchitecturePreset('attention')).toBe('transformer');
    expect(resolveArchitecturePreset('resnet')).toBeNull();
    expect(resolveArchitecturePreset(undefined)).toBeNull();
  });
});

describe('block sizing', () => {
  it('compressDim is monotonic and clamped', () => {
    const sizes = [1, 2, 5, 10, 16, 84, 256, 512, 784, 2048, 1e9];
    const dims = sizes.map(compressDim);
    for (let i = 1; i < dims.length; i += 1) expect(dims[i]).toBeGreaterThanOrEqual(dims[i - 1]);
    expect(compressDim(10)).toBeLessThan(compressDim(784));
    expect(compressDim(0)).toBe(BLOCK_MIN);
    expect(compressDim(1e9)).toBe(BLOCK_MAX);
    for (const d of dims) {
      expect(d).toBeGreaterThanOrEqual(BLOCK_MIN);
      expect(d).toBeLessThanOrEqual(BLOCK_MAX);
    }
  });

  it('maps vectors, feature maps and token matrices to boxes', () => {
    const vector = blockDims([10]);
    expect(vector.height).toBe(compressDim(10));
    const maps = blockDims([16, 10, 10]);
    expect(maps.height).toBe(maps.width);
    expect(blockDims([16, 10, 10]).depth).toBeGreaterThan(blockDims([6, 10, 10]).depth);
    const tokens = blockDims([16, 2048]);
    expect(tokens.width).toBeGreaterThan(tokens.height);
    expect(blockDims([]).height).toBe(BLOCK_MIN);
  });

  it('lays blocks out left to right, centred on zero, without overlap', () => {
    const arch = buildCnn();
    const blocks = layoutBlocks(arch.layers);
    expect(blocks.map((block) => block.id)).toEqual(arch.layers.map((layer) => layer.id));
    for (let i = 1; i < blocks.length; i += 1) {
      const prev = blocks[i - 1];
      const next = blocks[i];
      expect(next.x - next.dims.depth / 2).toBeGreaterThan(prev.x + prev.dims.depth / 2);
    }
    const left = blocks[0].x - blocks[0].dims.depth / 2;
    const last = blocks[blocks.length - 1];
    const right = last.x + last.dims.depth / 2;
    expect(left + right).toBeCloseTo(0, 9);
  });
});
