import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { feedAlternateTypes } from '@/lib/content/site';

/**
 * Pass-through layout for `/content/**`: adds RSS and Atom autodiscovery links
 * (`<link rel="alternate" type="application/rss+xml">`). The shell itself lives
 * in `app/layout.tsx`.
 */
export const metadata: Metadata = {
  alternates: { types: feedAlternateTypes() },
};

export default function ContentLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
