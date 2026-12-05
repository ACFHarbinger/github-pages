'use client';

import React from 'react';
import Link from 'next/link';
import { ChevronLeft, Github } from 'lucide-react';
import SidebarItem from './SidebarItem';
import SearchButton from '../command/SearchButton';
import { NAV_GROUPS, ariaCurrentFor, getActiveHref } from './navigation';
import ResponsiveImage from '../image/ResponsiveImage';
import { profileImage } from '@/src/media/profile';

interface SidebarProps {
  /** Current route (without basePath); drives aria-current. */
  pathname?: string | null;
  isCollapsed: boolean;
  toggleCollapse: () => void;
}

/**
 * Desktop navigation (`lg` and up). Sticky below the header, scrolls on its
 * own when taller than the viewport, and collapses to an icon rail.
 */
const Sidebar: React.FC<SidebarProps> = ({ pathname = null, isCollapsed, toggleCollapse }) => {
  const activeHref = getActiveHref(pathname);

  return (
    <aside
      aria-label="Sidebar"
      className={`sticky top-header flex h-[calc(100vh-var(--header-height))] flex-col overflow-y-auto overscroll-contain border-r border-line transition-[width] duration-200 ease-out motion-reduce:transition-none ${
        isCollapsed ? 'w-[4.75rem] px-2.5' : 'w-64 px-4'
      }`}
    >
      <div className={`flex items-center gap-3 pt-6 ${isCollapsed ? 'justify-center' : ''}`}>
        <ResponsiveImage
          image={profileImage}
          priority
          sizes="48px"
          width={isCollapsed ? 40 : 48}
          height={isCollapsed ? 40 : 48}
          alt={isCollapsed ? 'ACFHarbinger' : ''}
          className={`shrink-0 rounded-full border border-line object-cover ${isCollapsed ? 'h-10 w-10' : 'h-12 w-12'}`}
        />
        {!isCollapsed && (
          <div className="min-w-0">
            <Link href="/" className="block truncate font-display text-base font-bold text-ink hover:text-accent">
              ACFHarbinger
            </Link>
            <p className="text-sm text-muted">Scientist &amp; Engineer</p>
            <p className="text-xs text-subtle">CSE &amp; Math</p>
          </div>
        )}
      </div>

      <div className="mt-6">
        <SearchButton variant={isCollapsed ? 'compact' : 'full'} className={isCollapsed ? 'w-full px-0' : 'w-full justify-start'} />
      </div>

      <nav aria-label="Main" className="mt-4 pb-4">
        {NAV_GROUPS.map((group) => (
          <div key={group.id} className="mt-4 first:mt-0">
            {group.label ? (
              isCollapsed ? (
                <hr className="mx-2 mb-3 border-line" />
              ) : (
                <p id={`sidebar-nav-${group.id}`} className="px-3 pb-1.5 text-xs font-semibold text-subtle">
                  {group.label}
                </p>
              )
            ) : null}
            <ul aria-labelledby={group.label && !isCollapsed ? `sidebar-nav-${group.id}` : undefined} className="grid gap-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.href}>
                    <SidebarItem
                      href={item.href}
                      icon={<Icon size={19} />}
                      label={item.label}
                      current={ariaCurrentFor(item.href, pathname, activeHref)}
                      isCollapsed={isCollapsed}
                      prefetch={item.prefetch}
                    />
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="flex-grow" />

      <div className={`flex items-center gap-1 border-t border-line py-3 ${isCollapsed ? 'flex-col' : 'justify-between'}`}>
        <a
          href="https://github.com/acfharbinger"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="GitHub profile (opens in a new tab)"
          className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-muted transition-colors hover:bg-sunken hover:text-ink"
        >
          <Github size={19} aria-hidden="true" />
        </a>
        <button
          type="button"
          onClick={toggleCollapse}
          aria-label={isCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
          aria-expanded={!isCollapsed}
          className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-muted transition-colors hover:bg-sunken hover:text-ink"
        >
          <ChevronLeft size={18} aria-hidden="true" className={`transition-transform duration-200 motion-reduce:transition-none ${isCollapsed ? 'rotate-180' : ''}`} />
        </button>
      </div>
    </aside>
  );
};

export default Sidebar;
