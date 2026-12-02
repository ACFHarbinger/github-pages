import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import TokenizerPlayground, { initialTokenizerSettings } from '@/src/frameworks/react/components/ml/tokenizer-playground/TokenizerPlayground';
import { MAX_TEXT_CHARS, SAMPLE_TEXTS } from '@/src/simulations/ml/tokenizer-playground';
import { installRaf, mockMatchMedia, type RafControl } from '../helpers';

let restoreMedia: () => void = () => {};
let raf: RafControl | null = null;
afterEach(() => {
  restoreMedia();
  restoreMedia = () => {};
  raf?.restore();
  raf = null;
});

const live = (container: HTMLElement) => container.querySelector('[data-ml-live]') as HTMLElement;
const trained = () => screen.findByText(/merges learned/);

describe('TokenizerPlayground', () => {
  it('renders in embed mode, trains and shows character-level tokens first', async () => {
    restoreMedia = mockMatchMedia(false);
    render(<TokenizerPlayground mode="embed" preset="toy" />);
    expect(screen.getByRole('heading', { level: 3, name: 'Tokenizer playground' })).toBeInTheDocument();
    expect(screen.getByLabelText('Training text')).toHaveValue('toy');
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    await trained();
    // 16 words: low ×5 (4 symbols), lower ×2 (6), newest ×6 (7), widest ×3 (7) = 95 symbols incl. </w>.
    expect(screen.getByRole('list', { name: '95 tokens' })).toBeInTheDocument();
    expect(screen.getByText('BPE tokens (0 merges)')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Sennrich, Haddow and Birch/ })).toHaveAttribute('href', 'https://arxiv.org/abs/1508.07909');
  });

  it('applies merges one at a time from the keyboard and announces each', async () => {
    restoreMedia = mockMatchMedia(false);
    const user = userEvent.setup();
    const { container } = render(<TokenizerPlayground mode="embed" preset="toy" />);
    await trained();
    screen.getByRole('button', { name: 'Next merge' }).focus();
    await user.keyboard('{Enter}');
    // e+s merges once in each of the 9 newest/widest occurrences: 95 - 9 = 86.
    expect(live(container)).toHaveTextContent('Merge 1: e + s → es (seen 9 times). 86 tokens.');
    expect(screen.getByRole('list', { name: '86 tokens' })).toBeInTheDocument();
    await user.keyboard('{Enter}');
    expect(live(container)).toHaveTextContent('Merge 2: es + t → est');
  });

  it('shows the merge list and token ids in full mode', async () => {
    restoreMedia = mockMatchMedia(false);
    const user = userEvent.setup();
    render(<TokenizerPlayground mode="full" preset="toy" />);
    await trained();
    expect(screen.getByRole('textbox', { name: 'Text to train on and tokenize' })).toHaveValue(SAMPLE_TEXTS[1].text);
    await user.click(screen.getByRole('button', { name: 'Apply all' }));
    const list = screen.getByRole('list', { name: 'Learned merges, in order' });
    expect(list.querySelector('[aria-current="step"]')).not.toBeNull();
    expect(list.querySelector('li')).toHaveTextContent('1. e + s → es×9');
    // With every merge applied, "newest" is a single token.
    expect(screen.getAllByText('newest_').length).toBeGreaterThan(0);
  });

  it('shows an empty state when the text is cleared', async () => {
    restoreMedia = mockMatchMedia(false);
    const user = userEvent.setup();
    render(<TokenizerPlayground mode="full" preset="toy" />);
    await trained();
    await user.clear(screen.getByRole('textbox', { name: 'Text to train on and tokenize' }));
    expect(screen.getByText('Type or paste some text to train a tokenizer on.')).toBeInTheDocument();
    expect(screen.getByLabelText('Training text')).toHaveValue('custom');
    expect(screen.getByRole('button', { name: 'Next merge' })).toBeDisabled();
  });

  it('warns when the text is too long and trains on the first part', async () => {
    restoreMedia = mockMatchMedia(false);
    render(<TokenizerPlayground mode="full" params={{ text: 'ab '.repeat(MAX_TEXT_CHARS) }} />);
    expect(screen.getByRole('alert')).toHaveTextContent('longer than 6,000 characters');
    await trained();
  });

  it('never autoplays under reduced motion: Play applies a batch of merges', async () => {
    restoreMedia = mockMatchMedia(true);
    raf = installRaf();
    const user = userEvent.setup();
    render(<TokenizerPlayground mode="embed" />);
    await trained();
    await user.click(await screen.findByRole('button', { name: 'Run 10 steps' }));
    expect(screen.getByText('BPE tokens (10 merges)')).toBeInTheDocument();
    expect(raf.pending()).toBe(0);
  });

  it('cancels training on unmount without errors', async () => {
    restoreMedia = mockMatchMedia(false);
    const errors: unknown[] = [];
    const original = console.error;
    console.error = (...args: unknown[]) => errors.push(args);
    try {
      const { unmount } = render(<TokenizerPlayground mode="full" params={{ merges: '300' }} />);
      unmount();
      await new Promise((r) => setTimeout(r, 30));
    } finally {
      console.error = original;
    }
    expect(errors).toEqual([]);
  });

  it('resets to the starting text', async () => {
    restoreMedia = mockMatchMedia(false);
    const user = userEvent.setup();
    render(<TokenizerPlayground mode="full" />);
    await trained();
    await user.selectOptions(screen.getByLabelText('Training text'), 'toy');
    await user.click(screen.getByRole('button', { name: 'Reset' }));
    expect(screen.getByLabelText('Training text')).toHaveValue('alice');
    await waitFor(() => expect(screen.getByRole('link', { name: /Project Gutenberg eBook #11/ })).toBeInTheDocument());
  });
});

describe('initialTokenizerSettings', () => {
  it('reads preset and params defensively', () => {
    expect(initialTokenizerSettings('toy')).toMatchObject({ source: 'toy', merges: 10 });
    expect(initialTokenizerSettings(undefined, { text: ' hello hello ', merges: '5' })).toEqual({ source: 'custom', text: 'hello hello', merges: 5 });
    expect(initialTokenizerSettings('nope', { merges: '0' })).toMatchObject({ source: 'alice', merges: 60 });
  });
});
