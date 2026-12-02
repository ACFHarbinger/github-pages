#!/usr/bin/env node
// Lighthouse category scores for a served static export, checked against
// benchmark/lighthouse-budgets.json.
//
//   npm run build && npm run quality:lighthouse
//   node scripts/quality/lighthouse.mjs [--routes /,/lab] [--preset mobile|desktop] [--port 4309] [--runs 1]
//
// - Serves out/ with the GitHub-Pages-like server (scripts/quality/lib/static-server.mjs)
//   unless LIGHTHOUSE_BASE_URL is set (e.g. http://localhost:4309/github-pages).
// - Launches Chromium from CHROME_PATH, defaulting to the cached Playwright build
//   (~/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome). No download, no
//   network access beyond the local server.
// - Routes come from --routes (comma-separated) or the budgets file.
// - With --runs N > 1, each route is audited N times and the median score is used
//   (Lighthouse performance varies a few points between runs).
// - Writes benchmark/results/lighthouse.{json,md} (gitignored) and exits 1 when a
//   score is below its threshold. Lighthouse failures (Chrome missing, crash) exit 2.

import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = process.cwd();
const CATEGORIES = ['performance', 'accessibility', 'best-practices', 'seo'];
const DEFAULT_CHROME = join(homedir(), '.cache', 'ms-playwright', 'chromium-1255', 'chrome-linux64', 'chrome');

const argv = process.argv.slice(2);
const option = (name, fallback) => {
  const index = argv.indexOf(`--${name}`);
  return index >= 0 && argv[index + 1] && !argv[index + 1].startsWith('--') ? argv[index + 1] : fallback;
};

/** Thresholds for one route: defaults overridden by the route entry. Scores are 0-100. */
export function thresholdsFor(budgets, path) {
  const route = budgets.routes.find((entry) => entry.path === path);
  return { ...budgets.defaults, ...(route?.thresholds ?? {}) };
}

/** Median of a non-empty list of numbers. */
export function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

/** Compare scores (0-100, null when Lighthouse could not score) with thresholds. */
export function evaluate(scores, thresholds) {
  return CATEGORIES.map((category) => {
    const score = scores[category];
    const min = thresholds[category];
    const status = min === undefined || min === null ? 'INFO' : score === null ? 'FAIL' : score >= min ? 'PASS' : 'FAIL';
    return { category, score, min: min ?? null, status };
  });
}

function markdown(report) {
  const lines = [
    '# Lighthouse',
    '',
    `Generated: ${report.generated}  `,
    `Lighthouse ${report.lighthouseVersion}, preset \`${report.preset}\`, ${report.runs} run(s) per route (median), Chrome: \`${report.chrome}\`  `,
    `Overall: **${report.ok ? 'PASS' : 'FAIL'}**`,
    '',
    'Scores are 0-100; thresholds come from benchmark/lighthouse-budgets.json.',
    '',
    '| Route | Performance | Accessibility | Best practices | SEO | LCP | TBT | CLS | Status |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |',
  ];
  for (const route of report.routes) {
    if (route.error) {
      lines.push(`| \`${route.path}\` | — | — | — | — | — | — | — | ERROR: ${route.error} |`);
      continue;
    }
    const cell = (category) => {
      const result = route.results.find((entry) => entry.category === category);
      const score = result.score === null ? 'n/a' : String(result.score);
      return result.min === null ? score : `${score} (≥${result.min})${result.status === 'FAIL' ? ' ✗' : ''}`;
    };
    const status = route.results.some((entry) => entry.status === 'FAIL') ? 'FAIL' : 'PASS';
    const metrics = route.metrics;
    lines.push(
      `| \`${route.path}\` | ${cell('performance')} | ${cell('accessibility')} | ${cell('best-practices')} | ${cell('seo')} | ${metrics.lcp} | ${metrics.tbt} | ${metrics.cls} | ${status} |`,
    );
  }
  const failing = report.routes.flatMap((route) => (route.failedAudits ?? []).map((audit) => `- \`${route.path}\` ${audit}`));
  if (failing.length) {
    lines.push('', '## Failing accessibility / best-practices / SEO audits', '', ...failing);
  }
  if (report.notes.length) lines.push('', '## Notes', '', ...report.notes.map((note) => `- ${note}`));
  return `${lines.join('\n')}\n`;
}

function summarise(lhr) {
  const scores = {};
  for (const category of CATEGORIES) {
    const score = lhr.categories[category]?.score;
    scores[category] = typeof score === 'number' ? Math.round(score * 100) : null;
  }
  const audit = (id) => lhr.audits[id]?.displayValue ?? '—';
  const failedAudits = [];
  for (const category of ['accessibility', 'best-practices', 'seo']) {
    for (const ref of lhr.categories[category]?.auditRefs ?? []) {
      const result = lhr.audits[ref.id];
      if (ref.weight > 0 && result && result.score !== null && result.score < 1) failedAudits.push(`${category}: ${ref.id} (${result.title})`);
    }
  }
  return {
    scores,
    metrics: { lcp: audit('largest-contentful-paint'), tbt: audit('total-blocking-time'), cls: audit('cumulative-layout-shift') },
    failedAudits,
    runtimeError: lhr.runtimeError?.message,
  };
}

async function main() {
  const budgetsPath = join(ROOT, 'benchmark', 'lighthouse-budgets.json');
  const budgets = JSON.parse(await readFile(budgetsPath, 'utf8'));
  const routes = (option('routes', '') || '').split(',').map((route) => route.trim()).filter(Boolean);
  const paths = routes.length ? routes : budgets.routes.map((route) => route.path);
  const preset = option('preset', budgets.preset ?? 'mobile');
  const runs = Math.max(1, Number(option('runs', budgets.runs ?? 1)));
  const chromePath = process.env.CHROME_PATH || DEFAULT_CHROME;

  if (!existsSync(chromePath)) {
    console.error(`Chrome not found at ${chromePath}. Set CHROME_PATH (see docs/QUALITY.md).`);
    process.exitCode = 2;
    return;
  }

  let lighthouse;
  let chromeLauncher;
  try {
    lighthouse = (await import('lighthouse')).default;
    chromeLauncher = await import('chrome-launcher');
  } catch (error) {
    console.error(`Cannot load lighthouse/chrome-launcher (${error.message}). Run \`npm install\`.`);
    process.exitCode = 2;
    return;
  }

  let server;
  let baseUrl = process.env.LIGHTHOUSE_BASE_URL?.replace(/\/$/, '');
  if (!baseUrl) {
    const { startStaticServer } = await import('./lib/static-server.mjs');
    server = await startStaticServer({ outDir: join(ROOT, 'out'), port: Number(option('port', process.env.QUALITY_PORT ?? 4309)) });
    baseUrl = server.baseUrl;
  }

  const chrome = await chromeLauncher.launch({
    chromePath,
    chromeFlags: ['--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'],
  });
  const config = preset === 'desktop' ? (await import('lighthouse/core/config/desktop-config.js')).default : undefined;
  const { default: pkg } = await import('lighthouse/package.json', { with: { type: 'json' } });

  const report = {
    generated: new Date().toISOString(),
    lighthouseVersion: pkg.version,
    preset,
    runs,
    chrome: chromePath.replace(homedir(), '~'),
    baseUrl: baseUrl.replace(/^https?:\/\/[^/]+/, ''),
    routes: [],
    notes: budgets.notes ?? [],
    ok: true,
  };

  try {
    for (const path of paths) {
      const url = `${baseUrl}${path === '/' ? '/' : path}`;
      process.stdout.write(`Lighthouse ${path} ... `);
      try {
        const samples = [];
        for (let run = 0; run < runs; run += 1) {
          const result = await lighthouse(url, { port: chrome.port, output: 'json', logLevel: 'error', onlyCategories: CATEGORIES }, config);
          samples.push(summarise(result.lhr));
        }
        const scores = {};
        for (const category of CATEGORIES) {
          const values = samples.map((sample) => sample.scores[category]).filter((value) => value !== null);
          scores[category] = values.length ? Math.round(median(values)) : null;
        }
        const last = samples[samples.length - 1];
        const results = evaluate(scores, thresholdsFor(budgets, path));
        if (results.some((entry) => entry.status === 'FAIL')) report.ok = false;
        report.routes.push({ path, scores, results, metrics: last.metrics, failedAudits: last.failedAudits, runtimeError: last.runtimeError });
        console.log(CATEGORIES.map((category) => `${category} ${scores[category] ?? 'n/a'}`).join(', '));
      } catch (error) {
        report.ok = false;
        report.routes.push({ path, error: String(error.message ?? error).split('\n')[0] });
        console.log(`error: ${error.message}`);
      }
    }
  } finally {
    await chrome.kill();
    await server?.close();
  }

  const resultsDir = join(ROOT, 'benchmark', 'results');
  await mkdir(resultsDir, { recursive: true });
  await writeFile(join(resultsDir, 'lighthouse.json'), `${JSON.stringify(report, null, 2)}\n`);
  const md = markdown(report);
  await writeFile(join(resultsDir, 'lighthouse.md'), md);
  console.log(`\n${md}`);
  if (!report.ok) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error);
    process.exitCode = 2;
  });
}
