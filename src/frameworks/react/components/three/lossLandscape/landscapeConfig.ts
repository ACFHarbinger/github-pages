/**
 * Settings model for `loss-landscape-3d`: defaults per surface and parsing of
 * the `preset` / `params` demo props. LIGHT and pure (no React, no three.js).
 */

import { DEFAULT_STEPS, LEARNING_RATES, nearestOption, OPTIMIZER_KINDS, STEP_OPTIONS } from '../../../../../simulations/three/optimizers';
import { CONDITION_OPTIONS, DEFAULT_CONDITION, getSurface, isSurfaceId, resolvePreset } from '../../../../../simulations/three/surfaces';
import type { OptimizerKind, SurfaceId } from '../../../../../simulations/three/surfaces';

export interface LandscapeConfig {
  surface: SurfaceId;
  condition: number;
  startId: string;
  /** Learning rate shared by gradient descent and momentum. */
  lr: number;
  /** Adam step size α. */
  adamLr: number;
  steps: number;
  enabled: Readonly<Record<OptimizerKind, boolean>>;
}

export const DEFAULT_SURFACE: SurfaceId = 'rosenbrock';

const ALL_ON: Readonly<Record<OptimizerKind, boolean>> = { gd: true, momentum: true, adam: true };

/** Defaults for a surface: its first start point and its tuned step sizes. */
export function configForSurface(surface: SurfaceId, base: Partial<LandscapeConfig> = {}): LandscapeConfig {
  const condition = base.condition ?? DEFAULT_CONDITION;
  const definition = getSurface(surface, { condition });
  return {
    surface,
    condition,
    startId: definition.starts[0].id,
    lr: definition.defaultLr.gd,
    adamLr: definition.defaultLr.adam,
    steps: base.steps ?? DEFAULT_STEPS,
    enabled: base.enabled ?? ALL_ON,
  };
}

function parseNumber(value: string | undefined): number | null {
  if (value === undefined) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

/**
 * Initial settings from the demo props. Unknown presets and malformed params
 * are ignored (the defaults apply), so an embed never breaks on a typo.
 * Params: `surface`, `condition`, `start` (a/b/c), `lr`, `adamLr`, `steps`,
 * `optimizers` (comma list of gd, momentum, adam).
 */
export function parseLandscapeProps(preset?: string, params?: Readonly<Record<string, string>>): LandscapeConfig {
  const fromPreset = resolvePreset(preset);
  const surfaceParam = params?.surface?.trim().toLowerCase();
  const surface: SurfaceId = isSurfaceId(surfaceParam) ? surfaceParam : fromPreset?.surface ?? DEFAULT_SURFACE;
  const conditionParam = parseNumber(params?.condition);
  const condition = conditionParam !== null ? nearestOption(CONDITION_OPTIONS, conditionParam) : fromPreset?.condition ?? DEFAULT_CONDITION;
  const stepsParam = parseNumber(params?.steps);
  const steps = stepsParam !== null ? nearestOption(STEP_OPTIONS, stepsParam) : DEFAULT_STEPS;

  let enabled = ALL_ON;
  if (params?.optimizers) {
    const wanted = new Set(params.optimizers.split(',').map((part) => part.trim().toLowerCase()));
    const picked = Object.fromEntries(OPTIMIZER_KINDS.map((kind) => [kind, wanted.has(kind)])) as Record<OptimizerKind, boolean>;
    if (OPTIMIZER_KINDS.some((kind) => picked[kind])) enabled = picked;
  }

  const config = configForSurface(surface, { condition, steps, enabled });
  const definition = getSurface(surface, { condition });
  const startParam = params?.start?.trim().toLowerCase();
  const lrParam = parseNumber(params?.lr);
  const adamParam = parseNumber(params?.adamLr ?? params?.adamlr);
  return {
    ...config,
    startId: definition.starts.some((start) => start.id === startParam) ? (startParam as string) : config.startId,
    lr: lrParam !== null ? nearestOption(LEARNING_RATES, lrParam, true) : config.lr,
    adamLr: adamParam !== null ? nearestOption(LEARNING_RATES, adamParam, true) : config.adamLr,
  };
}
