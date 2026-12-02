import type { Parent, PhrasingContent, Root, Text } from 'mdast';
import type { ElementContent } from 'hast';
import { SKIP, visit } from 'unist-util-visit';
import type { BibEntry, FormattedReference } from '../bibtex';
import { formatReference } from '../bibtex';
import { el, text } from './hast';

/**
 * Pandoc-style citations: `[@key]`, `[@a; @b]`, `[see @key, p. 3]`.
 *
 * Each cited key gets a number in order of first appearance. A citation
 * renders as `[1]`, `[1, 2]` or `[see 1, p. 3]` where every number links to
 * `#ref-<key>` (`role="doc-biblioref"`) and carries a back-reference id
 * (`cite-<key>-<n>`). The bibliography itself is built from `state.cited`.
 */

export interface CitedEntry {
  key: string;
  /** 1-based number, in order of first citation. */
  number: number;
  entry: BibEntry;
  reference: FormattedReference;
  /** DOM id of the bibliography item (`ref-<key>`). */
  anchorId: string;
  /** DOM ids of every in-text citation of this entry, in order. */
  backrefIds: string[];
}

export interface CitationState {
  cited: CitedEntry[];
  /** Keys cited in the text but missing from the bibliography. */
  missing: string[];
}

interface CitationItem {
  prefix: string;
  key: string;
  suppressAuthor: boolean;
  locator: string;
}

const BRACKET = /\[([^[\]]*)\]/g;
const KEY_RE = /(^|[\s;])(-?)@([A-Za-z0-9_][A-Za-z0-9_:.\-/]*)/;

/** Makes a string safe for use inside an HTML id. */
export function idSafe(key: string): string {
  return key.replace(/[^A-Za-z0-9_-]+/g, '-');
}

/** Parses the inside of a bracket into citation items, or null if it isn't a citation. */
export function parseCitationBracket(inner: string): CitationItem[] | null {
  if (!inner.includes('@')) return null;
  const items: CitationItem[] = [];
  for (const raw of inner.split(';')) {
    const part = raw.trim();
    if (!part) continue;
    const m = KEY_RE.exec(` ${part}`);
    if (!m || m.index === undefined) return null;
    const keyRaw = m[3];
    const key = keyRaw.replace(/[.:/-]+$/, '');
    const trailing = keyRaw.slice(key.length);
    const before = ` ${part}`.slice(0, m.index + m[1].length).trim();
    let after = `${trailing}${` ${part}`.slice(m.index + m[0].length)}`.trim();
    after = after.replace(/^,\s*/, '');
    if (/^[.,:;/-]+$/.test(after)) after = '';
    items.push({ prefix: before, key, suppressAuthor: m[2] === '-', locator: after });
  }
  return items.length > 0 ? items : null;
}

export default function remarkCitations(options: { bibliography: Map<string, BibEntry>; state: CitationState }) {
  const { bibliography, state } = options;
  return (tree: Root) => {
    const byKey = new Map<string, CitedEntry>();
    const missing = new Set<string>();

    const cite = (key: string): CitedEntry | undefined => {
      let cited = byKey.get(key);
      if (cited) return cited;
      const entry = bibliography.get(key);
      if (!entry) {
        missing.add(key);
        return undefined;
      }
      cited = {
        key,
        number: byKey.size + 1,
        entry,
        reference: formatReference(entry),
        anchorId: `ref-${idSafe(key)}`,
        backrefIds: [],
      };
      byKey.set(key, cited);
      state.cited.push(cited);
      return cited;
    };

    visit(tree, 'text', (node: Text, index, parent: Parent | undefined) => {
      if (!parent || typeof index !== 'number') return;
      if (parent.type === 'link' || parent.type === 'linkReference') return;
      const value = node.value;
      if (!value.includes('@') || !value.includes('[')) return;

      const out: PhrasingContent[] = [];
      let last = 0;
      for (const match of value.matchAll(BRACKET)) {
        const items = parseCitationBracket(match[1]);
        if (!items) continue;
        const start = match.index ?? 0;
        if (start > last) out.push({ type: 'text', value: value.slice(last, start) });
        last = start + match[0].length;

        const children: ElementContent[] = [text('[')];
        const keys: string[] = [];
        items.forEach((item, i) => {
          if (i > 0) children.push(text('; '));
          if (item.prefix) children.push(text(`${item.prefix} `));
          const cited = cite(item.key);
          keys.push(item.key);
          if (cited) {
            const backref = `cite-${idSafe(item.key)}-${cited.backrefIds.length + 1}`;
            cited.backrefIds.push(backref);
            children.push(
              el(
                'a',
                {
                  href: `#${cited.anchorId}`,
                  id: backref,
                  className: ['citation__ref'],
                  role: 'doc-biblioref',
                  title: cited.reference.text,
                },
                [text(String(cited.number))],
              ),
            );
          } else {
            children.push(el('span', { className: ['citation__missing'] }, [text(`?${item.key}`)]));
          }
          if (item.locator) children.push(text(`, ${item.locator}`));
        });
        children.push(text(']'));
        out.push({
          type: 'citation',
          data: {
            hName: 'span',
            hProperties: { className: ['citation'], dataCites: keys.join(' ') },
            hChildren: children,
          },
        } as unknown as PhrasingContent);
      }
      if (out.length === 0) return;
      if (last < value.length) out.push({ type: 'text', value: value.slice(last) });
      parent.children.splice(index, 1, ...(out as never[]));
      return [SKIP, index + out.length];
    });

    state.missing.push(...missing);
  };
}
