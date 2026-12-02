import { existsSync, readFileSync } from 'fs';
import path from 'path';
import type { NotebookDoc, NotebookIndex } from './types';
import { parseNotebookIndex } from './types';

/**
 * Build-time loaders for the exported notebooks (server components only; uses
 * fs). Missing files return empty results so `next build` never fails when the
 * export step has not been run.
 */
const DATA_DIR = path.join(process.cwd(), 'public', 'data', 'notebooks');

export function listNotebooks(dir = DATA_DIR): NotebookIndex {
  const file = path.join(dir, 'index.json');
  if (!existsSync(file)) return { notebooks: [] };
  try {
    return parseNotebookIndex(JSON.parse(readFileSync(file, 'utf8')));
  } catch {
    return { notebooks: [] };
  }
}

export function loadNotebook(name: string, dir = DATA_DIR): NotebookDoc | null {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name)) return null;
  const file = path.join(dir, `${name}.json`);
  if (!existsSync(file)) return null;
  try {
    const doc = JSON.parse(readFileSync(file, 'utf8')) as NotebookDoc;
    return doc && Array.isArray(doc.cells) && doc.name === name ? doc : null;
  } catch {
    return null;
  }
}
