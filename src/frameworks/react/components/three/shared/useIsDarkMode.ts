'use client';

import { useEffect, useState } from 'react';

/**
 * `true` while the site theme is dark (the `dark` class on `<html>`, set by
 * `app/ClientLayoutWrapper.tsx`). WebGL materials can't read CSS variables,
 * so scenes use this to pick the dark palette. LIGHT: no three.js import.
 */
export function useIsDarkMode(): boolean {
  const [dark, setDark] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    const update = () => setDark(root.classList.contains('dark'));
    update();
    if (typeof MutationObserver === 'undefined') return;
    const observer = new MutationObserver(update);
    observer.observe(root, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);

  return dark;
}
