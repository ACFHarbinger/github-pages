import type { Element, ElementContent, Nodes, Properties, Text } from 'hast';

/** Tiny hast builders/helpers shared by the content-engine plugins. */

export function text(value: string): Text {
  return { type: 'text', value };
}

export function el(tagName: string, properties: Properties = {}, children: ElementContent[] = []): Element {
  return { type: 'element', tagName, properties, children };
}

export function classList(node: Element): string[] {
  const value = node.properties?.className;
  if (Array.isArray(value)) return value.map(String);
  if (typeof value === 'string') return String(value).split(/\s+/);
  return [];
}

export function hasClass(node: Element, name: string): boolean {
  return classList(node).includes(name);
}

/**
 * Readable plain text of a hast subtree. KaTeX output contributes its TeX
 * source (from the MathML annotation) instead of duplicated glyph text.
 */
export function readableText(node: Nodes): string {
  if (node.type === 'text') return node.value;
  if (node.type === 'element') {
    if (hasClass(node, 'katex')) {
      const tex = findFirst(node, (n) => n.tagName === 'annotation');
      return tex ? tex.children.map((child) => (child.type === 'text' ? child.value : '')).join('') : '';
    }
    if (hasClass(node, 'katex-html') || node.tagName === 'annotation') return '';
  }
  if ('children' in node) return (node.children as Nodes[]).map(readableText).join('');
  return '';
}

export function findFirst(node: Nodes, test: (el: Element) => boolean): Element | undefined {
  if (node.type === 'element' && test(node)) return node;
  if ('children' in node) {
    for (const child of node.children as Nodes[]) {
      const found = findFirst(child, test);
      if (found) return found;
    }
  }
  return undefined;
}
