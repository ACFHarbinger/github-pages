#!/usr/bin/env node
// Per-route first-load JS budgets, derived from the Next.js build manifests.
//
//   npm run build && npm run quality:budgets
//   node benchmark/budgets.mjs --write-baseline   # refresh benchmark/baseline.json#firstLoad
//
// Browserless and deterministic (gzip -9 sizes of files in .next/). Exits 1 when
// a budget fails. Budgets live in benchmark/route-budgets.json; the baseline in
// benchmark/baseline.json (`firstLoad` key). See docs/QUALITY.md.

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  createSizer,
  entryForPath,
  formatDelta,
  formatKb,
  loadManifests,
  measureAll,
  measureEntry,
} from '../scripts/quality/lib/first-load.mjs';

const root = process.cwd();
const nextDir = join(root, '.next');
const outDir = join(root, 'out');
const baselinePath = join(root, 'benchmark', 'baseline.json');
const budgetsPath = join(root, 'benchmark', 'route-budgets.json');
const resultsDir = join(root, 'benchmark', 'results');
const args = new Set(process.argv.slice(2));

const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));

/** First Markdown post (sorted by file name), or undefined on a build without one. */
function firstMarkdownPost() {
  const dir = join(root, 'app', 'content', 'posts');
  if (!existsSync(dir)) return undefined;
  const file = readdirSync(dir).filter((name) => name.endsWith('.md')).sort()[0];
  return file ? `/content/posts/${file.replace(/\.md$/, '')}` : undefined;
}

/** `<script src>` files (minus `nomodule` polyfills) that an exported page actually references. */
function htmlScriptBytes(path, sizer) {
  const candidates = path === '/' ? ['index.html'] : [`${path.slice(1)}.html`, `${path.slice(1)}/index.html`];
  const file = candidates.map((candidate) => join(outDir, candidate)).find((candidate) => existsSync(candidate));
  if (!file) return undefined;
  const html = readFileSync(file, 'utf8');
  const scripts = new Set();
  for (const match of html.matchAll(/<script\b([^>]*)>/gi)) {
    const attrs = match[1];
    if (/\bnomodule\b/i.test(attrs)) continue;
    const src = attrs.match(/\bsrc="([^"]+)"/i)?.[1];
    const local = src?.match(/\/_next\/(static\/.+\.js)$/)?.[1];
    if (local) scripts.add(decodeURIComponent(local));
  }
  return [...scripts].reduce((total, script) => total + sizer.gzip(script), 0);
}

function evaluate(route, measurement, baselineEntry, defaults) {
  const maxFirstLoad = route.maxFirstLoadBytes ?? defaults.maxFirstLoadBytes;
  const maxGrowth = route.maxGrowthRatio ?? defaults.maxGrowthRatio;
  const warnGrowth = route.warnGrowthRatio ?? defaults.warnGrowthRatio;
  const failures = [];
  const warnings = [];
  if (measurement.firstLoadBytes > maxFirstLoad) {
    failures.push(`first load ${formatKb(measurement.firstLoadBytes)} > ${formatKb(maxFirstLoad)} cap`);
  }
  if (baselineEntry && typeof maxGrowth === 'number') {
    for (const [label, key] of [['first load', 'firstLoadBytes'], ['next-printed', 'nextBytes']]) {
      const limit = Math.floor(baselineEntry[key] * (1 + maxGrowth));
      if (measurement[key] > limit) {
        failures.push(`${label} ${formatKb(measurement[key])} > baseline + ${Math.round(maxGrowth * 100)}% (${formatKb(limit)})`);
      }
    }
  }
  if (baselineEntry && typeof warnGrowth === 'number' && measurement.firstLoadBytes > baselineEntry.firstLoadBytes * (1 + warnGrowth)) {
    warnings.push(`first load grew more than ${Math.round(warnGrowth * 100)}% over baseline`);
  }
  const limit = typeof maxGrowth === 'number' && baselineEntry
    ? Math.min(maxFirstLoad, Math.floor(baselineEntry.firstLoadBytes * (1 + maxGrowth)))
    : maxFirstLoad;
  return { status: failures.length ? 'FAIL' : warnings.length ? 'WARN' : 'PASS', failures, warnings, limitBytes: limit };
}

function markdown(report) {
  const rows = report.routes.map((item) => {
    if (!item.measurement) return `| ${item.id} | \`${item.path}\` | — | — | — | — | — | — | ${item.status} | ${item.note} |`;
    const m = item.measurement;
    const b = item.baseline;
    const notes = [...item.failures, ...item.warnings, item.htmlMismatch ?? ''].filter(Boolean).join('; ') || '';
    return `| ${item.id} | \`${item.path}\` → \`${m.route}\` | ${formatKb(m.nextBytes)} | ${formatKb(m.firstLoadBytes)} | ${formatDelta(m.firstLoadBytes, b?.firstLoadBytes)} | ${item.htmlScriptBytes === undefined ? '—' : formatKb(item.htmlScriptBytes)} | ${formatKb(item.limitBytes)} | ${formatKb(m.cssBytes)} | ${item.status} | ${notes} |`;
  });
  const known = report.knownIssues.map((issue) => `- ${issue}`).join('\n') || '- none';
  return `# First-load JS budgets\n\nGenerated: ${report.generatedAt}  \nBaseline: ${report.baselineSource}  \nOverall: **${report.passed ? 'PASS' : 'FAIL'}**\n\nSizes are gzip -9 bytes, base-1000 kB. *Next* is what \`next build\` prints (page entry only). *First load* adds the ancestor layouts, which is what the exported HTML loads; budgets apply to it. *HTML* cross-checks it by summing the \`<script src>\` chunks the exported page references (pure server-component pages skip their page chunk, so it can be slightly lower).\n\n| Budget | Route | Next | First load | Δ vs baseline | HTML | Limit | CSS | Status | Notes |\n| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- |\n${rows.join('\n')}\n\n## Known pre-existing issues (not regressions)\n\n${known}\n`;
}

function knownIssues(baseline) {
  if (!baseline?.checks) return [];
  const labels = {
    initialJs: `Total JavaScript in out/ ${formatKb(baseline.totals.javascriptBytes)} exceeds the 200 kB "initialJs" budget of benchmark/measure.mjs (it sums every chunk, including lazy demo chunks).`,
    initialCss: `Total CSS in out/ ${formatKb(baseline.totals.cssBytes)} exceeds the 80 kB "initialCss" budget of benchmark/measure.mjs.`,
    largest: `Largest asset ${baseline.largest?.[0]?.path} is ${formatKb(baseline.largest?.[0]?.bytes ?? 0)} (budget 1 MB).`,
    homepage: 'Homepage transfer exceeds 2 MB.',
    routes: 'A representative route exceeds 3 MB or is not 200.',
  };
  return Object.entries(baseline.checks).filter(([, ok]) => !ok).map(([key]) => labels[key] ?? key);
}

async function main() {
  const manifests = loadManifests(nextDir);
  const sizer = createSizer(nextDir);
  const baseline = existsSync(baselinePath) ? readJson(baselinePath) : undefined;

  if (args.has('--write-baseline')) {
    if (!baseline) throw new Error('benchmark/baseline.json is missing; copy the baseline benchmark first.');
    const entries = {};
    for (const item of measureAll(manifests, sizer)) {
      entries[item.entry] = { route: item.route, nextBytes: item.nextBytes, firstLoadBytes: item.firstLoadBytes, cssBytes: item.cssBytes };
    }
    baseline.firstLoad = {
      $comment: 'Per-route first-load sizes (gzip -9 bytes) keyed by app-build-manifest entry. Written by `node benchmark/budgets.mjs --write-baseline`. Every other key in this file is a verbatim copy of the swarm baseline benchmark.',
      source: process.env.BASELINE_SOURCE ?? 'local build',
      metric: { nextBytes: 'page entry JS (what next build prints)', firstLoadBytes: 'page entry + ancestor layout JS', cssBytes: 'page entry + layout CSS' },
      entries,
    };
    await writeFile(baselinePath, `${JSON.stringify(baseline, null, 2)}\n`);
    console.log(`Wrote ${Object.keys(entries).length} first-load entries to benchmark/baseline.json`);
    return;
  }

  const config = readJson(budgetsPath);
  const baselineEntries = baseline?.firstLoad?.entries ?? {};
  const routes = config.routes.map((route) => {
    const path = route.path === 'auto:markdown-post' ? firstMarkdownPost() : route.path;
    if (!path) return { ...route, path: route.path, status: 'N/A', note: 'No Markdown post in this build.' };
    const entry = entryForPath(path, manifests.app);
    if (!entry) return { ...route, path, status: 'SKIP', note: 'No app route matches this path in the build manifest.' };
    const measurement = measureEntry(entry, manifests, sizer);
    const baselineEntry = baselineEntries[entry];
    const verdict = evaluate(route, measurement, baselineEntry, config.defaults);
    const htmlBytes = htmlScriptBytes(path, sizer);
    // The manifest also counts page chunks of pure server components that the
    // HTML never loads, so it is an upper bound. Only the opposite is suspicious.
    const htmlMismatch = htmlBytes !== undefined && htmlBytes > measurement.firstLoadBytes
      ? `exported HTML loads more JS (${formatKb(htmlBytes)}) than the manifest predicts`
      : undefined;
    const { firstLoadFiles, ...summary } = measurement;
    return {
      ...route,
      path,
      measurement: { ...summary, files: firstLoadFiles.length },
      baseline: baselineEntry,
      htmlScriptBytes: htmlBytes,
      htmlMismatch,
      ...verdict,
      note: route.note ?? '',
    };
  });

  const report = {
    generatedAt: new Date().toISOString(),
    baselineSource: baseline?.firstLoad?.source ?? 'none (benchmark/baseline.json has no firstLoad key)',
    routes,
    knownIssues: knownIssues(baseline),
    passed: routes.every((route) => route.status !== 'FAIL'),
  };
  await mkdir(resultsDir, { recursive: true });
  await writeFile(join(resultsDir, 'budgets.json'), `${JSON.stringify(report, null, 2)}\n`);
  await writeFile(join(resultsDir, 'budgets.md'), markdown(report));
  console.log(args.has('--json') ? JSON.stringify(report, null, 2) : markdown(report));
  if (!report.passed) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
