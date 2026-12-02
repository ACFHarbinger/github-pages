import React from 'react';
import { act, render, screen } from '@testing-library/react';
import LazyIsland, { IslandPlaceholder } from '@/src/frameworks/react/components/ui/LazyIsland';

type Callback = (entries: Array<{ isIntersecting: boolean }>) => void;

describe('LazyIsland', () => {
    const original = (globalThis as { IntersectionObserver?: unknown }).IntersectionObserver;
    let callback: Callback | null = null;
    const disconnect = vi.fn();

    beforeEach(() => {
        callback = null;
        disconnect.mockReset();
        (globalThis as { IntersectionObserver?: unknown }).IntersectionObserver = class {
            constructor(cb: Callback) {
                callback = cb;
            }
            observe() {}
            disconnect() {
                disconnect();
            }
        };
    });

    afterEach(() => {
        (globalThis as { IntersectionObserver?: unknown }).IntersectionObserver = original;
    });

    it('renders the placeholder until the slot is visible, then the island', () => {
        render(
            <LazyIsland placeholder={<p>placeholder</p>}>
                <p>island</p>
            </LazyIsland>
        );
        expect(screen.getByText('placeholder')).toBeInTheDocument();
        expect(screen.queryByText('island')).not.toBeInTheDocument();

        act(() => callback?.([{ isIntersecting: false }]));
        expect(screen.queryByText('island')).not.toBeInTheDocument();

        act(() => callback?.([{ isIntersecting: true }]));
        expect(screen.getByText('island')).toBeInTheDocument();
        expect(disconnect).toHaveBeenCalled();
    });

    it('mounts immediately without IntersectionObserver', () => {
        (globalThis as { IntersectionObserver?: unknown }).IntersectionObserver = undefined;
        render(
            <LazyIsland placeholder={<p>placeholder</p>}>
                <p>island</p>
            </LazyIsland>
        );
        expect(screen.getByText('island')).toBeInTheDocument();
    });

    it('placeholder keeps the island heading level and summary', () => {
        render(<IslandPlaceholder title="Fleet map" description="A summary." headingLevel={2} media="aspect-video" />);
        expect(screen.getByRole('heading', { level: 2, name: 'Fleet map' })).toBeInTheDocument();
        expect(screen.getByText('A summary.')).toBeInTheDocument();
    });
});
