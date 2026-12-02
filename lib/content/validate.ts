import fs from 'fs';
import path from 'path';
import matter from 'gray-matter';
import katex from 'katex';
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import remarkDirective from 'remark-directive';
import {
  CONTENT_DIFFICULTIES,
  CONTENT_KINDS,
  CONTENT_SECTIONS,
  CONTENT_STATUSES,
  FRONTMATTER_KEYS,
} from '@/src/interfaces/content';
import type { ContentSection } from '@/src/interfaces/content';
import { isDemoId } from '@/src/demos/catalog';
import { LEGACY_SLUGS } from './legacy';

/**
 * Build-time validation of Markdown content against `docs/CONTENT_CONTRACT.md`.
 * Used by `test/unit/content/contentContract.test.ts`; the content engine may
 * call it too. Pure Node: never import from client components.
 */

export interface ValidationIssue {
  file: string;
  message: string;
}

export const CONTENT_ROOT = path.join(process.cwd(), 'app', 'content');
export const BIBLIOGRAPHY_ROOT = path.join(process.cwd(), 'public', 'docs', 'bibliography');

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
/** Sections whose new Markdown pages describe the author's own work and must be drafts. */
const DRAFT_ONLY_SECTIONS: ReadonlySet<ContentSection> = new Set<ContentSection>(['projects', 'about']);
const DRAFT_ONLY_KINDS = new Set(['project', 'timeline']);

/** Lists every `app/content/<section>/<slug>.md` file (one level deep, Markdown only). */
export function listContentFiles(root: string = CONTENT_ROOT): string[] {
  const files: string[] = [];
  for (const section of CONTENT_SECTIONS) {
    const dir = path.join(root, section);
    if (!fs.existsSync(dir)) continue;
    for (const name of fs.readdirSync(dir)) {
      if (name.endsWith('.md') && !name.startsWith('.')) files.push(path.join(dir, name));
    }
  }
  return files.sort();
}

function normalizeDate(value: unknown): string | null {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString().slice(0, 10);
  if (typeof value === 'string' && DATE_PATTERN.test(value)) return value;
  return null;
}

/** Validates front matter shape; `section` enables the draft-only rule. */
export function validateFrontmatter(data: Record<string, unknown>, file: string, section?: ContentSection): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const push = (message: string) => issues.push({ file, message });
  const allowed = new Set<string>(FRONTMATTER_KEYS as readonly string[]);

  for (const key of Object.keys(data)) {
    if (!allowed.has(key)) push(`unknown front-matter key "${key}"`);
  }
  if (typeof data.title !== 'string' || !data.title.trim()) push('title must be a non-empty string');
  if (!normalizeDate(data.date)) push('date must be YYYY-MM-DD');
  if (data.updated !== undefined && !normalizeDate(data.updated)) push('updated must be YYYY-MM-DD');
  if (typeof data.category !== 'string' || !data.category.trim()) push('category must be a non-empty string');
  if (!Array.isArray(data.tags) || data.tags.length === 0 || data.tags.some((t) => typeof t !== 'string' || !t.trim())) {
    push('tags must be a non-empty list of strings');
  }
  if (typeof data.excerpt !== 'string' || data.excerpt.trim().length < 20 || data.excerpt.trim().length > 320) {
    push('excerpt must be a string of 20-320 characters');
  }
  if (data.status !== undefined && !(CONTENT_STATUSES as readonly unknown[]).includes(data.status)) {
    push(`status must be one of ${CONTENT_STATUSES.join(', ')}`);
  }
  if (data.kind !== undefined && !(CONTENT_KINDS as readonly unknown[]).includes(data.kind)) {
    push(`kind must be one of ${CONTENT_KINDS.join(', ')}`);
  }
  if (data.difficulty !== undefined && !(CONTENT_DIFFICULTIES as readonly unknown[]).includes(data.difficulty)) {
    push(`difficulty must be one of ${CONTENT_DIFFICULTIES.join(', ')}`);
  }
  if (data.series !== undefined) {
    if (typeof data.series !== 'string' || !SLUG_PATTERN.test(data.series)) push('series must be a kebab-case slug');
    if (typeof data.seriesOrder !== 'number' || !Number.isInteger(data.seriesOrder) || data.seriesOrder < 1) {
      push('seriesOrder must be a positive integer when series is set');
    }
  } else if (data.seriesOrder !== undefined) {
    push('seriesOrder requires series');
  }
  if (data.bibliography !== undefined) {
    if (!Array.isArray(data.bibliography) || data.bibliography.some((b) => typeof b !== 'string')) {
      push('bibliography must be a list of file names');
    } else {
      for (const bib of data.bibliography as string[]) {
        if (!fs.existsSync(path.join(BIBLIOGRAPHY_ROOT, bib))) push(`bibliography file not found: public/docs/bibliography/${bib}`);
      }
    }
  }
  if (data.draftReason !== undefined && typeof data.draftReason !== 'string') push('draftReason must be a string');
  const mustBeDraft = (section && DRAFT_ONLY_SECTIONS.has(section)) || (typeof data.kind === 'string' && DRAFT_ONLY_KINDS.has(data.kind));
  if (mustBeDraft && data.status !== 'draft') push('pages about the author’s own work (projects/about sections, project/timeline kinds) must have status: draft');
  return issues;
}

/** Removes fenced code, inline code and math so prose-level scans don't see them. */
export function stripCodeAndMath(markdown: string): string {
  return markdown
    .replace(/^(```|~~~)[^\n]*\n[\s\S]*?^\1[ \t]*$/gm, '')
    .replace(/\$\$[\s\S]*?\$\$/g, '')
    .replace(/`[^`\n]*`/g, '')
    .replace(/(^|[^\\$])\$(?!\s)[^$\n]+?\$/g, '$1');
}

/** Extracts pandoc-style citation keys: `[@key]`, `[@a; @b]`, `[see @key, p. 3]`. */
export function extractCitationKeys(markdown: string): string[] {
  const keys = new Set<string>();
  const prose = stripCodeAndMath(markdown);
  for (const bracket of prose.matchAll(/\[([^[\]]*@[^[\]]*)\]/g)) {
    for (const match of bracket[1].matchAll(/(?:^|[\s;])-?@([A-Za-z0-9_][A-Za-z0-9_:.\-/]*)/g)) {
      keys.add(match[1].replace(/[.:/-]+$/, ''));
    }
  }
  return [...keys];
}

/** Extracts demo ids from `::demo{id="..."}` leaf directives (quoted or bare). */
export function extractDemoIds(markdown: string): string[] {
  const ids: string[] = [];
  for (const match of stripCodeAndMath(markdown).matchAll(/^::demo\{([^}]*)\}\s*$/gm)) {
    const id = /(?:^|\s)id=(?:"([^"]+)"|'([^']+)'|([^\s"']+))/.exec(match[1]);
    ids.push(id ? id[1] ?? id[2] ?? id[3] : '');
  }
  return ids;
}

export interface BibEntryInfo {
  type: string;
  /** True when the entry carries a `url`, `doi` or `eprint` field a reader can follow. */
  hasLink: boolean;
}

/** Minimal BibTeX key scan (first occurrence of a key wins). */
export function parseBibKeys(bib: string): Map<string, BibEntryInfo> {
  const entries = new Map<string, BibEntryInfo>();
  const starts = [...bib.matchAll(/@([A-Za-z]+)\s*\{\s*([^,\s]+)\s*,/g)];
  starts.forEach((match, i) => {
    const end = i + 1 < starts.length ? starts[i + 1].index ?? bib.length : bib.length;
    const body = bib.slice(match.index ?? 0, end);
    if (!entries.has(match[2])) {
      entries.set(match[2], { type: match[1].toLowerCase(), hasLink: /\b(url|doi|eprint)\s*=/i.test(body) });
    }
  });
  return entries;
}

interface MdNode {
  type: string;
  value?: string;
  depth?: number;
  name?: string;
  children?: MdNode[];
  position?: { start: { line: number } };
}

function walk(node: MdNode, visit: (n: MdNode) => void) {
  visit(node);
  node.children?.forEach((child) => walk(child, visit));
}

/** Checks every `$...$` / `$$...$$` node renders with KaTeX and the body has no `#` heading. */
export function checkMarkdownBody(markdown: string, file: string): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const tree = unified().use(remarkParse).use(remarkGfm).use(remarkMath).use(remarkDirective).parse(markdown) as MdNode;
  walk(tree, (node) => {
    const line = node.position?.start.line ?? 0;
    if ((node.type === 'math' || node.type === 'inlineMath') && typeof node.value === 'string') {
      try {
        katex.renderToString(node.value, { displayMode: node.type === 'math', throwOnError: true, strict: 'ignore' });
      } catch (error) {
        issues.push({ file, message: `KaTeX error near body line ${line}: ${(error as Error).message.split('\n')[0]}` });
      }
    }
    if (node.type === 'heading' && node.depth === 1) {
      issues.push({ file, message: `body line ${line}: use ## or deeper; the title is the page's only h1` });
    }
  });
  return issues;
}

/** Full validation of one Markdown content file. */
export function validateContentFile(file: string): ValidationIssue[] {
  const rel = path.relative(process.cwd(), file);
  const section = path.basename(path.dirname(file)) as ContentSection;
  const slug = path.basename(file, '.md');
  const issues: ValidationIssue[] = [];

  if (!(CONTENT_SECTIONS as readonly string[]).includes(section)) issues.push({ file: rel, message: `unknown section "${section}"` });
  if (!SLUG_PATTERN.test(slug)) issues.push({ file: rel, message: `file name must be a kebab-case slug, got "${slug}"` });
  const legacy = (LEGACY_SLUGS as Record<string, ReadonlySet<string>>)[section];
  if (legacy?.has(slug)) issues.push({ file: rel, message: `slug collides with a legacy ${section} page` });

  const parsed = matter(fs.readFileSync(file, 'utf8'));
  const data = parsed.data as Record<string, unknown>;
  issues.push(...validateFrontmatter(data, rel, section));
  issues.push(...checkMarkdownBody(parsed.content, rel));

  for (const id of extractDemoIds(parsed.content)) {
    if (!isDemoId(id)) issues.push({ file: rel, message: `unknown demo id "${id}" (see src/demos/catalog.ts)` });
  }

  const keys = extractCitationKeys(parsed.content);
  const bibs = Array.isArray(data.bibliography) ? (data.bibliography as string[]) : [];
  if (keys.length > 0 && bibs.length === 0) issues.push({ file: rel, message: 'citations used but no bibliography listed in front matter' });
  const known = new Map<string, BibEntryInfo>();
  for (const bib of bibs) {
    const full = path.join(BIBLIOGRAPHY_ROOT, bib);
    if (!fs.existsSync(full)) continue;
    for (const [key, info] of parseBibKeys(fs.readFileSync(full, 'utf8'))) if (!known.has(key)) known.set(key, info);
  }
  for (const key of keys) {
    const info = known.get(key);
    if (!info) issues.push({ file: rel, message: `citation key "${key}" not found in ${bibs.join(', ') || '(no bibliography)'}` });
    else if (!info.hasLink) issues.push({ file: rel, message: `citation key "${key}" has no url, doi or eprint field` });
  }
  return issues;
}
