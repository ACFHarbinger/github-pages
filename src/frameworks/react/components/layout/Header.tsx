'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Menu, X } from 'lucide-react';
import ThemeToggle from '../ui/ThemeToggle';
import SearchButton from '../command/SearchButton';
import { NAV_GROUPS, ariaCurrentFor, getActiveHref } from './navigation';

interface HeaderProps {
  /** Current theme; null before hydration. */
  darkMode: boolean | null;
  toggleTheme: () => void;
}

const FOCUSABLE = 'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function Wordmark({ onClick }: { onClick?: () => void }) {
  return (
    <Link href="/" onClick={onClick} className="wordmark inline-flex min-h-11 items-center gap-1.5 rounded-md text-lg text-ink">
      <span className="font-display font-extrabold text-accent">ACF</span>
      <span className="font-display font-semibold">Harbinger</span>
    </Link>
  );
}

/**
 * Sticky site header: wordmark, search, theme toggle and (below `lg`) the
 * menu button. The mobile menu is a disclosure with a focus trap that cycles
 * between the menu button and the menu links; Escape, a link, or a route
 * change closes it and returns focus to the button.
 */
export default function Header({ darkMode, toggleTheme }: HeaderProps) {
  const pathname = usePathname();
  const activeHref = getActiveHref(pathname);
  const [menuOpen, setMenuOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const lastPathname = useRef(pathname);

  const closeMenu = useCallback((restoreFocus = true) => {
    setMenuOpen(false);
    if (restoreFocus) buttonRef.current?.focus();
  }, []);

  // Close on navigation.
  useEffect(() => {
    if (lastPathname.current === pathname) return;
    lastPathname.current = pathname;
    if (menuOpen) closeMenu();
  }, [pathname, menuOpen, closeMenu]);

  // While open: focus the first link, trap Tab, close on Escape, lock scroll.
  useEffect(() => {
    if (!menuOpen) return;
    const panel = panelRef.current;
    panel?.querySelector<HTMLElement>(FOCUSABLE)?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeMenu();
        return;
      }
      if (event.key !== 'Tab' || !panel || !buttonRef.current) return;
      const focusables = [buttonRef.current, ...Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE))];
      const index = focusables.indexOf(document.activeElement as HTMLElement);
      if (index === -1) {
        event.preventDefault();
        focusables[0].focus();
        return;
      }
      const next = event.shiftKey ? (index - 1 + focusables.length) % focusables.length : (index + 1) % focusables.length;
      event.preventDefault();
      focusables[next].focus();
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [menuOpen, closeMenu]);

  // The menu panel is a sibling of <header>: the header's backdrop-filter would
  // otherwise become the containing block of the fixed panel.
  return (
    <>
      <header className="sticky top-0 z-50 w-full border-b border-line bg-canvas/85 backdrop-blur-md supports-[backdrop-filter]:bg-canvas/75">
        <div className="mx-auto flex h-header max-w-7xl items-center justify-between gap-3 px-3 sm:px-6 lg:px-8">
          <Wordmark onClick={() => menuOpen && closeMenu(false)} />

          <div className="flex items-center gap-1.5">
            <SearchButton onBeforeOpen={() => menuOpen && closeMenu(false)} />
            <ThemeToggle isDark={darkMode} onToggle={toggleTheme} />
            <button
              ref={buttonRef}
              type="button"
              onClick={() => (menuOpen ? closeMenu() : setMenuOpen(true))}
              aria-expanded={menuOpen}
              aria-controls="mobile-menu"
              className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-muted transition-colors hover:bg-sunken hover:text-ink lg:hidden"
            >
              <span className="sr-only">{menuOpen ? 'Close main menu' : 'Open main menu'}</span>
              {menuOpen ? <X size={22} aria-hidden="true" /> : <Menu size={22} aria-hidden="true" />}
            </button>
          </div>
        </div>
      </header>

      {menuOpen ? (
        <div
          ref={panelRef}
          id="mobile-menu"
          className="fixed inset-x-0 bottom-0 top-header z-40 overflow-y-auto overscroll-contain border-t border-line bg-canvas lg:hidden"
        >
          <nav aria-label="Main" className="mx-auto max-w-xl px-3 pb-10 pt-3 sm:px-6">
            {NAV_GROUPS.map((group) => (
              <div key={group.id} className="mt-2 first:mt-0">
                {group.label ? (
                  <p id={`mobile-nav-${group.id}`} className="px-3 pb-1 pt-4 text-sm font-semibold text-subtle">
                    {group.label}
                  </p>
                ) : null}
                <ul aria-labelledby={group.label ? `mobile-nav-${group.id}` : undefined} className="grid gap-0.5">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const current = ariaCurrentFor(item.href, pathname, activeHref);
                    return (
                      <li key={item.href}>
                        <Link
                          href={item.href}
                          prefetch={item.prefetch === false ? false : undefined}
                          aria-current={current}
                          onClick={() => closeMenu()}
                          className={`flex min-h-12 items-center gap-3 rounded-lg px-3 text-base font-medium transition-colors ${
                            current
                              ? 'bg-accent-soft text-accent'
                              : 'text-ink hover:bg-sunken'
                          }`}
                        >
                          <Icon size={20} aria-hidden="true" className={current ? 'text-accent' : 'text-subtle'} />
                          {item.label}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </nav>
        </div>
      ) : null}
    </>
  );
}
