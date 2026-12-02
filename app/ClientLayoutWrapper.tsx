'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import Sidebar from '../src/frameworks/react/components/layout/Sidebar';
import Footer from '../src/frameworks/react/components/layout/Footer';
import Header from '../src/frameworks/react/components/layout/Header';
import CommandPaletteProvider from '../src/frameworks/react/components/command/CommandPaletteProvider';
import {
  applyTheme,
  onSystemThemeChange,
  readThemePreference,
  resolveTheme,
  type Theme,
} from '../src/frameworks/react/components/layout/theme';
import { useAppDispatch } from '../src/libraries/redux/store/hooks';
import { setTheme } from '../src/libraries/redux/actions/appActions';
import { persistTheme } from '../src/libraries/redux/services/persistence';
import ReduxProvider from '../src/libraries/redux/store/ReduxProvider';

interface ClientLayoutWrapperProps {
  children: React.ReactNode;
}

/**
 * Theme state for the shell. The inline head script has already painted the
 * right theme; this syncs React and Redux with it, follows OS changes until
 * the visitor makes an explicit choice, and persists only that choice.
 */
function useThemeController() {
  const dispatch = useAppDispatch();
  const [theme, setThemeState] = useState<Theme | null>(null);

  useEffect(() => {
    const initial = resolveTheme();
    applyTheme(initial);
    setThemeState(initial);
    dispatch(setTheme(initial));

    return onSystemThemeChange((next) => {
      if (readThemePreference()) return;
      applyTheme(next);
      setThemeState(next);
      dispatch(setTheme(next));
    });
  }, [dispatch]);

  const toggleTheme = useCallback(() => {
    const next: Theme = (theme ?? resolveTheme()) === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    persistTheme(next);
    setThemeState(next);
    dispatch(setTheme(next));
  }, [theme, dispatch]);

  return { theme, toggleTheme };
}

const ClientLayoutContent: React.FC<ClientLayoutWrapperProps> = ({ children }) => {
  const pathname = usePathname();
  const { theme, toggleTheme } = useThemeController();
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);

  return (
    <CommandPaletteProvider>
      <a href="#main-content" className="skip-link">
        Skip to content
      </a>

      <Header darkMode={theme === null ? null : theme === 'dark'} toggleTheme={toggleTheme} />

      <div className="mx-auto flex w-full max-w-7xl">
        <div className="hidden shrink-0 lg:block">
          <Sidebar
            pathname={pathname}
            isCollapsed={isSidebarCollapsed}
            toggleCollapse={() => setIsSidebarCollapsed((value) => !value)}
          />
        </div>

        {/* overflow-x: clip keeps decorative glows from widening the page without breaking sticky. */}
        <div className="flex min-w-0 flex-1 flex-col [overflow-x:clip]">
          <main
            id="main-content"
            tabIndex={-1}
            className="mx-auto w-full max-w-4xl flex-1 px-4 py-8 focus:outline-none sm:px-6 lg:px-10 lg:py-12"
          >
            {children}
          </main>
          <Footer />
        </div>
      </div>
    </CommandPaletteProvider>
  );
};

const ClientLayoutWrapper: React.FC<ClientLayoutWrapperProps> = ({ children }) => (
  <ReduxProvider>
    <ClientLayoutContent>{children}</ClientLayoutContent>
  </ReduxProvider>
);

export default ClientLayoutWrapper;
