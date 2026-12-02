/**
 * Pure orbit-camera model shared by every lane-3 scene.
 *
 * The camera sits on a sphere around `target`: `azimuth` turns around the
 * vertical (Y) axis, `polar` is the angle from +Y (0 = top, PI = bottom) and
 * `distance` is the sphere radius. Keyboard, pointer and buttons all produce
 * `OrbitAction`s, so the same reducer drives every input path and is unit
 * tested without WebGL.
 */

import type { Vec3 } from './vec3';

export interface OrbitState {
  azimuth: number;
  polar: number;
  distance: number;
  target: Vec3;
}

export interface OrbitLimits {
  minDistance: number;
  maxDistance: number;
  /** Keeps the camera off the poles so `lookAt` stays stable. */
  minPolar: number;
  maxPolar: number;
  /** Radians per arrow-key press. */
  rotateStep: number;
  /** Multiplicative zoom per `+` / `-` press (> 1). */
  zoomFactor: number;
}

export const DEFAULT_ORBIT: Readonly<OrbitState> = Object.freeze({
  azimuth: Math.PI / 5,
  polar: Math.PI / 2.6,
  distance: 10,
  target: [0, 0, 0] as Vec3,
});

export const DEFAULT_ORBIT_LIMITS: Readonly<OrbitLimits> = Object.freeze({
  minDistance: 2,
  maxDistance: 40,
  minPolar: 0.12,
  maxPolar: Math.PI - 0.12,
  rotateStep: Math.PI / 12,
  zoomFactor: 1.18,
});

export type OrbitAction =
  | { type: 'rotate'; azimuth: number; polar: number }
  | { type: 'zoom'; factor: number }
  | { type: 'setTarget'; target: Vec3 }
  | { type: 'set'; state: Partial<OrbitState> }
  | { type: 'reset' };

const TWO_PI = Math.PI * 2;

/** Wraps an angle into (-PI, PI] so long sessions don't accumulate huge numbers. */
export function wrapAngle(angle: number): number {
  if (!Number.isFinite(angle)) return 0;
  let a = angle % TWO_PI;
  if (a <= -Math.PI) a += TWO_PI;
  if (a > Math.PI) a -= TWO_PI;
  return a;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function resolveLimits(partial?: Partial<OrbitLimits>): OrbitLimits {
  return { ...DEFAULT_ORBIT_LIMITS, ...partial };
}

export function createOrbit(partial?: Partial<OrbitState>, limits?: Partial<OrbitLimits>): OrbitState {
  return clampOrbit({ ...DEFAULT_ORBIT, ...partial }, resolveLimits(limits));
}

export function clampOrbit(state: OrbitState, limits: OrbitLimits): OrbitState {
  return {
    azimuth: wrapAngle(state.azimuth),
    polar: clamp(Number.isFinite(state.polar) ? state.polar : DEFAULT_ORBIT.polar, limits.minPolar, limits.maxPolar),
    distance: clamp(Number.isFinite(state.distance) ? state.distance : DEFAULT_ORBIT.distance, limits.minDistance, limits.maxDistance),
    target: [state.target[0], state.target[1], state.target[2]],
  };
}

/**
 * Applies one action. `initial` is what `reset` returns to; the result is
 * always clamped to `limits`.
 */
export function orbitReducer(state: OrbitState, action: OrbitAction, initial: OrbitState, limits: OrbitLimits): OrbitState {
  switch (action.type) {
    case 'rotate':
      return clampOrbit({ ...state, azimuth: state.azimuth + action.azimuth, polar: state.polar + action.polar }, limits);
    case 'zoom':
      return action.factor > 0 ? clampOrbit({ ...state, distance: state.distance * action.factor }, limits) : state;
    case 'setTarget':
      return clampOrbit({ ...state, target: action.target }, limits);
    case 'set':
      return clampOrbit({ ...state, ...action.state }, limits);
    case 'reset':
      return clampOrbit(initial, limits);
    default:
      return state;
  }
}

/**
 * Maps a `KeyboardEvent.key` to an orbit action: arrows rotate, `+`/`=` zoom
 * in, `-`/`_` zoom out, `r`/`R` reset. Returns `null` for other keys so the
 * caller can let them through (Tab, Enter, Space, ...).
 */
export function keyToOrbitAction(key: string, limits: OrbitLimits = DEFAULT_ORBIT_LIMITS): OrbitAction | null {
  switch (key) {
    case 'ArrowLeft':
      return { type: 'rotate', azimuth: -limits.rotateStep, polar: 0 };
    case 'ArrowRight':
      return { type: 'rotate', azimuth: limits.rotateStep, polar: 0 };
    case 'ArrowUp':
      return { type: 'rotate', azimuth: 0, polar: -limits.rotateStep };
    case 'ArrowDown':
      return { type: 'rotate', azimuth: 0, polar: limits.rotateStep };
    case '+':
    case '=':
      return { type: 'zoom', factor: 1 / limits.zoomFactor };
    case '-':
    case '_':
      return { type: 'zoom', factor: limits.zoomFactor };
    case 'r':
    case 'R':
      return { type: 'reset' };
    default:
      return null;
  }
}

/** Converts a pointer drag in CSS pixels into a rotate action (a full-width drag is about one turn). */
export function dragToOrbitAction(dxPixels: number, dyPixels: number, viewportWidth: number): OrbitAction {
  const radiansPerPixel = TWO_PI / Math.max(320, viewportWidth);
  return { type: 'rotate', azimuth: -dxPixels * radiansPerPixel, polar: -dyPixels * radiansPerPixel };
}

/** Camera position (world space) for an orbit state. */
export function orbitToPosition(state: OrbitState): Vec3 {
  const sinPolar = Math.sin(state.polar);
  return [
    state.target[0] + state.distance * sinPolar * Math.sin(state.azimuth),
    state.target[1] + state.distance * Math.cos(state.polar),
    state.target[2] + state.distance * sinPolar * Math.cos(state.azimuth),
  ];
}

/** Compact, human-readable description, e.g. for `data-orbit` attributes and debugging. */
export function describeOrbit(state: OrbitState): string {
  const deg = (rad: number) => Math.round((rad * 180) / Math.PI);
  return `azimuth ${deg(state.azimuth)}°, elevation ${90 - deg(state.polar)}°, distance ${state.distance.toFixed(1)}`;
}

/** Canvas aspect (width / height) the demos' default distances are tuned for. */
export const REFERENCE_ASPECT = 1.6;
const MAX_NARROW_FACTOR = 1.5;

/**
 * Distance multiplier for canvases narrower than the reference aspect. A
 * perspective camera's fov is vertical, so a portrait or square canvas crops
 * the sides of a scene framed for 16:10; this partially compensates (square
 * root, capped) so phones see the whole scene without it shrinking too much.
 */
export function narrowViewportFactor(aspect: number): number {
  if (!Number.isFinite(aspect) || aspect <= 0 || aspect >= REFERENCE_ASPECT) return 1;
  return Math.min(MAX_NARROW_FACTOR, Math.sqrt(REFERENCE_ASPECT / aspect));
}
