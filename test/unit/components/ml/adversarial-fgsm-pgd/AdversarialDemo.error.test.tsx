import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mockCanvasContext, stubResizeObserver } from '../helpers';

const failing = vi.hoisted(() => ({ fail: true }));

vi.mock('@/src/simulations/ml/adversarial-fgsm-pgd', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/src/simulations/ml/adversarial-fgsm-pgd')>();
  return {
    ...actual,
    runExperiment: (...args: Parameters<typeof actual.runExperiment>) => {
      if (failing.fail) throw new Error('simulated training failure');
      return actual.runExperiment(...args);
    },
  };
});

// Imported after the mock so the demo's fallback uses the failing function.
const { default: AdversarialDemo } = await import('@/src/frameworks/react/components/ml/adversarial-fgsm-pgd/AdversarialDemo');

let restoreResize: () => void;
let restoreCanvas: () => void;
beforeEach(() => {
  restoreResize = stubResizeObserver(360);
  restoreCanvas = mockCanvasContext(true).restore;
  failing.fail = true;
});
afterEach(() => {
  restoreCanvas();
  restoreResize();
});

describe('AdversarialDemo error state', () => {
  it('shows the training error in an alert and recovers with Reset', async () => {
    const user = userEvent.setup();
    render(<AdversarialDemo mode="embed" params={{ epochs: '10' }} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Training failed: simulated training failure');
    expect(screen.getByText('Training failed. Press Reset to try again.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Next example/ })).toBeDisabled();
    failing.fail = false;
    await user.click(screen.getByRole('button', { name: 'Reset' }));
    expect(await screen.findByText('Clean test accuracy', {}, { timeout: 8000 })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  }, 15000);
});
