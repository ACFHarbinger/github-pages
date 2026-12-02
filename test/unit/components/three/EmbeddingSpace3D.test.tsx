import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import EmbeddingSpace3D from '../../../../src/frameworks/react/components/three/embeddingSpace/EmbeddingSpace3D';
import { buildEmbeddingSpace, defaultEmbeddingSpace } from '../../../../src/simulations/three/embeddings';
import { setupThreeEnvironment } from './helpers/environment';
import { resetFiberState } from './helpers/fiberMock';

vi.mock('@react-three/fiber', async () => (await import('./helpers/fiberMock')).fiberModule);
vi.mock('@react-three/drei', async () => (await import('./helpers/fiberMock')).dreiModule);

let restore: (() => void) | undefined;
beforeEach(() => resetFiberState());
afterEach(() => {
  restore?.();
  restore = undefined;
});

const space = defaultEmbeddingSpace();
const alphabetical = space.words.map((w) => w.word).sort();

describe('EmbeddingSpace3D', () => {
  it('shows the scatter plot and neighbour table without WebGL 2, and labels the data as illustrative', async () => {
    restore = setupThreeEnvironment({ webgl2: false });
    render(<EmbeddingSpace3D mode="full" />);
    expect(screen.getByRole('heading', { level: 2, name: 'Embedding space flythrough' })).toBeInTheDocument();
    expect(screen.getByText(/Illustrative only/)).toHaveTextContent(/not the embeddings of any trained language model/);
    const fallback = await screen.findByTestId('embedding-fallback');
    expect(within(fallback).getByRole('img', { name: new RegExp(`Scatter plot of ${space.words.length} words`) })).toBeInTheDocument();
    expect(within(fallback).getAllByRole('row')).toHaveLength(space.words.length + 1);
    expect(screen.queryByTestId('r3f-canvas')).toBeNull();
    await userEvent.setup().click(within(fallback).getByRole('button', { name: 'anchor' }));
    expect(screen.getByText(/^Selected “anchor” \(sea theme/)).toBeInTheDocument();
  });

  it('searches for a word and lists its cosine nearest neighbours', async () => {
    restore = setupThreeEnvironment({ webgl2: false });
    const user = userEvent.setup();
    render(<EmbeddingSpace3D mode="embed" />);
    const settings = screen.getByRole('button', { name: 'Search and clusters' });
    expect(settings).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('searchbox', { name: 'Find a word' })).toBeNull();
    await user.click(settings);
    await user.type(screen.getByRole('searchbox', { name: 'Find a word' }), 'capt{Enter}');
    expect(screen.getByTestId('embedding-neighbors-disclosure')).toContainElement(screen.getByTestId('embedding-neighbors'));
    const panel = screen.getByTestId('embedding-neighbors');
    expect(within(panel).getByText('captain')).toBeInTheDocument();
    const list = within(panel).getByRole('list', { name: 'Nearest neighbours of captain' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(6);
    expect(within(list).getByRole('button', { name: 'ship' })).toBeInTheDocument();
    await user.click(within(list).getByRole('button', { name: 'ship' }));
    expect(screen.getByText(/^Selected “ship”/)).toBeInTheDocument();
    await user.click(within(screen.getByTestId('embedding-neighbors')).getByRole('button', { name: /Clear/ }));
    expect(screen.getByText(/For \d+% of the words, the nearest neighbour has the same hand-assigned theme/)).toBeInTheDocument();
  });

  it('says when nothing matches the search', async () => {
    restore = setupThreeEnvironment({ webgl2: false });
    const user = userEvent.setup();
    render(<EmbeddingSpace3D mode="full" />);
    expect(screen.queryByRole('button', { name: 'Search and clusters' })).toBeNull();
    await user.type(screen.getByRole('searchbox', { name: 'Find a word' }), 'zzz{Enter}');
    expect(screen.getByText('No word matches.')).toBeInTheDocument();
    expect(screen.getByText(/Select a word/)).toBeInTheDocument();
  });

  it('steps through words with N / P, flies to clusters with C and returns with Escape', async () => {
    restore = setupThreeEnvironment({ webgl2: true });
    render(<EmbeddingSpace3D mode="full" />);
    await screen.findByTestId('r3f-canvas');
    const viewport = screen.getByRole('application', { name: /Embedding space, 3D view/ });
    fireEvent.keyDown(viewport, { key: 'n' });
    expect(screen.getByText(new RegExp(`^Selected “${alphabetical[0]}”`))).toBeInTheDocument();
    fireEvent.keyDown(viewport, { key: 'n' });
    expect(screen.getByText(new RegExp(`^Selected “${alphabetical[1]}”`))).toBeInTheDocument();
    fireEvent.keyDown(viewport, { key: 'c' });
    expect(screen.getByText(/^Showing the kitchen cluster/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Kitchen/ })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.keyDown(viewport, { key: 'c' });
    expect(screen.getByText(/^Showing the weather cluster/)).toBeInTheDocument();
    fireEvent.keyDown(viewport, { key: 'Escape' });
    expect(screen.getByRole('button', { name: 'Overview' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('offers the cluster tour paused by default, and no tour under reduced motion', async () => {
    restore = setupThreeEnvironment({ webgl2: true });
    const user = userEvent.setup();
    const { unmount } = render(<EmbeddingSpace3D mode="full" />);
    await screen.findByTestId('r3f-canvas');
    await user.click(screen.getByRole('button', { name: 'Play motion' }));
    expect(screen.getByRole('button', { name: 'Pause motion' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Sea/ }));
    expect(screen.getByRole('button', { name: 'Play motion' })).toBeInTheDocument();
    unmount();
    restore();

    restore = setupThreeEnvironment({ webgl2: true, reducedMotion: true });
    render(<EmbeddingSpace3D mode="full" />);
    await screen.findByTestId('r3f-canvas');
    expect(screen.queryByRole('button', { name: /Play motion|Pause motion/ })).toBeNull();
    await user.click(screen.getByRole('button', { name: /Weather/ }));
    expect(screen.getByText(/^Showing the weather cluster/)).toBeInTheDocument();
  });

  it('selects a preset word and handles an empty space', async () => {
    restore = setupThreeEnvironment({ webgl2: false });
    const { unmount } = render(<EmbeddingSpace3D mode="embed" preset="Storm" />);
    expect(screen.getByText(/^Selected “storm” \(weather theme/)).toBeInTheDocument();
    unmount();
    render(<EmbeddingSpace3D mode="embed" space={buildEmbeddingSpace(['Nothing repeats here.'])} />);
    expect(screen.getByText('There are no words to show.')).toBeInTheDocument();
    expect(await screen.findByText('The corpus produced no words.')).toBeInTheDocument();
  });
});
