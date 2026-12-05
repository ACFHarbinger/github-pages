/**
 * Capability policy for lane-3 scenes (docs/ARCHITECTURE.md, "Rendering tiers").
 *
 * LIGHT MODULE: no three.js / @react-three imports. Safe to import from the
 * home page and from server-rendered code paths.
 *
 * - `static`: no WebGL 2 (or the probe failed). Render the fallback only.
 * - `reduced`: WebGL 2 but `prefers-reduced-motion`, Save-Data or a low-memory
 *   device. Event-driven rendering, DPR capped at 1, no antialiasing.
 * - `full`: everything else. DPR clamped to [1, 1.75].
 *
 * Detection is advisory: a device can pass the probe and still fail to
 * allocate a context, so `SceneShell` also catches errors and context loss.
 */

export type RenderTier = 'static' | 'reduced' | 'full';

export interface CapabilityInput {
  webgl2: boolean;
  reducedMotion: boolean;
  saveData: boolean;
  lowMemory: boolean;
}

export interface Capability extends CapabilityInput {
  tier: RenderTier;
  /** `[min, max]` device-pixel-ratio range for `<Canvas dpr>`. */
  dpr: [number, number];
}

/** DPR clamp for the full tier (matches `VISUAL_EXPERIENCE.maxDevicePixelRatio`). */
export const DPR_RANGE: readonly [number, number] = [1, 1.75];
/** DPR clamp for the reduced tier (matches `VISUAL_EXPERIENCE.reducedDevicePixelRatio`). */
export const REDUCED_DPR_RANGE: readonly [number, number] = [1, 1];
/** Devices reporting this much memory (GB) or less get the reduced tier. */
export const LOW_MEMORY_GB = 2;

export function chooseRenderTier(input: CapabilityInput): RenderTier {
  if (!input.webgl2) return 'static';
  if (input.reducedMotion || input.saveData || input.lowMemory) return 'reduced';
  return 'full';
}

export function dprForTier(tier: RenderTier): [number, number] {
  const range = tier === 'full' ? DPR_RANGE : REDUCED_DPR_RANGE;
  return [range[0], range[1]];
}

export function resolveCapability(input: CapabilityInput): Capability {
  const tier = chooseRenderTier(input);
  return { ...input, tier, dpr: dprForTier(tier) };
}

/**
 * Creates a throwaway canvas, asks for a WebGL 2 context and immediately
 * releases it (WEBGL_lose_context) so the probe never holds one of the
 * browser's limited context slots. Never throws.
 */
export function probeWebGL2(createCanvas?: () => HTMLCanvasElement): boolean {
  try {
    if (typeof window === 'undefined' || typeof document === 'undefined') return false;
    if (!('WebGL2RenderingContext' in window)) return false;
    const canvas = createCanvas ? createCanvas() : document.createElement('canvas');
    const gl = canvas.getContext('webgl2') as WebGL2RenderingContext | null;
    if (!gl) return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}

let cachedWebGL2: boolean | undefined;

/** Cached `probeWebGL2()`: the probe runs at most once per page load. */
export function hasWebGL2(): boolean {
  if (cachedWebGL2 === undefined) cachedWebGL2 = probeWebGL2();
  return cachedWebGL2;
}

/** Test hook: forget the cached probe result. */
export function resetCapabilityCache(): void {
  cachedWebGL2 = undefined;
}

interface NavigatorHints {
  connection?: { saveData?: boolean };
  deviceMemory?: number;
}

/** Save-Data and Device Memory hints (both optional, Chromium-only today). */
export function readDeviceHints(nav: unknown = typeof navigator === 'undefined' ? undefined : navigator): { saveData: boolean; lowMemory: boolean } {
  const hints = (nav ?? {}) as NavigatorHints;
  const saveData = Boolean(hints.connection?.saveData);
  const memory = typeof hints.deviceMemory === 'number' ? hints.deviceMemory : undefined;
  return { saveData, lowMemory: memory !== undefined && memory <= LOW_MEMORY_GB };
}
