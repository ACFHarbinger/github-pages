import React from 'react';
import Link from 'next/link';

interface SidebarItemProps {
  href: string;
  icon: React.ReactNode;
  label: string;
  /** Shorthand for `current="page"`. */
  active?: boolean;
  /** aria-current value: `page` for this page, `true` for a parent section. */
  current?: 'page' | 'true';
  isCollapsed: boolean;
  prefetch?: boolean;
}

/**
 * Sidebar navigation link. When the sidebar is collapsed the label stays in
 * the accessibility tree (visually hidden) and doubles as a tooltip.
 */
const SidebarItem: React.FC<SidebarItemProps> = ({ href, icon, label, active = false, current, isCollapsed, prefetch }) => {
  const ariaCurrent = current ?? (active ? 'page' : undefined);
  const isCurrent = Boolean(ariaCurrent);

  return (
    <Link
      href={href}
      prefetch={prefetch === false ? false : undefined}
      aria-current={ariaCurrent}
      title={isCollapsed ? label : undefined}
      data-active={isCurrent ? '' : undefined}
      className={`group relative flex min-h-11 items-center gap-3 rounded-lg px-3 text-[0.94rem] transition-colors ${
        isCollapsed ? 'justify-center' : ''
      } ${
        isCurrent
          ? 'bg-accent-soft font-semibold text-accent'
          : 'font-medium text-muted hover:bg-sunken hover:text-ink'
      }`}
    >
      {isCurrent ? <span aria-hidden="true" className="absolute inset-y-2 left-0 w-[3px] rounded-full bg-accent" /> : null}
      <span aria-hidden="true" className={`flex shrink-0 ${isCurrent ? 'text-accent' : 'text-subtle group-hover:text-ink'}`}>
        {icon}
      </span>
      <span className={isCollapsed ? 'sr-only' : 'truncate'}>{label}</span>
    </Link>
  );
};

export default SidebarItem;
