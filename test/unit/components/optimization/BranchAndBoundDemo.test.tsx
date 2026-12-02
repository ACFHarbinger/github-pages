import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import BranchAndBoundDemo from '@/src/frameworks/react/components/optimization/bnb/BranchAndBoundDemo';
import { mockReducedMotion } from './orTestUtils';

beforeEach(() => mockReducedMotion(false));
afterEach(() => vi.unstubAllGlobals());

const controls = () => within(screen.getByRole('group', { name: 'Step through the branch-and-bound nodes' }));
const summary = () => screen.getByRole('region', { name: /summary/ });

describe('BranchAndBoundDemo', () => {
  it('renders the lattice plot, the tree, the node table and the start state', () => {
    render(<BranchAndBoundDemo mode="full" />);
    expect(screen.getByRole('heading', { level: 2, name: 'Branch and bound' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /Integer lattice/ })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /Branch-and-bound tree/ })).toBeInTheDocument();
    expect(screen.getByRole('table', { name: /Nodes created so far/ })).toHaveTextContent('root');
    expect(summary()).toHaveTextContent('none yet');
    expect(controls().getByText(/Step 1 of \d+/)).toBeInTheDocument();
  });

  it('steps with the keyboard: the root branches, and the end reaches the optimum 20', () => {
    render(<BranchAndBoundDemo mode="full" preset="ip-basic" />);
    const next = screen.getByRole('button', { name: 'Next' });
    fireEvent.keyDown(next, { key: 'ArrowRight' });
    expect(summary()).toHaveTextContent(/branch on y ≤ 1 and y ≥ 2/);
    expect(screen.getByRole('status')).toHaveTextContent('Step 2');
    expect(screen.getByRole('table', { name: /Nodes created so far/ })).toHaveTextContent('y ≥ 2');
    fireEvent.keyDown(next, { key: 'End' });
    expect(summary()).toHaveTextContent('(4, 0), objective 20');
    expect(summary()).toHaveTextContent(/optimal after 5 nodes/);
    expect(screen.getByRole('table', { name: /Nodes created so far/ })).toHaveTextContent('pruned: bound');
  });

  it('changes the node-selection strategy and rewinds the trace', async () => {
    const user = userEvent.setup();
    render(<BranchAndBoundDemo mode="full" preset="ip-gap" />);
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(controls().getByText(/Step 2 of/)).toBeInTheDocument();
    await user.selectOptions(screen.getByRole('combobox', { name: 'Node selection' }), 'best-bound');
    expect(controls().getByText(/Step 1 of/)).toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole('button', { name: 'Next' }), { key: 'End' });
    expect(summary()).toHaveTextContent('objective 3');
  });

  it('rejects a model without integer variables', () => {
    render(<BranchAndBoundDemo mode="full" />);
    fireEvent.change(screen.getByRole('textbox', { name: 'Model' }), { target: { value: 'max x + y\ns.t. x + y <= 3' } });
    expect(screen.getByRole('alert')).toHaveTextContent(/last valid model/);
    expect(screen.getByText(/Mark at least one variable as integer/)).toBeInTheDocument();
  });

  it('reports an infeasible integer program', () => {
    render(<BranchAndBoundDemo mode="full" />);
    fireEvent.change(screen.getByRole('textbox', { name: 'Model' }), { target: { value: 'max x + y\ns.t. x >= 0.2\n x <= 0.8\n y <= 2\nint x' } });
    fireEvent.keyDown(screen.getByRole('button', { name: 'Next' }), { key: 'End' });
    expect(summary()).toHaveTextContent(/infeasible/);
  });

  it('embed mode shows the tree first and hides the lattice and table', () => {
    render(<BranchAndBoundDemo mode="embed" />);
    expect(screen.getByRole('heading', { level: 3 })).toBeInTheDocument();
    expect(screen.getByText('Show the lattice picture and node table')).toBeInTheDocument();
    expect(screen.getAllByRole('img', { name: /Branch-and-bound tree/ })).toHaveLength(1);
  });

  it('disables autoplay under reduced motion but keeps stepping', () => {
    mockReducedMotion(true);
    render(<BranchAndBoundDemo mode="full" />);
    expect(screen.getByRole('button', { name: 'Play' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(controls().getByText(/Step 2 of/)).toBeInTheDocument();
  });

  it('plays on a timer and clears it on unmount', () => {
    vi.useFakeTimers();
    try {
      const clear = vi.spyOn(window, 'clearInterval');
      const { unmount } = render(<BranchAndBoundDemo mode="full" />);
      fireEvent.click(screen.getByRole('button', { name: 'Play' }));
      React.act(() => {
        vi.advanceTimersByTime(1200);
      });
      expect(controls().getByText(/Step 2 of/)).toBeInTheDocument();
      unmount();
      expect(clear).toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });
});
