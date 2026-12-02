import React from 'react';
import { render, screen } from '@testing-library/react';
import PageTransition, { loadMotionWrapper, resetPageTransitionState } from '@/src/frameworks/react/components/transitions/PageTransition';

function setReducedMotion(reduce: boolean) {
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
        matches: query.includes('reduce') ? reduce : false,
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
    })) as unknown as typeof window.matchMedia;
}

describe('PageTransition', () => {
    const original = window.matchMedia;
    beforeEach(() => resetPageTransitionState());
    afterEach(() => {
        window.matchMedia = original;
    });

    it('renders the first page statically (no animation wrapper)', () => {
        setReducedMotion(false);
        const { container } = render(<PageTransition><p>first</p></PageTransition>);
        expect(screen.getByText('first')).toBeInTheDocument();
        expect(container.querySelector('[data-page-transition]')).toBeNull();
    });

    it('animates later navigations once the motion wrapper has loaded', async () => {
        setReducedMotion(false);
        const first = render(<PageTransition><p>first</p></PageTransition>);
        await loadMotionWrapper();
        first.unmount();
        const { container } = render(<PageTransition><p>second</p></PageTransition>);
        expect(screen.getByText('second')).toBeInTheDocument();
        expect(container.querySelector('[data-page-transition="animate"]')).not.toBeNull();
    });

    it('never animates under prefers-reduced-motion', async () => {
        setReducedMotion(true);
        const first = render(<PageTransition><p>first</p></PageTransition>);
        await loadMotionWrapper();
        first.unmount();
        const { container } = render(<PageTransition><p>second</p></PageTransition>);
        expect(container.querySelector('[data-page-transition]')).toBeNull();
    });
});
