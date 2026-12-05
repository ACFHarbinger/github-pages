import React from 'react';
import Link from 'next/link';

const CLASS_NAME =
  'inline-flex items-center text-sm font-medium text-purple-700 hover:text-purple-600 dark:text-purple-400 dark:hover:text-purple-300 transition-colors';

export default function ProjectAnchor({ href, children }: { href: string; children: React.ReactNode }) {
  if (/^https?:\/\//i.test(href)) {
    return (
      <a href={href} className={CLASS_NAME} target="_blank" rel="noopener noreferrer">
        {children}
      </a>
    );
  }
  return (
    <Link href={href} className={CLASS_NAME}>
      {children}
    </Link>
  );
}
