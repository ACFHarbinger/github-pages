/**
 * jsdom has no WebGL, so lane-3 component tests replace react-three-fiber and
 * drei with these stand-ins. Usage (vi.mock is hoisted; keep it top-level):
 *
 *   vi.mock('@react-three/fiber', async () => (await import('./helpers/fiberMock')).fiberModule);
 *   vi.mock('@react-three/drei', async () => (await import('./helpers/fiberMock')).dreiModule);
 *   import { fiberState, loseContext, resetFiberState } from './helpers/fiberMock';
 *
 * The mock `<Canvas>` renders a plain `<canvas data-testid="r3f-canvas">`
 * exposing `data-frameloop` and `data-dpr`, calls `onCreated` with a fake root
 * state after mount, and records its props in `fiberState`. Scene children are
 * NOT rendered by default (r3f intrinsic elements like `<mesh>` mean nothing
 * to react-dom); set `fiberState.renderChildren = true` to render them anyway
 * (expect "unrecognized tag" warnings). Test scene logic through pure
 * functions in `src/simulations/three/` instead.
 */

import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { vi } from 'vitest';

interface MockCanvasProps {
  children?: ReactNode;
  frameloop?: string;
  dpr?: unknown;
  onCreated?: (state: unknown) => void;
  'aria-hidden'?: boolean | 'true' | 'false';
  [key: string]: unknown;
}

export const fiberState = {
  /** Props of the most recently rendered `<Canvas>`. */
  canvasProps: null as MockCanvasProps | null,
  /** The fake `invalidate` handed to `onCreated` and returned by `useThree`. */
  invalidate: vi.fn(),
  mounts: 0,
  unmounts: 0,
  /** Make the next `<Canvas>` render throw (exercises the error boundary). */
  throwOnRender: false,
  renderChildren: false,
  canvasElement: null as HTMLCanvasElement | null,
};

export function resetFiberState(): void {
  fiberState.canvasProps = null;
  fiberState.invalidate = vi.fn();
  fiberState.mounts = 0;
  fiberState.unmounts = 0;
  fiberState.throwOnRender = false;
  fiberState.renderChildren = false;
  fiberState.canvasElement = null;
}

const fakeCamera = {
  position: { set: () => undefined, x: 0, y: 0, z: 0 },
  lookAt: () => undefined,
  updateMatrixWorld: () => undefined,
};

function fakeRootState(element: HTMLCanvasElement | null) {
  return {
    gl: { domElement: element ?? document.createElement('canvas') },
    camera: fakeCamera,
    size: { width: 640, height: 360 },
    invalidate: () => fiberState.invalidate(),
  };
}

function Canvas(props: MockCanvasProps) {
  if (fiberState.throwOnRender) throw new Error('Mock WebGL failure');
  const ref = useRef<HTMLCanvasElement | null>(null);
  const onCreated = useRef(props.onCreated);
  onCreated.current = props.onCreated;
  fiberState.canvasProps = props;

  useEffect(() => {
    fiberState.mounts += 1;
    fiberState.canvasElement = ref.current;
    onCreated.current?.(fakeRootState(ref.current));
    return () => {
      fiberState.unmounts += 1;
      fiberState.canvasElement = null;
    };
  }, []);

  return (
    <canvas ref={ref} data-testid="r3f-canvas" data-frameloop={String(props.frameloop ?? 'always')} data-dpr={JSON.stringify(props.dpr ?? null)} aria-hidden={props['aria-hidden']}>
      {fiberState.renderChildren ? props.children : null}
    </canvas>
  );
}

/** Fires `webglcontextlost` on the mounted mock canvas (like a GPU reset or tab eviction). */
export function loseContext(): void {
  const element = fiberState.canvasElement;
  if (!element) throw new Error('loseContext(): no mock <Canvas> is mounted');
  element.dispatchEvent(new Event('webglcontextlost', { cancelable: true }));
}

export const fiberModule = {
  Canvas,
  useThree: (selector?: (state: ReturnType<typeof fakeRootState>) => unknown) => {
    const state = fakeRootState(fiberState.canvasElement);
    return selector ? selector(state) : state;
  },
  useFrame: () => undefined,
  useLoader: () => {
    throw new Error('useLoader is not available in tests');
  },
  extend: () => undefined,
  invalidate: () => fiberState.invalidate(),
  addEffect: () => () => undefined,
};

const Null = () => null;
/** Common drei exports as no-ops. Add names here if a scene imports more. */
export const dreiModule = {
  Html: Null,
  Line: Null,
  Points: Null,
  Point: Null,
  PointMaterial: Null,
  Instances: Null,
  Instance: Null,
  Billboard: Null,
  Center: Null,
  Grid: Null,
  Edges: Null,
  Bounds: Null,
  AdaptiveDpr: Null,
  Bvh: Null,
  OrbitControls: Null,
  PerspectiveCamera: Null,
};
