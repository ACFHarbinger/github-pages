import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SceneShell } from '../../../../src/frameworks/react/components/three/shared/SceneShell';
import type { SceneShellProps } from '../../../../src/frameworks/react/components/three/shared/SceneShell';
import { mockIntersectionObserver, setupThreeEnvironment } from './helpers/environment';
import { fiberState, loseContext, resetFiberState } from './helpers/fiberMock';

vi.mock('@react-three/fiber', async () => (await import('./helpers/fiberMock')).fiberModule);

let restore: (() => void) | undefined;
beforeEach(() => resetFiberState());
afterEach(() => {
  restore?.();
  restore = undefined;
});

function Shell(props: Partial<SceneShellProps>) {
  return (
    <SceneShell label="Test scene" description="A test scene." summary="Nothing selected." fallback={<p>Fallback table</p>} {...props}>
      <mesh />
    </SceneShell>
  );
}

const viewport = () => screen.getByRole('application', { name: 'Test scene' });

describe('SceneShell', () => {
  it('shows the fallback and a notice without WebGL 2, and never mounts a canvas', async () => {
    restore = setupThreeEnvironment({ webgl2: false });
    const { container } = render(<Shell />);
    await waitFor(() => expect(container.firstElementChild).toHaveAttribute('data-scene-state', 'unsupported'));
    expect(screen.getByText('Fallback table')).toBeInTheDocument();
    expect(screen.getByText(/needs WebGL 2/)).toBeInTheDocument();
    expect(screen.queryByTestId('r3f-canvas')).toBeNull();
    expect(screen.queryByRole('button', { name: /Reset view/ })).toBeNull();
  });

  it('mounts the canvas with clamped DPR, demand frameloop and an aria-live summary', async () => {
    restore = setupThreeEnvironment({ webgl2: true });
    render(<Shell />);
    const canvas = await screen.findByTestId('r3f-canvas');
    expect(canvas).toHaveAttribute('data-dpr', '[1,1.75]');
    expect(canvas).toHaveAttribute('data-frameloop', 'demand');
    expect(canvas).toHaveAttribute('aria-hidden', 'true');
    expect(viewport()).toHaveAttribute('aria-busy', 'false');
    expect(screen.getByText('Nothing selected.').closest('[aria-live]')).toHaveAttribute('aria-live', 'polite');
    expect(screen.queryByRole('button', { name: /Pause motion|Play motion/ })).toBeNull();
  });

  it('rotates, zooms and resets from the keyboard and the Reset button', async () => {
    restore = setupThreeEnvironment({ webgl2: true });
    const onReset = vi.fn();
    render(<Shell onReset={onReset} />);
    await screen.findByTestId('r3f-canvas');
    const start = viewport().dataset.orbit;
    fireEvent.keyDown(viewport(), { key: 'ArrowRight' });
    expect(viewport().dataset.orbit).not.toBe(start);
    expect(fiberState.invalidate).toHaveBeenCalled();
    fireEvent.keyDown(viewport(), { key: '+' });
    expect(viewport().dataset.orbit).toMatch(/distance 8\.5/);
    fireEvent.keyDown(viewport(), { key: 'r' });
    expect(viewport().dataset.orbit).toBe(start);
    expect(onReset).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(viewport(), { key: 'ArrowLeft' });
    await userEvent.click(screen.getByRole('button', { name: /Reset view/ }));
    expect(viewport().dataset.orbit).toBe(start);
    expect(onReset).toHaveBeenCalledTimes(2);
  });

  it('lets demo key commands run before the orbit keys', async () => {
    restore = setupThreeEnvironment({ webgl2: true });
    const onKeyCommand = vi.fn((event: { key: string }) => event.key === 'ArrowRight');
    render(<Shell onKeyCommand={onKeyCommand} keyHelp="N steps." />);
    await screen.findByTestId('r3f-canvas');
    const start = viewport().dataset.orbit;
    fireEvent.keyDown(viewport(), { key: 'ArrowRight' });
    expect(onKeyCommand).toHaveBeenCalled();
    expect(viewport().dataset.orbit).toBe(start);
    expect(screen.getByText(/N steps\./)).toBeInTheDocument();
  });

  it('starts paused under reduced motion and runs only after Play', async () => {
    restore = setupThreeEnvironment({ webgl2: true, reducedMotion: true });
    render(<Shell autoRotate={0.3} />);
    const canvas = await screen.findByTestId('r3f-canvas');
    expect(canvas).toHaveAttribute('data-dpr', '[1,1]');
    expect(canvas).toHaveAttribute('data-frameloop', 'demand');
    await userEvent.click(screen.getByRole('button', { name: /Play motion/ }));
    expect(screen.getByTestId('r3f-canvas')).toHaveAttribute('data-frameloop', 'always');
    await userEvent.click(screen.getByRole('button', { name: /Pause motion/ }));
    expect(screen.getByTestId('r3f-canvas')).toHaveAttribute('data-frameloop', 'demand');
  });

  it('plays animated scenes without reduced motion, and stops rendering off-screen', async () => {
    restore = setupThreeEnvironment({ webgl2: true });
    const io = mockIntersectionObserver(true);
    try {
      render(<Shell animated />);
      await waitFor(() => expect(screen.getByTestId('r3f-canvas')).toHaveAttribute('data-frameloop', 'always'));
      act(() => io.setVisible(false));
      expect(screen.getByTestId('r3f-canvas')).toHaveAttribute('data-frameloop', 'never');
    } finally {
      io.restore();
    }
  });

  it('does not create a canvas until the viewport is near the screen', async () => {
    restore = setupThreeEnvironment({ webgl2: true });
    const io = mockIntersectionObserver(false);
    try {
      render(<Shell />);
      await screen.findByRole('application', { name: 'Test scene' });
      expect(screen.queryByTestId('r3f-canvas')).toBeNull();
      expect(screen.getByText(/Loading 3D view/)).toBeInTheDocument();
      act(() => io.setVisible(true));
      expect(await screen.findByTestId('r3f-canvas')).toBeInTheDocument();
    } finally {
      io.restore();
    }
  });

  it('falls back on WebGL context loss and can restore the scene', async () => {
    restore = setupThreeEnvironment({ webgl2: true });
    const { container } = render(<Shell />);
    await screen.findByTestId('r3f-canvas');
    act(() => loseContext());
    expect(container.firstElementChild).toHaveAttribute('data-scene-state', 'context-lost');
    expect(screen.getByText('Fallback table')).toBeInTheDocument();
    expect(fiberState.unmounts).toBe(1);
    await userEvent.click(screen.getByRole('button', { name: /Restore 3D view/ }));
    expect(await screen.findByTestId('r3f-canvas')).toBeInTheDocument();
    expect(fiberState.mounts).toBe(2);
  });

  it('falls back when the canvas throws', async () => {
    restore = setupThreeEnvironment({ webgl2: true });
    fiberState.throwOnRender = true;
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const warns = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    try {
      const { container } = render(<Shell />);
      await waitFor(() => expect(container.firstElementChild).toHaveAttribute('data-scene-state', 'error'));
      expect(screen.getByText('Fallback table')).toBeInTheDocument();
      fiberState.throwOnRender = false;
      await userEvent.click(screen.getByRole('button', { name: /Try the 3D view again/ }));
      expect(await screen.findByTestId('r3f-canvas')).toBeInTheDocument();
    } finally {
      errors.mockRestore();
      warns.mockRestore();
    }
  });

  it('switches to the text view and back', async () => {
    restore = setupThreeEnvironment({ webgl2: true });
    render(<Shell fallbackToggleLabel="Table view" />);
    await screen.findByTestId('r3f-canvas');
    await userEvent.click(screen.getByRole('button', { name: /Table view/ }));
    expect(screen.getByText('Fallback table')).toBeInTheDocument();
    expect(screen.queryByTestId('r3f-canvas')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: /Show 3D view/ }));
    expect(await screen.findByTestId('r3f-canvas')).toBeInTheDocument();
  });

  it('compacts embed mode: shorter viewport, one-line key hint, settings behind a toggle', async () => {
    restore = setupThreeEnvironment({ webgl2: true });
    const user = userEvent.setup();
    render(<Shell mode="embed" keyHelp="N and P step." settings={<label>Speed<input /></label>} />);
    await screen.findByTestId('r3f-canvas');
    expect(viewport().className).toContain('h-[200px]');
    expect(viewport().className).not.toContain('h-[360px]');
    // The full key help stays in the accessible description but is visually hidden.
    const help = screen.getByTestId('scene-key-help');
    expect(help).toHaveClass('sr-only');
    expect(help).toHaveTextContent(/arrow keys rotate.*N and P step\./);
    expect(viewport().getAttribute('aria-describedby')).toContain(help.id);
    const toggle = screen.getByRole('button', { name: 'Settings' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByTestId('scene-settings')).not.toBeVisible();
    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByLabelText('Speed')).toBeVisible();
    // Toolbar labels collapse to icons below `sm` but keep their accessible names.
    expect(screen.getByRole('button', { name: 'Reset view' })).toHaveAttribute('title', 'Reset view');
  });

  it('keeps the full key help visible and no settings toggle in full mode', async () => {
    restore = setupThreeEnvironment({ webgl2: true });
    render(<Shell mode="full" />);
    await screen.findByTestId('r3f-canvas');
    expect(viewport().className).toContain('h-[360px]');
    expect(screen.getByTestId('scene-key-help')).not.toHaveClass('sr-only');
    expect(screen.queryByRole('button', { name: 'Settings' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Reset view' })).not.toHaveAttribute('title');
  });

  it('releases the canvas and listeners on unmount', async () => {
    restore = setupThreeEnvironment({ webgl2: true });
    const removeSpy = vi.spyOn(HTMLElement.prototype, 'removeEventListener');
    const { unmount } = render(<Shell />);
    await screen.findByTestId('r3f-canvas');
    unmount();
    expect(fiberState.unmounts).toBe(1);
    expect(removeSpy.mock.calls.some(([type]) => type === 'wheel')).toBe(true);
    removeSpy.mockRestore();
  });
});
