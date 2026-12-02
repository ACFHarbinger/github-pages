import React from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import PolicyGradientDemo from '@/src/frameworks/react/components/ml/policy-gradient/PolicyGradientDemo';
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
const episode = () => screen.getByText('Episode', { selector: 'dt' }).nextSibling?.textContent ?? '';

describe('PolicyGradientDemo', () => {
  it('renders the empty state in embed mode', () => {
    setup();
    render(<PolicyGradientDemo mode="embed" />);
    expect(screen.getByRole('heading', { level: 3, name: /REINFORCE on the short corridor/ })).toBeInTheDocument();
    expect(screen.getByText('Press Step or Play to run the first episode.')).toBeInTheDocument();
    expect(screen.getByText(/best policy picks right with p ≈ 0\.586/)).toBeInTheDocument();
    expect(screen.queryByLabelText('Initial p(right)')).toBeNull();
    expect(episode()).toBe('0 / 1,000');
  });

  it('renders four charts and the sliders in full mode', () => {
    setup();
    render(<PolicyGradientDemo mode="full" />);
    expect(screen.getByRole('heading', { level: 2 })).toBeInTheDocument();
    expect(screen.getByLabelText('Initial p(right)')).toBeInTheDocument();
    expect(screen.getByLabelText('Step size αθ, with baseline')).toBeInTheDocument();
    expect(screen.getByText('Run at least two episodes to estimate a variance.')).toBeInTheDocument();
    expect(screen.getAllByText('Press Step or Play to run the first episode.')).toHaveLength(2);
  });

  it('runs one episode per keyboard step and announces it', async () => {
    setup();
    const user = userEvent.setup();
    const { container } = render(<PolicyGradientDemo mode="embed" />);
    screen.getByRole('button', { name: 'One episode' }).focus();
    await user.keyboard('{Enter}');
    expect(episode()).toBe('1 / 1,000');
    expect(live(container)).toMatch(/^Episode 1\. p\(right\)/);
  });

  it('trains in batches and finishes with one announcement', async () => {
    setup();
    const user = userEvent.setup();
    const { container } = render(<PolicyGradientDemo mode="full" />);
    const batch = screen.getByRole('button', { name: '+200 episodes' });
    for (let i = 0; i < 5; i += 1) await user.click(batch);
    expect(episode()).toBe('1,000 / 1,000');
    expect(batch).toBeDisabled();
    expect(live(container)).toMatch(/^Training finished after 1000 episodes/);
    expect(screen.queryByText('Press Step or Play to run the first episode.')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Reset' }));
    expect(episode()).toBe('0 / 1,000');
  });

  it('plays over frames and tears down on unmount', async () => {
    setup();
    raf = installRaf();
    const user = userEvent.setup();
    const { unmount } = render(<PolicyGradientDemo mode="embed" />);
    await user.click(screen.getByRole('button', { name: 'Play' }));
    raf.frames(4, 100);
    expect(Number(episode().split(' / ')[0])).toBeGreaterThan(0);
    unmount();
    expect(raf.pending()).toBe(0);
  });

  it('runs a batch of episodes instead of animating under reduced motion', async () => {
    setup(true);
    const user = userEvent.setup();
    render(<PolicyGradientDemo mode="embed" />);
    const group = screen.getByRole('group', { name: 'Playback' });
    expect(within(group).queryByRole('button', { name: 'Play' })).toBeNull();
    await user.click(within(group).getByRole('button', { name: 'Run 50 steps' }));
    expect(episode()).toBe('50 / 1,000');
  });

  it('clamps an out-of-range initial probability from params', () => {
    setup();
    render(<PolicyGradientDemo mode="full" params={{ p: '2' }} />);
    expect(screen.getByText('p(right), REINFORCE').nextSibling).toHaveTextContent('0.950');
  });
});
