import React from 'react';

export interface SeriesProgressProps {
  /** Draft flag per part, in reading order. */
  parts: readonly { isDraft: boolean }[];
  className?: string;
}

/** "2 of 3 parts published" with one bar segment per part (dashed = draft). */
export default function SeriesProgress({ parts, className = '' }: SeriesProgressProps) {
  const total = parts.length;
  const published = parts.filter((p) => !p.isDraft).length;
  const label = `${published} of ${total} ${total === 1 ? 'part' : 'parts'} published`;
  return (
    <div className={`flex flex-wrap items-center gap-x-3 gap-y-1 ${className}`.trim()}>
      <div className="series-progress min-w-[6rem] flex-1" aria-hidden="true">
        {parts.map((p, i) => (
          <span key={i} className="series-progress__segment" data-status={p.isDraft ? 'draft' : 'published'} />
        ))}
      </div>
      <p className="text-sm text-slate-600 dark:text-slate-400">{label}</p>
    </div>
  );
}
