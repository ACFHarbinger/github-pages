/**
 * Prefixes a site-relative path with the deployment basePath
 * (`NEXT_PUBLIC_BASE_PATH`, `/github-pages` in production).
 *
 * Use it for anything that does NOT go through `next/link` or `next/router`,
 * which already add basePath: `fetch()` URLs, `<img src>`, Markdown-rendered
 * links, feed/sitemap URLs. Absolute URLs and anchors are returned unchanged.
 */
export function withBasePath(path: string): string {
  if (!path || /^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(path)) return path;
  const raw = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
  const base = raw.endsWith('/') ? raw.slice(0, -1) : raw;
  const normalized = path.startsWith('/') ? path : `/${path}`;
  if (base && (normalized === base || normalized.startsWith(`${base}/`))) return normalized;
  return `${base}${normalized}`;
}
