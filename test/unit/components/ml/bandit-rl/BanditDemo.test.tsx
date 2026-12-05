import React from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import BanditDemo from '@/src/frameworks/react/components/ml/bandit-rl/BanditDemo';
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

const live = (c: HTMLElement) => c.querySelector('[data-ml-live]')?.textContent ?? '';
const pulls = () => screen.getByText('Pulls per run').nextSibling?.textContent ?? '';

describe('BanditDemo', () => {
  it('renders compactly in embed mode', () => {
    setup();
    render(<BanditDemo mode="embed" />);
    expect(screen.getByRole('heading', { level: 3, name: /Multi-armed bandits/ })).toBeInTheDocument();
    expect(screen.getByText('Press Play or Step to start pulling arms.')).toBeInTheDocument();
    expect(screen.queryByLabelText('Arms k')).toBeNull();
    expect(screen.queryByText(/Thompson posteriors/)).toBeNull();
    expect(pulls()).toBe('0 / 1,000');
  });

  it('renders all panels in full mode', async () => {
    setup();
    const user = userEvent.setup();
    render(<BanditDemo mode="full" preset="gaussian" />);
    expect(screen.getByRole('heading', { level: 2 })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Gaussian' })).toBeChecked();
    expect(screen.getByLabelText('Arms k')).toBeInTheDocument();
    expect(screen.getByText('Thompson posteriors (run 1)')).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Share of pulls per arm for each algorithm' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Run to end' }));
    expect(pulls()).toBe('1,000 / 1,000');
    expect(screen.getByRole('button', { name: 'Run to end' })).toBeDisabled();
  });

  it('steps from the keyboard and announces the result', async () => {
    setup();
    const user = userEvent.setup();
    const { container } = render(<BanditDemo mode="embed" />);
    screen.getByRole('button', { name: '10 pulls' }).focus();
    await user.keyboard('{Enter}');
    expect(pulls()).toBe('10 / 1,000');
    expect(live(container)).toMatch(/^10 pulls\. Average regret: ε-greedy/);
    await user.keyboard(' ');
    expect(pulls()).toBe('20 / 1,000');
  });

  it('announces once when a run finishes', async () => {
    setup();
    const user = userEvent.setup();
    const { container } = render(<BanditDemo mode="embed" params={{ horizon: '100' }} />);
    await user.click(screen.getByRole('button', { name: 'Run to end' }));
    expect(live(container)).toMatch(/^Finished 100 pulls over 10 runs/);
  });

  it('shows an error for invalid custom arms and disables playback', () => {
    setup();
    render(<BanditDemo mode="embed" params={{ means: '0.5, 1.7' }} />);
    expect(screen.getByRole('alert')).toHaveTextContent(/between 0 and 1/);
    expect(screen.getByText('Fix the arm settings to run the bandits.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '10 pulls' })).toBeDisabled();
  });

  it('accepts valid custom arms', async () => {
    setup();
    const user = userEvent.setup();
    render(<BanditDemo mode="full" params={{ means: '0.9,0.1', horizon: '200' }} />);
    await user.click(screen.getByRole('button', { name: 'Run to end' }));
    expect(screen.getByText(/2 bernoulli arms, best is arm 1/)).toBeInTheDocument();
  });

  it('plays over frames and stops on unmount', async () => {
    setup();
    raf = installRaf();
    const user = userEvent.setup();
    const { unmount } = render(<BanditDemo mode="embed" />);
    await user.click(screen.getByRole('button', { name: 'Play' }));
    raf.frames(5, 100);
    expect(Number(pulls().split(' / ')[0].replace(/,/g, ''))).toBeGreaterThan(0);
    unmount();
    expect(raf.pending()).toBe(0);
  });

  it('runs a batch instead of autoplaying under reduced motion', async () => {
    setup(true);
    const user = userEvent.setup();
    render(<BanditDemo mode="embed" />);
    const group = screen.getByRole('group', { name: 'Playback' });
    expect(within(group).queryByRole('button', { name: 'Play' })).toBeNull();
    await user.click(within(group).getByRole('button', { name: 'Run 10 steps' }));
    expect(pulls()).toBe('100 / 1,000');
  });
});
