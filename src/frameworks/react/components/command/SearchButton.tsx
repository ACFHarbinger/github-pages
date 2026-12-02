'use client';

import React, { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { useCommandPalette } from './CommandPaletteProvider';

interface SearchButtonProps {
  /** `compact` is icon-only below `md`; `full` always shows the label. */
  variant?: 'compact' | 'full';
  className?: string;
  onBeforeOpen?: () => void;
}

/** Opens the command palette. Shows the platform shortcut once hydrated. */
export default function SearchButton({ variant = 'compact', className = '', onBeforeOpen }: SearchButtonProps) {
  const { open } = useCommandPalette();
  const [shortcut, setShortcut] = useState<string | null>(null);

  useEffect(() => {
    const platform = (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform ?? navigator.platform ?? '';
    setShortcut(/mac|iphone|ipad/i.test(platform) ? '⌘K' : 'Ctrl K');
  }, []);

  // Below md the compact label is visually hidden but still names the button,
  // so the accessible name always matches the visible text (WCAG 2.5.3).
  const labelClass = variant === 'compact' ? 'sr-only md:not-sr-only' : 'inline';

  return (
    <button
      type="button"
      onClick={() => {
        onBeforeOpen?.();
        open();
      }}
      aria-keyshortcuts="Control+K Meta+K"
      aria-haspopup="dialog"
      data-search-trigger=""
      className={`inline-flex h-11 min-w-11 items-center justify-center gap-2 rounded-lg border border-line bg-surface px-3 text-sm text-muted transition-colors hover:border-line-strong hover:text-ink ${className}`}
    >
      <Search size={18} aria-hidden="true" />
      <span className={labelClass}>Search</span>
      {shortcut ? (
        <kbd className={`kbd ${variant === 'compact' ? 'hidden md:inline-flex' : 'ml-auto'}`} aria-hidden="true">
          {shortcut}
        </kbd>
      ) : null}
    </button>
  );
}
