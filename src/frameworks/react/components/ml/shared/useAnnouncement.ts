'use client';

import { useCallback, useState } from 'react';

/**
 * Message for a polite live region (pass `announcement` to `DemoFrame`).
 * Call `announce` once per user action (step, preset change, run finished),
 * never per animation frame. Repeating the same text still re-announces.
 */
export function useAnnouncement(initial = ''): { announcement: string; announce: (message: string) => void } {
  const [announcement, setAnnouncement] = useState(initial);
  const announce = useCallback((message: string) => {
    // Toggle a trailing non-breaking space so identical messages are new text.
    setAnnouncement((prev) => (prev === message ? `${message} ` : message));
  }, []);
  return { announcement, announce };
}
