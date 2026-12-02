import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { server } from '@/test/integration/mocks/server';
import CommandPaletteProvider, { useCommandPalette } from '@/src/frameworks/react/components/command/CommandPaletteProvider';
import SearchButton from '@/src/frameworks/react/components/command/SearchButton';
import { buildSearchIndex, resetSearchIndexCache } from '@/src/frameworks/react/components/command/searchIndex';
import type { SearchDoc } from '@/src/interfaces/search';

const push = vi.fn();
vi.mock('next/navigation', () => ({
    useRouter: () => ({ push, replace: vi.fn(), prefetch: vi.fn(), back: vi.fn() }),
    usePathname: () => '/',
}));

const INDEX_URL = 'http://localhost/search-index.json';

const DOCS: SearchDoc[] = [
    { id: 'page:lab', type: 'page', title: 'Lab', url: '/lab', excerpt: 'Interactive demos', tags: [] },
    { id: 'page:posts', type: 'page', title: 'Posts', url: '/content/posts', excerpt: 'All posts', tags: [] },
    {
        id: 'post:policy-gradients',
        type: 'post',
        title: 'Policy gradients from scratch',
        url: '/content/posts/policy-gradients',
        excerpt: 'REINFORCE and baselines.',
        tags: ['reinforcement-learning'],
        status: 'draft',
    },
    {
        id: 'post:rl-intro',
        type: 'post',
        title: 'Notes on RL: An Introduction',
        url: '/content/posts/Notes_on_RL_an_Introduction',
        excerpt: 'Markov decision processes and policy iteration.',
        tags: ['reinforcement-learning'],
        status: 'published',
    },
    {
        id: 'demo:optimizer-playground',
        type: 'demo',
        title: 'Optimizer playground',
        url: '/lab/optimizer-playground',
        excerpt: 'Gradient descent variants on 2D surfaces.',
        tags: ['optimization'],
        body: 'momentum adam policy',
    },
];

function serveIndex() {
    server.use(http.get(INDEX_URL, () => HttpResponse.json({ version: 1, docs: DOCS })));
}

function OpenerProbe() {
    const { isOpen } = useCommandPalette();
    return <span data-testid="palette-state">{isOpen ? 'open' : 'closed'}</span>;
}

function renderShell() {
    return render(
        <CommandPaletteProvider>
            <SearchButton />
            <OpenerProbe />
        </CommandPaletteProvider>
    );
}

async function openWithKeyboard(user: ReturnType<typeof userEvent.setup>) {
    await user.keyboard('{Control>}k{/Control}');
    return screen.findByRole('combobox', {}, { timeout: 3000 });
}

describe('CommandPalette', () => {
    beforeEach(() => {
        push.mockReset();
        resetSearchIndexCache();
    });

    it('does not render the palette until it is opened', () => {
        renderShell();
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
        expect(screen.getByTestId('palette-state')).toHaveTextContent('closed');
    });

    it('opens with Ctrl-K, focuses the input and lists section pages', async () => {
        serveIndex();
        const user = userEvent.setup();
        renderShell();

        const input = await openWithKeyboard(user);
        expect(screen.getByRole('dialog')).toHaveAttribute('aria-modal', 'true');
        await waitFor(() => expect(input).toHaveFocus());
        expect(await screen.findByRole('option', { name: /Lab/ })).toBeInTheDocument();
    });

    it('opens from the header search button', async () => {
        serveIndex();
        const user = userEvent.setup();
        renderShell();
        await user.click(screen.getByRole('button', { name: 'Search' }));
        expect(await screen.findByRole('combobox', {}, { timeout: 3000 })).toBeInTheDocument();
    });

    it('shows a loading state while the index downloads', async () => {
        let release: () => void = () => {};
        server.use(
            http.get(INDEX_URL, async () => {
                await new Promise<void>((resolve) => {
                    release = resolve;
                });
                return HttpResponse.json({ version: 1, docs: DOCS });
            })
        );
        const user = userEvent.setup();
        renderShell();
        await openWithKeyboard(user);
        expect(await screen.findByText(/Loading the search index/)).toBeInTheDocument();
        release();
        expect(await screen.findByRole('option', { name: /Lab/ })).toBeInTheDocument();
    });

    it('searches with prefix matching, groups by type and badges drafts', async () => {
        serveIndex();
        const user = userEvent.setup();
        renderShell();
        const input = await openWithKeyboard(user);
        await screen.findByRole('option', { name: /Lab/ });

        await user.type(input, 'polic');

        const draft = await screen.findByRole('option', { name: /Policy gradients from scratch/ });
        expect(draft).toHaveTextContent('Draft');
        expect(screen.getByRole('option', { name: /Notes on RL/ })).not.toHaveTextContent('Draft');
        expect(screen.getByRole('group', { name: 'Posts' })).toBeInTheDocument();
        expect(screen.getByRole('group', { name: 'Lab demos' })).toBeInTheDocument();
    });

    it('tolerates a typo (fuzzy search)', async () => {
        serveIndex();
        const user = userEvent.setup();
        renderShell();
        const input = await openWithKeyboard(user);
        await screen.findByRole('option', { name: /Lab/ });
        await user.type(input, 'optimzer');
        expect(await screen.findByRole('option', { name: /Optimizer playground/ })).toBeInTheDocument();
    });

    it('moves the active option with arrow keys and navigates on Enter', async () => {
        serveIndex();
        const user = userEvent.setup();
        renderShell();
        const input = await openWithKeyboard(user);
        await screen.findByRole('option', { name: /Lab/ });
        await user.type(input, 'polic');
        await screen.findByRole('option', { name: /Policy gradients/ });

        const options = screen.getAllByRole('option');
        expect(options[0]).toHaveAttribute('aria-selected', 'true');
        expect(input).toHaveAttribute('aria-activedescendant', options[0].id);

        await user.keyboard('{ArrowDown}');
        expect(options[1]).toHaveAttribute('aria-selected', 'true');
        expect(input).toHaveAttribute('aria-activedescendant', options[1].id);

        await user.keyboard('{ArrowUp}{ArrowUp}');
        expect(options[options.length - 1]).toHaveAttribute('aria-selected', 'true');

        await user.keyboard('{ArrowDown}{ArrowDown}{Enter}');
        expect(push).toHaveBeenCalledTimes(1);
        const target = options[1].textContent ?? '';
        const expected = DOCS.find((doc) => target.includes(doc.title));
        expect(push).toHaveBeenCalledWith(expected?.url);
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    });

    it('shows an empty state when nothing matches', async () => {
        serveIndex();
        const user = userEvent.setup();
        renderShell();
        const input = await openWithKeyboard(user);
        await screen.findByRole('option', { name: /Lab/ });
        await user.type(input, 'zzzqqqxxx');
        expect(await screen.findByText(/No results for/)).toBeInTheDocument();
        expect(screen.queryAllByRole('option')).toHaveLength(0);
        expect(input).toHaveAttribute('aria-expanded', 'false');
    });

    it('shows an error with a retry when the index fails to load', async () => {
        server.use(http.get(INDEX_URL, () => new HttpResponse(null, { status: 500 })));
        const user = userEvent.setup();
        renderShell();
        await openWithKeyboard(user);
        expect(await screen.findByRole('alert')).toHaveTextContent(/couldn.t load/);

        serveIndex();
        await user.click(screen.getByRole('button', { name: 'Try again' }));
        expect(await screen.findByRole('option', { name: /Lab/ })).toBeInTheDocument();
    });

    it('rejects an index with an unexpected format', async () => {
        server.use(http.get(INDEX_URL, () => HttpResponse.json({ version: 99, items: [] })));
        const user = userEvent.setup();
        renderShell();
        await openWithKeyboard(user);
        expect(await screen.findByRole('alert')).toBeInTheDocument();
    });

    it('closes on Escape and restores focus to the opener', async () => {
        serveIndex();
        const user = userEvent.setup();
        renderShell();
        const button = screen.getByRole('button', { name: 'Search' });
        await user.click(button);
        await screen.findByRole('combobox', {}, { timeout: 3000 });

        await user.keyboard('{Escape}');
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
        expect(button).toHaveFocus();
    });

    it('toggles closed with a second Ctrl-K', async () => {
        serveIndex();
        const user = userEvent.setup();
        renderShell();
        await openWithKeyboard(user);
        await user.keyboard('{Control>}k{/Control}');
        await waitFor(() => expect(screen.getByTestId('palette-state')).toHaveTextContent('closed'));
    });
});

describe('buildSearchIndex', () => {
    it('deduplicates ids and returns pages for an empty query', () => {
        const index = buildSearchIndex([...DOCS, DOCS[0]]);
        expect(index.size).toBe(DOCS.length);
        const groups = index.search('   ');
        expect(groups).toHaveLength(1);
        expect(groups[0].type).toBe('page');
        expect(groups[0].hits.map((hit) => hit.id)).toEqual(['page:lab', 'page:posts']);
    });

    it('matches tags and body text', () => {
        const index = buildSearchIndex(DOCS);
        const ids = index.search('momentum').flatMap((group) => group.hits.map((hit) => hit.id));
        expect(ids).toContain('demo:optimizer-playground');
    });
});
