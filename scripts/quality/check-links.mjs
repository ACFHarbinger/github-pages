#!/usr/bin/env node
// Link checker for the static export.
//
//   npm run build && npm run quality:links
//   node scripts/quality/check-links.mjs [--external] [--timeout 10000] [--json]
//
// Crawls out/**/*.html (skipping the out/github-pages symlink) and verifies that
// every internal href/src/srcset/poster/og:image target exists as GitHub Pages
// would serve it under basePath /github-pages, and that every #fragment exists
// in its target document. External links are only checked with --external
// (HEAD, then GET on 405/403/501, with a timeout); default runs never touch the
// network. Exits 1 on a broken internal link that is not in the allowlist
// (scripts/quality/links-allowlist.json).

import { existsSync, lstatSync, readFileSync, readdirSync, realpathSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { JSDOM } from 'jsdom';
import {
  DEFAULT_BASE_PATH,
  DEFAULT_SITE_ORIGIN,
  candidateFiles,
  classifyHref,
  documentUrlPath,
  isImplicitFragment,
  parseSrcset,
} from './lib/links.mjs';

const root = process.cwd();
const argv = process.argv.slice(2);
const flag = (name) => argv.includes(`--${name}`);
const option = (name, fallback) => {
  const index = argv.indexOf(`--${name}`);
  return index >= 0 && argv[index + 1] && !argv[index + 1].startsWith('--') ? argv[index + 1] : fallback;
};

const outDir = join(root, option('out', 'out'));
const basePath = option('base-path', DEFAULT_BASE_PATH);
const siteOrigin = option('site-origin', DEFAULT_SITE_ORIGIN);
const timeoutMs = Number(option('timeout', '10000'));
const allowlistPath = join(root, 'scripts', 'quality', 'links-allowlist.json');
const resultsDir = join(root, 'benchmark', 'results');

/** Attributes that point at another resource. `srcset` holds several URLs. */
const SELECTORS = [
  ['a[href]', 'href'],
  ['area[href]', 'href'],
  ['link[href]:not([rel~="preconnect"]):not([rel~="dns-prefetch"])', 'href'],
  ['img[src]', 'src'],
  ['img[srcset]', 'srcset'],
  ['source[src]', 'src'],
  ['source[srcset]', 'srcset'],
  ['script[src]', 'src'],
  ['iframe[src]', 'src'],
  ['video[src]', 'src'],
  ['video[poster]', 'poster'],
  ['audio[src]', 'src'],
  ['track[src]', 'src'],
  ['embed[src]', 'src'],
  ['object[data]', 'data'],
  ['use[href]', 'href'],
  ['image[href]', 'href'],
  ['meta[property="og:image"][content]', 'content'],
  ['meta[property="og:url"][content]', 'content'],
  ['meta[name="twitter:image"][content]', 'content'],
];

/** Every *.html file under out/, without following symlinks (out/github-pages -> .). */
function htmlFiles(directory) {
  const files = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isSymbolicLink()) continue;
    if (entry.isDirectory()) files.push(...htmlFiles(path));
    else if (entry.name.endsWith('.html')) files.push(path);
  }
  return files.sort();
}

function collectAnchors(document) {
  const ids = new Set();
  for (const element of document.querySelectorAll('[id]')) ids.add(element.getAttribute('id'));
  for (const element of document.querySelectorAll('a[name]')) ids.add(element.getAttribute('name'));
  return ids;
}

/**
 * Crawl an export directory and return every broken internal reference.
 * Pure with respect to the network: external URLs are only collected.
 */
export function crawlLinks({ outDir, basePath = DEFAULT_BASE_PATH, siteOrigin = DEFAULT_SITE_ORIGIN }) {
  const realOut = realpathSync(outDir);
  const toRel = (path) => relative(outDir, path).split(sep).join('/');
  /** A real file under out/ reached without traversing a symlink (the symlink only exists locally). */
  const existingFile = (rel) => {
    const path = join(outDir, ...rel.split('/'));
    try {
      return lstatSync(path).isFile() && realpathSync(path) === join(realOut, ...rel.split('/'));
    } catch {
      return false;
    }
  };
  const anchorCache = new Map();
  const anchorsOf = (rel) => {
    if (!anchorCache.has(rel)) {
      anchorCache.set(rel, collectAnchors(new JSDOM(readFileSync(join(outDir, rel), 'utf8')).window.document));
    }
    return anchorCache.get(rel);
  };

  const files = htmlFiles(outDir);
  const problems = [];
  const external = new Map();
  let checked = 0;

  for (const file of files) {
    const source = toRel(file);
    const docUrlPath = documentUrlPath(source, basePath);
    const { document } = new JSDOM(readFileSync(file, 'utf8')).window;
    anchorCache.set(source, collectAnchors(document));
    const baseHref = document.querySelector('base[href]')?.getAttribute('href') ?? undefined;

    for (const [selector, attribute] of SELECTORS) {
      for (const element of document.querySelectorAll(selector)) {
        const value = element.getAttribute(attribute);
        const urls = attribute === 'srcset' ? parseSrcset(value) : [value];
        for (const url of urls) {
          const target = classifyHref(url, docUrlPath, { basePath, siteOrigin, baseHref });
          if (target.kind === 'skip') continue;
          if (target.kind === 'external') {
            if (!external.has(target.url)) external.set(target.url, new Set());
            external.get(target.url).add(source);
            continue;
          }
          checked += 1;
          const problem = { source, url, attribute: `${element.tagName.toLowerCase()}[${attribute}]` };
          if (target.kind === 'outside-base') {
            problems.push({ ...problem, reason: 'outside-base', detail: `root-relative path ${target.pathname} lacks the ${basePath} basePath, so it leaves the site on GitHub Pages` });
            continue;
          }
          const candidates = candidateFiles(target.pathname, basePath);
          const hit = candidates.find(existingFile);
          if (!hit) {
            problems.push({ ...problem, reason: 'missing-file', detail: `no file for ${decodeURI(target.pathname)} (tried ${candidates.join(', ')})` });
            continue;
          }
          if (!isImplicitFragment(target.fragment) && hit.endsWith('.html') && !anchorsOf(hit).has(target.fragment)) {
            problems.push({ ...problem, reason: 'missing-fragment', detail: `#${target.fragment} not found in ${hit}` });
          }
        }
      }
    }
  }
  return { documents: files.length, checked, problems, external };
}

function loadAllowlist() {
  if (!existsSync(allowlistPath)) return [];
  return JSON.parse(readFileSync(allowlistPath, 'utf8')).entries ?? [];
}

function isAllowed(problem, allowlist) {
  return allowlist.find((entry) => entry.source === problem.source && entry.url === problem.url && (!entry.reason || entry.reason === problem.reason));
}

async function checkExternal(url) {
  const attempt = async (method) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, { method, redirect: 'follow', signal: controller.signal, headers: { 'user-agent': 'static-link-checker' } });
      if (method === 'GET') await response.body?.cancel();
      return response.status;
    } finally {
      clearTimeout(timer);
    }
  };
  try {
    let status = await attempt('HEAD');
    if ([403, 405, 501].includes(status)) status = await attempt('GET');
    return { url, status, ok: status < 400 };
  } catch (error) {
    return { url, status: 0, ok: false, error: error.name === 'AbortError' ? `timeout after ${timeoutMs} ms` : error.message };
  }
}

async function mapLimit(items, limit, fn) {
  const results = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const index = next;
      next += 1;
      results[index] = await fn(items[index]);
    }
  });
  await Promise.all(workers);
  return results;
}

function markdown(report) {
  const problemRows = report.broken.map((item) => `| \`${item.source}\` | \`${item.url}\` | ${item.reason} | ${item.detail} |`).join('\n');
  const allowedRows = report.allowed.map((item) => `| \`${item.source}\` | \`${item.url}\` | ${item.reason} | ${item.justification} |`).join('\n');
  const externalRows = (report.external ?? []).filter((item) => !item.ok).map((item) => `| ${item.url} | ${item.status || item.error} |`).join('\n');
  return [
    '# Link check',
    '',
    `Generated: ${report.generatedAt}  `,
    `Overall: **${report.passed ? 'PASS' : 'FAIL'}**`,
    '',
    `Scanned ${report.documents} HTML documents and ${report.checked} internal references (${report.externalCount} external URLs ${report.external ? 'checked' : 'not checked; use --external'}).`,
    '',
    '## Broken internal references',
    '',
    report.broken.length ? `| Source | URL | Reason | Detail |\n| --- | --- | --- | --- |\n${problemRows}` : 'None.',
    '',
    '## Allowlisted (pre-existing, justified)',
    '',
    report.allowed.length ? `| Source | URL | Reason | Justification |\n| --- | --- | --- | --- |\n${allowedRows}` : 'None.',
    '',
    ...(report.external ? ['## External failures', '', externalRows ? `| URL | Status |\n| --- | --- |\n${externalRows}` : 'None.', ''] : []),
  ].join('\n');
}

async function main() {
  if (!existsSync(outDir)) throw new Error(`${outDir} is missing: run \`npm run build\` first.`);
  const allowlist = loadAllowlist();
  const { documents, checked, problems, external } = crawlLinks({ outDir, basePath, siteOrigin });

  const broken = [];
  const allowed = [];
  for (const problem of problems) {
    const entry = isAllowed(problem, allowlist);
    if (entry) allowed.push({ ...problem, justification: entry.justification });
    else broken.push(problem);
  }
  const stale = allowlist.filter((entry) => !problems.some((problem) => problem.source === entry.source && problem.url === entry.url));

  let externalResults;
  if (flag('external')) {
    externalResults = await mapLimit([...external.keys()].sort(), 8, checkExternal);
    for (const result of externalResults) result.sources = [...external.get(result.url)];
  }

  const report = {
    generatedAt: new Date().toISOString(),
    basePath,
    documents,
    checked,
    externalCount: external.size,
    broken,
    allowed,
    staleAllowlist: stale,
    external: externalResults,
    passed: broken.length === 0,
  };
  await mkdir(resultsDir, { recursive: true });
  await writeFile(join(resultsDir, 'links.json'), `${JSON.stringify(report, null, 2)}\n`);
  await writeFile(join(resultsDir, 'links.md'), markdown(report));

  if (flag('json')) console.log(JSON.stringify(report, null, 2));
  else {
    console.log(`Scanned ${documents} documents, ${checked} internal references, ${external.size} external URLs${flag('external') ? ' (checked)' : ' (skipped; pass --external)'}.`);
    for (const item of broken) console.log(`BROKEN  ${item.source}  ${item.attribute}=${item.url}  [${item.reason}] ${item.detail}`);
    if (allowed.length) console.log(`${allowed.length} allowlisted pre-existing problem(s); see scripts/quality/links-allowlist.json.`);
    for (const entry of stale) console.log(`STALE ALLOWLIST ENTRY (now fixed; remove it): ${entry.source} ${entry.url}`);
    for (const result of externalResults ?? []) if (!result.ok) console.log(`EXTERNAL ${result.status || result.error}  ${result.url}`);
    console.log(report.passed ? 'Links: PASS' : `Links: FAIL (${broken.length} broken internal reference(s))`);
  }
  if (!report.passed) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
