import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import remarkDirective from 'remark-directive';
import remarkRehype from 'remark-rehype';
import rehypeSlug from 'rehype-slug';
import rehypeKatex from 'rehype-katex';
import rehypePrettyCode from 'rehype-pretty-code';
import type { Options as PrettyCodeOptions } from 'rehype-pretty-code';
import rehypeAutolinkHeadings from 'rehype-autolink-headings';
import rehypeStringify from 'rehype-stringify';
import type { Element, ElementContent } from 'hast';
import { toHtml } from 'hast-util-to-html';
import { visit } from 'unist-util-visit';
import type { BibEntry } from './bibtex';
import { loadBibliography } from './bibtex';
import { CODE_THEMES, getContentHighlighter } from './highlighter';
import type { ContentEntry } from './loader';
import { analyzeMarkdown } from './text';
import { BASE_PATH, SITE_URL } from './site';
import remarkCallouts from './plugins/remarkCallouts';
import type { CalloutInfo, CalloutState } from './plugins/remarkCallouts';
import remarkCitations from './plugins/remarkCitations';
import type { CitationState, CitedEntry } from './plugins/remarkCitations';
import remarkDirectives from './plugins/remarkDirectives';
import type { DemoDirective, DirectiveState } from './plugins/remarkDirectives';
import { prefixUrl, rehypeBasePath, rehypeEnhance, rehypeToc } from './plugins/rehypeContent';
import type { TocItem, TocState } from './plugins/rehypeContent';
import { el, readableText, text } from './plugins/hast';

export type { CalloutInfo, CitedEntry, DemoDirective, TocItem };
export { prefixUrl };

/**
 * The content engine's Markdown -> HTML pipeline (build time only):
 *
 * remark-parse, remark-gfm (tables, task lists, footnotes), remark-math,
 * remark-directive (`::demo{}`; other directives restored to text), callouts
 * (`> [!THEOREM]`), pandoc citations, remark-rehype, rehype-slug,
 * rehype-katex, rehype-pretty-code (Shiki, light + dark), TOC extraction,
 * rehype-autolink-headings, table/image touches, basePath rewriting and
 * rehype-stringify. Raw HTML in Markdown is dropped (not part of the contract).
 */

export interface RenderOptions {
  /**
   * Bibliography for `[@key]` citations: file names under
   * `public/docs/bibliography/` or a ready key -> entry map.
   */
  bibliography?: readonly string[] | Map<string, BibEntry>;
  /**
   * Prefix for root-relative URLs (`/content/x`, `/images/...`, `/lab/<id>`).
   * Defaults to `NEXT_PUBLIC_BASE_PATH` (`/github-pages` in the build). Pass
   * `SITE_URL` (or use `absoluteUrls: true`) for feeds, where links must be absolute.
   */
  urlPrefix?: string;
  /** Shorthand for `urlPrefix: SITE_URL`. */
  absoluteUrls?: boolean;
  /** Throw on citation keys missing from the bibliography (default `false`; the loader's validator already enforces it). */
  strict?: boolean;
}

export interface RenderResult {
  /** Article body HTML (footnotes included, bibliography NOT included). */
  html: string;
  /** `h2`/`h3` headings in document order (incl. the "Notes" footnote heading). */
  toc: TocItem[];
  readingTimeMinutes: number;
  wordCount: number;
  /** Cited bibliography entries in citation-number order. */
  citedEntries: CitedEntry[];
  /** `<ol class="bibliography">` for `citedEntries` (empty string when nothing is cited). */
  bibliographyHtml: string;
  /** Unique known demo ids in order of appearance. */
  demoIds: string[];
  /** Every `::demo{}` directive, in order (including unknown ids). */
  demos: DemoDirective[];
  callouts: CalloutInfo[];
  /** Citation keys not found in the bibliography. */
  missingCitations: string[];
  hasMath: boolean;
  hasFootnotes: boolean;
}

function defaultUrlPrefix(): string {
  return process.env.NEXT_PUBLIC_BASE_PATH ?? '';
}

function resolveBibliography(bibliography: RenderOptions['bibliography']): Map<string, BibEntry> {
  if (!bibliography) return new Map();
  if (bibliography instanceof Map) return bibliography;
  return loadBibliography(bibliography);
}

const prettyCodeOptions: PrettyCodeOptions = {
  theme: { light: CODE_THEMES.light, dark: CODE_THEMES.dark },
  keepBackground: false,
  defaultLang: { block: 'plaintext' },
  getHighlighter: () => getContentHighlighter(),
};

/** Builds the numbered bibliography list for cited entries. */
export function renderBibliographyHtml(cited: readonly CitedEntry[]): string {
  if (cited.length === 0) return '';
  const items: ElementContent[] = cited.map((c) => {
    const ref = c.reference;
    const children: ElementContent[] = [
      el('span', { className: ['bibliography__authors'] }, [text(ref.authors)]),
      text(ref.year ? ` (${ref.year}). ` : '. '),
      el('span', { className: ['bibliography__title'] }, [text(ref.title)]),
      text('. '),
    ];
    if (ref.container) {
      children.push(el('span', { className: ['bibliography__container'] }, [text(ref.container)]));
      children.push(text(ref.details ? `, ${ref.details}. ` : '. '));
    } else if (ref.details) {
      children.push(text(`${ref.details}. `));
    }
    if (ref.links.length > 0) {
      const links: ElementContent[] = [];
      ref.links.forEach((link, i) => {
        if (i > 0) links.push(text(' '));
        links.push(
          el('a', { href: link.href, className: ['bibliography__link'], ariaLabel: `${link.label}: ${ref.title}`, rel: ['noopener', 'noreferrer'] }, [
            text(link.label),
          ]),
        );
      });
      children.push(el('span', { className: ['bibliography__links'] }, links));
    }
    if (c.backrefIds.length > 0) {
      children.push(text(' '));
      children.push(
        el(
          'a',
          {
            href: `#${c.backrefIds[0]}`,
            className: ['bibliography__backref'],
            ariaLabel: `Back to the first citation of reference ${c.number}`,
          },
          [text('↩')],
        ),
      );
    }
    return el('li', { id: c.anchorId, className: ['bibliography__item'] }, children);
  });
  return toHtml(el('ol', { className: ['bibliography'] }, items));
}

/** Renders a Markdown body (front matter already stripped). */
export async function renderMarkdown(markdown: string, options: RenderOptions = {}): Promise<RenderResult> {
  const bibliography = resolveBibliography(options.bibliography);
  const urlPrefix = options.absoluteUrls ? SITE_URL : options.urlPrefix ?? defaultUrlPrefix();
  const directiveState: DirectiveState = { demos: [] };
  const calloutState: CalloutState = { callouts: [] };
  const citationState: CitationState = { cited: [], missing: [] };
  const tocState: TocState = { toc: [] };
  let hasMath = false;
  let hasFootnotes = false;

  const file = await unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkMath)
    .use(remarkDirective)
    .use(remarkDirectives, { state: directiveState })
    .use(remarkCallouts, { state: calloutState })
    .use(remarkCitations, { bibliography, state: citationState })
    .use(() => (tree) => {
      visit(tree, (node) => {
        if (node.type === 'inlineMath' || node.type === 'math') hasMath = true;
        if (node.type === 'footnoteReference') hasFootnotes = true;
      });
    })
    .use(remarkRehype, {
      footnoteLabel: 'Notes',
      footnoteLabelTagName: 'h2',
      footnoteLabelProperties: { className: ['footnotes__title'] },
    })
    .use(rehypeSlug)
    .use(rehypeKatex, { strict: 'ignore' })
    .use(rehypePrettyCode, prettyCodeOptions)
    .use(rehypeToc, { state: tocState })
    .use(rehypeAutolinkHeadings, {
      behavior: 'append',
      test: (element: Element) => element.properties?.id !== 'footnote-label',
      properties: (element: Readonly<Element>) => ({
        className: ['heading-anchor'],
        ariaLabel: `Link to section: ${readableText(element as Element).replace(/\s+/g, ' ').trim()}`,
      }),
      content: el('span', { className: ['heading-anchor__icon'], ariaHidden: 'true' }, [text('#')]),
    })
    .use(rehypeEnhance)
    .use(rehypeBasePath, { prefix: urlPrefix, basePath: BASE_PATH })
    .use(rehypeStringify)
    .process(markdown);

  if (options.strict && citationState.missing.length > 0) {
    throw new Error(`Unknown citation keys: ${citationState.missing.join(', ')}`);
  }

  const stats = analyzeMarkdown(markdown);
  const demoIds = [...new Set(directiveState.demos.filter((d) => d.known).map((d) => d.id))];
  return {
    html: String(file),
    toc: tocState.toc,
    readingTimeMinutes: stats.readingTimeMinutes,
    wordCount: stats.wordCount,
    citedEntries: citationState.cited,
    bibliographyHtml: renderBibliographyHtml(citationState.cited),
    demoIds,
    demos: directiveState.demos,
    callouts: calloutState.callouts,
    missingCitations: citationState.missing,
    hasMath,
    hasFootnotes,
  };
}

const renderCache = new Map<string, Promise<RenderResult>>();

/**
 * Renders a loaded record with its own bibliography (memoized per record and
 * URL prefix for the life of the build process).
 */
export function renderEntry(entry: ContentEntry, options: Omit<RenderOptions, 'bibliography'> = {}): Promise<RenderResult> {
  const prefix = options.absoluteUrls ? SITE_URL : options.urlPrefix ?? defaultUrlPrefix();
  const key = `${entry.section}/${entry.slug}|${prefix}|${options.strict ? 1 : 0}`;
  let result = renderCache.get(key);
  if (!result) {
    result = renderMarkdown(entry.body, { ...options, urlPrefix: prefix, absoluteUrls: false, bibliography: entry.frontmatter.bibliography ?? [] });
    renderCache.set(key, result);
    result.catch(() => renderCache.delete(key));
  }
  return result;
}
