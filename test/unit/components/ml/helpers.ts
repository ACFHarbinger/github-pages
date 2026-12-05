/**
 * Test helpers for lane-4 ML demos (not a test file itself). Import with
 *   import { installRaf, mockCanvasContext, mockMatchMedia } from '../helpers';
 * jsdom has no rAF timing control, no Canvas 2D, no matchMedia and no ResizeObserver.
 */
import { act } from '@testing-library/react';
import { vi } from 'vitest';

/** Make `prefers-reduced-motion: reduce` match (or not). Returns a restore function. */
export function mockMatchMedia(reducedMotion: boolean): () => void {
  const original = window.matchMedia;
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (query: string) => ({
      matches: reducedMotion && query.includes('prefers-reduced-motion'),
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }),
  });
  return () => Object.defineProperty(window, 'matchMedia', { configurable: true, writable: true, value: original });
}

export interface RafControl {
  /** Run every queued frame callback once, advancing the clock by `ms`. Wrapped in act(). */
  frame(ms?: number): void;
  /** Run `n` frames. */
  frames(n: number, ms?: number): void;
  /** Number of callbacks currently queued. */
  pending(): number;
  restore(): void;
}

/** Deterministic requestAnimationFrame: frames only advance when the test calls `frame()`. */
export function installRaf(): RafControl {
  const originalRaf = window.requestAnimationFrame;
  const originalCancel = window.cancelAnimationFrame;
  const queue = new Map<number, FrameRequestCallback>();
  let nextId = 0;
  let now = 0;
  window.requestAnimationFrame = (cb: FrameRequestCallback) => {
    nextId += 1;
    queue.set(nextId, cb);
    return nextId;
  };
  window.cancelAnimationFrame = (handle: number) => {
    queue.delete(handle);
  };
  const frame = (ms = 16) => {
    act(() => {
      now += ms;
      const callbacks = Array.from(queue.values());
      queue.clear();
      callbacks.forEach((cb) => cb(now));
    });
  };
  return {
    frame,
    frames: (n, ms = 16) => {
      for (let i = 0; i < n; i += 1) frame(ms);
    },
    pending: () => queue.size,
    restore: () => {
      window.requestAnimationFrame = originalRaf;
      window.cancelAnimationFrame = originalCancel;
    },
  };
}

export type MockContext2D = CanvasRenderingContext2D & { calls: string[] };

/**
 * Stub `HTMLCanvasElement.getContext('2d')` with a recording context
 * (every method is a vi.fn; `calls` lists method names in order).
 * Pass `null` to simulate an unsupported canvas.
 */
export function mockCanvasContext(available = true): { ctx: MockContext2D; restore: () => void } {
  const calls: string[] = [];
  const target: Record<string | symbol, unknown> = { calls, canvas: null };
  const ctx = new Proxy(target, {
    get(obj, key) {
      if (key in obj) return obj[key];
      // jsdom's tryWrapperForImpl reads a symbol. A function here would be
      // treated as the wrapper and the caller would never see this proxy.
      if (typeof key === 'symbol') return undefined;
      const fn = vi.fn((..._args: unknown[]) => {
        calls.push(String(key));
        return undefined;
      });
      obj[key] = fn;
      return fn;
    },
    set(obj, key, value) {
      obj[key] = value;
      return true;
    },
  }) as unknown as MockContext2D;

  const answer = (type?: string) => {
    if (!available || type !== '2d') return null;
    return ctx;
  };

  const proto = HTMLCanvasElement.prototype;
  const originalProto = proto.getContext;
  proto.getContext = function getContext(this: HTMLCanvasElement, type?: string) {
    target.canvas = this;
    return answer(type);
  } as typeof proto.getContext;

  // jsdom's generated wrapper calls the impl directly. A spy on the prototype
  // method does not intercept that path, so getContext throws
  // "Not implemented" and CanvasLayer never paints.
  const sample = document.createElement('canvas');
  const implSymbol = Object.getOwnPropertySymbols(sample).find((symbol) => String(symbol).includes('impl'));
  const impl = implSymbol ? (sample as unknown as Record<symbol, object>)[implSymbol] : undefined;
  const implProto = impl ? (Object.getPrototypeOf(impl) as { getContext?: (type?: string) => unknown }) : null;
  const originalImpl = implProto?.getContext;
  if (implProto && originalImpl) {
    implProto.getContext = (type?: string) => answer(type);
  }

  return {
    ctx,
    restore: () => {
      proto.getContext = originalProto;
      if (implProto && originalImpl) implProto.getContext = originalImpl;
    },
  };
}

/** Install a ResizeObserver that immediately reports a fixed size. */
export function stubResizeObserver(width: number, height = 300): () => void {
  const original = (globalThis as { ResizeObserver?: unknown }).ResizeObserver;
  class FixedResizeObserver {
    constructor(private readonly cb: ResizeObserverCallback) {}
    observe(target: Element) {
      this.cb([{ target, contentRect: { width, height } } as unknown as ResizeObserverEntry], this as unknown as ResizeObserver);
    }
    unobserve() {}
    disconnect() {}
  }
  (globalThis as { ResizeObserver?: unknown }).ResizeObserver = FixedResizeObserver;
  return () => {
    (globalThis as { ResizeObserver?: unknown }).ResizeObserver = original;
  };
}
