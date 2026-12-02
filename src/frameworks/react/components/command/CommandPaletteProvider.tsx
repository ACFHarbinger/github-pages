'use client';

import React, { createContext, lazy, Suspense, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

/*
 * The palette UI and MiniSearch live in a separate chunk that is requested on
 * the first open, so they cost nothing in the initial JS of any page. Only the
 * shortcut listener and this context ship with the shell.
 */
const CommandPalette = lazy(() => import('./CommandPalette'));

interface CommandPaletteContextValue {
  isOpen: boolean;
  open: () => void;
  close: () => void;
}

const CommandPaletteContext = createContext<CommandPaletteContextValue>({
  isOpen: false,
  open: () => {},
  close: () => {},
});

export function useCommandPalette(): CommandPaletteContextValue {
  return useContext(CommandPaletteContext);
}

function isEditable(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

/** Shown for the moment it takes to fetch the palette chunk. */
function PaletteChunkFallback() {
  return (
    <div className="fixed inset-0 z-[70] flex items-start justify-center bg-ink/30 px-3 pt-[12vh] backdrop-blur-[2px]">
      <p role="status" className="rounded-xl border border-line bg-elevated px-5 py-4 text-sm text-muted shadow-elevated">
        Opening search…
      </p>
    </div>
  );
}

export default function CommandPaletteProvider({ children }: { children: React.ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const restoreOnCloseRef = useRef(true);
  const wasOpenRef = useRef(false);

  const open = useCallback(() => {
    if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement && document.activeElement !== document.body) {
      returnFocusRef.current = document.activeElement;
    } else {
      returnFocusRef.current = null;
    }
    restoreOnCloseRef.current = true;
    setIsOpen(true);
  }, []);

  const close = useCallback((options?: { restoreFocus?: boolean }) => {
    restoreOnCloseRef.current = options?.restoreFocus ?? true;
    setIsOpen(false);
  }, []);

  // Cmd-K / Ctrl-K toggles the palette anywhere; "/" opens it outside inputs.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      const key = event.key.toLowerCase();
      if (key === 'k' && (event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey) {
        event.preventDefault();
        if (isOpen) close();
        else open();
        return;
      }
      if (key === '/' && !isOpen && !event.metaKey && !event.ctrlKey && !event.altKey && !isEditable(event.target)) {
        event.preventDefault();
        open();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, open, close]);

  // Return focus to whatever opened the palette once it has unmounted.
  useEffect(() => {
    if (isOpen) {
      wasOpenRef.current = true;
      return;
    }
    if (!wasOpenRef.current) return;
    wasOpenRef.current = false;
    if (restoreOnCloseRef.current) returnFocusRef.current?.focus();
  }, [isOpen]);

  const value = useMemo<CommandPaletteContextValue>(() => ({ isOpen, open, close: () => close() }), [isOpen, open, close]);

  return (
    <CommandPaletteContext.Provider value={value}>
      {children}
      {isOpen ? (
        <Suspense fallback={<PaletteChunkFallback />}>
          <CommandPalette onClose={close} />
        </Suspense>
      ) : null}
    </CommandPaletteContext.Provider>
  );
}
