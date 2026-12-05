/**
 * Home-page WebGPU, WebXR, and Gaussian-splat islands.
 *
 * Default off. Set `NEXT_PUBLIC_GRAPHICS_EXPERIMENTS=1` at build time to
 * mount them. The home page must compare this value inline (`=== '1'`) so
 * the compiler can drop the island module from the default bundle.
 */
export function graphicsExperimentsEnabled(value: string | undefined = process.env.NEXT_PUBLIC_GRAPHICS_EXPERIMENTS): boolean {
  return value === '1';
}
