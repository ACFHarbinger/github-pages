// Pure helpers for the static-export payload report.
//
// Aggregate JavaScript, CSS, and the largest file are whole-export sums (the
// same definitions as benchmark/measure.mjs). Per-route figures are the files
// that route's HTML references, counted once per route.

import { candidateFiles, classifyHref, parseSrcset } from './links.mjs';

export function normalizePath(filePath) {
  return String(filePath).split('\\').join('/');
}

export function isAssetException(filePath, exceptions) {
  const normalized = normalizePath(filePath);
  return exceptions.some((item) => normalizePath(item.path) === normalized);
}

export function aggregateExport(files) {
  let javascriptBytes = 0;
  let cssBytes = 0;
  let exportBytes = 0;
  for (const file of files) {
    exportBytes += file.bytes;
    if (file.path.endsWith('.js')) javascriptBytes += file.bytes;
    else if (file.path.endsWith('.css')) cssBytes += file.bytes;
  }
  return { files: files.length, exportBytes, javascriptBytes, cssBytes };
}

/** Largest file, and the largest file that is not a documented exception. */
export function largestAssets(files, exceptions = []) {
  const sorted = [...files].sort((a, b) => b.bytes - a.bytes || a.path.localeCompare(b.path));
  const largest = sorted[0] ?? null;
  const counted = sorted.find((file) => !isAssetException(file.path, exceptions)) ?? null;
  return {
    largest: largest ? { ...largest, exception: isAssetException(largest.path, exceptions) } : null,
    largestCounted: counted,
  };
}

export function payloadDelta(actual, baseline) {
  const field = (key) => {
    const base = baseline[key];
    const value = actual[key];
    return {
      actual: value,
      baseline: base,
      delta: value - base,
      ratio: base ? value / base : null,
    };
  };
  return {
    javascriptBytes: field('javascriptBytes'),
    cssBytes: field('cssBytes'),
    largestAssetBytes: field('largestAssetBytes'),
  };
}

const MEDIA_EXT = /\.(?:png|jpe?g|gif|webp|avif|svg|mp4|webm|pdf|wasm|woff2?|ttf|otf)$/i;

/**
 * Files a document actually loads: scripts, stylesheets, and image/video
 * sources. Anchor hrefs (the dissertation PDF, the workshop poster) are
 * downloads, not part of the route payload.
 */
export function loadedReferencesFromHtml(html) {
  const urls = new Set();
  const source = String(html ?? '');
  const add = (value) => {
    const trimmed = String(value ?? '').trim();
    if (trimmed) urls.add(trimmed);
  };
  for (const match of source.matchAll(/<script\b[^>]*>/gi)) {
    const src = match[0].match(/\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
    add(src?.[1] ?? src?.[2]);
  }
  for (const match of source.matchAll(/<link\b[^>]*>/gi)) {
    const tag = match[0];
    const stylesheet = /\brel\s*=\s*(?:"stylesheet"|'stylesheet')/i.test(tag);
    if (!stylesheet) continue;
    const href = tag.match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
    add(href?.[1] ?? href?.[2]);
  }
  for (const match of source.matchAll(/<(?:img|source|video|audio)\b[^>]*>/gi)) {
    const tag = match[0];
    const src = tag.match(/\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
    add(src?.[1] ?? src?.[2]);
    const srcset = tag.match(/\bsrcset\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
    if (srcset) for (const url of parseSrcset(srcset[1] ?? srcset[2] ?? '')) urls.add(url);
    const poster = tag.match(/\bposter\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
    add(poster?.[1] ?? poster?.[2]);
  }
  return [...urls];
}

/** URLs from src, href, and srcset. Order is not significant. */
export function referencesFromHtml(html) {
  const urls = new Set();
  const source = String(html ?? '');
  for (const match of source.matchAll(/\b(?:src|href)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) {
    const value = (match[1] ?? match[2] ?? '').trim();
    if (value) urls.add(value);
  }
  for (const match of source.matchAll(/\bsrcset\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) {
    for (const url of parseSrcset(match[1] ?? match[2] ?? '')) urls.add(url);
  }
  return [...urls];
}

/**
 * Bytes of JS, CSS, and media files one document references.
 * `filesByPath` maps export-relative paths to byte sizes.
 */
export function referencedBytes(urls, filesByPath, docPath) {
  const seen = new Set();
  const totals = { javascriptBytes: 0, cssBytes: 0, mediaBytes: 0 };
  for (const url of urls) {
    const classified = classifyHref(url, docPath);
    if (classified.kind !== 'internal') continue;
    const rel = candidateFiles(classified.pathname).find((candidate) => filesByPath.has(candidate));
    if (!rel || seen.has(rel)) continue;
    seen.add(rel);
    const bytes = filesByPath.get(rel);
    if (rel.endsWith('.js')) totals.javascriptBytes += bytes;
    else if (rel.endsWith('.css')) totals.cssBytes += bytes;
    else if (MEDIA_EXT.test(rel)) totals.mediaBytes += bytes;
  }
  return { ...totals, files: seen.size };
}

export function formatDecimal(bytes, unit) {
  if (unit === 'MB') return `${(bytes / 1_000_000).toFixed(3)} MB`;
  if (unit === 'kB') return `${(bytes / 1000).toFixed(1)} kB`;
  return `${bytes} B`;
}

export function comparisonRows(before, after, baseline) {
  const metrics = [
    ['JavaScript', 'javascriptBytes', 'MB'],
    ['CSS', 'cssBytes', 'kB'],
    ['Largest asset', 'largestAssetBytes', 'MB'],
  ];
  return metrics.map(([label, key, unit]) => ({
    label,
    baseline: formatDecimal(baseline[key], unit),
    before: formatDecimal(before[key], unit),
    after: formatDecimal(after[key], unit),
    versusBaseline: after[key] - baseline[key],
    versusBefore: after[key] - before[key],
  }));
}
