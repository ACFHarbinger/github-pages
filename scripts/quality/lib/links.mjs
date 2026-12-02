// Pure URL resolution for the static-export link checker (no fs, no network).
//
// It models how GitHub Pages serves `out/` under the project basePath:
//
// - `out/index.html`            is served at `/github-pages/`
// - `out/content/posts.html`    is served at `/github-pages/content/posts`
// - `out/a/index.html`          is served at `/github-pages/a/`
// - a request for `/github-pages/x`  is satisfied by `x`, then `x.html`, then `x/index.html`
// - a request for `/github-pages/x/` is satisfied only by `x/index.html`
//
// A root-relative URL without the basePath (`/content/posts`) leaves the project
// site on github.io, so it is reported as broken even though the local
// `out/github-pages -> .` symlink would make it resolve.

export const DEFAULT_BASE_PATH = '/github-pages';
export const DEFAULT_SITE_ORIGIN = 'https://acfharbinger.github.io';

const RESOLVE_ORIGIN = 'http://static-export.invalid';
const SKIPPED_SCHEMES = new Set(['mailto:', 'tel:', 'sms:', 'javascript:', 'data:', 'blob:', 'about:', 'file:']);

/** URL path at which a file under `out/` is served (`relFile` uses `/` separators). */
export function documentUrlPath(relFile, basePath = DEFAULT_BASE_PATH) {
  const clean = relFile.replace(/^\/+/, '');
  if (clean === 'index.html') return `${basePath}/`;
  if (clean.endsWith('/index.html')) return `${basePath}/${clean.slice(0, -'index.html'.length)}`;
  if (clean.endsWith('.html')) return `${basePath}/${clean.slice(0, -'.html'.length)}`;
  return `${basePath}/${clean}`;
}

function decode(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/**
 * Classify one attribute value found in a document served at `docUrlPath`.
 *
 * Returns one of:
 * - `{ kind: 'skip', reason }`               empty, mailto:, data:, javascript:, ...
 * - `{ kind: 'external', url }`              another origin (checked only with --external)
 * - `{ kind: 'internal', pathname, fragment }` a path under basePath (pathname is URL-encoded)
 * - `{ kind: 'outside-base', pathname }`     same origin but outside basePath: broken on GitHub Pages
 */
export function classifyHref(raw, docUrlPath, options = {}) {
  const basePath = options.basePath ?? DEFAULT_BASE_PATH;
  const siteOrigin = options.siteOrigin ?? DEFAULT_SITE_ORIGIN;
  const value = String(raw ?? '').trim();
  if (value === '') return { kind: 'skip', reason: 'empty' };

  const scheme = value.match(/^([a-z][a-z0-9+.-]*:)/i)?.[1]?.toLowerCase();
  if (scheme && SKIPPED_SCHEMES.has(scheme)) return { kind: 'skip', reason: scheme };

  let url;
  try {
    url = new URL(value, `${RESOLVE_ORIGIN}${options.baseHref ? new URL(options.baseHref, `${RESOLVE_ORIGIN}${docUrlPath}`).pathname : docUrlPath}`);
  } catch {
    return { kind: 'skip', reason: 'unparseable' };
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') return { kind: 'skip', reason: url.protocol };

  const fragment = url.hash ? decode(url.hash.slice(1)) : '';
  const isLocal = url.origin === RESOLVE_ORIGIN;
  const isSelf = !isLocal && url.origin === new URL(siteOrigin).origin;
  if (!isLocal && !isSelf) return { kind: 'external', url: url.href };

  const { pathname } = url;
  if (pathname === basePath || pathname.startsWith(`${basePath}/`)) {
    return { kind: 'internal', pathname, fragment };
  }
  if (isSelf) return { kind: 'external', url: url.href };
  return { kind: 'outside-base', pathname, fragment };
}

/**
 * Files under `out/` (relative, `/`-separated) that GitHub Pages would serve for
 * an internal pathname, in the order it tries them. Empty if the path escapes basePath.
 */
export function candidateFiles(pathname, basePath = DEFAULT_BASE_PATH) {
  if (!(pathname === basePath || pathname.startsWith(`${basePath}/`))) return [];
  const rel = decode(pathname.slice(basePath.length)).replace(/^\/+/, '');
  if (rel === '' || rel.endsWith('/')) return [`${rel}index.html`];
  return [rel, `${rel}.html`, `${rel}/index.html`];
}

/** Fragments every browser handles without a matching id. */
export function isImplicitFragment(fragment) {
  return fragment === '' || fragment.toLowerCase() === 'top' || fragment.startsWith(':~:');
}

/**
 * URLs from a `srcset` attribute (`a.png 1x, b.png 2x`), following the HTML
 * spec: a URL runs to the next whitespace (so it may contain commas), and its
 * descriptors run to the next comma outside parentheses.
 */
export function parseSrcset(value) {
  const input = String(value ?? '');
  const urls = [];
  let index = 0;
  while (index < input.length) {
    while (index < input.length && /[\s,]/.test(input[index])) index += 1;
    if (index >= input.length) break;
    const start = index;
    while (index < input.length && !/\s/.test(input[index])) index += 1;
    const url = input.slice(start, index);
    if (url.endsWith(',')) {
      urls.push(url.replace(/,+$/, ''));
      continue;
    }
    urls.push(url);
    let depth = 0;
    while (index < input.length) {
      const char = input[index];
      index += 1;
      if (char === '(') depth += 1;
      else if (char === ')') depth = Math.max(0, depth - 1);
      else if (char === ',' && depth === 0) break;
    }
  }
  return urls.filter(Boolean);
}
