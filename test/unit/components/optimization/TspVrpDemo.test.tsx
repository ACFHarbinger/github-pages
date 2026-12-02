import React from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import TspVrpDemo from '@/src/frameworks/react/components/optimization/routing/TspVrpDemo';
import { mockReducedMotion } from './orTestUtils';

beforeEach(() => mockReducedMotion(false));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const customerRows = () => within(screen.getByRole('table', { name: /Customers/ })).getAllByRole('row').length - 1;

describe('TspVrpDemo', () => {
  it('renders the TSP map, history chart, summary and customer table', () => {
    render(<TspVrpDemo mode="full" params={{ n: '10', seed: '5' }} />);
    expect(screen.getByRole('heading', { level: 2, name: 'TSP and VRP heuristics' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /Tour map/ })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /Length per step/ })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: /summary/ })).toHaveTextContent('Nearest neighbour');
    expect(customerRows()).toBe(10);
  });

  it('steps with the keyboard from construction to a finished 2-opt tour', () => {
    render(<TspVrpDemo mode="full" params={{ n: '10', seed: '5' }} />);
    const group = screen.getByRole('group', { name: 'Step through the heuristic' });
    expect(screen.getByRole('status')).toHaveTextContent('Start at the depot.');
    fireEvent.keyDown(group, { key: 'ArrowRight' });
    expect(screen.getByRole('status')).toHaveTextContent('Go to the nearest unvisited customer');
    fireEvent.keyDown(group, { key: 'End' });
    expect(screen.getByRole('status')).toHaveTextContent(/2-opt: .*2-optimal/);
  });

  it('adds a customer from the keyboard form and removes it again', async () => {
    render(<TspVrpDemo mode="full" params={{ n: '6', seed: '2' }} />);
    expect(customerRows()).toBe(6);
    await userEvent.click(screen.getByRole('button', { name: 'Add customer' }));
    expect(customerRows()).toBe(7);
    await userEvent.click(screen.getByRole('button', { name: 'Remove last' }));
    expect(customerRows()).toBe(6);
  });

  it('solves CVRP with per-vehicle loads within capacity', async () => {
    render(<TspVrpDemo mode="full" preset="cvrp" params={{ n: '14', seed: '3', capacity: '20' }} />);
    const group = screen.getByRole('group', { name: 'Step through the heuristic' });
    fireEvent.keyDown(group, { key: 'End' });
    const table = screen.getByRole('table', { name: 'Routes in this step' });
    const loads = within(table)
      .getAllByRole('row')
      .slice(1)
      .map((row) => Number(within(row).getAllByRole('cell')[1].textContent!.split('/')[0]));
    expect(loads.length).toBeGreaterThan(1);
    for (const load of loads) expect(load).toBeLessThanOrEqual(20);
    await userEvent.selectOptions(screen.getByLabelText('Construction'), 'sweep');
    expect(screen.getByRole('status')).toHaveTextContent('Sweep');
  });

  it('shows an error when a demand exceeds the capacity, or too few customers remain', async () => {
    render(<TspVrpDemo mode="full" preset="cvrp" params={{ n: '6', seed: '3' }} />);
    const cap = screen.getByLabelText('Capacity');
    await userEvent.clear(cap);
    await userEvent.type(cap, '1');
    expect(screen.getByRole('alert')).toHaveTextContent('more than the vehicle capacity 1');
    await userEvent.click(screen.getByRole('button', { name: 'Reset' }));
    expect(screen.queryByRole('alert')).toBeNull();
    for (let k = 0; k < 4; k += 1) await userEvent.click(screen.getByRole('button', { name: 'Remove last' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Add at least 3 customers.');
  });

  it('disables Play under reduced motion, hides the history chart in embeds and tears down timers', async () => {
    mockReducedMotion(true);
    const { unmount } = render(<TspVrpDemo mode="embed" params={{ seed: '8' }} />);
    expect(screen.getByRole('heading', { level: 3 })).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Play' })).toBeDisabled();
    expect(screen.queryByRole('img', { name: /Length per step/ })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByRole('status')).toHaveTextContent('Go to the nearest unvisited customer');
    unmount();
  });

  it('plays only after a click and clears its timer on unmount', () => {
    vi.useFakeTimers();
    const { unmount } = render(<TspVrpDemo mode="full" params={{ n: '6', seed: '2' }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Play' }));
    act(() => {
      vi.advanceTimersByTime(600);
    });
    expect(screen.getByRole('status')).toHaveTextContent('Go to the nearest unvisited customer');
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
