'use client';

import { useEffect, useState } from 'react';
import { useReducedMotion } from '../../../../../hooks/useReducedMotion';
import { hasWebGL2, readDeviceHints, resolveCapability } from './capability';
import type { Capability } from './capability';

export interface CapabilityState extends Capability {
  /** `pending` during SSR and the first client render; `ready` once probed. */
  status: 'pending' | 'ready';
}

const PENDING: CapabilityState = {
  status: 'pending',
  webgl2: false,
  reducedMotion: false,
  saveData: false,
  lowMemory: false,
  tier: 'static',
  dpr: [1, 1],
};

/**
 * Client capability snapshot for choosing a rendering tier. LIGHT: no
 * three.js import. Starts `pending` (so server HTML and the first client
 * render agree), then probes WebGL 2 once (cached per page) and tracks
 * `prefers-reduced-motion` live.
 */
export function useCapability(): CapabilityState {
  const reducedMotion = useReducedMotion();
  const [probe, setProbe] = useState<{ webgl2: boolean; saveData: boolean; lowMemory: boolean } | null>(null);

  useEffect(() => {
    setProbe({ webgl2: hasWebGL2(), ...readDeviceHints() });
  }, []);

  if (!probe) return PENDING;
  return { status: 'ready', ...resolveCapability({ ...probe, reducedMotion }) };
}
