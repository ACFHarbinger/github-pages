import React from 'react';
import './draft-badge.css';

export interface DraftBannerProps {
  reason?: string;
}

/** Banner shown on `status: draft` pages (see docs/CONTENT_CONTRACT.md, Drafts). */
export default function DraftBanner({ reason }: DraftBannerProps) {
  return (
    <aside className="draft-banner" role="note" aria-label="Draft notice">
      <p className="draft-banner__title">Draft: pending author review</p>
      <p className="draft-banner__reason">
        {reason ?? 'This page has not been reviewed by the author yet. Details may change.'}
      </p>
    </aside>
  );
}

/** Small inline "Draft" marker for cards and lists. */
export function DraftBadge({ className = '' }: { className?: string }) {
  return (
    <span className={`draft-badge ${className}`.trim()} title="Draft: pending author review">
      Draft
    </span>
  );
}
