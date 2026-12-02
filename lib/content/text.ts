import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import remarkDirective from 'remark-directive';
import type { Nodes, Root } from 'mdast';

/**
 * Plain-text helpers shared by the loader (reading time), the renderer and the
 * search index. Pure Node, no React.
 */

/** Words per minute used for reading-time estimates. */
export const WORDS_PER_MINUTE = 230;
/** A display equation costs roughly as much reading time as this many words. */
const WORDS_PER_DISPLAY_EQUATION = 15;
/** Code is skimmed: one code word counts as this fraction of a prose word. */
const CODE_WORD_WEIGHT = 0.5;

const BRACKET = /\[([^[\]]*)\]/g;
const CITATION_ITEM = /(?:^|[\s;])-?@[A-Za-z0-9_]/;

/** Removes pandoc citation brackets (`[@key]`, `[see @a; @b]`) from prose. */
export function stripCitations(text: string): string {
  return text.replace(BRACKET, (whole, inner: string) => (CITATION_ITEM.test(inner) ? '' : whole));
}

const parser = unified().use(remarkParse).use(remarkGfm).use(remarkMath).use(remarkDirective);

export function parseMarkdown(markdown: string): Root {
  return parser.parse(markdown) as Root;
}

export interface TextStats {
  /** Prose text: paragraphs, headings, lists, tables, footnotes, inline code (citations removed). */
  text: string;
  proseWords: number;
  codeWords: number;
  displayEquations: number;
  /** Weighted word count used for reading time. */
  wordCount: number;
  readingTimeMinutes: number;
}

function countWords(text: string): number {
  const matches = text.match(/[\p{L}\p{N}][\p{L}\p{N}'’_-]*/gu);
  return matches ? matches.length : 0;
}

/** Estimates reading time from a weighted word count (at least one minute). */
export function readingTimeFromWords(words: number): number {
  return Math.max(1, Math.round(words / WORDS_PER_MINUTE));
}

/**
 * Walks a Markdown body and returns its prose text plus the numbers behind the
 * reading-time estimate. Math, code blocks, demo directives and pandoc
 * citations are excluded from `text`.
 */
export function analyzeMarkdown(markdown: string): TextStats {
  const tree = parseMarkdown(markdown);
  const blocks: string[] = [];
  let codeWords = 0;
  let displayEquations = 0;

  const inline = (node: Nodes): string => {
    switch (node.type) {
      case 'text':
      case 'inlineCode':
        return node.value;
      case 'inlineMath':
        return '';
      case 'break':
        return ' ';
      case 'image':
        return node.alt ?? '';
      case 'footnoteReference':
        return '';
      default:
        if ('children' in node) return (node.children as Nodes[]).map(inline).join('');
        return '';
    }
  };

  const block = (node: Nodes): void => {
    switch (node.type) {
      case 'code':
        codeWords += countWords(node.value);
        return;
      case 'math':
        displayEquations += 1;
        return;
      case 'html':
      case 'definition':
      case 'yaml':
      case 'thematicBreak':
        return;
      case 'leafDirective':
      case 'containerDirective':
        if (node.name === 'demo') return;
        break;
      case 'paragraph':
      case 'heading':
      case 'tableCell':
        blocks.push(inline(node));
        return;
      default:
        break;
    }
    if ('children' in node) (node.children as Nodes[]).forEach(block);
  };

  block(tree);
  const text = blocks
    .map((b) => stripCitations(b).replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
  const proseWords = countWords(text);
  const wordCount = Math.round(proseWords + codeWords * CODE_WORD_WEIGHT + displayEquations * WORDS_PER_DISPLAY_EQUATION);
  return { text, proseWords, codeWords, displayEquations, wordCount, readingTimeMinutes: readingTimeFromWords(wordCount) };
}

/** Plain prose text of a Markdown body, optionally truncated on a word boundary. */
export function markdownToPlainText(markdown: string, maxLength?: number): string {
  const { text } = analyzeMarkdown(markdown);
  const flat = text.replace(/\n+/g, ' ');
  if (!maxLength || flat.length <= maxLength) return flat;
  const cut = flat.slice(0, maxLength);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > maxLength * 0.6 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}
