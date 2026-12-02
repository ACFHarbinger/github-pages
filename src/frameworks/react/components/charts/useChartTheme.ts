'use client';

import { useSyncExternalStore } from 'react';
import { DEFAULT_CHART_THEME, resolveChartTheme } from './theme';
import type { ChartTheme, ColorMode } from './theme';

/**
 * The site uses Tailwind's class strategy: `<html class="dark">` means dark.
 * `data-theme="dark|light"` is honoured too in case the design lane adopts it.
 */
export function getDocumentColorMode(): ColorMode {
  if (typeof document === 'undefined') return 'light';
  const root = document.documentElement;
  if (root.dataset.theme === 'dark') return 'dark';
  if (root.dataset.theme === 'light') return 'light';
  return root.classList.contains('dark') ? 'dark' : 'light';
}

function computeTheme(): ChartTheme {
  if (typeof document === 'undefined' || typeof window === 'undefined') return DEFAULT_CHART_THEME;
  const mode = getDocumentColorMode();
  const target = document.body ?? document.documentElement;
  let styles: CSSStyleDeclaration | null = null;
  try {
    styles = window.getComputedStyle(target);
  } catch {
    styles = null;
  }
  return resolveChartTheme(mode, (name) => styles?.getPropertyValue(name) ?? null);
}

// One shared store for every chart on the page: a single MutationObserver,
// created on first subscribe and disconnected when the last chart unmounts.
let cached: ChartTheme | null = null;
let cachedKey = '';
const listeners = new Set<() => void>();
let observer: MutationObserver | null = null;
let media: MediaQueryList | null = null;

function refresh() {
  const next = computeTheme();
  const key = JSON.stringify(next);
  if (key !== cachedKey) {
    cached = next;
    cachedKey = key;
    listeners.forEach((l) => l());
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  if (listeners.size === 1 && typeof document !== 'undefined') {
    if (typeof MutationObserver !== 'undefined') {
      observer = new MutationObserver(refresh);
      const opts = { attributes: true, attributeFilter: ['class', 'data-theme', 'style'] };
      observer.observe(document.documentElement, opts);
      if (document.body) observer.observe(document.body, opts);
    }
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      media = window.matchMedia('(prefers-color-scheme: dark)');
      media.addEventListener?.('change', refresh);
    }
    // The theme may have changed while nothing was subscribed.
    refresh();
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      observer?.disconnect();
      observer = null;
      media?.removeEventListener?.('change', refresh);
      media = null;
    }
  };
}

function getSnapshot(): ChartTheme {
  if (!cached) {
    cached = computeTheme();
    cachedKey = JSON.stringify(cached);
  }
  return cached;
}

function getServerSnapshot(): ChartTheme {
  return DEFAULT_CHART_THEME;
}

/**
 * Current chart theme (resolved colors for the active light/dark mode).
 * Re-renders charts when `<html>`'s class/data-theme/style changes.
 */
export function useChartTheme(): ChartTheme {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

/** Test helper: forget the cached theme (e.g. after changing CSS variables in jsdom). */
export function resetChartThemeCache(): void {
  cached = null;
  cachedKey = '';
}
