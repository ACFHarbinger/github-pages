import React from 'react';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import GridworldDemo from '@/src/frameworks/react/components/ml/gridworld-rl/GridworldDemo';
import { installRaf, mockMatchMedia, stubResizeObserver, type RafControl } from '../helpers';

let restoreMedia: () => void = () => {};
let restoreResize: () => void = () => {};
let raf: RafControl | null = null;

afterEach(() => {
  restoreMedia();
  restoreResize();
  raf?.restore();
  raf = null;
});

function setup(reduced = false) {
  restoreMedia = mockMatchMedia(reduced);
  restoreResize = stubResizeObserver(360);
}

function liveText(container: HTMLElement): string {
  return container.querySelector('[data-ml-live]')?.textContent ?? '';
}

describe('GridworldDemo', () => {
  it('renders in embed mode with compact controls', () => {
    setup();
    const { container } = render(<GridworldDemo mode="embed" />);
    expect(screen.getByRole('heading', { level: 3, name: /Gridworld/ })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Value iteration' })).toBeChecked();
    expect(screen.getByRole('button', { name: 'One sweep' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Discount γ')).toBeNull();
    expect(container.querySelectorAll('[data-wall]')).toHaveLength(1);
    expect(container.querySelector('[data-mode="embed"]')).not.toBeNull();
  });

  it('renders in full mode with sliders, brush, chart and table', () => {
    setup();
    render(<GridworldDemo mode="full" preset="open" />);
    expect(screen.getByRole('heading', { level: 2, name: /Gridworld/ })).toBeInTheDocument();
    expect(screen.getByLabelText('Discount γ')).toBeInTheDocument();
    expect(screen.getByLabelText('Slip probability')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Wall' })).toBeChecked();
    expect(screen.getByText('Run a full sweep to see convergence.')).toBeInTheDocument();
    expect(screen.getByText('Show the values as a table')).toBeInTheDocument();
  });

  it('backs up one state per keyboard step and announces it', async () => {
    setup();
    const user = userEvent.setup();
    const { container } = render(<GridworldDemo mode="full" />);
    screen.getByRole('button', { name: 'Back up one state' }).focus();
    await user.keyboard('{Enter}');
    expect(liveText(container)).toMatch(/Backed up row 1, column 1/);
    expect(container.querySelector('[data-last-backup]')).not.toBeNull();
  });

  it('runs value iteration to convergence and shows greedy arrows', async () => {
    setup();
    const user = userEvent.setup();
    const { container } = render(<GridworldDemo mode="embed" />);
    const button = screen.getByRole('button', { name: 'One sweep' });
    for (let i = 0; i < 60 && !(button as HTMLButtonElement).disabled; i += 1) await user.click(button);
    expect(button).toBeDisabled();
    expect(screen.getByText('Converged')).toBeInTheDocument();
    expect(container.querySelectorAll('[data-arrow]').length).toBe(9);
    expect(liveText(container)).toMatch(/converged after \d+ sweeps/);
  });

  it('toggles a wall from the keyboard and resets values', async () => {
    setup();
    const user = userEvent.setup();
    const { container } = render(<GridworldDemo mode="embed" />);
    const grid = screen.getByRole('group', { name: /Gridworld, 3 by 4/ });
    act(() => grid.focus());
    await user.keyboard('{ArrowRight}{Enter}');
    expect(container.querySelectorAll('[data-wall]')).toHaveLength(2);
    expect(liveText(container)).toMatch(/row 1, column 1 set to wall/);
    await user.keyboard('{Enter}');
    expect(container.querySelectorAll('[data-wall]')).toHaveLength(1);
  });

  it('shows an error and disables playback when Q-learning has no start cell', async () => {
    setup();
    const user = userEvent.setup();
    render(<GridworldDemo mode="full" params={{ algo: 'q' }} />);
    expect(screen.getByRole('radio', { name: 'Q-learning' })).toBeChecked();
    await user.click(screen.getByRole('radio', { name: 'Empty' }));
    const grid = screen.getByRole('group', { name: /Gridworld, 3 by 4/ });
    act(() => grid.focus());
    // Start is at row 3, column 1: move there and paint it empty.
    await user.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}{Enter}');
    expect(screen.getByRole('alert')).toHaveTextContent(/needs a start cell/);
    expect(screen.getByRole('button', { name: 'One move' })).toBeDisabled();
  });

  it('moves the Q-learning agent and plays over animation frames', async () => {
    setup();
    raf = installRaf();
    const user = userEvent.setup();
    const { container } = render(<GridworldDemo mode="full" params={{ algo: 'q' }} />);
    expect(container.querySelector('[data-agent]')).not.toBeNull();
    await user.click(screen.getByRole('button', { name: '+1000 moves' }));
    expect(screen.getByText('Steps').nextSibling).toHaveTextContent('1,000');
    await user.click(screen.getByRole('button', { name: 'Play' }));
    raf.frames(6, 100);
    await user.click(screen.getByRole('button', { name: 'Pause' }));
    expect(Number((screen.getByText('Steps').nextSibling?.textContent ?? '0').replace(/,/g, ''))).toBeGreaterThan(1000);
  });

  it('runs a batch instead of animating under reduced motion', async () => {
    setup(true);
    const user = userEvent.setup();
    const { container } = render(<GridworldDemo mode="embed" />);
    const controls = screen.getByRole('group', { name: 'Playback' });
    expect(within(controls).queryByRole('button', { name: 'Play' })).toBeNull();
    await user.click(within(controls).getByRole('button', { name: /Run 5 steps/ }));
    expect(screen.getByText('Sweeps').nextSibling).toHaveTextContent('5');
    expect(liveText(container)).toMatch(/Sweep 5 done/);
  });

  it('falls back to the classic grid for an unknown preset and cleans up on unmount', () => {
    setup();
    raf = installRaf();
    const { unmount } = render(<GridworldDemo mode="embed" preset="nope" />);
    expect(screen.getByRole('group', { name: /Gridworld, 3 by 4/ })).toBeInTheDocument();
    unmount();
    expect(raf.pending()).toBe(0);
  });
});
