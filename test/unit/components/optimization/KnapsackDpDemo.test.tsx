import React from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import KnapsackDpDemo from '@/src/frameworks/react/components/optimization/knapsack/KnapsackDpDemo';
import { mockReducedMotion } from './orTestUtils';

beforeEach(() => mockReducedMotion(false));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('KnapsackDpDemo', () => {
  it('renders heading, claim, chart, summary and the first DP cell', () => {
    render(<KnapsackDpDemo mode="full" preset="classic" />);
    expect(screen.getByRole('heading', { level: 2, name: /Knapsack/ })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /Value by method/ })).toBeInTheDocument();
    const summary = screen.getByRole('region', { name: /summary/ });
    expect(summary).toHaveTextContent('V[1][0]');
    expect(summary).toHaveTextContent('Greedy by ratio8');
    expect(screen.getByRole('table', { name: /DP table/ })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Cell V[1][0] = 0');
  });

  it('steps through cells with the keyboard and reaches the backtrack view at the end', async () => {
    render(<KnapsackDpDemo mode="full" preset="classic" />);
    const group = screen.getByRole('group', { name: 'Fill the DP table' });
    await userEvent.click(within(group).getByRole('button', { name: 'Next' }));
    expect(screen.getByRole('status')).toHaveTextContent('Cell V[1][1] = 1, take item A');
    fireEvent.keyDown(group, { key: 'End' });
    expect(screen.getByRole('status')).toHaveTextContent('Optimum 9 with items B, C');
    expect(screen.getByRole('region', { name: /summary/ })).toHaveTextContent('DP optimum9');
    fireEvent.keyDown(group, { key: 'Home' });
    expect(screen.getByRole('status')).toHaveTextContent('Cell V[1][0]');
  });

  it('shows an error alert and no table for an invalid item', async () => {
    render(<KnapsackDpDemo mode="full" preset="classic" />);
    const weight = screen.getByLabelText('Weight of item A');
    await userEvent.clear(weight);
    await userEvent.type(weight, '0');
    expect(screen.getByRole('alert')).toHaveTextContent('Item A: weight must be a whole number ≥ 1.');
    expect(screen.queryByRole('table', { name: /DP table/ })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Reset' }));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('handles an empty item list', async () => {
    render(<KnapsackDpDemo mode="full" preset="greedy-trap" />);
    for (const name of ['A', 'B', 'C']) await userEvent.click(screen.getByRole('button', { name: `Remove item ${name}` }));
    expect(screen.getByRole('region', { name: /summary/ })).toHaveTextContent('DP optimum0');
  });

  it('disables Play under reduced motion but still steps, and is compact in embeds', async () => {
    mockReducedMotion(true);
    render(<KnapsackDpDemo mode="embed" preset="random" params={{ seed: '4' }} />);
    expect(screen.getByRole('heading', { level: 3 })).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Play' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'First step' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByRole('status')).toHaveTextContent('Cell V[1][1]');
    expect(screen.getByText('Edit items').closest('details')).not.toHaveAttribute('open');
  });

  it('autoplays only after Play and stops on unmount', () => {
    vi.useFakeTimers();
    const { unmount } = render(<KnapsackDpDemo mode="full" preset="classic" />);
    fireEvent.click(screen.getByRole('button', { name: 'Play' }));
    act(() => {
      vi.advanceTimersByTime(800);
    });
    expect(screen.getByRole('status')).toHaveTextContent('Cell V[1][2]');
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
