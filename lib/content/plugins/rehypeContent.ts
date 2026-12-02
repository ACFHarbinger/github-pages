import type { Element, ElementContent, Root } from 'hast';
import { toHtml } from 'hast-util-to-html';
import { SKIP, visit } from 'unist-util-visit';
import { el, readableText } from './hast';

/** Table-of-contents entry for an `h2`/`h3` heading. */
export interface TocItem {
  id: string;
  depth: 2 | 3;
  /** Plain text (TeX source for math). */
  text: string;
  /** Inline HTML of the heading (KaTeX kept, links/ids removed) for rich TOC rendering. */
  html: string;
}

export interface TocState {
  toc: TocItem[];
}

/** Copies heading content for the TOC: links become spans and ids are dropped (no duplicate ids). */
function sanitizeForToc(nodes: ElementContent[]): ElementContent[] {
  return nodes.map((n) => {
    if (n.type !== 'element') return n;
    const { id: _id, href: _href, ...properties } = n.properties ?? {};
    void _id;
    void _href;
    return { ...n, tagName: n.tagName === 'a' ? 'span' : n.tagName, properties, children: sanitizeForToc(n.children) };
  });
}

function isFootnoteRef(node: ElementContent): boolean {
  if (node.type !== 'element') return false;
  if (node.properties && 'dataFootnoteRef' in node.properties) return true;
  return node.children.some(isFootnoteRef);
}

/** Collects `h2`/`h3` headings with ids (run after rehype-slug and rehype-katex). */
export function rehypeToc(options: { state: TocState }) {
  return (tree: Root) => {
    visit(tree, 'element', (node: Element) => {
      if (node.tagName !== 'h2' && node.tagName !== 'h3') return;
      const id = node.properties?.id;
      if (typeof id !== 'string' || !id) return;
      const children = node.children.filter((child) => !isFootnoteRef(child));
      options.state.toc.push({
        id,
        depth: node.tagName === 'h2' ? 2 : 3,
        text: readableText({ type: 'element', tagName: 'span', properties: {}, children }).replace(/\s+/g, ' ').trim(),
        html: toHtml(sanitizeForToc(children)),
      });
    });
  };
}

/**
 * Accessibility and layout touches:
 * - wraps tables in a focusable, labelled horizontal scroller (mobile)
 * - lazy-loads images
 * - makes display math horizontally scrollable and focusable
 */
export function rehypeEnhance() {
  return (tree: Root) => {
    let tables = 0;
    visit(tree, 'element', (node: Element, index, parent) => {
      if (node.tagName === 'table' && parent && typeof index === 'number') {
        tables += 1;
        const wrapper = el('div', { className: ['table-scroll'], role: 'region', tabIndex: 0, ariaLabel: `Table ${tables}` }, [node]);
        parent.children.splice(index, 1, wrapper);
        return [SKIP, index + 1];
      }
      if (node.tagName === 'img') {
        node.properties = { loading: 'lazy', decoding: 'async', ...node.properties };
      }
      if (node.tagName === 'span' && Array.isArray(node.properties?.className) && node.properties.className.includes('katex-display')) {
        node.properties = { ...node.properties, tabIndex: 0 };
      }
      return undefined;
    });
  };
}

const URL_ATTRIBUTES: Record<string, string[]> = {
  a: ['href'],
  area: ['href'],
  img: ['src', 'srcSet'],
  source: ['src', 'srcSet'],
  video: ['src', 'poster'],
  audio: ['src'],
  track: ['src'],
  iframe: ['src'],
};

/**
 * Prefixes a root-relative URL (`/x`) with `prefix` (a basePath such as
 * `/github-pages`, or an absolute site URL for feeds). Absolute, protocol-
 * relative, hash and relative URLs are returned unchanged, as are URLs that
 * already start with `basePath`.
 */
export function prefixUrl(url: string, prefix: string, basePath = ''): string {
  if (!prefix || !url.startsWith('/') || url.startsWith('//')) return url;
  const base = basePath.replace(/\/$/, '');
  const cleanPrefix = prefix.replace(/\/$/, '');
  if (base && (url === base || url.startsWith(`${base}/`) || url.startsWith(`${base}#`) || url.startsWith(`${base}?`))) {
    // Already includes basePath: only add the origin part of an absolute prefix.
    return cleanPrefix.endsWith(base) ? `${cleanPrefix.slice(0, cleanPrefix.length - base.length)}${url}` : url;
  }
  return `${cleanPrefix}${url}`;
}

function prefixSrcSet(value: string, prefix: string, basePath: string): string {
  return value
    .split(',')
    .map((candidate) => {
      const [url, ...descriptor] = candidate.trim().split(/\s+/);
      return [prefixUrl(url, prefix, basePath), ...descriptor].join(' ');
    })
    .join(', ');
}

/** Rewrites root-relative URLs in links, images and media (see `prefixUrl`). */
export function rehypeBasePath(options: { prefix: string; basePath: string }) {
  const { prefix, basePath } = options;
  return (tree: Root) => {
    if (!prefix) return;
    visit(tree, 'element', (node: Element) => {
      const attributes = URL_ATTRIBUTES[node.tagName];
      if (!attributes || !node.properties) return;
      for (const attribute of attributes) {
        const value = node.properties[attribute];
        if (typeof value !== 'string') continue;
        node.properties[attribute] = attribute === 'srcSet' ? prefixSrcSet(value, prefix, basePath) : prefixUrl(value, prefix, basePath);
      }
    });
  };
}
