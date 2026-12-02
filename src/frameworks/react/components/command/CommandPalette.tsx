'use client';

import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, CornerDownLeft, Loader2, Search, X } from 'lucide-react';
import { loadSearchIndex, type LoadedSearchIndex, type SearchHit } from './searchIndex';

export interface CommandPaletteProps {
  onClose: (options?: { restoreFocus?: boolean }) => void;
}

type Status = 'loading' | 'ready' | 'error';

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Site search dialog (ARIA combobox + grouped listbox).
 * - Arrow keys move the active option, Enter opens it, Escape closes.
 * - Focus is trapped in the dialog; the provider restores it on close.
 * - The index is fetched on first open and cached for the session.
 */
export default function CommandPalette({ onClose }: CommandPaletteProps) {
  const router = useRouter();
  const uid = useId().replace(/:/g, '');
  const inputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<Status>('loading');
  const [index, setIndex] = useState<LoadedSearchIndex | null>(null);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [announcement, setAnnouncement] = useState('');

  const listboxId = `${uid}-listbox`;
  const optionId = (position: number) => `${uid}-option-${position}`;

  // Load (or reuse) the index; "Try again" bumps `attempt`.
  useEffect(() => {
    let cancelled = false;
    setStatus('loading');
    loadSearchIndex()
      .then((loaded) => {
        if (cancelled) return;
        setIndex(loaded);
        setStatus('ready');
      })
      .catch(() => {
        if (!cancelled) setStatus('error');
      });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  useEffect(() => {
    inputRef.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  const groups = useMemo(() => (index ? index.search(query) : []), [index, query]);
  const flat = useMemo(() => groups.flatMap((group) => group.hits), [groups]);

  useEffect(() => {
    setActive(0);
  }, [query, index]);

  useEffect(() => {
    if (flat.length === 0) return;
    const element = document.getElementById(optionId(active));
    element?.scrollIntoView?.({ block: 'nearest' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, flat.length]);

  // Announce result counts politely, after typing settles.
  useEffect(() => {
    if (status !== 'ready' || !query.trim()) {
      setAnnouncement('');
      return;
    }
    const timer = window.setTimeout(() => {
      setAnnouncement(flat.length === 0 ? 'No results' : `${flat.length} result${flat.length === 1 ? '' : 's'}`);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [flat.length, query, status]);

  const select = useCallback(
    (hit: SearchHit | undefined) => {
      if (!hit) return;
      onClose({ restoreFocus: false });
      router.push(hit.url);
      // Move keyboard and screen-reader focus to the page that is loading.
      window.setTimeout(() => document.getElementById('main-content')?.focus({ preventScroll: true }), 0);
    },
    [onClose, router],
  );

  const onInputKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        if (flat.length) setActive((value) => (value + 1) % flat.length);
        break;
      case 'ArrowUp':
        event.preventDefault();
        if (flat.length) setActive((value) => (value - 1 + flat.length) % flat.length);
        break;
      case 'Enter':
        event.preventDefault();
        select(flat[active]);
        break;
      default:
        break;
    }
  };

  const onDialogKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      onClose();
      return;
    }
    if (event.key !== 'Tab' || !dialogRef.current) return;
    const focusables = Array.from(dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE));
    if (focusables.length === 0) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const hasQuery = query.trim().length > 0;
  const expanded = status === 'ready' && flat.length > 0;
  let position = -1;

  return (
    <div className="fixed inset-0 z-[70] flex items-start justify-center px-3 pt-[8vh] sm:pt-[12vh]">
      <div className="absolute inset-0 bg-ink/40 backdrop-blur-[2px] dark:bg-black/60" aria-hidden="true" onClick={() => onClose()} />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${uid}-title`}
        onKeyDown={onDialogKeyDown}
        className="relative flex max-h-[80vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-line bg-elevated text-ink shadow-elevated"
      >
        <h2 id={`${uid}-title`} className="sr-only">
          Search the site
        </h2>
        <div className="flex items-center gap-2 border-b border-line pl-4 pr-2">
          <Search size={18} aria-hidden="true" className="shrink-0 text-subtle" />
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-expanded={expanded}
            aria-controls={listboxId}
            aria-autocomplete="list"
            aria-activedescendant={expanded ? optionId(active) : undefined}
            aria-label="Search posts, reports, projects and demos"
            placeholder="Search posts, reports, projects, demos…"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={onInputKeyDown}
            className="h-14 min-w-0 flex-1 bg-transparent text-base text-ink placeholder:text-subtle focus:outline-none"
          />
          <button
            type="button"
            onClick={() => onClose()}
            aria-label="Close search"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-sunken hover:text-ink"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="min-h-[7rem] flex-1 overflow-y-auto overscroll-contain p-2">
          {status === 'loading' ? (
            <p role="status" className="flex items-center gap-2 px-3 py-6 text-sm text-muted">
              <Loader2 size={16} aria-hidden="true" className="animate-spin motion-reduce:animate-none" />
              Loading the search index…
            </p>
          ) : null}

          {status === 'error' ? (
            <div role="alert" className="flex flex-col items-start gap-3 px-3 py-5 text-sm">
              <p className="flex items-start gap-2 text-ink">
                <AlertTriangle size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-danger" />
                <span>Search couldn&apos;t load because the search index didn&apos;t download. Check your connection, then try again.</span>
              </p>
              <button
                type="button"
                onClick={() => setAttempt((value) => value + 1)}
                className="min-h-11 rounded-lg border border-line px-4 font-medium text-ink hover:bg-sunken"
              >
                Try again
              </button>
            </div>
          ) : null}

          {status === 'ready' && hasQuery && flat.length === 0 ? (
            <p className="px-3 py-6 text-sm text-muted">
              No results for “<span className="text-ink">{query.trim()}</span>”. Try a shorter word or check the spelling.
            </p>
          ) : null}

          <ul id={listboxId} role="listbox" aria-label={hasQuery ? 'Search results' : 'Pages'} className="space-y-2">
            {status === 'ready'
              ? groups.map((group) => {
                  const headingId = `${uid}-group-${group.type}`;
                  return (
                    <li key={group.type} role="presentation">
                      <ul role="group" aria-labelledby={headingId}>
                        <li role="presentation" id={headingId} className="px-3 pb-1 pt-2 text-xs font-semibold text-subtle">
                          {hasQuery ? group.label : 'Jump to'}
                        </li>
                        {group.hits.map((hit) => {
                          position += 1;
                          const current = position;
                          const isActive = current === active;
                          return (
                            <li
                              key={hit.id}
                              id={optionId(current)}
                              role="option"
                              aria-selected={isActive}
                              onMouseMove={() => {
                                if (!isActive) setActive(current);
                              }}
                              onClick={() => select(hit)}
                              className={`flex cursor-pointer items-start gap-3 rounded-lg px-3 py-2.5 ${
                                isActive ? 'bg-accent-soft text-ink' : 'text-ink'
                              }`}
                            >
                              <span className="min-w-0 flex-1">
                                <span className="flex items-center gap-2">
                                  <span className="truncate font-medium">{hit.title}</span>
                                  {hit.status === 'draft' ? (
                                    <span className="shrink-0 rounded border border-warning/50 px-1.5 py-px text-[0.68rem] font-semibold text-warning">
                                      Draft
                                    </span>
                                  ) : null}
                                </span>
                                {hit.excerpt ? <span className="mt-0.5 block truncate text-sm text-muted">{hit.excerpt}</span> : null}
                              </span>
                              {isActive ? <CornerDownLeft size={16} aria-hidden="true" className="mt-1 shrink-0 text-accent" /> : null}
                            </li>
                          );
                        })}
                      </ul>
                    </li>
                  );
                })
              : null}
          </ul>
        </div>

        <div className="hidden items-center gap-4 border-t border-line px-4 py-2.5 text-xs text-muted sm:flex">
          <span className="flex items-center gap-1.5">
            <kbd className="kbd">↑</kbd>
            <kbd className="kbd">↓</kbd> to move
          </span>
          <span className="flex items-center gap-1.5">
            <kbd className="kbd">Enter</kbd> to open
          </span>
          <span className="flex items-center gap-1.5">
            <kbd className="kbd">Esc</kbd> to close
          </span>
        </div>

        <p aria-live="polite" className="sr-only">
          {announcement}
        </p>
      </div>
    </div>
  );
}
