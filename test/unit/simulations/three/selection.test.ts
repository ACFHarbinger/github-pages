import { describe, expect, it } from 'vitest';
import { cycleId, keyToStep } from '../../../../src/simulations/three/selection';

describe('selection helpers', () => {
  it('cycles with wrap-around and starts from the ends', () => {
    const ids = ['a', 'b', 'c'];
    expect(cycleId(ids, null, 1)).toBe('a');
    expect(cycleId(ids, null, -1)).toBe('c');
    expect(cycleId(ids, 'c', 1)).toBe('a');
    expect(cycleId(ids, 'a', -1)).toBe('c');
    expect(cycleId(ids, 'zzz', 1)).toBe('a');
    expect(cycleId([], 'a', 1)).toBeNull();
  });

  it('maps step keys', () => {
    expect(keyToStep('n')).toBe(1);
    expect(keyToStep(']')).toBe(1);
    expect(keyToStep('P')).toBe(-1);
    expect(keyToStep('ArrowRight')).toBe(0);
  });
});
