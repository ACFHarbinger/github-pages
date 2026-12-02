'use client';

import { useEffect, useMemo } from 'react';
import type { DependencyList } from 'react';

export interface Disposable {
  dispose(): void;
}

/**
 * `useMemo` for GPU resources: creates the value with `factory` and calls
 * `dispose()` when the deps change or the component unmounts. Use it for
 * every geometry, material and texture you create with `new` (JSX-declared
 * objects like `<boxGeometry />` are disposed by react-three-fiber already).
 *
 *   const geometry = useDisposable(() => new THREE.SphereGeometry(1, 24, 16), []);
 *
 * Works with any object that has a `dispose()` method, including a small
 * record you build yourself: `{ a, b, dispose() { a.dispose(); b.dispose(); } }`.
 * LIGHT: no three.js import.
 */
export function useDisposable<T extends Disposable>(factory: () => T, deps: DependencyList): T {
  // The caller owns the dependency list, exactly like useMemo.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const value = useMemo(factory, deps);
  useEffect(() => () => value.dispose(), [value]);
  return value;
}

/** Disposes every value; errors from one value don't stop the rest. */
export function disposeAll(values: Iterable<Disposable | null | undefined>): void {
  for (const value of Array.from(values)) {
    try {
      value?.dispose();
    } catch {
      // Already disposed or context gone: nothing else to release.
    }
  }
}
