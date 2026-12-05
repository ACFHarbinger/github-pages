/**
 * Typed project / case-study records (DOC5).
 *
 * The explorer and the case-study template both consume this shape. It is
 * JSON-serializable so a server component can pass it to the client explorer
 * without a runtime API. Numbers belong only in `visualization` or in a
 * metric whose `kind` is `measured` and whose `source` says where the number
 * came from. Descriptive copy must stay faithful to the project card or the
 * draft write-up; do not invent results.
 */

export const PROJECT_CHAPTER_ROLES = [
  'problem',
  'constraints',
  'approach',
  'architecture',
  'experiment',
  'outcome',
  'limitations',
  'related',
] as const;

export type ProjectChapterRole = (typeof PROJECT_CHAPTER_ROLES)[number];

export const PROJECT_VIEWS = ['bento', 'list', 'table'] as const;
export type ProjectView = (typeof PROJECT_VIEWS)[number];

export interface ProjectLink {
  label: string;
  href: string;
}

export interface ProjectMetric {
  label: string;
  value: string;
  /** `measured` is a number or score taken from `source`. Anything else is `descriptive`. */
  kind: 'measured' | 'descriptive';
  /** Required when `kind` is `measured`: a page, DOI, or file the value comes from. */
  source?: string;
  note?: string;
}

export type ProjectMedia =
  | { kind: 'image'; src: string; alt: string; caption?: string }
  | { kind: 'document'; href: string; label: string; caption?: string };

export interface ProjectChapter {
  /** Unique within the project. Also the in-page anchor for this block. */
  id: string;
  title: string;
  role: ProjectChapterRole;
  /** Short text that stands on its own if the long-form article is not read. */
  summary: string;
  /** Heading id in the Markdown article, when the long-form text lives there. */
  anchor?: string;
}

export interface ProjectVisualizationPoint {
  label: string;
  value: number;
  /** Where the number comes from. Required so a chart cannot invent a score. */
  source: string;
}

export interface ProjectVisualization {
  title: string;
  /** Plain-language reading of the series. The table is the accessible form. */
  summary: string;
  points: ProjectVisualizationPoint[];
}

/**
 * One project in the build-generated catalog.
 * `writeupHref` is set only when `app/content/projects/<id>.md` exists.
 */
export interface ProjectRecord {
  id: string;
  title: string;
  excerpt: string;
  /** Group on the projects page, e.g. "AI Research". */
  category: string;
  technologies: string[];
  outcomes: string[];
  metrics: ProjectMetric[];
  media: ProjectMedia[];
  related: ProjectLink[];
  links: ProjectLink[];
  chapters: ProjectChapter[];
  /** Ordered steps for the text architecture diagram. Empty when unpublished. */
  architecture: string[];
  visualization?: ProjectVisualization;
  /** Site-relative Markdown write-up. Drafts stay drafts. */
  writeupHref?: string;
  /** True when the write-up is a draft page about the author's own work. */
  isDraft: boolean;
}

/** Authoring form of a record, before the build attaches write-up links. */
export interface ProjectInput extends Omit<ProjectRecord, 'isDraft' | 'writeupHref'> {
  /** Markdown slug under `app/content/projects`, when a draft write-up exists. */
  writeupSlug?: string;
}
