import React, { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import PlaybackControls from '@/src/frameworks/react/components/ml/shared/PlaybackControls';
import { usePlayback } from '@/src/frameworks/react/components/ml/shared/usePlayback';
import { installRaf, mockMatchMedia, type RafControl } from '../helpers';

function Harness({ limit = 1000, onReset }: { limit?: number; onReset?: () => void }) {
  const [t, setT] = useState(0);
  const playback = usePlayback({
    advance: (n) => setT((v) => Math.min(limit, v + n)),
    done: t >= limit,
    stepsPerSecond: 60,
    reducedMotionSteps: 5,
  });
  return (
    <div>
      <PlaybackControls playback={playback} onReset={onReset} stepLabel="Next" />
      <p data-testid="t">{t}</p>
    </div>
  );
}

let restoreMedia: () => void = () => {};
let raf: RafControl | null = null;

afterEach(() => {
  restoreMedia();
  raf?.restore();
  raf = null;
});

describe('usePlayback + PlaybackControls', () => {
  it('plays over animation frames and pauses', async () => {
    restoreMedia = mockMatchMedia(false);
    raf = installRaf();
    const user = userEvent.setup();
    render(<Harness />);
    expect(screen.getByRole('group', { name: 'Playback' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Play' }));
    expect(screen.getByRole('button', { name: 'Pause' })).toBeInTheDocument();
    raf.frames(5, 50); // first frame has dt=0, then 4 * 0.05 s * 60 = 12 steps
    expect(Number(screen.getByTestId('t').textContent)).toBe(12);
    await user.click(screen.getByRole('button', { name: 'Pause' }));
    raf.frames(3, 50);
    expect(Number(screen.getByTestId('t').textContent)).toBe(12);
    expect(raf.pending()).toBe(0);
  });

  it('steps one at a time from the keyboard', async () => {
    restoreMedia = mockMatchMedia(false);
    const user = userEvent.setup();
    render(<Harness />);
    screen.getByRole('button', { name: 'Next' }).focus();
    await user.keyboard('{Enter}');
    await user.keyboard(' ');
    expect(screen.getByTestId('t')).toHaveTextContent('2');
  });

  it('never autoplays under reduced motion: Play runs a batch of steps', async () => {
    restoreMedia = mockMatchMedia(true);
    raf = installRaf();
    const user = userEvent.setup();
    render(<Harness />);
    const run = await screen.findByRole('button', { name: 'Run 5 steps' });
    expect(screen.queryByRole('button', { name: 'Play' })).not.toBeInTheDocument();
    await user.click(run);
    expect(screen.getByTestId('t')).toHaveTextContent('5');
    expect(raf.pending()).toBe(0);
  });

  it('disables Play and Step when done, keeps Reset enabled', async () => {
    restoreMedia = mockMatchMedia(false);
    const user = userEvent.setup();
    let resets = 0;
    render(<Harness limit={1} onReset={() => (resets += 1)} />);
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByRole('button', { name: 'Play' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Reset' }));
    expect(resets).toBe(1);
  });

  it('releases the animation frame on unmount', async () => {
    restoreMedia = mockMatchMedia(false);
    raf = installRaf();
    const user = userEvent.setup();
    const { unmount } = render(<Harness />);
    await user.click(screen.getByRole('button', { name: 'Play' }));
    expect(raf.pending()).toBe(1);
    unmount();
    expect(raf.pending()).toBe(0);
  });
});
