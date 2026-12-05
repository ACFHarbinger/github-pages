/**
 * Theme helpers shared by the inline head script, the client shell and tests.
 *
 * Resolution order on every page load:
 *   1. an explicit choice the visitor made with the theme toggle (localStorage)
 *   2. the operating system preference (prefers-color-scheme)
 *   3. dark, when neither is available (old browsers, jsdom)
 *
 * Only an explicit toggle is persisted, so a visitor who never touches the
 * toggle keeps following their OS setting.
 */

export type Theme = 'light' | 'dark';

/** Same key as `src/libraries/redux/services/persistence.ts`. */
export const THEME_STORAGE_KEY = 'theme';

const DARK_QUERY = '(prefers-color-scheme: dark)';

/** The stored explicit choice, or null when the visitor never chose. */
export function readThemePreference(): Theme | null {
  if (typeof window === 'undefined') return null;
  try {
    const value = window.localStorage.getItem(THEME_STORAGE_KEY);
    return value === 'light' || value === 'dark' ? value : null;
  } catch {
    return null;
  }
}

export function systemTheme(): Theme {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return 'dark';
  return window.matchMedia(DARK_QUERY).matches ? 'dark' : 'light';
}

export function resolveTheme(): Theme {
  return readThemePreference() ?? systemTheme();
}

/** Applies a theme to <html>: the `dark` class drives Tailwind and the tokens. */
export function applyTheme(theme: Theme): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.classList.toggle('dark', theme === 'dark');
  root.style.colorScheme = theme;
}

/** The theme currently painted, read from <html> (set by the head script). */
export function currentDocumentTheme(): Theme {
  if (typeof document === 'undefined') return 'dark';
  return document.documentElement.classList.contains('dark') ? 'dark' : 'light';
}

/** Subscribes to OS theme changes; returns an unsubscribe function. */
export function onSystemThemeChange(listener: (theme: Theme) => void): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return () => {};
  const query = window.matchMedia(DARK_QUERY);
  const handler = (event: MediaQueryListEvent) => listener(event.matches ? 'dark' : 'light');
  query.addEventListener?.('change', handler);
  return () => query.removeEventListener?.('change', handler);
}

/**
 * Inline <head> script that paints the right theme before first render, so a
 * light-mode visitor never sees a dark flash (and vice versa). Kept tiny and
 * dependency-free; it mirrors `resolveTheme` + `applyTheme` above.
 */
export const THEME_INIT_SCRIPT = `(function(){try{var d=document.documentElement,s=null;try{s=localStorage.getItem('${THEME_STORAGE_KEY}')}catch(e){}var t=s==='light'||s==='dark'?s:(window.matchMedia&&!window.matchMedia('${DARK_QUERY}').matches?'light':'dark');d.classList.toggle('dark',t==='dark');d.style.colorScheme=t}catch(e){}})();`;
