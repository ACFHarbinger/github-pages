import type { Parent, PhrasingContent, Root, RootContent } from 'mdast';
import type { ContainerDirective, LeafDirective, TextDirective } from 'mdast-util-directive';
import type { Element, ElementContent } from 'hast';
import type { VFile } from 'vfile';
import { SKIP, visit } from 'unist-util-visit';
import { DEMO_CATALOG, isDemoId } from '@/src/demos/catalog';
import { DEMO_META } from '@/src/demos/meta';
import { el, text } from './hast';

/**
 * Handles `remark-directive` nodes:
 *
 * - `::demo{id="x" preset="y" k="v"}` becomes a demo slot: a `div[data-demo-slot]`
 *   carrying `data-demo-*` attributes plus the static fallback (title, summary,
 *   optional poster, link to `/lab/<id>`). `DemoHydrator` mounts `DemoEmbed`
 *   into it after hydration; without JS the fallback is the content.
 * - Every other directive is restored to its source text. remark-directive
 *   otherwise eats ordinary prose such as `10:30` or `note:this`.
 */

export interface DemoDirective {
  /** Demo id as written. */
  id: string;
  /** Whether `id` is in `DEMO_CATALOG`. */
  known: boolean;
  preset?: string;
  /** Other attributes, verbatim. */
  params: Record<string, string>;
  /** DOM id of the slot element (`demo-<id>-<n>`). */
  slotId: string;
}

export interface DirectiveState {
  demos: DemoDirective[];
}

type AnyDirective = ContainerDirective | LeafDirective | TextDirective;

function sourceOf(node: AnyDirective, file: VFile): string {
  const start = node.position?.start.offset;
  const end = node.position?.end.offset;
  if (typeof start === 'number' && typeof end === 'number') return String(file.value).slice(start, end);
  const attrs = Object.entries(node.attributes ?? {})
    .map(([k, v]) => `${k}="${v ?? ''}"`)
    .join(' ');
  const marker = node.type === 'textDirective' ? ':' : node.type === 'leafDirective' ? '::' : ':::';
  return `${marker}${node.name}${attrs ? `{${attrs}}` : ''}`;
}

function demoSlot(directive: DemoDirective): Element {
  if (!directive.known || !isDemoId(directive.id)) {
    return el('aside', { className: ['demo-embed', 'demo-embed--unknown'], role: 'note', dataDemoId: directive.id }, [
      text('Unknown demo '),
      el('code', {}, [text(directive.id)]),
      text('.'),
    ]);
  }
  const entry = DEMO_CATALOG[directive.id];
  const poster = DEMO_META[directive.id]?.poster;
  const fallback: ElementContent[] = [];
  if (poster) {
    fallback.push(
      el('img', {
        className: ['demo-embed__poster'],
        src: poster,
        alt: `Static preview of ${entry.title}`,
        loading: 'lazy',
        decoding: 'async',
      }),
    );
  }
  fallback.push(el('p', { className: ['demo-embed__summary'] }, [text(entry.summary)]));
  fallback.push(
    el('p', { className: ['demo-embed__link'] }, [
      el('a', { href: `/lab/${directive.id}` }, [text(`Open ${entry.title} in the Lab`)]),
    ]),
  );
  return el(
    'div',
    {
      className: ['demo-slot'],
      id: directive.slotId,
      dataDemoSlot: '',
      dataDemoId: directive.id,
      ...(directive.preset ? { dataDemoPreset: directive.preset } : {}),
      ...(Object.keys(directive.params).length > 0 ? { dataDemoParams: JSON.stringify(directive.params) } : {}),
    },
    [
      el('figure', { className: ['demo-embed', 'demo-embed--embed', 'demo-embed--static'], ariaLabel: entry.title, dataDemoId: directive.id }, [
        el('figcaption', { className: ['demo-embed__title'] }, [text(entry.title)]),
        el('div', { className: ['demo-embed__fallback'] }, fallback),
      ]),
    ],
  );
}

export default function remarkDirectives(options: { state: DirectiveState }) {
  const { state } = options;
  return (tree: Root, file: VFile) => {
    const counts = new Map<string, number>();
    visit(tree, (node, index, parent: Parent | undefined) => {
      if (node.type !== 'textDirective' && node.type !== 'leafDirective' && node.type !== 'containerDirective') return;
      if (!parent || typeof index !== 'number') return;
      const directive = node as AnyDirective;

      if (directive.type === 'leafDirective' && directive.name === 'demo') {
        const { id: rawId, preset, class: _class, ...rest } = (directive.attributes ?? {}) as Record<string, string | null | undefined>;
        void _class;
        const id = rawId ?? '';
        const n = (counts.get(id) ?? 0) + 1;
        counts.set(id, n);
        const params: Record<string, string> = {};
        for (const [key, value] of Object.entries(rest)) params[key] = value ?? '';
        const demo: DemoDirective = {
          id,
          known: isDemoId(id),
          ...(preset ? { preset } : {}),
          params,
          slotId: `demo-${id || 'unknown'}${n > 1 ? `-${n}` : ''}`,
        };
        state.demos.push(demo);
        const slot = demoSlot(demo);
        const replacement = {
          type: 'demoSlot',
          data: { hName: slot.tagName, hProperties: slot.properties, hChildren: slot.children },
        } as unknown as RootContent;
        parent.children.splice(index, 1, replacement);
        return [SKIP, index + 1];
      }

      const source = sourceOf(directive, file);
      if (directive.type === 'textDirective') {
        parent.children.splice(index, 1, { type: 'text', value: source } as PhrasingContent);
        return [SKIP, index + 1];
      }
      if (directive.type === 'leafDirective') {
        parent.children.splice(index, 1, { type: 'paragraph', children: [{ type: 'text', value: source }] } as RootContent);
        return [SKIP, index + 1];
      }
      // Unknown container directive: keep its children, drop the fences.
      parent.children.splice(index, 1, ...(directive.children as RootContent[]));
      return index;
    });
  };
}
