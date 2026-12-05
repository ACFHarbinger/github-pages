import { describe, expect, it } from 'vitest';
import {
  createOrbit,
  DEFAULT_ORBIT_LIMITS,
  describeOrbit,
  dragToOrbitAction,
  keyToOrbitAction,
  narrowViewportFactor,
  REFERENCE_ASPECT,
  orbitReducer,
  orbitToPosition,
  resolveLimits,
  wrapAngle,
} from '../../../../src/simulations/three/orbit';

const limits = resolveLimits();
const initial = createOrbit();

describe('orbit reducer', () => {
  it('maps keys to actions and ignores others', () => {
    expect(keyToOrbitAction('ArrowLeft')).toEqual({ type: 'rotate', azimuth: -DEFAULT_ORBIT_LIMITS.rotateStep, polar: 0 });
    expect(keyToOrbitAction('+')).toEqual({ type: 'zoom', factor: 1 / DEFAULT_ORBIT_LIMITS.zoomFactor });
    expect(keyToOrbitAction('-')?.type).toBe('zoom');
    expect(keyToOrbitAction('R')).toEqual({ type: 'reset' });
    expect(keyToOrbitAction('Tab')).toBeNull();
  });

  it('clamps zoom and tilt, and resets to the initial orbit', () => {
    let state = initial;
    for (let i = 0; i < 50; i += 1) state = orbitReducer(state, { type: 'zoom', factor: 0.5 }, initial, limits);
    expect(state.distance).toBe(limits.minDistance);
    for (let i = 0; i < 50; i += 1) state = orbitReducer(state, { type: 'rotate', azimuth: 0, polar: -1 }, initial, limits);
    expect(state.polar).toBe(limits.minPolar);
    state = orbitReducer(state, { type: 'setTarget', target: [1, 2, 3] }, initial, limits);
    expect(state.target).toEqual([1, 2, 3]);
    expect(orbitReducer(state, { type: 'reset' }, initial, limits)).toEqual(initial);
    expect(orbitReducer(state, { type: 'zoom', factor: -1 }, initial, limits)).toBe(state);
  });

  it('wraps angles and converts to a camera position', () => {
    expect(wrapAngle(3 * Math.PI)).toBeCloseTo(Math.PI);
    expect(wrapAngle(Number.POSITIVE_INFINITY)).toBe(0);
    const p = orbitToPosition({ azimuth: 0, polar: Math.PI / 2, distance: 5, target: [0, 1, 0] });
    expect(p[0]).toBeCloseTo(0);
    expect(p[1]).toBeCloseTo(1);
    expect(p[2]).toBeCloseTo(5);
    expect(describeOrbit(initial)).toMatch(/azimuth .*distance 10\.0/);
  });

  it('turns drags into rotations proportional to the viewport width', () => {
    const action = dragToOrbitAction(100, 0, 1000);
    expect(action.type).toBe('rotate');
    if (action.type === 'rotate') expect(action.azimuth).toBeCloseTo((-100 * 2 * Math.PI) / 1000);
  });
});

describe('narrowViewportFactor', () => {
  it('leaves wide canvases alone and pulls back on narrow ones, capped', () => {
    expect(narrowViewportFactor(REFERENCE_ASPECT)).toBe(1);
    expect(narrowViewportFactor(2.4)).toBe(1);
    expect(narrowViewportFactor(0.95)).toBeCloseTo(Math.sqrt(REFERENCE_ASPECT / 0.95));
    expect(narrowViewportFactor(0.95)).toBeGreaterThan(narrowViewportFactor(1.3));
    expect(narrowViewportFactor(0.1)).toBe(1.5);
  });

  it('ignores degenerate sizes', () => {
    expect(narrowViewportFactor(Number.NaN)).toBe(1);
    expect(narrowViewportFactor(0)).toBe(1);
    expect(narrowViewportFactor(Infinity)).toBe(1);
  });
});
