#!/usr/bin/env node
// Bundle-size report from the Next.js build manifests.
//
//   npm run build && npm run quality:bundle [-- --top 15] [-- --json]
//
// Prints a Markdown table of per-route first-load JS (every app route), the
// largest chunks shared between routes, and the largest lazily loaded chunks
// (dynamic imports such as 3D or demo bundles), comparing against
// benchmark/baseline.json when it has a `firstLoad` key. Browserless and
// deterministic; writes benchmark/results/bundle.{md,json}. Never fails the run:
// budgets are enforced by benchmark/budgets.mjs.

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { createSizer, formatDelta, formatKb, loadManifests, measureAll, sharedChunks } from './lib/first-load.mjs';

const root = process.cwd();
const nextDir = join(root, '.next');
const baselinePath = join(root, 'benchmark', 'baseline.json');
const resultsDir = join(root, 'benchmark', 'results');
const argv = process.argv.slice(2);
const topIndex = argv.indexOf('--top');
const top = topIndex >= 0 ? Number(argv[topIndex + 1]) || 10 : 10;

function jsFiles(directory) {
  if (!existsSync(directory)) return [];
  const files = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...jsFiles(path));
    else if (entry.name.endsWith('.js')) files.push(path);
  }
  return files;
}

function main() {
  const manifests = loadManifests(nextDir);
  const sizer = createSizer(nextDir);
  const baseline = existsSync(baselinePath) ? JSON.parse(readFileSync(baselinePath, 'utf8')).firstLoad?.entries ?? {} : {};
  const measurements = measureAll(manifests, sizer).sort((a, b) => a.route.localeCompare(b.route));
  const shared = sharedChunks(measurements, sizer);
  const firstLoadSet = new Set(measurements.flatMap((item) => item.firstLoadFiles));
  for (const files of Object.values(manifests.build.pages)) for (const file of files) firstLoadSet.add(file);
  for (const file of manifests.build.polyfillFiles ?? []) firstLoadSet.add(file);
  const lazy = jsFiles(join(nextDir, 'static', 'chunks'))
    .map((path) => relative(nextDir, path).split(sep).join('/'))
    .filter((file) => !firstLoadSet.has(file))
    .map((file) => ({ file, gzipBytes: sizer.gzip(file), rawBytes: sizer.raw(file) }))
    .sort((a, b) => b.gzipBytes - a.gzipBytes || a.file.localeCompare(b.file));

  const routes = measurements.map((item) => ({
    route: item.route,
    entry: item.entry,
    nextBytes: item.nextBytes,
    firstLoadBytes: item.firstLoadBytes,
    cssBytes: item.cssBytes,
    baselineFirstLoadBytes: baseline[item.entry]?.firstLoadBytes,
  }));
  const removed = Object.keys(baseline).filter((entry) => !routes.some((route) => route.entry === entry));

  const routeRows = routes.map((item) => `| \`${item.route}\` | ${formatKb(item.nextBytes)} | ${formatKb(item.firstLoadBytes)} | ${item.baselineFirstLoadBytes === undefined ? 'new' : formatDelta(item.firstLoadBytes, item.baselineFirstLoadBytes)} | ${formatKb(item.cssBytes)} |`);
  const sharedRows = shared.slice(0, top).map((chunk) => `| \`${chunk.file.replace(/^static\//, '')}\` | ${chunk.routes}/${routes.length} | ${formatKb(chunk.gzipBytes)} | ${formatKb(chunk.rawBytes)} |`);
  const lazyRows = lazy.slice(0, top).map((chunk) => `| \`${chunk.file.replace(/^static\//, '')}\` | ${formatKb(chunk.gzipBytes)} | ${formatKb(chunk.rawBytes)} |`);
  const lazyTotal = lazy.reduce((sum, chunk) => sum + chunk.gzipBytes, 0);

  const md = [
    '# Bundle report',
    '',
    `Generated: ${new Date().toISOString()}  `,
    `Baseline: ${Object.keys(baseline).length ? 'benchmark/baseline.json#firstLoad' : 'none'}`,
    '',
    'gzip -9 sizes in base-1000 kB. *Next* is the number `next build` prints (page entry only); *First load* adds the ancestor layouts, which is what the exported HTML loads.',
    '',
    '## Per-route first-load JS',
    '',
    '| Route | Next | First load | Δ first load vs baseline | CSS |',
    '| --- | ---: | ---: | ---: | ---: |',
    ...routeRows,
    ...(removed.length ? ['', `Routes in the baseline but not in this build: ${removed.map((entry) => `\`${entry}\``).join(', ')}`] : []),
    '',
    `## Largest shared chunks (${Math.min(top, shared.length)} of ${shared.length})`,
    '',
    '| Chunk | Routes | gzip | raw |',
    '| --- | ---: | ---: | ---: |',
    ...sharedRows,
    '',
    `## Largest lazy chunks (${Math.min(top, lazy.length)} of ${lazy.length}, ${formatKb(lazyTotal)} gzip in total)`,
    '',
    'Loaded on demand (dynamic imports such as demo or 3D bundles), so they are not part of any route\'s first load.',
    '',
    '| Chunk | gzip | raw |',
    '| --- | ---: | ---: |',
    ...lazyRows,
    '',
  ].join('\n');

  return { md, json: { generatedAt: new Date().toISOString(), routes, shared: shared.slice(0, top), lazy: lazy.slice(0, top), lazyCount: lazy.length, lazyTotalBytes: lazyTotal, removed } };
}

try {
  const { md, json } = main();
  await mkdir(resultsDir, { recursive: true });
  await writeFile(join(resultsDir, 'bundle.md'), md);
  await writeFile(join(resultsDir, 'bundle.json'), `${JSON.stringify(json, null, 2)}\n`);
  console.log(argv.includes('--json') ? JSON.stringify(json, null, 2) : md);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
