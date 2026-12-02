import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mockReducedMotion } from './orTestUtils';

const loadHighs = vi.fn();
vi.mock('@/src/frameworks/react/components/optimization/shared/loadHighs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/src/frameworks/react/components/optimization/shared/loadHighs')>();
  return { ...actual, loadHighs: (...args: unknown[]) => loadHighs(...args) };
});

// Import after the mock is registered.
const { default: LpSolverWasmDemo } = await import('@/src/frameworks/react/components/optimization/wasm/LpSolverWasmDemo');

/** Canned HiGHS answer for the Wyndor preset (v1 = x1, v2 = x2). */
const WYNDOR = {
  Status: 'Optimal',
  ObjectiveValue: 36,
  Columns: { v1: { Primal: 2, Dual: 0, Type: 'Continuous' }, v2: { Primal: 6, Dual: 0, Type: 'Continuous' } },
  Rows: [
    { Primal: 2, Dual: 0 },
    { Primal: 12, Dual: 1.5 },
    { Primal: 18, Dual: 1 },
  ],
};

beforeEach(() => {
  mockReducedMotion(false);
  loadHighs.mockReset();
});
afterEach(() => vi.unstubAllGlobals());

describe('LpSolverWasmDemo', () => {
  it('downloads nothing until the visitor asks, then shows the solution tables', async () => {
    const user = userEvent.setup();
    const solve = vi.fn().mockReturnValue(WYNDOR);
    loadHighs.mockResolvedValue({ solve });
    render(<LpSolverWasmDemo mode="full" />);
    expect(screen.getByRole('heading', { level: 2, name: 'LP/MIP solver in the browser' })).toBeInTheDocument();
    expect(loadHighs).not.toHaveBeenCalled();
    expect(screen.getByRole('link', { name: 'licence text' })).toHaveAttribute('href', expect.stringContaining('/wasm/highs/LICENSE'));
    await user.click(screen.getByRole('button', { name: 'Load solver and solve' }));
    await waitFor(() => expect(screen.getByRole('table', { name: 'Variables' })).toBeInTheDocument());
    expect(loadHighs).toHaveBeenCalledTimes(1);
    expect(solve.mock.calls[0][0]).toContain('Maximize');
    const summary = screen.getByRole('region', { name: /summary/ });
    expect(summary).toHaveTextContent('Optimal');
    expect(summary).toHaveTextContent('36');
    expect(summary).toHaveTextContent('(agrees)');
    expect(screen.getByRole('table', { name: 'Variables' })).toHaveTextContent('x1');
    expect(screen.getByRole('table', { name: 'Constraints' })).toHaveTextContent('plant2');
    expect(screen.getByRole('status')).toHaveTextContent('Optimal. Objective 36.');
    // Second solve reuses the loaded instance.
    await user.click(screen.getByRole('button', { name: 'Solve' }));
    expect(loadHighs).toHaveBeenCalledTimes(1);
    expect(solve).toHaveBeenCalledTimes(2);
  });

  it('shows a loading state, then an error with a retry that works', async () => {
    const user = userEvent.setup();
    let reject: (e: Error) => void = () => {};
    loadHighs.mockImplementationOnce(() => new Promise((_, r) => (reject = r)));
    render(<LpSolverWasmDemo mode="full" />);
    await user.click(screen.getByRole('button', { name: 'Load solver and solve' }));
    expect(screen.getByRole('button', { name: 'Loading solver…' })).toBeDisabled();
    reject(new Error('Could not download the solver script.'));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Could not download the solver script.'));
    loadHighs.mockResolvedValueOnce({ solve: vi.fn().mockReturnValue(WYNDOR) });
    await user.click(screen.getByRole('button', { name: 'Retry loading the solver' }));
    await waitFor(() => expect(screen.getByRole('table', { name: 'Variables' })).toBeInTheDocument());
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('reports solver read errors for raw CPLEX input', async () => {
    const user = userEvent.setup();
    loadHighs.mockResolvedValue({
      solve: vi.fn(() => {
        throw new Error('Unable to read LP model (see http://example.invalid). HiGHS error');
      }),
    });
    render(<LpSolverWasmDemo mode="full" />);
    await user.selectOptions(screen.getByRole('combobox', { name: 'Input format' }), 'cplex');
    fireEvent.change(screen.getByRole('textbox', { name: 'Model (CPLEX LP format)' }), { target: { value: 'Maximize\n obj: 3 x +\nEnd' } });
    await user.click(screen.getByRole('button', { name: 'Load solver and solve' }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('HiGHS could not read or solve the model: Unable to read LP model'));
  });

  it('marks results stale after an edit and flags invalid simple-format text', async () => {
    const user = userEvent.setup();
    loadHighs.mockResolvedValue({ solve: vi.fn().mockReturnValue(WYNDOR) });
    render(<LpSolverWasmDemo mode="full" />);
    await user.click(screen.getByRole('button', { name: 'Load solver and solve' }));
    await waitFor(() => expect(screen.getByRole('table', { name: 'Variables' })).toBeInTheDocument());
    fireEvent.change(screen.getByRole('textbox', { name: 'Model' }), { target: { value: 'max x1 + x2\ns.t. x1 <= 3\nx2 <= 2' } });
    expect(screen.getByRole('region', { name: /summary/ })).toHaveTextContent(/model changed/);
    fireEvent.change(screen.getByRole('textbox', { name: 'Model' }), { target: { value: 'max x +' } });
    expect(screen.getByRole('alert')).toHaveTextContent(/errors/);
  });

  it('does not update state after unmount while loading', async () => {
    let resolve: (v: unknown) => void = () => {};
    loadHighs.mockImplementationOnce(() => new Promise((r) => (resolve = r)));
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { unmount } = render(<LpSolverWasmDemo mode="embed" />);
    fireEvent.click(screen.getByRole('button', { name: 'Load solver and solve' }));
    unmount();
    resolve({ solve: vi.fn().mockReturnValue(WYNDOR) });
    await Promise.resolve();
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
  });

  it('renders compactly in embeds and under reduced motion (nothing animates)', () => {
    mockReducedMotion(true);
    render(<LpSolverWasmDemo mode="embed" />);
    expect(screen.getByRole('heading', { level: 3 })).toBeInTheDocument();
    expect(screen.getByText('Edit the model')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Play' })).toBeNull();
  });
});
