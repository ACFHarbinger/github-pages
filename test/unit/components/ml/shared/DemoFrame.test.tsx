import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import DemoFrame from '@/src/frameworks/react/components/ml/shared/DemoFrame';

describe('DemoFrame', () => {
  it('renders heading, claim, stage, controls and summary in full mode', () => {
    render(
      <DemoFrame mode="full" title="Optimizer playground" claim="Momentum overshoots where Adam does not." controls={<button type="button">Play</button>} summary={<p>Step 3</p>}>
        <svg data-testid="stage" />
      </DemoFrame>,
    );
    const region = screen.getByRole('region', { name: 'Optimizer playground' });
    expect(region).toHaveAccessibleDescription('Momentum overshoots where Adam does not.');
    expect(screen.getByRole('heading', { level: 2, name: 'Optimizer playground' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Optimizer playground controls' })).toContainElement(screen.getByRole('button', { name: 'Play' }));
    expect(screen.getByTestId('stage')).toBeInTheDocument();
    expect(screen.getByText('Step 3')).toBeInTheDocument();
    expect(region).toHaveAttribute('data-mode', 'full');
  });

  it('uses an h3 in embed mode and honours headingLevel', () => {
    const { rerender } = render(
      <DemoFrame mode="embed" title="Bandits" claim="UCB explores less over time.">
        <div />
      </DemoFrame>,
    );
    expect(screen.getByRole('heading', { level: 3, name: 'Bandits' })).toBeInTheDocument();
    rerender(
      <DemoFrame mode="embed" title="Bandits" claim="UCB explores less over time." headingLevel={4}>
        <div />
      </DemoFrame>,
    );
    expect(screen.getByRole('heading', { level: 4 })).toBeInTheDocument();
  });

  it('puts announcements in a polite live region', () => {
    const { container, rerender } = render(
      <DemoFrame mode="embed" title="T" claim="C" announcement="">
        <div />
      </DemoFrame>,
    );
    const live = container.querySelector('[aria-live="polite"]');
    expect(live).toBeEmptyDOMElement();
    rerender(
      <DemoFrame mode="embed" title="T" claim="C" announcement="Paused at step 12">
        <div />
      </DemoFrame>,
    );
    expect(live).toHaveTextContent('Paused at step 12');
    expect(live).toHaveAttribute('aria-atomic', 'true');
  });

  it('calls onReset and shows errors and details', async () => {
    const onReset = vi.fn();
    render(
      <DemoFrame mode="full" title="T" claim="C" onReset={onReset} error="The model diverged. Lower the learning rate." details={<table aria-label="data" />}>
        <div />
      </DemoFrame>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Reset' }));
    expect(onReset).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('alert')).toHaveTextContent('diverged');
    expect(screen.getByText('Show the data as a table')).toBeInTheDocument();
  });

  it('omits Reset and the controls group when not provided', () => {
    render(
      <DemoFrame mode="embed" title="T" claim="C">
        <div />
      </DemoFrame>,
    );
    expect(screen.queryByRole('button', { name: 'Reset' })).toBeNull();
    expect(screen.queryByRole('group')).toBeNull();
  });
});
