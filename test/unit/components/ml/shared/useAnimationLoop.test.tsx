import { renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useAnimationLoop, type FrameInfo } from '@/src/frameworks/react/components/ml/shared/useAnimationLoop';
import { installRaf, type RafControl } from '../helpers';

let raf: RafControl | null = null;
afterEach(() => {
  raf?.restore();
  raf = null;
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
});

function setHidden(hidden: boolean) {
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
  document.dispatchEvent(new Event('visibilitychange'));
}

describe('useAnimationLoop', () => {
  it('does nothing until running, then reports capped dt', () => {
    raf = installRaf();
    const frames: FrameInfo[] = [];
    const { rerender } = renderHook(({ running }) => useAnimationLoop((f) => frames.push(f), { running, maxDt: 0.1 }), {
      initialProps: { running: false },
    });
    expect(raf.pending()).toBe(0);
    rerender({ running: true });
    raf.frame(16);
    raf.frame(500);
    expect(frames).toHaveLength(2);
    expect(frames[0].dt).toBe(0);
    expect(frames[1].dt).toBeCloseTo(0.1);
    rerender({ running: false });
    expect(raf.pending()).toBe(0);
  });

  it('pauses while the document is hidden and cancels on unmount', () => {
    raf = installRaf();
    const cb = vi.fn();
    const { unmount } = renderHook(() => useAnimationLoop(cb, { running: true }));
    raf.frame();
    setHidden(true);
    expect(raf.pending()).toBe(0);
    setHidden(false);
    expect(raf.pending()).toBe(1);
    raf.frame();
    expect(cb).toHaveBeenCalledTimes(2);
    expect(cb.mock.calls[1][0].dt).toBe(0); // no time jump after resuming
    unmount();
    expect(raf.pending()).toBe(0);
  });
});
