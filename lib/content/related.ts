import type { ContentEntry } from './loader';
import { getAllContent } from './loader';
import { markdownToPlainText } from './text';

/**
 * Related records for the "Related reading" block under an article, computed
 * at build time and fully deterministic.
 *
 * Score = metadata score + TEXT_WEIGHT x cosine similarity of TF-IDF vectors.
 * - Metadata: each shared tag 3 (case-insensitive), same category 2, same series 1.
 * - Text: TF-IDF over title, excerpt, tags and the plain-text body (math, code,
 *   demo directives and citations removed), with sublinear term frequency and
 *   smoothed IDF; cosine in [0, 1].
 *
 * A candidate is returned only when it shares metadata (score > 0) or its text
 * similarity reaches MIN_TEXT_SIMILARITY, so unrelated records never fill the
 * slot. Ordering: score desc, published before drafts, newer first, then
 * `section/slug` so equal scores never depend on input order.
 */

export interface RelatedOptions {
  limit?: number;
  /** Include drafts as candidates (default `true`; they still rank below published ones at equal score). */
  includeDrafts?: boolean;
}

/** Weight of the cosine similarity relative to the metadata score. */
export const TEXT_WEIGHT = 6;
/** Minimum cosine for a candidate with no shared metadata to count as related. */
export const MIN_TEXT_SIMILARITY = 0.12;
/** Upper bound on `limit` (the related slot shows 3 to 5 records). */
export const MAX_RELATED = 5;

const STOPWORDS = new Set(
  (
    'a about above after again against all also am an and any are as at be because been before being below between both but by can could did do does doing down during each few for from further had has have having he her here hers herself him himself his how i if in into is it its itself just let me more most my myself no nor not now of off on once only or other our ours ourselves out over own same she should so some such than that the their theirs them themselves then there these they this those through to too under until up very was we were what when where which while who whom why will with would you your yours yourself yourselves ' +
    'one two use used using uses via thus hence therefore however may might must shall also each every per get gets given gives make makes made way ways see shown show shows let lets new first second like well'
  ).split(/\s+/),
);

/** Lower-case word tokens (letters/digits, length >= 2, stop words removed, light plural stemming). */
export function tokenize(text: string): string[] {
  const words = text
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .match(/[a-z][a-z0-9]+|\d+[a-z][a-z0-9]*/g);
  if (!words) return [];
  const out: string[] = [];
  for (const word of words) {
    if (STOPWORDS.has(word)) continue;
    let token = word;
    if (token.length > 4 && token.endsWith('ies')) token = `${token.slice(0, -3)}y`;
    else if (token.length > 3 && token.endsWith('s') && !token.endsWith('ss') && !token.endsWith('us') && !token.endsWith('is')) token = token.slice(0, -1);
    out.push(token);
  }
  return out;
}

type Vector = Map<string, number>;

function entryKey(entry: ContentEntry): string {
  return `${entry.section}/${entry.slug}`;
}

function entryText(entry: ContentEntry): string {
  // Title and tags are repeated so they weigh more than a single body mention.
  const head = [entry.title, entry.title, entry.excerpt, ...entry.tags, ...entry.tags].join(' ');
  return `${head} ${markdownToPlainText(entry.body)}`;
}

/** L2-normalized TF-IDF vectors for a corpus, keyed by `section/slug`. */
export function buildTfIdf(entries: readonly ContentEntry[]): Map<string, Vector> {
  const termCounts = entries.map((entry) => {
    const counts = new Map<string, number>();
    for (const token of tokenize(entryText(entry))) counts.set(token, (counts.get(token) ?? 0) + 1);
    return counts;
  });
  const df = new Map<string, number>();
  for (const counts of termCounts) for (const term of counts.keys()) df.set(term, (df.get(term) ?? 0) + 1);
  const n = entries.length;
  const vectors = new Map<string, Vector>();
  entries.forEach((entry, i) => {
    const vec: Vector = new Map();
    let norm = 0;
    // Iterate terms in sorted order so floating-point sums are order-independent.
    for (const term of [...termCounts[i].keys()].sort()) {
      const tf = 1 + Math.log(termCounts[i].get(term)!);
      const idf = Math.log((1 + n) / (1 + df.get(term)!)) + 1;
      const w = tf * idf;
      vec.set(term, w);
      norm += w * w;
    }
    norm = Math.sqrt(norm);
    if (norm > 0) for (const [term, w] of vec) vec.set(term, w / norm);
    vectors.set(entryKey(entry), vec);
  });
  return vectors;
}

export function cosine(a: Vector | undefined, b: Vector | undefined): number {
  if (!a || !b) return 0;
  const [small, large] = a.size <= b.size ? [a, b] : [b, a];
  let dot = 0;
  for (const term of [...small.keys()].sort()) {
    const w = large.get(term);
    if (w !== undefined) dot += small.get(term)! * w;
  }
  return Math.max(0, Math.min(1, dot));
}

/** Memoized TF-IDF per candidate array (the loader returns a cached array per build). */
const tfidfCache = new WeakMap<readonly ContentEntry[], Map<string, Vector>>();

function vectorsFor(entry: ContentEntry, candidates: readonly ContentEntry[]): Map<string, Vector> {
  let vectors = tfidfCache.get(candidates);
  if (!vectors) {
    const corpus = candidates.some((c) => entryKey(c) === entryKey(entry)) ? candidates : [...candidates, entry];
    vectors = buildTfIdf(corpus);
    if (corpus === candidates) tfidfCache.set(candidates, vectors);
  }
  return vectors;
}

/** Metadata part of the score: shared tags 3 each, same category 2, same series 1. */
export function relatedScore(a: ContentEntry, b: ContentEntry): number {
  const tags = new Set(a.tags.map((t) => t.toLowerCase()));
  const shared = new Set(b.tags.map((t) => t.toLowerCase()).filter((t) => tags.has(t))).size;
  let score = shared * 3;
  if (a.category.toLowerCase() === b.category.toLowerCase()) score += 2;
  if (a.frontmatter.series && a.frontmatter.series === b.frontmatter.series) score += 1;
  return score;
}

export interface RelatedCandidateScore {
  entry: ContentEntry;
  metadata: number;
  similarity: number;
  score: number;
}

/** Every eligible candidate with its score breakdown, ranked (no limit). */
export function scoreRelated(entry: ContentEntry, options: RelatedOptions = {}, candidates: readonly ContentEntry[] = getAllContent()): RelatedCandidateScore[] {
  const { includeDrafts = true } = options;
  const vectors = vectorsFor(entry, candidates);
  const self = vectors.get(entryKey(entry));
  return candidates
    .filter((c) => entryKey(c) !== entryKey(entry))
    .filter((c) => includeDrafts || !c.isDraft)
    .map((c) => {
      const metadata = relatedScore(entry, c);
      const similarity = cosine(self, vectors.get(entryKey(c)));
      // Round so tiny float differences never reorder results across platforms.
      const score = Math.round((metadata + TEXT_WEIGHT * similarity) * 1e6) / 1e6;
      return { entry: c, metadata, similarity, score };
    })
    .filter(({ metadata, similarity }) => metadata > 0 || similarity >= MIN_TEXT_SIMILARITY)
    .sort(
      (x, y) =>
        y.score - x.score ||
        Number(x.entry.isDraft) - Number(y.entry.isDraft) ||
        (x.entry.date < y.entry.date ? 1 : x.entry.date > y.entry.date ? -1 : 0) ||
        entryKey(x.entry).localeCompare(entryKey(y.entry)),
    );
}

export function getRelatedContent(entry: ContentEntry, options: RelatedOptions = {}, candidates: readonly ContentEntry[] = getAllContent()): ContentEntry[] {
  const limit = Math.max(0, Math.min(MAX_RELATED, options.limit ?? 3));
  return scoreRelated(entry, options, candidates)
    .slice(0, limit)
    .map(({ entry: c }) => c);
}
