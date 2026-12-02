import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import AttentionViewer from '@/src/frameworks/react/components/ml/attention-viewer/AttentionViewer';
import { installRaf, mockMatchMedia, stubResizeObserver } from '../helpers';

let restoreResize: () => void;

beforeEach(() => {
  restoreResize = stubResizeObserver(360);
});

afterEach(() => {
  restoreResize();
});

describe('AttentionViewer', () => {
  it('renders in full mode with heads, view toggle, value mixing and the illustrative label', () => {
    render(<AttentionViewer mode="full" />);
    expect(screen.getByRole('heading', { level: 2, name: 'Attention map viewer' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Attention map viewer' })).toHaveAccessibleDescription(/random, untrained/);
    expect(screen.getByRole('group', { name: /Attention weights, head 1/ })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /Weighted value vectors/ })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Head 2' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Scores' })).toBeInTheDocument();
    expect(screen.getByText(/Not a trained model/)).toBeInTheDocument();
  });

  it('renders compactly in embed mode: one head, no view toggle, no mixing panel', () => {
    render(<AttentionViewer mode="embed" />);
    expect(screen.getByRole('heading', { level: 3, name: 'Attention map viewer' })).toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: 'Head 2' })).not.toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: 'Scores' })).not.toBeInTheDocument();
    expect(screen.queryByRole('img', { name: /Weighted value vectors/ })).not.toBeInTheDocument();
    // Embed caps the sentence at 8 tokens.
    expect(screen.getByText('8 (capped)')).toBeInTheDocument();
  });

  it('moves the query with the arrow keys and announces it', async () => {
    const user = userEvent.setup();
    render(<AttentionViewer mode="full" params={{ text: 'a b c' }} />);
    const map = screen.getByRole('group', { name: /Attention weights/ });
    map.focus();
    await user.keyboard('{Enter}');
    await user.keyboard('{ArrowDown}');
    expect(screen.getByText('"b" (2)')).toBeInTheDocument();
    const live = document.querySelector('[data-ml-live]');
    expect(live?.textContent).toMatch(/Query "b" \(position 2\) attends most to/);
    await user.keyboard('{ArrowRight}');
    expect(screen.getByText(/Query "b" \(2\) to key "b" \(2\): weight/)).toBeInTheDocument();
  });

  it('the causal mask marks future cells as masked', async () => {
    const user = userEvent.setup();
    render(<AttentionViewer mode="full" params={{ text: 'a b c' }} />);
    await user.click(screen.getByRole('checkbox', { name: 'Causal mask' }));
    const map = screen.getByRole('group', { name: /Attention weights/ });
    map.focus();
    await user.keyboard('{Enter}{ArrowRight}');
    expect(screen.getByText(/Query "a" \(1\) to key "b" \(2\): masked/)).toBeInTheDocument();
  });

  it('shows an empty state when the sentence is cleared, and Reset restores it', async () => {
    const user = userEvent.setup();
    render(<AttentionViewer mode="embed" />);
    await user.clear(screen.getByRole('textbox', { name: 'Sentence' }));
    expect(screen.getByText('Type a sentence to see its attention map.')).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: /Attention weights/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Reset' }));
    expect(screen.getByRole('group', { name: /Attention weights/ })).toBeInTheDocument();
  });

  it('never animates under reduced motion and leaves no frames on unmount', () => {
    const restoreMedia = mockMatchMedia(true);
    const raf = installRaf();
    const { unmount } = render(<AttentionViewer mode="full" />);
    expect(raf.pending()).toBe(0);
    unmount();
    expect(raf.pending()).toBe(0);
    raf.restore();
    restoreMedia();
  });
});
