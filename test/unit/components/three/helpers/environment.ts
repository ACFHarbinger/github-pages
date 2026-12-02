/**
 * Browser-capability stubs for lane-3 tests. Each returns a restore function;
 * call it in `afterEach` (or use `setupThreeEnvironment`, which also resets
 * the cached WebGL probe).
 *
 *   let restore: () => void;
 *   beforeEach(() => { restore = setupThreeEnvironment({ webgl2: true }); });
 *   afterEach(() => restore());
 */

import { vi } from 'vitest';
import { resetCapabilityCache } from '../../../../../src/frameworks/react/components/three/shared/capability';

/** Makes the WebGL 2 probe succeed (`true`) or find no context (`false`). */
export function mockWebGL2(supported: boolean): () => void {
  const win = window as unknown as Record<string, unknown>;
  const hadCtor = 'WebGL2RenderingContext' in win;
  const previousCtor = win.WebGL2RenderingContext;
  if (supported) win.WebGL2RenderingContext = class MockWebGL2RenderingContext {};
  else delete win.WebGL2RenderingContext;

  const spy = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(((kind: string) =>
    supported && kind === 'webgl2' ? { getExtension: () => ({ loseContext: () => undefined }) } : null) as unknown as HTMLCanvasElement['getContext']);

  resetCapabilityCache();
  return () => {
    spy.mockRestore();
    if (hadCtor) win.WebGL2RenderingContext = previousCtor;
    else delete win.WebGL2RenderingContext;
    resetCapabilityCache();
  };
}

/** Stubs `matchMedia` so `(prefers-reduced-motion: reduce)` matches when `reduced` is true. */
export function mockReducedMotion(reduced: boolean): () => void {
  const previous = window.matchMedia;
  window.matchMedia = ((query: string) => ({
    matches: reduced && query.includes('prefers-reduced-motion'),
    media: query,
    onchange: null,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    dispatchEvent: () => false,
  })) as typeof window.matchMedia;
  return () => {
    window.matchMedia = previous;
  };
}

export interface IntersectionControl {
  /** Report every observed element as (not) intersecting. Wrap in `act()`. */
  setVisible(visible: boolean): void;
  restore(): void;
}

/** Controllable IntersectionObserver (jsdom has none; without it `useInView` reports visible). */
export function mockIntersectionObserver(initiallyVisible = true): IntersectionControl {
  const observers = new Set<{ callback: IntersectionObserverCallback; targets: Set<Element> }>();
  let visible = initiallyVisible;
  const g = globalThis as unknown as Record<string, unknown>;
  const previous = g.IntersectionObserver;

  class MockIntersectionObserver {
    private record: { callback: IntersectionObserverCallback; targets: Set<Element> };
    constructor(callback: IntersectionObserverCallback) {
      this.record = { callback, targets: new Set() };
      observers.add(this.record);
    }
    observe(target: Element) {
      this.record.targets.add(target);
      this.record.callback([{ target, isIntersecting: visible } as IntersectionObserverEntry], this as unknown as IntersectionObserver);
    }
    unobserve(target: Element) {
      this.record.targets.delete(target);
    }
    disconnect() {
      observers.delete(this.record);
    }
    takeRecords() {
      return [];
    }
  }
  g.IntersectionObserver = MockIntersectionObserver;

  return {
    setVisible(next) {
      visible = next;
      for (const record of Array.from(observers)) {
        const entries = Array.from(record.targets).map((target) => ({ target, isIntersecting: next }) as IntersectionObserverEntry);
        if (entries.length) record.callback(entries, {} as IntersectionObserver);
      }
    },
    restore() {
      if (previous === undefined) delete g.IntersectionObserver;
      else g.IntersectionObserver = previous;
    },
  };
}

/** WebGL 2 + reduced-motion stubs in one call. */
export function setupThreeEnvironment({ webgl2 = true, reducedMotion = false }: { webgl2?: boolean; reducedMotion?: boolean } = {}): () => void {
  const restoreWebGL = mockWebGL2(webgl2);
  const restoreMotion = mockReducedMotion(reducedMotion);
  return () => {
    restoreMotion();
    restoreWebGL();
  };
}
