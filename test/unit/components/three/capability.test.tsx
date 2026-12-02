import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import {
  chooseRenderTier,
  dprForTier,
  hasWebGL2,
  probeWebGL2,
  readDeviceHints,
  resolveCapability,
} from '../../../../src/frameworks/react/components/three/shared/capability';
import { useCapability } from '../../../../src/frameworks/react/components/three/shared/useCapability';
import { setupThreeEnvironment } from './helpers/environment';

let restore: (() => void) | undefined;
afterEach(() => {
  restore?.();
  restore = undefined;
});

function Probe() {
  const capability = useCapability();
  return <output data-testid="cap">{`${capability.status}:${capability.tier}:${capability.dpr.join('-')}`}</output>;
}

describe('capability policy', () => {
  it('chooses tiers and clamps DPR', () => {
    const base = { webgl2: true, reducedMotion: false, saveData: false, lowMemory: false };
    expect(chooseRenderTier(base)).toBe('full');
    expect(chooseRenderTier({ ...base, webgl2: false })).toBe('static');
    expect(chooseRenderTier({ ...base, reducedMotion: true })).toBe('reduced');
    expect(chooseRenderTier({ ...base, lowMemory: true })).toBe('reduced');
    expect(dprForTier('full')).toEqual([1, 1.75]);
    expect(resolveCapability({ ...base, saveData: true }).dpr).toEqual([1, 1]);
  });

  it('reads optional device hints', () => {
    expect(readDeviceHints({ connection: { saveData: true }, deviceMemory: 1 })).toEqual({ saveData: true, lowMemory: true });
    expect(readDeviceHints({})).toEqual({ saveData: false, lowMemory: false });
    expect(readDeviceHints(undefined)).toEqual({ saveData: false, lowMemory: false });
  });

  it('never throws from the WebGL probe', () => {
    expect(
      probeWebGL2(() => {
        throw new Error('boom');
      }),
    ).toBe(false);
  });

  it('reports no WebGL 2 in plain jsdom', () => {
    restore = setupThreeEnvironment({ webgl2: false });
    expect(hasWebGL2()).toBe(false);
  });

  it('starts pending, then resolves the static tier without WebGL 2', async () => {
    restore = setupThreeEnvironment({ webgl2: false });
    render(<Probe />);
    await waitFor(() => expect(screen.getByTestId('cap')).toHaveTextContent('ready:static'));
  });

  it('resolves full and reduced tiers when WebGL 2 is present', async () => {
    restore = setupThreeEnvironment({ webgl2: true });
    const { unmount } = render(<Probe />);
    await waitFor(() => expect(screen.getByTestId('cap')).toHaveTextContent('ready:full:1-1.75'));
    unmount();
    restore();
    restore = setupThreeEnvironment({ webgl2: true, reducedMotion: true });
    render(<Probe />);
    await waitFor(() => expect(screen.getByTestId('cap')).toHaveTextContent('ready:reduced:1-1'));
  });
});
