import React from 'react';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import GnnMessagePassing, { MAX_LAYERS } from '@/src/frameworks/react/components/ml/gnn-message-passing/GnnMessagePassing';
import { installRaf, mockMatchMedia, stubResizeObserver } from '../helpers';

let restoreResize: () => void;
let restoreMedia: () => void;

beforeEach(() => {
  restoreResize = stubResizeObserver(360);
  restoreMedia = mockMatchMedia(false);
});

afterEach(() => {
  restoreMedia();
  restoreResize();
});

const live = () => document.querySelector('[data-ml-live]')?.textContent ?? '';

describe('GnnMessagePassing', () => {
  it('renders the karate club in full mode with the spread chart and layer slider', () => {
    render(<GnnMessagePassing mode="full" />);
    expect(screen.getByRole('heading', { level: 2, name: 'GNN message passing' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: /karate club \(34 members\), 34 nodes and 78 edges/ })).toBeInTheDocument();
    expect(document.querySelectorAll('[data-node]')).toHaveLength(34);
    expect(screen.getByRole('img', { name: /Feature spread by layer/ })).toBeInTheDocument();
    expect(screen.getByRole('slider', { name: 'Layer' })).toBeInTheDocument();
    expect(screen.getByText(/Layer 0: the initial random features/)).toBeInTheDocument();
  });

  it('renders compactly in embed mode with a preset graph', () => {
    render(<GnnMessagePassing mode="embed" preset="path" />);
    expect(screen.getByRole('heading', { level: 3, name: 'GNN message passing' })).toBeInTheDocument();
    expect(document.querySelectorAll('[data-node]')).toHaveLength(6);
    expect(screen.queryByRole('img', { name: /Feature spread by layer/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('slider', { name: 'Layer' })).not.toBeInTheDocument();
  });

  it('falls back to the karate club and GCN for unknown preset/params (invalid-input state)', () => {
    render(<GnnMessagePassing mode="embed" preset="nonsense" params={{ aggregation: 'median' }} />);
    expect(document.querySelectorAll('[data-node]')).toHaveLength(34);
    expect(screen.getByRole('radio', { name: 'GCN' })).toBeChecked();
  });

  it('selects nodes with the arrow keys and steps layers with the buttons', async () => {
    const user = userEvent.setup();
    render(<GnnMessagePassing mode="full" preset="star" />);
    const graph = screen.getByRole('group', { name: /Star/ });
    graph.focus();
    await user.keyboard('{ArrowRight}');
    expect(live()).toMatch(/^node 2 \(degree 1\)/);
    await user.keyboard('{End}');
    expect(live()).toMatch(/^node 8 \(degree 1\)/);
    await user.keyboard('{Home}');
    expect(live()).toMatch(/^node 1 \(degree 7\)/);

    await user.click(screen.getByRole('button', { name: 'Next layer' }));
    expect(screen.getByText('1 / 12')).toBeInTheDocument();
    expect(live()).toMatch(/^Layer 1 of 12/);
    expect(screen.getByText(/GCN: h = Σ/)).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'Mean' }));
    expect(screen.getByText(/^Mean\(/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByText('0 / 12')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Back' })).toBeDisabled();
  });

  it('plays with animation frames and stops at the last layer; empty-ish start state shows layer 0', () => {
    const raf = installRaf();
    render(<GnnMessagePassing mode="embed" preset="grid" />);
    expect(screen.getByText(`0 / ${MAX_LAYERS}`)).toBeInTheDocument();
    act(() => screen.getByRole('button', { name: 'Play' }).click());
    raf.frames(200, 100);
    expect(screen.getByText(`${MAX_LAYERS} / ${MAX_LAYERS}`)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next layer' })).toBeDisabled();
    raf.restore();
  });

  it('under reduced motion runs a batch of layers without autoplay or message animation', async () => {
    restoreMedia();
    restoreMedia = mockMatchMedia(true);
    const raf = installRaf();
    const user = userEvent.setup();
    const { unmount } = render(<GnnMessagePassing mode="full" preset="path" />);
    await user.click(await screen.findByRole('button', { name: 'Run 4 steps' }));
    expect(screen.getByText('4 / 12')).toBeInTheDocument();
    expect(raf.pending()).toBe(0);
    expect(document.querySelectorAll('[data-message]')).toHaveLength(0);
    unmount();
    expect(raf.pending()).toBe(0);
    raf.restore();
  });

  it('cleans up its animation loop on unmount while playing', () => {
    const raf = installRaf();
    const { unmount } = render(<GnnMessagePassing mode="embed" />);
    act(() => screen.getByRole('button', { name: 'Play' }).click());
    raf.frame(16);
    unmount();
    raf.frames(3);
    expect(raf.pending()).toBe(0);
    raf.restore();
  });
});
