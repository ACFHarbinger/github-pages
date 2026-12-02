'use client';

import React from 'react';
import { Moon, Sun } from 'lucide-react';

interface ThemeToggleProps {
  /** Current theme; null before hydration, when only CSS knows the theme. */
  isDark: boolean | null;
  onToggle: () => void;
  className?: string;
}

/**
 * Theme switch. Both icons are rendered and swapped by the `dark` class, so
 * the server markup is identical for both themes and nothing flashes before
 * hydration. The accessible name stays "Toggle theme"; the current theme is
 * exposed as a description once known.
 */
export default function ThemeToggle({ isDark, onToggle, className = '' }: ThemeToggleProps) {
  const descriptionId = React.useId();
  const nextLabel = isDark === null ? undefined : `Switch to ${isDark ? 'light' : 'dark'} theme`;

  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label="Toggle theme"
      aria-describedby={isDark === null ? undefined : descriptionId}
      title={nextLabel}
      data-theme-toggle=""
      className={`inline-flex h-11 w-11 items-center justify-center rounded-lg text-muted transition-colors hover:bg-sunken hover:text-ink ${className}`}
    >
      <Sun size={20} aria-hidden="true" className="hidden dark:block" />
      <Moon size={20} aria-hidden="true" className="block dark:hidden" />
      {isDark === null ? null : (
        <span id={descriptionId} className="sr-only">
          {`Current theme: ${isDark ? 'dark' : 'light'}`}
        </span>
      )}
    </button>
  );
}
