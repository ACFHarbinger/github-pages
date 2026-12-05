#!/usr/bin/env node
/**
 * Build-time notebook export for the notebook viewer (/lab/notebooks/<name>).
 *
 *   node scripts/notebooks/export.mjs
 *
 * Reads the allowlist in scripts/notebooks/manifest.json; only notebooks
 * listed there are exported. Each entry's `source` is a path under notebooks/
 * (read-only input: this script never writes there). For each notebook it
 * writes:
 *   public/data/notebooks/<name>.json      sanitized cells (see convert.mjs)
 *   public/data/notebooks/<name>/*.png     image outputs
 *   public/data/notebooks/index.json       list of exported notebooks
 *
 * The outputs are committed, so `npm run build` never depends on this script
 * or on notebooks/ being present. Re-run it after a notebook changes and review
 * the diff (outputs from the author's notebooks are shown as drafts pending
 * review, with a banner and noindex). A missing or invalid notebook is skipped
 * with a warning and the script still exits 0, keeping any previously exported
 * files for it; pass --strict to exit 1 instead.
 *
 * Manifest entry: { "name": "kebab-case", "source": "notebooks/x.ipynb",
 *   "title": "...", "description": "...", "draftReason": "...",
 *   "imageAlt": { "<cellIndex>-<outputIndex>": "alt text" } }
 */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { convertNotebook, indexEntry } from './convert.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const strict = process.argv.includes('--strict');
const manifestPath = path.join(root, 'scripts/notebooks/manifest.json');
const outDir = path.join(root, 'public/data/notebooks');
const notebooksDir = path.join(root, 'notebooks');

function warn(msg) {
  console.warn(`[notebooks] ${msg}`);
  if (strict) process.exitCode = 1;
}

async function main() {
  if (!existsSync(manifestPath)) {
    warn('No manifest found; nothing to export.');
    return;
  }
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const entries = Array.isArray(manifest.notebooks) ? manifest.notebooks : [];
  mkdirSync(outDir, { recursive: true });
  const index = [];

  for (const entry of entries) {
    const src = path.resolve(root, String(entry.source ?? ''));
    if (!src.startsWith(notebooksDir + path.sep) || !src.endsWith('.ipynb')) {
      warn(`${entry.name}: source must be an .ipynb file under notebooks/; skipped.`);
      continue;
    }
    const jsonPath = path.join(outDir, `${entry.name}.json`);
    if (!existsSync(src)) {
      warn(`${entry.name}: ${entry.source} not found; keeping any previous export.`);
      if (existsSync(jsonPath)) index.push(indexEntry(JSON.parse(readFileSync(jsonPath, 'utf8'))));
      continue;
    }
    try {
      const nb = JSON.parse(readFileSync(src, 'utf8'));
      const { doc, images } = await convertNotebook(nb, { ...entry, sourcePath: entry.source });
      const imgDir = path.join(outDir, entry.name);
      if (existsSync(imgDir)) rmSync(imgDir, { recursive: true });
      if (images.length > 0) mkdirSync(imgDir, { recursive: true });
      for (const img of images) writeFileSync(path.join(imgDir, img.file), img.data);
      writeFileSync(jsonPath, `${JSON.stringify(doc)}\n`);
      index.push(indexEntry(doc));
      console.log(`[notebooks] ${entry.name}: ${doc.stats.cells} cells, ${doc.stats.images} images -> public/data/notebooks/${entry.name}.json`);
    } catch (err) {
      warn(`${entry.name}: ${err instanceof Error ? err.message : String(err)}; skipped.`);
      if (existsSync(jsonPath)) index.push(indexEntry(JSON.parse(readFileSync(jsonPath, 'utf8'))));
    }
  }
  writeFileSync(path.join(outDir, 'index.json'), `${JSON.stringify({ notebooks: index }, null, 2)}\n`);
}

main().catch((err) => {
  console.error('[notebooks] export failed:', err);
  process.exitCode = strict ? 1 : 0;
});
