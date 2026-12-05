#!/usr/bin/env node
// Route-level payload report for the static export.
//
//   npm run build && npm run quality:payload
//
// Prints aggregate JavaScript, CSS, and the largest asset against the
// 2026-08-08 baseline and the pre-change measurement. Also lists, per route,
// the JS, CSS, and media that route's HTML references. Never fails the run:
// budgets stay in benchmark/budgets.mjs and benchmark/measure.mjs.

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { documentUrlPath } from './lib/links.mjs';
import {
  aggregateExport,
  comparisonRows,
  formatDecimal,
  isAssetException,
  largestAssets,
  loadedReferencesFromHtml,
  referencedBytes,
} from './lib/payload.mjs';

const root = process.cwd();
const output = path.join(root, 'out');
const resultsDir = path.join(root, 'benchmark', 'results');

function walk(directory) {
  const files = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (entry.isSymbolicLink()) continue;
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...walk(full));
    else files.push(full);
  }
  return files;
}

function loadJson(file) {
  return JSON.parse(readFileSync(file, 'utf8'));
}

function markdownTable(rows) {
  const header = ['| Metric | 2026-08-08 baseline | Before | After |', '| --- | ---: | ---: | ---: |'];
  const body = rows.map((row) => `| ${row.label} | ${row.baseline} | ${row.before} | ${row.after} |`);
  return [...header, ...body].join('\n');
}

async function main() {
  if (!existsSync(output)) throw new Error('out/ is missing; run npm run build first');
  const baseline = loadJson(path.join(root, 'benchmark', 'payload-baseline.json'));
  const before = loadJson(path.join(root, 'benchmark', 'payload-before.json'));
  const exceptions = loadJson(path.join(root, 'benchmark', 'asset-exceptions.json')).exceptions ?? [];
  const all = walk(output).map((file) => ({
    path: path.relative(output, file).split(path.sep).join('/'),
    bytes: statSync(file).size,
  }));
  const totals = aggregateExport(all);
  const largest = largestAssets(all, exceptions);
  const after = {
    javascriptBytes: totals.javascriptBytes,
    cssBytes: totals.cssBytes,
    largestAssetBytes: largest.largest?.bytes ?? 0,
  };
  const rows = comparisonRows(before, after, baseline);
  const filesByPath = new Map(all.map((file) => [file.path, file.bytes]));
  const htmlFiles = all.filter((file) => file.path.endsWith('.html'));
  const routes = [];
  for (const file of htmlFiles) {
    const html = await readFile(path.join(output, file.path), 'utf8');
    const docPath = documentUrlPath(file.path);
    const referenced = referencedBytes(loadedReferencesFromHtml(html), filesByPath, docPath);
    routes.push({ route: docPath, file: file.path, ...referenced });
  }
  routes.sort((a, b) => b.mediaBytes - a.mediaBytes || b.javascriptBytes - a.javascriptBytes || a.route.localeCompare(b.route));
  const derivativeRoutes = routes.filter((route) => route.mediaBytes > 0).slice(0, 20);
  const routeRows = derivativeRoutes.map((route) => (
    `| \`${route.route}\` | ${formatDecimal(route.javascriptBytes, 'kB')} | ${formatDecimal(route.cssBytes, 'kB')} | ${formatDecimal(route.mediaBytes, 'kB')} |`
  ));
  const largestRows = [...all].sort((a, b) => b.bytes - a.bytes).slice(0, 8).map((file) => {
    const flag = isAssetException(file.path, exceptions) ? ' (exception)' : '';
    return `| \`${file.path}\`${flag} | ${formatDecimal(file.bytes, 'MB')} |`;
  });
  const manifestPath = path.join(root, 'public', 'media', 'derivatives', 'manifest.json');
  let savings = '';
  if (existsSync(manifestPath)) {
    const manifest = loadJson(manifestPath);
    const original = manifest.images.reduce((sum, image) => sum + image.sourceBytes, 0);
    const derived = manifest.images.reduce((sum, image) => sum + image.variants.reduce((inner, variant) => inner + variant.bytes, 0), 0);
    savings = [
      '',
      '## Licensed originals',
      '',
      `${manifest.images.length} originals (${formatDecimal(original, 'MB')}) stay in the repo and are not copied into \`out/\`. The export ships ${manifest.images.reduce((sum, image) => sum + image.variants.length, 0)} derivatives (${formatDecimal(derived, 'MB')}).`,
      '',
    ].join('\n');
  }
  const md = [
    '# Route payload',
    '',
    `Generated: ${new Date().toISOString()}`,
    '',
    'Decimal MB and kB, matching the wording of the 2026-08-08 baseline. JavaScript and CSS are every `.js` and `.css` file in `out/` (lazy chunks included). The largest asset is the single biggest file, exceptions included.',
    '',
    '## Aggregate',
    '',
    markdownTable(rows),
    '',
    `Largest file: \`${largest.largest?.path ?? 'none'}\` (${largest.largest ? formatDecimal(largest.largest.bytes, 'MB') : '0'}).`,
    `Largest file outside the exception list: \`${largest.largestCounted?.path ?? 'none'}\` (${largest.largestCounted ? formatDecimal(largest.largestCounted.bytes, 'MB') : '0'}).`,
    '',
    '## Largest files',
    '',
    '| Path | Size |',
    '| --- | ---: |',
    ...largestRows,
    savings,
    `## Routes with the most referenced media (${derivativeRoutes.length} shown)`,
    '',
    'Bytes are files the route references from scripts, stylesheets, and img/srcset/poster. Every srcset candidate is counted. Download links, including the dissertation PDF, are not. Shared chunks appear on every route that loads them.',
    '',
    '| Route | Referenced JS | Referenced CSS | Referenced media |',
    '| --- | ---: | ---: | ---: |',
    ...routeRows,
    '',
    `${routes.length} HTML documents walked. Full per-route numbers are in \`payload.json\`.`,
    '',
  ].join('\n');
  const json = {
    generatedAt: new Date().toISOString(),
    baseline,
    before,
    after: { ...after, largestAssetPath: largest.largest?.path ?? null, ...totals },
    largest,
    exceptions,
    routes,
  };
  await mkdir(resultsDir, { recursive: true });
  await writeFile(path.join(resultsDir, 'payload.md'), md);
  await writeFile(path.join(resultsDir, 'payload.json'), `${JSON.stringify(json, null, 2)}\n`);
  console.log(md);
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
