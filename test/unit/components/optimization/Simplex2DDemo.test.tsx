import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Simplex2DDemo from '@/src/frameworks/react/components/optimization/simplex/Simplex2DDemo';
import { mockReducedMotion } from './orTestUtils';

beforeEach(() => mockReducedMotion(false));

/** The playback step counter ("Step k of n"). */
const counter = () => within(screen.getByRole('group', { name: 'Step through the simplex pivots' }));
afterEach(() => vi.unstubAllGlobals());

describe('Simplex2DDemo', () => {
  it('renders the plot, summary, tableau with pivot highlights and a live region', () => {
    render(<Simplex2DDemo mode="full" preset="wyndor" />);
    expect(screen.getByRole('heading', { level: 2, name: 'Simplex method on 2D LPs' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /Feasible region/ })).toBeInTheDocument();
    const table = screen.getByRole('table', { name: /Tableau, phase 2/ });
    expect(within(table).getByText('(pivot)')).toBeInTheDocument();
    expect(within(table).getByText('(entering)')).toBeInTheDocument();
    expect(within(table).getByText('(leaving)')).toBeInTheDocument();
    expect(counter().getByText('Step 1 of 4')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Step 1 of 4');
    expect(screen.getByRole('status')).not.toHaveTextContent('Step 2');
  });

  it('steps forward and back with the arrow keys and reaches the Wyndor optimum (36)', () => {
    render(<Simplex2DDemo mode="full" preset="wyndor" />);
    const next = screen.getByRole('button', { name: 'Next' });
    fireEvent.keyDown(next, { key: 'End' });
    expect(counter().getByText('Step 4 of 4')).toBeInTheDocument();
    const summary = screen.getByRole('region', { name: /summary/ });
    expect(summary).toHaveTextContent('Optimal');
    expect(summary).toHaveTextContent('x1 = 2, x2 = 6');
    expect(summary).toHaveTextContent('36');
    expect(screen.getByRole('status')).toHaveTextContent('Optimal');
    fireEvent.keyDown(next, { key: 'ArrowLeft' });
    expect(counter().getByText('Step 3 of 4')).toBeInTheDocument();
  });

  it('shows phase 1 and reports an infeasible model', () => {
    render(<Simplex2DDemo mode="full" preset="infeasible" />);
    expect(screen.getByRole('table', { name: /phase 1/ })).toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole('button', { name: 'Next' }), { key: 'End' });
    expect(screen.getByRole('region', { name: /summary/ })).toHaveTextContent(/infeasible/i);
  });

  it('reports an unbounded model', () => {
    render(<Simplex2DDemo mode="full" preset="unbounded" />);
    fireEvent.keyDown(screen.getByRole('button', { name: 'Next' }), { key: 'End' });
    expect(screen.getByRole('region', { name: /summary/ })).toHaveTextContent(/unbounded/i);
  });

  it('shows an error for invalid or three-variable models and keeps the last valid picture', () => {
    render(<Simplex2DDemo mode="full" />);
    const box = screen.getByRole('textbox', { name: 'Model' });
    fireEvent.change(box, { target: { value: 'max x + y + z\ns.t. x + y + z <= 1' } });
    expect(screen.getByRole('alert')).toHaveTextContent(/last valid model/);
    expect(screen.getByText(/exactly 2 variables/)).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /Feasible region/ })).toBeInTheDocument();
  });

  it('switches pivot rules and rewinds', async () => {
    const user = userEvent.setup();
    render(<Simplex2DDemo mode="full" preset="canonical" />);
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(counter().getByText(/Step 2 of/)).toBeInTheDocument();
    await user.selectOptions(screen.getByRole('combobox', { name: 'Pivot rule' }), 'dantzig');
    expect(counter().getByText(/Step 1 of/)).toBeInTheDocument();
  });

  it('is compact in embeds: h3, editor and tableau behind disclosures', () => {
    render(<Simplex2DDemo mode="embed" />);
    expect(screen.getByRole('heading', { level: 3 })).toBeInTheDocument();
    expect(screen.getByText('Edit the model')).toBeInTheDocument();
    expect(screen.getByText('Show the tableau')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'First step' })).toBeNull();
  });

  it('disables autoplay under reduced motion but still steps', () => {
    mockReducedMotion(true);
    render(<Simplex2DDemo mode="full" preset="wyndor" />);
    expect(screen.getByRole('button', { name: 'Play' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(counter().getByText('Step 2 of 4')).toBeInTheDocument();
  });

  it('resets to the initial preset', async () => {
    const user = userEvent.setup();
    render(<Simplex2DDemo mode="full" preset="wyndor" />);
    await user.selectOptions(screen.getByRole('combobox', { name: 'Example' }), 'diet');
    await user.click(screen.getByRole('button', { name: 'Reset' }));
    expect(screen.getByRole('combobox', { name: 'Example' })).toHaveValue('wyndor');
  });
});
