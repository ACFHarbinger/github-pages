import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import SchedulingGanttDemo from '@/src/frameworks/react/components/optimization/scheduling/SchedulingGanttDemo';
import { mockReducedMotion } from './orTestUtils';

beforeEach(() => mockReducedMotion(false));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('SchedulingGanttDemo', () => {
  it('renders the SPT schedule with metrics, Gantt and tables', () => {
    render(<SchedulingGanttDemo mode="full" preset="six-jobs" />);
    expect(screen.getByRole('heading', { level: 2, name: 'Scheduling heuristics' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /Gantt chart/ })).toBeInTheDocument();
    const summary = screen.getByRole('region', { name: /summary/ });
    expect(summary).toHaveTextContent('J6 → J2 → J4 → J1 → J5 → J3');
    expect(summary).toHaveTextContent('Total completion ΣC56 ← target');
    expect(screen.getByRole('table', { name: /Same jobs under each/ })).toBeInTheDocument();
    expect(screen.getByRole('table', { name: /Schedule/ })).toBeInTheDocument();
  });

  it('switches to Johnson’s rule and shows the two-machine makespan', async () => {
    render(<SchedulingGanttDemo mode="full" preset="johnson-5" />);
    const summary = screen.getByRole('region', { name: /summary/ });
    expect(summary).toHaveTextContent('Two-machine flow shop');
    expect(summary).toHaveTextContent('J3 → J1 → J4 → J5 → J2');
    expect(summary).toHaveTextContent('Makespan Cmax24 ← target');
    await userEvent.selectOptions(screen.getByLabelText('Rule'), 'lpt');
    expect(screen.getByLabelText('Machines')).toBeInTheDocument();
    expect(summary).toHaveTextContent('Identical parallel machines');
  });

  it('steps through dispatched jobs with the keyboard', () => {
    render(<SchedulingGanttDemo mode="full" preset="six-jobs" />);
    const group = screen.getByRole('group', { name: 'Dispatch jobs one at a time' });
    fireEvent.keyDown(group, { key: 'Home' });
    expect(screen.getByRole('status')).toHaveTextContent('Job 1 of 6. J6: machine 1 0→1');
    fireEvent.keyDown(group, { key: 'ArrowRight' });
    expect(screen.getByRole('status')).toHaveTextContent('Job 2 of 6. J2: machine 1 1→3');
  });

  it('shows an error alert for an invalid job table and recovers on reset', async () => {
    render(<SchedulingGanttDemo mode="full" preset="six-jobs" />);
    await userEvent.clear(screen.getByLabelText('Processing time of J1'));
    expect(screen.getByRole('alert')).toHaveTextContent('J1: processing time must be between');
    expect(screen.queryByRole('img', { name: /Gantt/ })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Reset' }));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('handles removing every job', async () => {
    render(<SchedulingGanttDemo mode="full" preset="tight-due" />);
    for (const name of ['J1', 'J2', 'J3', 'J4', 'J5']) await userEvent.click(screen.getByRole('button', { name: `Remove ${name}` }));
    expect(screen.getByRole('alert')).toHaveTextContent('Add at least one job.');
  });

  it('disables Play under reduced motion and stays compact in embeds', async () => {
    mockReducedMotion(true);
    render(<SchedulingGanttDemo mode="embed" preset="random" params={{ seed: '9', rule: 'moore' }} />);
    expect(screen.getByRole('heading', { level: 3 })).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Play' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'First step' })).toBeNull();
    expect(screen.getByRole('region', { name: /summary/ })).toHaveTextContent('number of tardy jobs');
    await userEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByRole('status')).toHaveTextContent('Job 5 of 6');
  });
});
