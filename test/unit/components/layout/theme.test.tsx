import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
    THEME_INIT_SCRIPT,
    THEME_STORAGE_KEY,
    applyTheme,
    readThemePreference,
    resolveTheme,
} from '@/src/frameworks/react/components/layout/theme';
import ThemeToggle from '@/src/frameworks/react/components/ui/ThemeToggle';
import ClientLayoutWrapper from '@/app/ClientLayoutWrapper';

vi.mock('next/navigation', () => ({
    usePathname: () => '/',
    useRouter: () => ({ push: vi.fn() }),
}));
vi.mock('@/assets/images/23041868.jpeg', () => ({ default: { src: '/mock.jpg', height: 1, width: 1 } }));

function mockColorScheme(dark: boolean) {
    const listeners = new Set<(event: MediaQueryListEvent) => void>();
    const mql = {
        matches: dark,
        media: '(prefers-color-scheme: dark)',
        addEventListener: (_: string, cb: (event: MediaQueryListEvent) => void) => listeners.add(cb),
        removeEventListener: (_: string, cb: (event: MediaQueryListEvent) => void) => listeners.delete(cb),
    };
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
        ...mql,
        media: query,
        matches: query.includes('dark') ? mql.matches : false,
    })) as unknown as typeof window.matchMedia;
    return {
        change(next: boolean) {
            mql.matches = next;
            listeners.forEach((cb) => cb({ matches: next } as MediaQueryListEvent));
        },
    };
}

const originalMatchMedia = window.matchMedia;

describe('theme helpers', () => {
    afterEach(() => {
        window.matchMedia = originalMatchMedia;
        document.documentElement.className = '';
        document.documentElement.style.colorScheme = '';
    });

    it('prefers an explicit stored choice over the OS preference', () => {
        mockColorScheme(true);
        window.localStorage.setItem(THEME_STORAGE_KEY, 'light');
        expect(readThemePreference()).toBe('light');
        expect(resolveTheme()).toBe('light');
    });

    it('follows prefers-color-scheme on a first visit', () => {
        mockColorScheme(false);
        expect(readThemePreference()).toBeNull();
        expect(resolveTheme()).toBe('light');
        mockColorScheme(true);
        expect(resolveTheme()).toBe('dark');
    });

    it('ignores invalid stored values', () => {
        mockColorScheme(false);
        window.localStorage.setItem(THEME_STORAGE_KEY, 'sepia');
        expect(resolveTheme()).toBe('light');
    });

    it('applyTheme sets the dark class and color-scheme', () => {
        applyTheme('dark');
        expect(document.documentElement).toHaveClass('dark');
        expect(document.documentElement.style.colorScheme).toBe('dark');
        applyTheme('light');
        expect(document.documentElement).not.toHaveClass('dark');
        expect(document.documentElement.style.colorScheme).toBe('light');
    });

    it('the inline head script paints the OS theme before hydration', () => {
        mockColorScheme(false);
        document.documentElement.classList.add('dark');
        new Function(THEME_INIT_SCRIPT)();
        expect(document.documentElement).not.toHaveClass('dark');
        expect(document.documentElement.style.colorScheme).toBe('light');
    });

    it('the inline head script honours a stored choice', () => {
        mockColorScheme(false);
        window.localStorage.setItem(THEME_STORAGE_KEY, 'dark');
        new Function(THEME_INIT_SCRIPT)();
        expect(document.documentElement).toHaveClass('dark');
    });
});

describe('ThemeToggle', () => {
    it('has a stable accessible name and describes the current theme', () => {
        render(<ThemeToggle isDark={true} onToggle={() => {}} />);
        const button = screen.getByRole('button', { name: 'Toggle theme' });
        expect(button).toHaveAccessibleDescription('Current theme: dark');
        expect(button).toHaveAttribute('title', 'Switch to light theme');
    });

    it('omits the description before hydration', () => {
        render(<ThemeToggle isDark={null} onToggle={() => {}} />);
        expect(screen.getByRole('button', { name: 'Toggle theme' })).not.toHaveAttribute('aria-describedby');
    });

    it('calls onToggle when clicked', async () => {
        const onToggle = vi.fn();
        render(<ThemeToggle isDark={false} onToggle={onToggle} />);
        await userEvent.click(screen.getByRole('button', { name: 'Toggle theme' }));
        expect(onToggle).toHaveBeenCalledTimes(1);
    });
});

describe('theme persistence in the shell', () => {
    afterEach(() => {
        window.matchMedia = originalMatchMedia;
        document.documentElement.className = '';
    });

    it('starts from the OS preference and persists only an explicit toggle', async () => {
        mockColorScheme(false);
        const user = userEvent.setup();
        render(
            <ClientLayoutWrapper>
                <p>content</p>
            </ClientLayoutWrapper>
        );
        expect(document.documentElement).not.toHaveClass('dark');
        expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBeNull();

        await user.click(screen.getByRole('button', { name: 'Toggle theme' }));
        expect(document.documentElement).toHaveClass('dark');
        expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
    });

    it('follows OS changes until the visitor chooses', async () => {
        const scheme = mockColorScheme(false);
        render(
            <ClientLayoutWrapper>
                <p>content</p>
            </ClientLayoutWrapper>
        );
        expect(document.documentElement).not.toHaveClass('dark');
        const { act } = await import('react');
        act(() => scheme.change(true));
        expect(document.documentElement).toHaveClass('dark');

        window.localStorage.setItem(THEME_STORAGE_KEY, 'light');
        act(() => scheme.change(false));
        // An explicit choice exists now, so the OS change is ignored.
        expect(document.documentElement).toHaveClass('dark');
    });

    it('restores a persisted choice on a later visit', () => {
        mockColorScheme(true);
        window.localStorage.setItem(THEME_STORAGE_KEY, 'light');
        render(
            <ClientLayoutWrapper>
                <p>content</p>
            </ClientLayoutWrapper>
        );
        expect(document.documentElement).not.toHaveClass('dark');
    });
});
