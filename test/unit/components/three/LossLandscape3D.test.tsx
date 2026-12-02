import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import LossLandscape3D, { stepsPerTick } from '../../../../src/frameworks/react/components/three/lossLandscape/LossLandscape3D';
import { formatPoint, formatValue } from '../../../../src/frameworks/react/components/three/lossLandscape/encoding';
import { parseLandscapeProps } from '../../../../src/frameworks/react/components/three/lossLandscape/landscapeConfig';
import { setupThreeEnvironment } from './helpers/environment';
import { fiberState, resetFiberState } from './helpers/fiberMock';

vi.mock('@react-three/fiber', async () => (await import('./helpers/fiberMock')).fiberModule);
vi.mock('@react-three/drei', async () => (await import('./helpers/fiberMock')).dreiModule);

let restore: (() => void) | undefined;
beforeEach(() => resetFiberState());
afterEach(() => {
  vi.useRealTimers();
  restore?.();
  restore = undefined;
});

/** The shell's aria-live region holds the summary. */
function liveText(): string {
  const region = document.querySelector('[aria-live="polite"]');
  return region?.textContent ?? '';
}

describe('LossLandscape3D', () => {
  it('shows the contour plot and optimizer table when WebGL 2 is missing', async () => {
    restore = setupThreeEnvironment({ webgl2: false });
    render(<LossLandscape3D mode="full" />);
    expect(screen.getByRole('heading', { level: 2, name: 'Loss landscapes in 3D' })).toBeInTheDocument();
    const plot = await screen.findByTestId('loss-contour-plot');
    expect(within(plot).getByRole('img', { name: /Contour lines of the Rosenbrock function/ })).toBeInTheDocument();
    expect(plot.querySelectorAll('[data-optimizer]')).toHaveLength(3);
    const table = screen.getByRole('table', { name: /Optimizer state at step 200/ });
    expect(within(table).getAllByRole('row')).toHaveLength(4);
    expect(within(table).getByText('Adam')).toBeInTheDocument();
    expect(screen.getByText(/needs WebGL 2/)).toBeInTheDocument();
    expect(screen.queryByTestId('r3f-canvas')).toBeNull();
    expect(liveText()).toMatch(/^Rosenbrock function, step 200 of 200: Gradient descent f = .* Global minimum: f = 0 at \(1\.00, 1\.00\)\.$/);
  });

  it('mounts the canvas with WebGL 2 and steps with the keyboard', async () => {
    restore = setupThreeEnvironment({ webgl2: true });
    render(<LossLandscape3D mode="embed" />);
    expect(screen.getByRole('heading', { level: 3, name: 'Loss landscapes in 3D' })).toBeInTheDocument();
    await screen.findByTestId('r3f-canvas');
    const viewport = screen.getByRole('application', { name: /Rosenbrock function, 3D view/ });
    fireEvent.keyDown(viewport, { key: 'p' });
    expect(liveText()).toMatch(/step 199 of 200/);
    fireEvent.keyDown(viewport, { key: 'Home' });
    expect(liveText()).toMatch(/step 0 of 200: Gradient descent f = 24\.2 at \(-1\.20, 1\.00\)/);
    fireEvent.keyDown(viewport, { key: 'N', shiftKey: true });
    expect(liveText()).toMatch(/step 10 of 200/);
    fireEvent.keyDown(viewport, { key: 'End' });
    expect(liveText()).toMatch(/step 200 of 200/);
    // Arrow keys still belong to the camera.
    const before = viewport.dataset.orbit;
    fireEvent.keyDown(viewport, { key: 'ArrowLeft' });
    expect(viewport.dataset.orbit).not.toBe(before);
    expect(fiberState.canvasProps?.frameloop).toBe('demand');
  });

  it('never autoplays under reduced motion, and Play steps through the run on a timer', async () => {
    restore = setupThreeEnvironment({ webgl2: true, reducedMotion: true });
    vi.useFakeTimers();
    render(<LossLandscape3D mode="full" preset="himmelblau" />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10);
    });
    const play = screen.getByRole('button', { name: 'Play motion' });
    expect(liveText()).toMatch(/^Himmelblau's function, step 200 of 200/);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });
    expect(liveText()).toMatch(/step 200 of 200/);

    fireEvent.click(play);
    expect(liveText()).toMatch(/^Playing 200 steps on the Himmelblau's function/);
    expect(screen.getByRole('button', { name: 'Pause motion' })).toBeInTheDocument();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_000);
    });
    expect(screen.getByRole('button', { name: 'Play motion' })).toBeInTheDocument();
    expect(liveText()).toMatch(/step 200 of 200/);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('pauses on Step and clears its timer on unmount', async () => {
    restore = setupThreeEnvironment({ webgl2: false });
    vi.useFakeTimers();
    const { unmount } = render(<LossLandscape3D mode="embed" />);
    fireEvent.click(screen.getByRole('button', { name: 'Play motion' }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(200);
    });
    fireEvent.click(screen.getByRole('button', { name: /Step forward/ }));
    expect(screen.getByRole('button', { name: 'Play motion' })).toBeInTheDocument();
    expect(liveText()).toMatch(/^Rosenbrock function, step \d+ of 200/);
    fireEvent.click(screen.getByRole('button', { name: 'Play motion' }));
    expect(vi.getTimerCount()).toBe(1);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('applies presets and params, and ignores unknown ones', () => {
    restore = setupThreeEnvironment({ webgl2: false });
    const { unmount } = render(<LossLandscape3D mode="embed" preset="no-such-surface" />);
    expect(screen.getByLabelText('Surface')).toHaveValue('rosenbrock');
    unmount();
    render(<LossLandscape3D mode="embed" preset="ill-conditioned" params={{ lr: '0.5', optimizers: 'gd' }} />);
    expect(screen.getByLabelText('Surface')).toHaveValue('quadratic');
    expect(screen.getByLabelText('Condition number κ')).toHaveValue('25');
    expect(liveText()).toMatch(/Gradient descent f = .*diverged at step \d+\./);
    expect(liveText()).not.toMatch(/Adam/);
  });

  it('condenses embed mode: settings behind a collapsed toggle, icon step buttons, no formula line', async () => {
    restore = setupThreeEnvironment({ webgl2: true });
    const user = userEvent.setup();
    render(<LossLandscape3D mode="embed" />);
    await screen.findByTestId('r3f-canvas');
    const settings = screen.getByRole('button', { name: 'Settings' });
    expect(settings).toHaveAttribute('aria-expanded', 'false');
    const panel = document.getElementById(settings.getAttribute('aria-controls') ?? '');
    expect(panel).not.toBeNull();
    expect(panel).not.toBeVisible();
    expect(panel).toContainElement(screen.getByTestId('loss-controls'));
    expect(screen.queryByRole('combobox', { name: 'Surface' })).toBeNull();
    // Step buttons keep their accessible names while showing only icons.
    for (const name of ['Step back', 'Step forward', 'Show end']) expect(screen.getByRole('button', { name })).toHaveAttribute('title', name);
    expect(screen.queryByText(/100·\(y − x²\)²/)).toBeNull();
    await user.click(settings);
    expect(settings).toHaveAttribute('aria-expanded', 'true');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Surface' }), 'himmelblau');
    expect(liveText()).toMatch(/^Himmelblau/);
  });

  it('renders the settings inline in full mode', () => {
    restore = setupThreeEnvironment({ webgl2: true });
    render(<LossLandscape3D mode="full" />);
    expect(screen.queryByRole('button', { name: 'Settings' })).toBeNull();
    expect(screen.getByRole('combobox', { name: 'Surface' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Step back' })).not.toHaveAttribute('title');
    expect(screen.getByText(/100·\(y − x²\)²/)).toBeInTheDocument();
  });

  it('changing the surface resets its start point and step sizes', async () => {
    restore = setupThreeEnvironment({ webgl2: false });
    const user = userEvent.setup();
    render(<LossLandscape3D mode="full" />);
    await user.selectOptions(screen.getByLabelText('Surface'), 'monkey-saddle');
    expect(screen.getByLabelText('Learning rate (GD, momentum)')).toHaveValue('0.02');
    expect(screen.getByLabelText('Start point')).toHaveValue('a');
    expect(liveText()).toMatch(/left the plotted region at step \d+/);
    expect(liveText()).toMatch(/no minimum/);
    await user.selectOptions(screen.getByLabelText('Steps'), '50');
    expect(liveText()).toMatch(/^Monkey saddle, step \d+ of \d+/);
  });

  it('shows an empty state when every optimizer is switched off', async () => {
    restore = setupThreeEnvironment({ webgl2: false });
    const user = userEvent.setup();
    render(<LossLandscape3D mode="full" />);
    const group = screen.getByRole('group', { name: 'Optimizers shown' });
    for (const name of ['Gradient descent', 'Momentum', 'Adam']) {
      const toggle = within(group).getByRole('button', { name });
      expect(toggle).toHaveAttribute('aria-pressed', 'true');
      await user.click(toggle);
      expect(toggle).toHaveAttribute('aria-pressed', 'false');
    }
    expect(liveText()).toMatch(/No optimizer is selected/);
    expect(screen.getByText('No optimizer selected.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Play motion' })).toBeDisabled();
  });
});

describe('loss landscape helpers', () => {
  it('plays a run in a few seconds whatever its length', () => {
    expect(stepsPerTick(25)).toBe(1);
    expect(stepsPerTick(200)).toBe(2);
    expect(stepsPerTick(800)).toBe(5);
    expect(stepsPerTick(0)).toBe(1);
  });

  it('formats values and points deterministically', () => {
    expect(formatValue(0)).toBe('0');
    expect(formatValue(24.2)).toBe('24.2');
    expect(formatValue(0.0000123)).toBe('1.23 × 10^-5');
    expect(formatValue(123456)).toBe('1.23 × 10^5');
    expect(formatValue(Number.NaN)).toBe('not finite');
    expect(formatPoint([-0.0001, 1])).toBe('(0.00, 1.00)');
  });

  it('parses params defensively', () => {
    const config = parseLandscapeProps('rastrigin', { start: 'C', steps: '90', adamLr: '0.03', optimizers: 'nope' });
    expect(config).toMatchObject({ surface: 'rastrigin', startId: 'c', steps: 100, adamLr: 0.02, lr: 0.002 });
    expect(config.enabled).toEqual({ gd: true, momentum: true, adam: true });
    expect(parseLandscapeProps(undefined, { surface: 'beale', steps: '-3', lr: 'abc' })).toMatchObject({ surface: 'beale', steps: 200, lr: 0.001 });
  });
});
