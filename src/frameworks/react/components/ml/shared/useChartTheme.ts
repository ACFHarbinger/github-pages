'use client';

import { useEffect, useState } from 'react';
import { resolveChartTheme, LIGHT_THEME, type ChartTheme, type ThemeMode } from './theme';

/** The site toggles dark mode with a `dark` class on <html> (Tailwind `darkMode: 'class'`). */
export function readThemeMode(root: HTMLElement): ThemeMode {
  if (root.classList.contains('dark') || root.dataset.theme === 'dark') return 'dark';
  return 'light';
}

function readTheme(): ChartTheme {
  if (typeof document === 'undefined') return LIGHT_THEME;
  const root = document.documentElement;
  const styles = typeof window.getComputedStyle === 'function' ? window.getComputedStyle(root) : null;
  return resolveChartTheme(readThemeMode(root), (name) => styles?.getPropertyValue(name) ?? '');
}

/**
 * Current chart theme with concrete colours. Re-resolves when the site's
 * theme class (or inline token overrides) on <html> change. Demos mount
 * client-side only, so the first render already sees the real theme.
 */
export function useChartTheme(): ChartTheme {
  const [theme, setTheme] = useState<ChartTheme>(readTheme);

  useEffect(() => {
    const update = () =>
      setTheme((prev) => {
        const next = readTheme();
        return prev.mode === next.mode && prev.series.join() === next.series.join() ? prev : next;
      });
    update();
    if (typeof MutationObserver === 'undefined') return undefined;
    const observer = new MutationObserver(update);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme', 'style'] });
    return () => observer.disconnect();
  }, []);

  return theme;
}
