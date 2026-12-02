import fs from 'fs';
import path from 'path';
import matter from 'gray-matter';
import { CONTENT_SECTIONS } from '@/src/interfaces/content';
import type { ContentFrontmatter, ContentRecord, ContentSection, ContentStatus } from '@/src/interfaces/content';
import { CONTENT_ROOT, listContentFiles, validateContentFile } from './validate';
import type { ValidationIssue } from './validate';
import { analyzeMarkdown } from './text';
import { contentHref } from './site';

/**
 * Build-time loader for Markdown content under `app/content/<section>/<slug>.md`.
 *
 * Every file is validated against `docs/CONTENT_CONTRACT.md` on first load;
 * any problem throws, so `next build` fails loudly instead of shipping a broken
 * page. Results are memoized per process (one parse per build worker).
 * Pure Node: never import from client components.
 */

/** A validated, normalized Markdown record. */
export interface ContentEntry extends ContentRecord {
  /** Front matter with `status` defaulted and dates normalized to `YYYY-MM-DD`. */
  frontmatter: ContentFrontmatter & { status: ContentStatus };
  title: string;
  excerpt: string;
  category: string;
  tags: string[];
  /** `YYYY-MM-DD`. */
  date: string;
  /** `YYYY-MM-DD`, when set. */
  updated?: string;
  status: ContentStatus;
  isDraft: boolean;
  /** Absolute path of the source file. */
  filePath: string;
  /** Weighted word count (prose + code/2 + equations) used for reading time. */
  wordCount: number;
  readingTimeMinutes: number;
}

export interface LoadOptions {
  /** Include `status: draft` records (default `true`). */
  includeDrafts?: boolean;
}

export class ContentValidationError extends Error {
  constructor(readonly issues: ValidationIssue[]) {
    super(
      `Invalid Markdown content (see docs/CONTENT_CONTRACT.md):\n${issues.map((issue) => `  - ${issue.file}: ${issue.message}`).join('\n')}`,
    );
    this.name = 'ContentValidationError';
  }
}

function normalizeDate(value: unknown): string | undefined {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString().slice(0, 10);
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  return undefined;
}

/** Newest first; ties broken by `updated` (newest first), then title. */
export function compareEntries(a: ContentEntry, b: ContentEntry): number {
  if (a.date !== b.date) return a.date < b.date ? 1 : -1;
  const au = a.updated ?? a.date;
  const bu = b.updated ?? b.date;
  if (au !== bu) return au < bu ? 1 : -1;
  return a.title.localeCompare(b.title);
}

/** Parses one already-validated file into a `ContentEntry`. */
export function parseContentFile(file: string): ContentEntry {
  const section = path.basename(path.dirname(file)) as ContentSection;
  const slug = path.basename(file, '.md');
  const parsed = matter(fs.readFileSync(file, 'utf8'));
  const data = parsed.data as Record<string, unknown>;
  const status: ContentStatus = data.status === 'draft' ? 'draft' : 'published';
  const date = normalizeDate(data.date) ?? '1970-01-01';
  const updated = normalizeDate(data.updated);
  const frontmatter = {
    ...(data as unknown as ContentFrontmatter),
    date,
    ...(updated ? { updated } : {}),
    status,
    tags: [...((data.tags as string[] | undefined) ?? [])],
  } as ContentFrontmatter & { status: ContentStatus };
  if (!updated) delete frontmatter.updated;
  const body = parsed.content.replace(/^\s*\n/, '');
  const stats = analyzeMarkdown(body);
  return {
    section,
    slug,
    url: contentHref(section, slug),
    frontmatter,
    body,
    title: frontmatter.title.trim(),
    excerpt: frontmatter.excerpt.trim(),
    category: frontmatter.category.trim(),
    tags: frontmatter.tags.map((t) => t.trim()),
    date,
    updated,
    status,
    isDraft: status === 'draft',
    filePath: file,
    wordCount: stats.wordCount,
    readingTimeMinutes: stats.readingTimeMinutes,
  };
}

/**
 * Validates and parses every Markdown file under `root` (one level deep per
 * section). Throws `ContentValidationError` listing every issue if any file is
 * invalid. Not memoized; prefer `getAllContent()` in app code.
 */
export function loadContentDirectory(root: string = CONTENT_ROOT): ContentEntry[] {
  const files = listContentFiles(root);
  const issues = files.flatMap((file) => validateContentFile(file));
  if (issues.length > 0) throw new ContentValidationError(issues);
  return files.map(parseContentFile).sort(compareEntries);
}

const cache = new Map<string, ContentEntry[]>();

function loadCached(root: string): ContentEntry[] {
  let entries = cache.get(root);
  if (!entries) {
    entries = loadContentDirectory(root);
    cache.set(root, entries);
  }
  return entries;
}

/** Clears the per-process cache (tests only). */
export function clearContentCache(): void {
  cache.clear();
}

/** The content root the app reads; tests may point it at fixtures. */
let activeRoot = CONTENT_ROOT;

/** Points the memoized getters at another directory (tests/fixtures only). */
export function setContentRoot(root: string = CONTENT_ROOT): void {
  activeRoot = root;
}

function applyOptions(entries: ContentEntry[], options?: LoadOptions): ContentEntry[] {
  return options?.includeDrafts === false ? entries.filter((entry) => !entry.isDraft) : entries;
}

/** Every Markdown record in every section, newest first (drafts included unless disabled). */
export function getAllContent(options?: LoadOptions): ContentEntry[] {
  return applyOptions(loadCached(activeRoot), options);
}

/** Published records only (what feeds, sitemap and the home page may list). */
export function getPublishedContent(): ContentEntry[] {
  return getAllContent({ includeDrafts: false });
}

/** Records of one section, newest first. */
export function getSectionContent(section: ContentSection, options?: LoadOptions): ContentEntry[] {
  return getAllContent(options).filter((entry) => entry.section === section);
}

/** One record, or `undefined` if there is no Markdown file for it. */
export function getRecord(section: ContentSection, slug: string): ContentEntry | undefined {
  return loadCached(activeRoot).find((entry) => entry.section === section && entry.slug === slug);
}

/** Markdown slugs of a section (drafts included: drafts are built, just noindexed). */
export function getSectionSlugs(section: ContentSection): string[] {
  return getSectionContent(section).map((entry) => entry.slug);
}

/** Records grouped by section (every section key present). */
export function getContentBySection(options?: LoadOptions): Record<ContentSection, ContentEntry[]> {
  const grouped = Object.fromEntries(CONTENT_SECTIONS.map((s) => [s, [] as ContentEntry[]])) as Record<ContentSection, ContentEntry[]>;
  for (const entry of getAllContent(options)) grouped[entry.section].push(entry);
  return grouped;
}
