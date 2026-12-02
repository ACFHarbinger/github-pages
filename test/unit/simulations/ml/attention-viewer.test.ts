import { describe, expect, it } from 'vitest';
import {
  computeAttention,
  hashedEmbedding,
  maskedSoftmaxRows,
  meanRowEntropy,
  positionalEncoding,
  tokenize,
  valueMixing,
} from '@/src/simulations/ml/attention-viewer';

const TOKENS = tokenize('The cat sat on the mat.').tokens;

describe('attention-viewer simulation', () => {
  it('tokenizes words and punctuation, lower-cased, with a cap', () => {
    expect(TOKENS).toEqual(['the', 'cat', 'sat', 'on', 'the', 'mat', '.']);
    expect(tokenize('a b c d', 2)).toEqual({ tokens: ['a', 'b'], truncated: true });
    expect(tokenize('   ').tokens).toEqual([]);
  });

  it('builds deterministic embeddings and sinusoidal positions', () => {
    expect(hashedEmbedding('cat', 8)).toEqual(hashedEmbedding('cat', 8));
    expect(hashedEmbedding('cat', 8)).not.toEqual(hashedEmbedding('dog', 8));
    const pe = positionalEncoding(0, 6);
    expect(pe).toEqual([0, 1, 0, 1, 0, 1]);
    expect(positionalEncoding(1, 4)[0]).toBeCloseTo(Math.sin(1), 12);
    expect(positionalEncoding(1, 4)[2]).toBeCloseTo(Math.sin(1 / 100), 12);
  });

  it('every attention row sums to 1', () => {
    const result = computeAttention(TOKENS, { heads: 4, dModel: 16, seed: 3 });
    expect(result.heads).toHaveLength(4);
    expect(result.dK).toBe(4);
    for (const head of result.heads) {
      expect(head.weights).toHaveLength(TOKENS.length);
      for (const row of head.weights) {
        expect(Math.abs(row.reduce((s, x) => s + x, 0) - 1)).toBeLessThan(1e-12);
        for (const w of row) expect(w).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it('the causal mask zeroes every future position exactly', () => {
    const result = computeAttention(TOKENS, { causal: true, seed: 5 });
    for (const head of result.heads) {
      head.weights.forEach((row, i) => {
        row.forEach((w, j) => {
          if (j > i) {
            expect(w).toBe(0);
            expect(head.scores[i][j]).toBe(-Infinity);
          }
        });
        expect(Math.abs(row.reduce((s, x) => s + x, 0) - 1)).toBeLessThan(1e-12);
      });
      // The first token can only attend to itself.
      expect(head.weights[0][0]).toBe(1);
    }
  });

  it('is deterministic for a seed and changes with the seed', () => {
    const a = computeAttention(TOKENS, { seed: 9 });
    const b = computeAttention(TOKENS, { seed: 9 });
    const c = computeAttention(TOKENS, { seed: 10 });
    expect(a).toEqual(b);
    expect(a.heads[0].weights).not.toEqual(c.heads[0].weights);
  });

  it('lower temperature sharpens attention (lower entropy)', () => {
    const cold = computeAttention(TOKENS, { temperature: 0.1, seed: 2 });
    const warm = computeAttention(TOKENS, { temperature: 1, seed: 2 });
    const hot = computeAttention(TOKENS, { temperature: 10, seed: 2 });
    expect(meanRowEntropy(cold.heads[0].weights)).toBeLessThan(meanRowEntropy(warm.heads[0].weights));
    expect(meanRowEntropy(warm.heads[0].weights)).toBeLessThan(meanRowEntropy(hot.heads[0].weights));
  });

  it('value mixing contributions sum to the output row', () => {
    const head = computeAttention(TOKENS, { seed: 4 }).heads[1];
    const { contributions, output } = valueMixing(head, 3);
    const summed = output.map((_, d) => contributions.reduce((s, row) => s + row[d], 0));
    summed.forEach((x, d) => expect(x).toBeCloseTo(output[d], 12));
  });

  it('matches a hand-computed softmax on a tiny case', () => {
    const w = maskedSoftmaxRows([
      [0, Math.log(3)],
      [1, -Infinity],
    ]);
    expect(w[0][0]).toBeCloseTo(0.25, 12);
    expect(w[0][1]).toBeCloseTo(0.75, 12);
    expect(w[1]).toEqual([1, 0]);
  });

  it('handles empty input and rejects bad options', () => {
    const empty = computeAttention([], { heads: 2 });
    expect(empty.heads[0].weights).toEqual([]);
    expect(Number.isNaN(meanRowEntropy([]))).toBe(true);
    expect(() => computeAttention(TOKENS, { dModel: 10, heads: 3 })).toThrow(RangeError);
    expect(() => computeAttention(TOKENS, { temperature: 0 })).toThrow(RangeError);
  });
});
