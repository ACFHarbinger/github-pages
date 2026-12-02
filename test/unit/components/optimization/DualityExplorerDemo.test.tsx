import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import DualityExplorerDemo from '@/src/frameworks/react/components/optimization/duality/DualityExplorerDemo';
import { mockReducedMotion } from './orTestUtils';

beforeEach(() => mockReducedMotion(false));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const summary = () => screen.getByRole('region', { name: /summary/ });

describe('DualityExplorerDemo, part (a): LP duality', () => {
  it('shows the primal and dual side by side with equal optima and complementary slackness', () => {
    render(<DualityExplorerDemo mode="full" />);
    expect(screen.getByRole('heading', { level: 2, name: 'Convexity and duality explorer' })).toBeInTheDocument();
    expect(summary()).toHaveTextContent('Primal');
    expect(summary()).toHaveTextContent('min 4y1 + 12y2 + 18y3');
    expect(summary()).toHaveTextContent(/Primal optimum p\*36/);
    expect(summary()).toHaveTextContent(/Dual optimum d\*36/);
    expect(summary()).toHaveTextContent('(0, 1.5, 1)');
    expect(screen.getByRole('table', { name: /constraints: slack × y = 0/ })).toHaveTextContent('✓ yes');
    expect(screen.getByRole('table', { name: /variables: x × dual slack/ })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /Primal feasible region/ })).toBeInTheDocument();
  });

  it('explains an unbounded primal (infeasible dual)', async () => {
    const user = userEvent.setup();
    render(<DualityExplorerDemo mode="full" />);
    await user.selectOptions(screen.getByRole('combobox', { name: 'Example' }), 'unbounded');
    expect(summary()).toHaveTextContent(/unbounded and the dual is infeasible/);
    expect(screen.queryByRole('table', { name: /slack × y/ })).toBeNull();
  });

  it('flags an invalid model', () => {
    render(<DualityExplorerDemo mode="full" />);
    fireEvent.change(screen.getByRole('textbox', { name: 'Model' }), { target: { value: 'max 3x +' } });
    expect(screen.getByRole('alert')).toHaveTextContent(/errors/);
  });

  it('is compact in embeds', () => {
    render(<DualityExplorerDemo mode="embed" />);
    expect(screen.getByRole('heading', { level: 3 })).toBeInTheDocument();
    expect(screen.getByText('Edit the primal')).toBeInTheDocument();
    expect(screen.getByText('Complementary slackness tables')).toBeInTheDocument();
  });
});

describe('DualityExplorerDemo, part (b): Lagrangian', () => {
  it('opens from a convex preset, moves λ, and satisfies KKT at λ*', async () => {
    const user = userEvent.setup();
    render(<DualityExplorerDemo mode="full" preset="active" />);
    const slider = screen.getByRole('slider', { name: /Multiplier λ/ });
    expect(summary()).toHaveTextContent('min (x − 3)²');
    expect(summary()).toHaveTextContent(/Not all hold/);
    // jsdom does not move native range inputs on arrow keys; the slider is a native <input type="range">, so a change event stands in.
    fireEvent.change(slider, { target: { value: '2' } });
    expect(summary()).toHaveTextContent('x = 2');
    await user.click(screen.getByRole('button', { name: 'Set λ = λ*' }));
    expect(summary()).toHaveTextContent(/All four hold/);
    expect(summary()).toHaveTextContent('x = 1');
  });

  it('announces after the slider settles (debounced live region)', () => {
    vi.useFakeTimers();
    render(<DualityExplorerDemo mode="full" preset="active" />);
    fireEvent.change(screen.getByRole('slider', { name: /Multiplier λ/ }), { target: { value: '4' } });
    expect(screen.getByRole('status')).not.toHaveTextContent('λ = 4');
    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(screen.getByRole('status')).toHaveTextContent('λ = 4: q(λ) = 4');
    expect(screen.getByRole('status')).toHaveTextContent('KKT satisfied');
  });

  it('without Slater there is no λ*, and q(0) = −∞', () => {
    render(<DualityExplorerDemo mode="full" preset="no-slater" />);
    expect(screen.queryByRole('button', { name: 'Set λ = λ*' })).toBeNull();
    expect(summary()).toHaveTextContent(/fails \(no x with g\(x\) < 0\)/);
    expect(summary()).toHaveTextContent('none (L unbounded below)');
    expect(summary()).toHaveTextContent('−∞');
  });

  it('switches parts and keeps focus on the switch; Reset restores the start', async () => {
    const user = userEvent.setup();
    render(<DualityExplorerDemo mode="full" />);
    const part = screen.getByRole('combobox', { name: 'Part' });
    await user.selectOptions(part, 'lagrangian');
    expect(screen.getByRole('slider', { name: /Multiplier/ })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Part' })).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Reset' }));
    expect(screen.getByRole('combobox', { name: 'Part' })).toHaveValue('lp');
  });

  it('works under reduced motion (no animation to disable, no autoplay)', () => {
    mockReducedMotion(true);
    render(<DualityExplorerDemo mode="full" params={{ view: 'lagrangian' }} />);
    expect(screen.queryByRole('button', { name: 'Play' })).toBeNull();
    expect(screen.getByRole('slider', { name: /Multiplier/ })).toBeInTheDocument();
  });
});
