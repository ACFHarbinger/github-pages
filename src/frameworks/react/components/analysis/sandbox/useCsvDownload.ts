'use client';

import { useCallback, useEffect, useRef } from 'react';

/**
 * Returns `download(fileName, csvText)`: saves a CSV generated in the browser
 * through a temporary object URL. Each URL is revoked shortly after the click,
 * and any still alive are revoked on unmount.
 */
export function useCsvDownload(): (fileName: string, csv: string) => void {
  const live = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  useEffect(() => {
    const urls = live.current;
    return () => {
      urls.forEach((timer, url) => {
        clearTimeout(timer);
        URL.revokeObjectURL(url);
      });
      urls.clear();
    };
  }, []);

  return useCallback((fileName: string, csv: string) => {
    if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') return;
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
    const timer = setTimeout(() => {
      URL.revokeObjectURL(url);
      live.current.delete(url);
    }, 1000);
    live.current.set(url, timer);
  }, []);
}
