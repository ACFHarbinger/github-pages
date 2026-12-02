import React from 'react';
import Link from 'next/link';
import { withBasePath } from '../../../../utils/basePath';

/**
 * Site footer. Feed and sitemap are static files emitted at build time by the
 * content engine, so they are plain links (with basePath), not routes.
 */
const Footer: React.FC = () => (
  <footer className="mt-20 border-t border-line">
    <div className="mx-auto flex max-w-4xl flex-col gap-4 px-4 py-8 text-sm text-muted sm:px-6 md:flex-row md:items-center md:justify-between lg:px-10">
      <p>&copy; {new Date().getFullYear()} ACFHarbinger. All rights reserved.</p>
      <nav aria-label="Footer">
        <ul className="flex flex-wrap items-center gap-x-1 gap-y-1">
          <li>
            <Link href="/lab" className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md px-2 hover:text-ink">
              Lab
            </Link>
          </li>
          <li>
            <a href={withBasePath('/feed.xml')} className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md px-2 hover:text-ink">
              RSS
            </a>
          </li>
          <li>
            <a href={withBasePath('/sitemap.xml')} className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md px-2 hover:text-ink">
              Sitemap
            </a>
          </li>
          <li>
            <a
              href="https://github.com/acfharbinger"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md px-2 hover:text-ink"
            >
              GitHub
            </a>
          </li>
        </ul>
      </nav>
    </div>
  </footer>
);

export default Footer;
