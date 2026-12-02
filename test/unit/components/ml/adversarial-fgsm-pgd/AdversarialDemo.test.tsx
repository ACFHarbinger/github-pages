import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import AdversarialDemo from '@/src/frameworks/react/components/ml/adversarial-fgsm-pgd/AdversarialDemo';
import { installRaf, mockCanvasContext, mockMatchMedia, stubResizeObserver } from '../helpers';

let restoreResize: () => void;
let restoreMedia: () => void;
let canvas: ReturnType<typeof mockCanvasContext>;

beforeEach(() => {
  restoreResize = stubResizeObserver(360);
  restoreMedia = mockMatchMedia(false);
  canvas = mockCanvasContext(true);
});

afterEach(() => {
  canvas.restore();
  restoreMedia();
  restoreResize();
});

// Short training keeps jsdom (which has no Worker, so the main-thread fallback runs) fast.
const FAST = { epochs: '25' };
const live = () => document.querySelector('[data-ml-live]')?.textContent ?? '';

describe('AdversarialDemo', () => {
  it('trains in full mode, then shows the attack, the eps-ball and the robustness curve', async () => {
    render(<AdversarialDemo mode="full" params={FAST} />);
    expect(screen.getByRole('heading', { level: 2, name: /FGSM and PGD/ })).toBeInTheDocument();
    expect(screen.getByText(/Training a small classifier/)).toBeInTheDocument();
    expect(await screen.findByText('Clean test accuracy', {}, { timeout: 5000 })).toBeInTheDocument();
    expect(document.querySelector('[data-eps-ball]')).not.toBeNull();
    expect(screen.getByRole('img', { name: 'Robust test accuracy versus epsilon' })).toBeInTheDocument();
    expect(screen.getAllByText('Standard, PGD-10').length).toBeGreaterThan(0);
    expect(live()).toMatch(/^Training finished\. Clean test accuracy/);
    expect(canvas.ctx.calls).toContain('fillRect');
    expect(screen.getByRole('radio', { name: 'PGD' })).toBeChecked();
  });

  it('is compact in embed mode: 2D data, FGSM only, no chart or playback', async () => {
    render(<AdversarialDemo mode="embed" params={FAST} preset="glyphs" />);
    expect(screen.getByRole('heading', { level: 3, name: /FGSM and PGD/ })).toBeInTheDocument();
    await screen.findByText('Clean test accuracy', {}, { timeout: 5000 });
    expect(screen.queryByRole('radio', { name: '8×8 glyphs' })).not.toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Two moons' })).toBeChecked();
    expect(screen.queryByRole('radio', { name: 'PGD' })).not.toBeInTheDocument();
    expect(screen.queryByRole('img', { name: /Robust test accuracy/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Play' })).not.toBeInTheDocument();
    expect(screen.getByText('After FGSM')).toBeInTheDocument();
  });

  it('is keyboard operable: epsilon slider, example buttons and attack steps', async () => {
    const user = userEvent.setup();
    render(<AdversarialDemo mode="full" params={FAST} />);
    await screen.findByText('Clean test accuracy', {}, { timeout: 5000 });
    // jsdom does not implement range keyboard stepping; the native control provides it in browsers.
    const slider = screen.getByRole('slider', { name: 'Epsilon (L∞ radius)' });
    fireEvent.change(slider, { target: { value: '0' } });
    expect(screen.getByText(/survived this attack|already misclassified/)).toBeInTheDocument();
    expect(screen.getByText('‖δ‖∞').nextSibling).toHaveTextContent('0.000');
    fireEvent.change(slider, { target: { value: '0.5' } });
    expect(screen.getByText('‖δ‖∞').nextSibling).toHaveTextContent('0.500');

    screen.getByRole('button', { name: /Next example/ }).focus();
    await user.keyboard('{Enter}');
    expect(live()).toMatch(/^Example 2 of \d+, true class/);
    await user.keyboard(' ');
    expect(live()).toMatch(/^Example 3 of \d+, true class/);

    await user.click(screen.getByRole('button', { name: 'Replay' }));
    await user.click(screen.getByRole('button', { name: 'Pause' }));
    expect(screen.getByText('Step 0 of 11')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Attack step' }));
    expect(screen.getByText('Step 1 of 11')).toBeInTheDocument();
  });

  it('shows glyph images: original, perturbation and perturbed', async () => {
    render(<AdversarialDemo mode="full" params={{ epochs: '4' }} preset="glyphs" />);
    await screen.findByText('Clean test accuracy', {}, { timeout: 15000 });
    expect(screen.getByRole('img', { name: /^Original:/ })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /^Perturbation/ })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /^Perturbed:/ })).toBeInTheDocument();
  }, 20000);

  it('compares an adversarially trained model when the toggle is on', async () => {
    const user = userEvent.setup();
    render(<AdversarialDemo mode="full" params={{ epochs: '10' }} />);
    await screen.findByText('Clean test accuracy', {}, { timeout: 10000 });
    await user.click(screen.getByRole('checkbox', { name: 'Adversarial training' }));
    expect((await screen.findAllByText('Adv. trained, PGD-10', {}, { timeout: 15000 })).length).toBeGreaterThan(0);
    expect(screen.getByText('adversarially trained')).toBeInTheDocument();
  }, 20000);

  it('falls back to points only when Canvas 2D is unavailable', async () => {
    canvas.restore();
    canvas = mockCanvasContext(false);
    render(<AdversarialDemo mode="embed" params={FAST} />);
    await screen.findByText('Clean test accuracy', {}, { timeout: 5000 });
    expect(screen.getByText(/Decision regions need Canvas 2D/)).toBeInTheDocument();
    expect(document.querySelectorAll('[data-point]').length).toBeGreaterThan(10);
  });

  it('under reduced motion Play runs the whole attack at once and leaves no frames after unmount', async () => {
    restoreMedia();
    restoreMedia = mockMatchMedia(true);
    const raf = installRaf();
    const user = userEvent.setup();
    const { unmount } = render(<AdversarialDemo mode="full" params={FAST} />);
    await screen.findByText('Clean test accuracy', {}, { timeout: 5000 });
    await user.click(screen.getByRole('button', { name: 'Replay' }));
    expect(screen.getByText('After PGD')).toBeInTheDocument();
    expect(raf.pending()).toBe(0);
    unmount();
    expect(raf.pending()).toBe(0);
    raf.restore();
  });
});
