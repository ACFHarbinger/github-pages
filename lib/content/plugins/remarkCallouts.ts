import type { Blockquote, Paragraph, PhrasingContent, Root, RootContent, Text } from 'mdast';
import { visit } from 'unist-util-visit';

/**
 * GitHub-alert callouts: a blockquote whose first line is `[!TYPE]`.
 *
 *     > [!THEOREM] Optional title, may contain $math$
 *     > Body...
 *
 * Admonitions (NOTE, TIP, IMPORTANT, WARNING, CAUTION) render as
 * `div.callout[role=note]`; the mathematical environments (DEFINITION,
 * THEOREM, EXAMPLE) are numbered per type ("Theorem 2") and get an id
 * (`callout-theorem-2`); PROOF is unnumbered and ends with a QED mark (CSS).
 */

export const CALLOUT_TYPES = ['note', 'tip', 'important', 'warning', 'caution', 'definition', 'theorem', 'proof', 'example'] as const;
export type CalloutType = (typeof CALLOUT_TYPES)[number];

export const CALLOUT_LABELS: Record<CalloutType, string> = {
  note: 'Note',
  tip: 'Tip',
  important: 'Important',
  warning: 'Warning',
  caution: 'Caution',
  definition: 'Definition',
  theorem: 'Theorem',
  proof: 'Proof',
  example: 'Example',
};

const NUMBERED = new Set<CalloutType>(['definition', 'theorem', 'example']);
const ADMONITIONS = new Set<CalloutType>(['note', 'tip', 'important', 'warning', 'caution']);
const MARKER = /^\[!([A-Za-z]+)\][ \t]*/;

export interface CalloutInfo {
  type: CalloutType;
  id: string;
  number?: number;
  /** Plain-text title as written after the marker, if any. */
  title?: string;
}

export interface CalloutState {
  callouts: CalloutInfo[];
}

function custom(hName: string, hProperties: Record<string, unknown>, children: unknown[]): never {
  return { type: `callout-${hName}`, data: { hName, hProperties }, children } as never;
}

/** Splits the paragraph's inline nodes at the first newline: [title nodes, rest nodes]. */
function splitFirstLine(nodes: PhrasingContent[]): [PhrasingContent[], PhrasingContent[]] {
  const title: PhrasingContent[] = [];
  for (let i = 0; i < nodes.length; i += 1) {
    const node = nodes[i];
    if (node.type === 'break') return [title, nodes.slice(i + 1)];
    if (node.type === 'text') {
      const nl = node.value.indexOf('\n');
      if (nl >= 0) {
        const before = node.value.slice(0, nl);
        const after = node.value.slice(nl + 1);
        if (before) title.push({ ...node, value: before });
        const rest = nodes.slice(i + 1);
        return [title, after ? [{ ...node, value: after }, ...rest] : rest];
      }
    }
    title.push(node);
  }
  return [title, []];
}

function plain(nodes: PhrasingContent[]): string {
  return nodes
    .map((n) => {
      if (n.type === 'text' || n.type === 'inlineCode') return n.value;
      if (n.type === 'inlineMath') return `$${n.value}$`;
      return 'children' in n ? plain(n.children as PhrasingContent[]) : '';
    })
    .join('')
    .trim();
}

export default function remarkCallouts(options: { state: CalloutState }) {
  const { state } = options;
  return (tree: Root) => {
    const counters = new Map<CalloutType, number>();
    visit(tree, 'blockquote', (node: Blockquote) => {
      const first = node.children[0];
      if (!first || first.type !== 'paragraph') return;
      const head = first.children[0];
      if (!head || head.type !== 'text') return;
      const match = MARKER.exec(head.value);
      if (!match) return;
      const type = match[1].toLowerCase() as CalloutType;
      if (!(CALLOUT_TYPES as readonly string[]).includes(type)) return;

      const remainder: Text = { ...head, value: head.value.slice(match[0].length) };
      const inline = remainder.value ? [remainder, ...first.children.slice(1)] : first.children.slice(1);
      const [titleNodes, bodyInline] = splitFirstLine(inline);
      const trimmedTitle = titleNodes.filter((n) => !(n.type === 'text' && !n.value.trim()));
      if (trimmedTitle[0]?.type === 'text') trimmedTitle[0] = { ...trimmedTitle[0], value: trimmedTitle[0].value.replace(/^\s+/, '') };
      const lastTitle = trimmedTitle[trimmedTitle.length - 1];
      if (lastTitle?.type === 'text') trimmedTitle[trimmedTitle.length - 1] = { ...lastTitle, value: lastTitle.value.replace(/\s+$/, '') };

      const number = NUMBERED.has(type) ? (counters.get(type) ?? 0) + 1 : undefined;
      if (number) counters.set(type, number);
      const id = `callout-${type}-${number ?? state.callouts.filter((c) => c.type === type).length + 1}`;
      const titleId = `${id}-title`;
      const titleText = plain(trimmedTitle);
      state.callouts.push({ type, id, number, ...(titleText ? { title: titleText } : {}) });

      const label = `${CALLOUT_LABELS[type]}${number ? ` ${number}` : ''}`;
      const titleChildren: unknown[] = [custom('span', { className: ['callout__label'] }, [{ type: 'text', value: label }])];
      if (trimmedTitle.length > 0) {
        titleChildren.push(
          custom('span', { className: ['callout__name'] }, [{ type: 'text', value: ' (' }, ...trimmedTitle, { type: 'text', value: ')' }]),
        );
      }
      const titleParagraph = custom('p', { className: ['callout__title'], id: titleId }, titleChildren);

      const body: RootContent[] = [];
      if (bodyInline.length > 0) body.push({ ...first, children: bodyInline } as Paragraph);
      body.push(...(node.children.slice(1) as RootContent[]));

      const wrapper = node as unknown as { type: string; data: Record<string, unknown>; children: unknown[] };
      wrapper.data = {
        hName: 'div',
        hProperties: {
          className: ['callout', `callout--${type}`],
          id,
          dataCallout: type,
          role: ADMONITIONS.has(type) ? 'note' : 'group',
          ariaLabelledby: titleId,
        },
      };
      wrapper.children = [titleParagraph, custom('div', { className: ['callout__body'] }, body)];
    });
  };
}
