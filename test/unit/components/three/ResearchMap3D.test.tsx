import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ResearchMap3D from '../../../../src/frameworks/react/components/three/researchMap/ResearchMap3D';
import type { SearchDoc } from '../../../../src/interfaces/search';
import { setupThreeEnvironment } from './helpers/environment';
import { resetFiberState } from './helpers/fiberMock';

vi.mock('@react-three/fiber', async () => (await import('./helpers/fiberMock')).fiberModule);
vi.mock('@react-three/drei', async () => (await import('./helpers/fiberMock')).dreiModule);

const docs: SearchDoc[] = [
  { id: 'post:rl', type: 'post', title: 'Notes on RL: An Introduction', url: '/content/posts/Notes_on_RL_an_Introduction', excerpt: 'An RL primer.', tags: ['Reinforcement Learning'] },
  { id: 'demo:bandit-rl', type: 'demo', title: 'Multi-armed bandits', url: '/lab/bandit-rl', excerpt: 'Bandits.', tags: ['Reinforcement Learning'] },
];
const loadDocs = () => Promise.resolve(docs);

let restore: (() => void) | undefined;
beforeEach(() => resetFiberState());
afterEach(() => {
  vi.unstubAllGlobals();
  restore?.();
  restore = undefined;
});

describe('ResearchMap3D', () => {
  it('renders the text list fallback with links when WebGL 2 is missing', async () => {
    restore = setupThreeEnvironment({ webgl2: false });
    render(<ResearchMap3D mode="full" loadDocs={loadDocs} />);
    expect(screen.getByRole('heading', { level: 2, name: 'Research map in 3D' })).toBeInTheDocument();
    const list = await screen.findByTestId('research-map-list');
    await waitFor(() => expect(within(list).getByRole('button', { name: 'Notes on RL: An Introduction' })).toBeInTheDocument());
    expect(within(list).getByRole('link', { name: 'Open Multi-armed bandits' })).toHaveAttribute('href', expect.stringMatching(/\/lab\/bandit-rl$/));
    expect(screen.queryByTestId('r3f-canvas')).toBeNull();
  });

  it('selects a node from the list and shows its card with neighbours', async () => {
    restore = setupThreeEnvironment({ webgl2: false });
    const user = userEvent.setup();
    render(<ResearchMap3D mode="embed" loadDocs={loadDocs} />);
    const list = await screen.findByTestId('research-map-list');
    await user.click(await within(list).findByRole('button', { name: 'Notes on RL: An Introduction' }));
    const card = screen.getByTestId('research-map-card');
    // Embed mode keeps the card in a collapsed disclosure named after the selection.
    const disclosure = screen.getByTestId('research-map-card-disclosure');
    expect(disclosure.tagName).toBe('DETAILS');
    expect(disclosure).toContainElement(card);
    expect(within(disclosure).getByText('Details: Notes on RL: An Introduction')).toBeInTheDocument();
    expect(within(card).getByText('An RL primer.')).toBeInTheDocument();
    expect(within(card).getByRole('link', { name: /Open Notes on RL: An Introduction/ })).toBeInTheDocument();
    expect(screen.getByText(/Selected article: Notes on RL: An Introduction\. Connected to/)).toBeInTheDocument();
    await user.click(within(card).getByRole('button', { name: 'Reinforcement Learning' }));
    expect(screen.getByText(/Selected tag: Reinforcement Learning/)).toBeInTheDocument();
    await user.click(within(screen.getByTestId('research-map-card')).getByRole('button', { name: /Clear/ }));
    expect(screen.getByText(/The map shows/)).toBeInTheDocument();
  });

  it('cycles nodes with N / P and clears with Escape in the 3D view', async () => {
    restore = setupThreeEnvironment({ webgl2: true });
    render(<ResearchMap3D mode="full" loadDocs={loadDocs} />);
    await screen.findByTestId('r3f-canvas');
    const viewport = screen.getByRole('application', { name: /Research map, 3D view/ });
    await waitFor(() => expect(screen.getByText(/The map shows .*2 articles|The map shows .*1 article/)).toBeInTheDocument());
    fireEvent.keyDown(viewport, { key: 'n' });
    expect(screen.getByText(/Selected research area: Applied research/)).toBeInTheDocument();
    fireEvent.keyDown(viewport, { key: 'p' });
    expect(screen.getByText(/^Selected tag:/)).toBeInTheDocument();
    fireEvent.keyDown(viewport, { key: 'Escape' });
    expect(screen.getByText(/The map shows/)).toBeInTheDocument();
  });

  it('keeps the research areas when the site index fails to load', async () => {
    restore = setupThreeEnvironment({ webgl2: false });
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 500 })));
    render(<ResearchMap3D mode="embed" />);
    expect(await screen.findByText(/couldn.t be loaded/)).toBeInTheDocument();
    const list = screen.getByTestId('research-map-list');
    expect(within(list).getByRole('button', { name: 'Applied research' })).toBeInTheDocument();
    expect(within(list).queryByText(/Articles/)).toBeNull();
  });

  it('fetches the basePath-aware search index by default', async () => {
    restore = setupThreeEnvironment({ webgl2: false });
    // jsdom's AbortSignal isn't accepted by Node's fetch, so stub fetch (no network either way).
    const fetchMock = vi.fn(async () => Response.json({ version: 1, docs }));
    vi.stubGlobal('fetch', fetchMock);
    render(<ResearchMap3D mode="embed" />);
    expect(await screen.findByRole('button', { name: 'Multi-armed bandits' })).toBeInTheDocument();
    const [url] = fetchMock.mock.calls[0] as unknown as [URL];
    expect(String(url)).toMatch(/^http:\/\/localhost\/.*search-index\.json$/);
  });
});
