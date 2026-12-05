import React from 'react';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import OptimizerPlayground, { initialSettings } from '@/src/frameworks/react/components/ml/optimizer-playground/OptimizerPlayground';
import { buildContours } from '@/src/frameworks/react/components/ml/optimizer-playground/contours';
import { TEST_FUNCTIONS } from '@/src/simulations/ml/optimizer-playground';
import { installRaf, mockMatchMedia, type RafControl } from '../helpers';

let restoreMedia: () => void = () => {};
let raf: RafControl | null = null;

afterEach(() => {
  restoreMedia();
  restoreMedia = () => {};
  raf?.restore();
  raf = null;
});

const live = (container: HTMLElement) => container.querySelector('[data-ml-live]') as HTMLElement;

describe('OptimizerPlayground', () => {
  it('renders compactly in embed mode', () => {
    restoreMedia = mockMatchMedia(false);
    const { container } = render(<OptimizerPlayground mode="embed" />);
    expect(screen.getByRole('heading', { level: 3, name: 'Optimizer playground' })).toBeInTheDocument();
    expect(screen.getByLabelText('Test function')).toHaveValue('rosenbrock');
    expect(screen.queryByLabelText('Edit hyperparameters of')).not.toBeInTheDocument();
    expect(screen.queryByRole('img', { name: /Loss per step/ })).not.toBeInTheDocument();
    // Five default optimizers drawn on the contour map.
    expect(container.querySelectorAll('[data-path]')).toHaveLength(5);
    expect(screen.getByText('0 / 300')).toBeInTheDocument();
  });

  it('renders the loss chart, optimizer toggles and hyperparameters in full mode', () => {
    restoreMedia = mockMatchMedia(false);
    render(<OptimizerPlayground mode="full" preset="himmelblau" />);
    expect(screen.getByRole('heading', { level: 2, name: 'Optimizer playground' })).toBeInTheDocument();
    expect(screen.getByLabelText('Test function')).toHaveValue('himmelblau');
    expect(screen.getByRole('checkbox', { name: 'AdaGrad' })).not.toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Adam' })).toBeChecked();
    expect(screen.getByRole('slider', { name: 'Adam learning rate' })).toBeInTheDocument();
    expect(screen.getByRole('slider', { name: 'β₂' })).toBeInTheDocument();
  });

  it('steps from the keyboard and announces once per step', async () => {
    restoreMedia = mockMatchMedia(false);
    const user = userEvent.setup();
    const { container } = render(<OptimizerPlayground mode="embed" />);
    screen.getByRole('button', { name: 'Step' }).focus();
    await user.keyboard('{Enter}');
    expect(screen.getByText('1 / 300')).toBeInTheDocument();
    expect(live(container)).toHaveTextContent(/^Step 1\. SGD f = /);
  });

  it('moves the start point with the arrow keys and restarts the runs', async () => {
    restoreMedia = mockMatchMedia(false);
    const user = userEvent.setup();
    const { container } = render(<OptimizerPlayground mode="full" preset="quadratic" />);
    await user.click(screen.getByRole('button', { name: 'Step' }));
    expect(screen.getByText('1 / 300')).toBeInTheDocument();
    const marker = screen.getByRole('button', { name: /Start point at x −4\.50, y 2\.20/ });
    act(() => marker.focus());
    await user.keyboard('{ArrowRight}');
    // 2% of the 10-wide x domain.
    expect(screen.getByRole('button', { name: /Start point at x −4\.30, y 2\.20/ })).toBeInTheDocument();
    expect(screen.getByText('0 / 300')).toBeInTheDocument();
    expect(live(container)).toHaveTextContent('Start moved to x −4.30, y 2.20. Runs restarted.');
    await user.keyboard('{Shift>}{ArrowDown}{/Shift}');
    expect(screen.getByRole('button', { name: /y 1\.60/ })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Step' }));
    act(() => screen.getByRole('button', { name: /Start point at/ }).focus());
    await user.keyboard('{Enter}');
    expect(screen.getByText('0 / 300')).toBeInTheDocument();
    expect(live(container)).toHaveTextContent('Runs restarted from the start point.');
  });

  it('shows an error state when no optimizer is selected', async () => {
    restoreMedia = mockMatchMedia(false);
    const user = userEvent.setup();
    render(<OptimizerPlayground mode="full" params={{ optimizers: 'adam' }} />);
    expect(screen.getByRole('checkbox', { name: 'SGD' })).not.toBeChecked();
    await user.click(screen.getByRole('checkbox', { name: 'Adam' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Select at least one optimizer to run.');
    expect(screen.getByRole('button', { name: 'Step' })).toBeDisabled();
    expect(screen.getByText('Select an optimizer to see its loss curve.')).toBeInTheDocument();
  });

  it('never autoplays under reduced motion: Play runs a batch of steps', async () => {
    restoreMedia = mockMatchMedia(true);
    raf = installRaf();
    const user = userEvent.setup();
    render(<OptimizerPlayground mode="embed" />);
    const run = await screen.findByRole('button', { name: 'Run 25 steps' });
    await user.click(run);
    expect(screen.getByText('25 / 300')).toBeInTheDocument();
    expect(raf.pending()).toBe(0);
  });

  it('plays over animation frames and releases the loop on unmount', async () => {
    restoreMedia = mockMatchMedia(false);
    raf = installRaf();
    const user = userEvent.setup();
    const { unmount } = render(<OptimizerPlayground mode="embed" preset="quadratic" />);
    await user.click(screen.getByRole('button', { name: 'Play' }));
    raf.frames(4, 100);
    const readout = screen.getByText(/\/ 300$/);
    expect(Number(readout.textContent?.split(' / ')[0])).toBeGreaterThan(0);
    unmount();
    expect(raf.pending()).toBe(0);
  });

  it('resets to the starting settings', async () => {
    restoreMedia = mockMatchMedia(false);
    const user = userEvent.setup();
    render(<OptimizerPlayground mode="full" />);
    await user.selectOptions(screen.getByLabelText('Test function'), 'saddle');
    expect(within(screen.getByRole('group', { name: 'Optimizer playground controls' })).getByText('f(x, y) = x² − y²')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Reset' }));
    expect(screen.getByLabelText('Test function')).toHaveValue('rosenbrock');
  });
});

describe('initialSettings and contours', () => {
  it('parses params defensively', () => {
    const s = initialSettings('beale', { start: '99, 1', optimizers: 'adam, bogus, SGD', steps: '50' });
    expect(s.fnId).toBe('beale');
    expect(s.start).toEqual([4.5, 1]);
    expect(s.enabled).toEqual(['adam', 'sgd']);
    expect(s.maxSteps).toBe(50);
    const d = initialSettings('nope', { start: 'x', steps: '-3' });
    expect(d.fnId).toBe('rosenbrock');
    expect(d.start).toEqual(TEST_FUNCTIONS.rosenbrock.defaultStart);
    expect(d.maxSteps).toBe(300);
  });

  it('builds non-empty contour bands for every function', () => {
    for (const fn of Object.values(TEST_FUNCTIONS)) {
      const bands = buildContours(fn, 24, 8);
      expect(bands).toHaveLength(8);
      expect(bands.some((b) => b.d.length > 0)).toBe(true);
    }
  });
});
