'use client';

import { createContext, useContext } from 'react';
import type { OrbitAction, OrbitState } from '../../../../../simulations/three/orbit';
import type { RenderTier } from './capability';
import type { ScenePalette } from './palette';

/**
 * What `SceneShell` tells the scene it hosts. Available both to DOM siblings
 * and inside `<Canvas>` (react-three-fiber 8 bridges React context into the
 * canvas). LIGHT: no three.js import.
 */
export interface SceneRuntime {
  /** True when the scene should animate (not paused, has motion, in view). */
  playing: boolean;
  /** The Pause button state. Reduced-motion visitors start paused. */
  paused: boolean;
  reducedMotion: boolean;
  tier: RenderTier;
  dark: boolean;
  palette: ScenePalette;
  /** Request one frame (needed after any change while `frameloop="demand"`). */
  invalidate(): void;
  /** Move the camera with the shared orbit reducer (rotate, zoom, setTarget, reset). */
  dispatchOrbit(action: OrbitAction): void;
  /** Current orbit (read-only snapshot; changes don't re-render). */
  getOrbit(): OrbitState;
}

export const SceneRuntimeContext = createContext<SceneRuntime | null>(null);

/** Read the hosting `SceneShell`'s runtime. Throws outside a shell. */
export function useSceneRuntime(): SceneRuntime {
  const runtime = useContext(SceneRuntimeContext);
  if (!runtime) throw new Error('useSceneRuntime() must be used inside <SceneShell>.');
  return runtime;
}

/** Same as `useSceneRuntime()` but returns `null` outside a shell. */
export function useOptionalSceneRuntime(): SceneRuntime | null {
  return useContext(SceneRuntimeContext);
}
