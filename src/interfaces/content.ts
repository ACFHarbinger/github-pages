/**
 * Content contract shared by the content engine and every author of Markdown
 * content under `app/content/<section>/<slug>.md`.
 *
 * See `docs/CONTENT_CONTRACT.md` for the authoring guide. The validator in
 * `lib/content/validate.ts` enforces these types at test time.
 */

/** Sections that can hold Markdown files (mirrors the existing route folders). */
export const CONTENT_SECTIONS = ['posts', 'reports', 'projects', 'tools', 'media', 'about', 'other'] as const;
export type ContentSection = (typeof CONTENT_SECTIONS)[number];

/**
 * `draft` pages are built with a "Draft — pending author review" banner, carry
 * `noindex`, are excluded from RSS/Atom/sitemap/home, and are listed with a
 * Draft badge. Anything describing the site author's own work MUST be `draft`.
 */
export const CONTENT_STATUSES = ['published', 'draft'] as const;
export type ContentStatus = (typeof CONTENT_STATUSES)[number];

export const CONTENT_KINDS = [
  'explainer',
  'derivation',
  'paper-notes',
  'survey',
  'tutorial',
  'glossary',
  'learning-path',
  'project',
  'timeline',
  'note',
] as const;
export type ContentKind = (typeof CONTENT_KINDS)[number];

export const CONTENT_DIFFICULTIES = ['intro', 'intermediate', 'advanced'] as const;
export type ContentDifficulty = (typeof CONTENT_DIFFICULTIES)[number];

/**
 * Front matter of a Markdown content file. The first five fields are the
 * existing ones (from `lib/markdown.ts` and the hardcoded index arrays); the
 * rest are optional extensions.
 */
export interface ContentFrontmatter {
  /** Display title; the page's only `<h1>`. */
  title: string;
  /** Publication date, `YYYY-MM-DD` (quote it in YAML). */
  date: string;
  /** Primary category, e.g. "Reinforcement Learning". */
  category: string;
  /** One or more tags; reuse existing tags before inventing new ones. */
  tags: string[];
  /** One- or two-sentence summary (20–320 characters) for cards, feeds and OG images. */
  excerpt: string;
  /** Defaults to `published`. */
  status?: ContentStatus;
  /** Last substantive update, `YYYY-MM-DD`. */
  updated?: string;
  /** Series slug (kebab-case) grouping ordered posts. */
  series?: string;
  /** 1-based position within `series`; required when `series` is set. */
  seriesOrder?: number;
  /** BibTeX file names under `public/docs/bibliography/` used by `[@key]` citations. */
  bibliography?: string[];
  kind?: ContentKind;
  difficulty?: ContentDifficulty;
  /** Why this page is a draft (shown to the author in the draft banner). */
  draftReason?: string;
}

/** A parsed content record as produced by the content engine's loader. */
export interface ContentRecord {
  section: ContentSection;
  slug: string;
  /** Site-relative URL without basePath, e.g. `/content/posts/my-post`. */
  url: string;
  frontmatter: ContentFrontmatter;
  /** Raw Markdown body (front matter stripped). */
  body: string;
}

/** Front-matter keys the validator accepts; extend together with the doc. */
export const FRONTMATTER_KEYS: ReadonlyArray<keyof ContentFrontmatter> = [
  'title',
  'date',
  'category',
  'tags',
  'excerpt',
  'status',
  'updated',
  'series',
  'seriesOrder',
  'bibliography',
  'kind',
  'difficulty',
  'draftReason',
];
