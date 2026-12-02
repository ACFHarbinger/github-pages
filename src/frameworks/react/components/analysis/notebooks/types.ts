/**
 * Shape of the sanitized notebook JSON written by scripts/notebooks/export.mjs
 * to public/data/notebooks/<name>.json (and the list in index.json).
 * Every HTML string here was sanitized at export time with rehype-sanitize.
 */

export type CodeToken = [text: string, color?: string];

export type NotebookOutput =
  | { type: 'stream'; name: 'stdout' | 'stderr'; text: string; truncated?: boolean }
  | { type: 'text'; text: string }
  | { type: 'image'; src: string; alt: string; width?: number; height?: number }
  | { type: 'html'; html: string }
  | { type: 'error'; ename: string; evalue: string; traceback: string }
  | { type: 'omitted'; reason: string };

export type NotebookCell =
  | { type: 'markdown'; html: string }
  | { type: 'raw'; text: string }
  | {
      type: 'code';
      index: number;
      executionCount: number | null;
      source: string;
      tokens: CodeToken[][];
      outputs: NotebookOutput[];
    };

export interface NotebookStats {
  cells: number;
  codeCells: number;
  markdownCells: number;
  outputs: number;
  images: number;
  errors: number;
  dropped: number;
}

export interface NotebookDoc {
  name: string;
  title: string;
  description: string;
  /** Always 'draft': notebooks are the author's own work, pending review. */
  status: 'draft';
  draftReason: string;
  sourcePath: string;
  language: string;
  codeTheme: string;
  stats: NotebookStats;
  cells: NotebookCell[];
}

export interface NotebookIndexEntry {
  name: string;
  title: string;
  description: string;
  status: 'draft';
  stats: NotebookStats;
}

export interface NotebookIndex {
  notebooks: NotebookIndexEntry[];
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Light structural check for index.json fetched at runtime. */
export function parseNotebookIndex(input: unknown): NotebookIndex {
  if (!isRecord(input) || !Array.isArray(input.notebooks)) throw new Error('The notebook index is malformed.');
  const notebooks = input.notebooks.filter(
    (n): n is NotebookIndexEntry =>
      isRecord(n) && typeof n.name === 'string' && /^[a-z0-9-]+$/.test(n.name) && typeof n.title === 'string' && isRecord(n.stats),
  );
  return { notebooks };
}
