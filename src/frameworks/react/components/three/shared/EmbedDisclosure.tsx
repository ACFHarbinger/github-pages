'use client';

/**
 * LIGHT: shows a secondary panel inline in `full` mode and behind a collapsed
 * native `<details>` in `embed` mode, so article embeds stay near the demo
 * contract's ~480px height while keeping every piece of information one
 * keyboard press away.
 */

import type { ReactNode } from 'react';

interface EmbedDisclosureProps {
  mode: 'embed' | 'full' | undefined;
  /** Visible summary text of the collapsed panel in embed mode. */
  summary: string;
  children: ReactNode;
  testId?: string;
}

export function EmbedDisclosure({ mode, summary, children, testId }: EmbedDisclosureProps) {
  if (mode === 'full') return <>{children}</>;
  return (
    <details data-testid={testId}>
      <summary
        className={
          'min-h-[2.25rem] cursor-pointer rounded-lg px-1 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 ' +
          'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500'
        }
      >
        {summary}
      </summary>
      <div className="pt-1">{children}</div>
    </details>
  );
}

export default EmbedDisclosure;
