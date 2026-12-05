import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NAV_ITEMS, ariaCurrentFor, getActiveHref } from '@/src/frameworks/react/components/layout/navigation';
import Header from '@/src/frameworks/react/components/layout/Header';
import ClientLayoutWrapper from '@/app/ClientLayoutWrapper';

let currentPathname = '/';
vi.mock('next/navigation', () => ({
    usePathname: () => currentPathname,
    useRouter: () => ({ push: vi.fn() }),
}));
vi.mock('@/assets/images/23041868.jpeg', () => ({ default: { src: '/mock.jpg', height: 1, width: 1 } }));

describe('navigation model', () => {
    it('includes the new Lab, Tags, Series and Timeline entries', () => {
        const hrefs = NAV_ITEMS.map((item) => item.href);
        expect(hrefs).toEqual(expect.arrayContaining(['/lab', '/tags', '/series', '/content/about/timeline']));
    });

    it.each([
        ['/', '/'],
        ['/content/posts', '/content/posts'],
        ['/content/posts/', '/content/posts'],
        ['/content/posts/some-slug', '/content/posts'],
        ['/content/about/timeline', '/content/about/timeline'],
        ['/content/about', '/content/about'],
        ['/lab/optimizer-playground', '/lab'],
        ['/tags/rl?x=1', '/tags'],
        ['/unknown', null],
        ['/content/postscript', null],
    ])('%s -> %s', (pathname, expected) => {
        expect(getActiveHref(pathname)).toBe(expected);
    });

    it('returns page for the exact route and true for a parent section', () => {
        expect(ariaCurrentFor('/content/posts', '/content/posts', '/content/posts')).toBe('page');
        expect(ariaCurrentFor('/content/posts', '/content/posts/x', '/content/posts')).toBe('true');
        expect(ariaCurrentFor('/content/about', '/content/about/timeline', '/content/about/timeline')).toBeUndefined();
        expect(ariaCurrentFor('/', null, null)).toBeUndefined();
    });
});

describe('skip link', () => {
    beforeEach(() => {
        currentPathname = '/';
    });

    it('is the first focusable element and targets a focusable main landmark', async () => {
        const user = userEvent.setup();
        render(
            <ClientLayoutWrapper>
                <p>content</p>
            </ClientLayoutWrapper>
        );
        await user.tab();
        const skip = screen.getByRole('link', { name: 'Skip to content' });
        expect(skip).toHaveFocus();
        expect(skip).toHaveAttribute('href', '#main-content');
        const main = screen.getByRole('main');
        expect(main).toHaveAttribute('id', 'main-content');
        expect(main).toHaveAttribute('tabindex', '-1');
    });

    it('exposes a Search button that opens the command palette', () => {
        render(
            <ClientLayoutWrapper>
                <p>content</p>
            </ClientLayoutWrapper>
        );
        expect(screen.getAllByRole('button', { name: 'Search' }).length).toBeGreaterThan(0);
        expect(screen.getAllByRole('button', { name: 'Search' })[0]).toHaveAttribute('aria-haspopup', 'dialog');
    });
});

describe('Header mobile menu', () => {
    beforeEach(() => {
        currentPathname = '/lab';
    });

    it('opens with focus on the first link and marks the current route', async () => {
        const user = userEvent.setup();
        render(<Header darkMode={false} toggleTheme={() => {}} />);
        const toggle = screen.getByRole('button', { name: 'Open main menu' });
        expect(toggle).toHaveAttribute('aria-expanded', 'false');
        await user.click(toggle);

        expect(screen.getByRole('button', { name: 'Close main menu' })).toHaveAttribute('aria-expanded', 'true');
        const nav = screen.getByRole('navigation', { name: 'Main' });
        const links = nav.querySelectorAll('a');
        await waitFor(() => expect(links[0]).toHaveFocus());
        expect(screen.getByRole('link', { name: 'Lab' })).toHaveAttribute('aria-current', 'page');
        expect(screen.getByRole('link', { name: 'Home' })).not.toHaveAttribute('aria-current');
    });

    it('traps Tab inside the menu and its toggle', async () => {
        const user = userEvent.setup();
        render(<Header darkMode={false} toggleTheme={() => {}} />);
        await user.click(screen.getByRole('button', { name: 'Open main menu' }));
        const links = Array.from(screen.getByRole('navigation', { name: 'Main' }).querySelectorAll('a'));
        const close = screen.getByRole('button', { name: 'Close main menu' });

        await user.tab({ shift: true });
        expect(close).toHaveFocus();
        await user.tab({ shift: true });
        expect(links[links.length - 1]).toHaveFocus();
        await user.tab();
        expect(close).toHaveFocus();
        await user.tab();
        expect(links[0]).toHaveFocus();
    });

    it('closes on Escape and returns focus to the menu button', async () => {
        const user = userEvent.setup();
        render(<Header darkMode={false} toggleTheme={() => {}} />);
        await user.click(screen.getByRole('button', { name: 'Open main menu' }));
        await user.keyboard('{Escape}');
        const toggle = screen.getByRole('button', { name: 'Open main menu' });
        expect(toggle).toHaveFocus();
        expect(screen.queryByRole('navigation', { name: 'Main' })).not.toBeInTheDocument();
        expect(document.body.style.overflow).toBe('');
    });
});
