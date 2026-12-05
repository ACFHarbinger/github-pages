import { describe, expect, it } from 'vitest';
import { mockCanvasContext } from './helpers';

describe('mockCanvasContext', () => {
  it('records fillRect through jsdom getContext without throwing', () => {
    const canvas = mockCanvasContext(true);
    const element = document.createElement('canvas');
    const ctx = element.getContext('2d');
    expect(ctx).toBe(canvas.ctx);
    ctx?.fillRect(0, 0, 4, 4);
    expect(canvas.ctx.calls).toContain('fillRect');
    canvas.restore();
  });

  it('returns null when Canvas 2D is unavailable', () => {
    const canvas = mockCanvasContext(false);
    expect(document.createElement('canvas').getContext('2d')).toBeNull();
    expect(canvas.ctx.calls).toEqual([]);
    canvas.restore();
  });

  it('restores the original getContext', () => {
    const canvas = mockCanvasContext(true);
    canvas.restore();
    expect(() => document.createElement('canvas').getContext('2d')).not.toThrow();
  });
});
