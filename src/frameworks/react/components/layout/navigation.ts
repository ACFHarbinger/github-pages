import {
  Code,
  FileText,
  FlaskConical,
  Folder,
  History,
  Home,
  Layers,
  PenTool,
  Tags,
  Tv,
  User,
  Wrench,
  type LucideIcon,
} from 'lucide-react';

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /**
   * Routes produced by another lane (tags, series, timeline). They are linked
   * without prefetching so an isolated build without them does not fetch 404s.
   */
  prefetch?: boolean;
}

export interface NavGroup {
  id: string;
  /** Visible group heading; omitted for the primary group. */
  label?: string;
  items: NavItem[];
}

/** Single source of truth for the header menu and the sidebar. */
export const NAV_GROUPS: NavGroup[] = [
  {
    id: 'main',
    items: [
      { href: '/', label: 'Home', icon: Home },
      { href: '/content/about', label: 'About', icon: User },
      { href: '/content/posts', label: 'Posts', icon: PenTool },
      { href: '/content/reports', label: 'Reports', icon: FileText },
      { href: '/content/projects', label: 'Projects', icon: Code },
      { href: '/lab', label: 'Lab', icon: FlaskConical },
    ],
  },
  {
    id: 'browse',
    label: 'Browse',
    items: [
      { href: '/tags', label: 'Tags', icon: Tags, prefetch: false },
      { href: '/series', label: 'Series', icon: Layers, prefetch: false },
      { href: '/content/about/timeline', label: 'Timeline', icon: History, prefetch: false },
    ],
  },
  {
    id: 'more',
    label: 'More',
    items: [
      { href: '/content/tools', label: 'Tools', icon: Wrench },
      { href: '/content/media', label: 'Media', icon: Tv },
      { href: '/content/other', label: 'Other', icon: Folder },
    ],
  },
];

export const NAV_ITEMS: NavItem[] = NAV_GROUPS.flatMap((group) => group.items);

function normalize(path: string): string {
  const withoutQuery = path.split(/[?#]/)[0] || '/';
  const trimmed = withoutQuery.length > 1 ? withoutQuery.replace(/\/+$/, '') : withoutQuery;
  return trimmed || '/';
}

/**
 * The href of the nav item that best matches `pathname`: an exact match, or
 * else the longest item whose href is a path-segment prefix (so
 * `/content/posts/foo` marks Posts, and `/content/about/timeline` marks
 * Timeline rather than About). Home only matches `/` exactly.
 */
export function getActiveHref(pathname: string | null | undefined, items: NavItem[] = NAV_ITEMS): string | null {
  if (!pathname) return null;
  const path = normalize(pathname);
  let best: string | null = null;
  for (const item of items) {
    const href = normalize(item.href);
    const matches = href === '/' ? path === '/' : path === href || path.startsWith(`${href}/`);
    if (matches && (best === null || href.length > best.length)) best = item.href;
  }
  return best;
}

/**
 * aria-current value for a nav link: `page` when it is the current page,
 * `true` when the current page lives under it, otherwise undefined.
 */
export function ariaCurrentFor(href: string, pathname: string | null | undefined, activeHref: string | null): 'page' | 'true' | undefined {
  if (!pathname || href !== activeHref) return undefined;
  return normalize(pathname) === normalize(href) ? 'page' : 'true';
}
