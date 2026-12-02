/**
 * Count-based word vectors, computed from scratch in the browser:
 *
 *   corpus -> tokens -> windowed co-occurrence counts -> PPMI -> truncated
 *   eigen-decomposition (the SVD of a symmetric matrix) -> word vectors.
 *
 * This is the classic recipe studied by Levy, Goldberg and Dagan (2015),
 * "Improving Distributional Similarity with Lessons Learned from Word
 * Embeddings", TACL 3 (context-distribution smoothing with alpha = 0.75 and
 * eigenvalue weighting with p = 0.5 follow their recommendations). Pure and
 * deterministic: no randomness at all.
 */

import { CORPUS, STOPWORDS, THEME_WORDS } from './embeddingCorpus';
import type { EmbeddingTheme } from './embeddingCorpus';
import { cosineSimilarity, symmetricEigen } from './linalg';
import type { Vec3 } from './vec3';

export interface EmbeddingOptions {
  /** Co-occurrence window radius in content words (default 3). */
  window?: number;
  /** Drop words seen fewer times (default 3). */
  minCount?: number;
  /** Vector dimensionality kept from the decomposition (default 12). */
  dimensions?: number;
  /** Context-distribution smoothing exponent (default 0.75). */
  alpha?: number;
  /** Half-width of the 3D view after scaling (default 4.5). */
  viewRadius?: number;
}

export interface EmbeddingWord {
  index: number;
  word: string;
  count: number;
  theme: EmbeddingTheme | 'shared';
  /** Full vector used for cosine similarity. */
  vector: number[];
  /** First three dimensions, centred and scaled for the 3D view. */
  position: Vec3;
}

export interface EmbeddingSpace {
  words: EmbeddingWord[];
  dimensions: number;
  sentences: number;
  tokens: number;
  /** Share of the PPMI matrix's squared spectrum captured by the kept dimensions (0..1). */
  retainedEnergy: number;
  /** Mean 3D position per theme (for the fly-through). */
  themeCenters: Partial<Record<EmbeddingTheme | 'shared', Vec3>>;
}

export interface Neighbor {
  index: number;
  word: string;
  similarity: number;
}

/** Lower-case words with letters only; punctuation and digits are separators. */
export function tokenize(sentence: string): string[] {
  return sentence.toLowerCase().match(/[a-z]+/g) ?? [];
}

export function themeOf(word: string): EmbeddingTheme | 'shared' {
  for (const theme of Object.keys(THEME_WORDS) as EmbeddingTheme[]) {
    if (THEME_WORDS[theme].includes(word)) return theme;
  }
  return 'shared';
}

/** Symmetric co-occurrence counts inside a sentence, within `window` content words. */
export function cooccurrence(sentences: readonly string[][], vocabulary: readonly string[], window: number): number[][] {
  const index = new Map(vocabulary.map((word, i) => [word, i] as const));
  const n = vocabulary.length;
  const counts = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  for (const tokens of sentences) {
    const ids = tokens.map((t) => index.get(t)).filter((id): id is number => id !== undefined);
    for (let a = 0; a < ids.length; a += 1) {
      for (let b = a + 1; b < ids.length && b - a <= window; b += 1) {
        if (ids[a] === ids[b]) continue;
        counts[ids[a]][ids[b]] += 1;
        counts[ids[b]][ids[a]] += 1;
      }
    }
  }
  return counts;
}

/**
 * Positive pointwise mutual information with context-distribution smoothing:
 * PPMI(w, c) = max(0, log P(w, c) / (P(w) P_alpha(c))), where
 * P_alpha(c) = count(c)^alpha / sum count^alpha.
 */
export function ppmi(counts: readonly (readonly number[])[], alpha = 0.75): number[][] {
  const n = counts.length;
  const rowSums = counts.map((row) => row.reduce((s, v) => s + v, 0));
  const total = rowSums.reduce((s, v) => s + v, 0);
  if (total === 0) return counts.map((row) => row.map(() => 0));
  const smoothed = rowSums.map((s) => Math.pow(s, alpha));
  const smoothedTotal = smoothed.reduce((s, v) => s + v, 0);
  const out = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  for (let i = 0; i < n; i += 1) {
    for (let j = 0; j < n; j += 1) {
      const c = counts[i][j];
      if (c <= 0 || rowSums[i] === 0 || smoothed[j] === 0) continue;
      const pmi = Math.log((c / total) / ((rowSums[i] / total) * (smoothed[j] / smoothedTotal)));
      out[i][j] = Math.max(0, pmi);
    }
  }
  // Smoothing breaks exact symmetry; average so the eigen-decomposition applies.
  for (let i = 0; i < n; i += 1) {
    for (let j = i + 1; j < n; j += 1) {
      const m = (out[i][j] + out[j][i]) / 2;
      out[i][j] = m;
      out[j][i] = m;
    }
  }
  return out;
}

/** Builds the illustrative embedding space from `corpus` (defaults to the built-in one). */
export function buildEmbeddingSpace(corpus: readonly string[] = CORPUS, options: EmbeddingOptions = {}): EmbeddingSpace {
  const window = options.window ?? 3;
  const minCount = options.minCount ?? 3;
  const alpha = options.alpha ?? 0.75;
  const viewRadius = options.viewRadius ?? 4.5;

  const sentences = corpus.map((s) => tokenize(s).filter((t) => !STOPWORDS.has(t)));
  const frequency = new Map<string, number>();
  for (const tokens of sentences) for (const t of tokens) frequency.set(t, (frequency.get(t) ?? 0) + 1);
  const vocabulary = Array.from(frequency.entries())
    .filter(([, count]) => count >= minCount)
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
    .map(([word]) => word);

  const empty: EmbeddingSpace = { words: [], dimensions: 0, sentences: corpus.length, tokens: 0, retainedEnergy: 0, themeCenters: {} };
  const tokens = sentences.reduce((s, t) => s + t.length, 0);
  if (vocabulary.length < 2) return { ...empty, tokens };

  const matrix = ppmi(cooccurrence(sentences, vocabulary, window), alpha);
  const { values, vectors } = symmetricEigen(matrix, { order: 'abs-desc' });
  const dimensions = Math.max(1, Math.min(options.dimensions ?? 12, vocabulary.length));
  const totalEnergy = values.reduce((s, v) => s + v * v, 0);
  const keptEnergy = values.slice(0, dimensions).reduce((s, v) => s + v * v, 0);

  const raw = vocabulary.map((_, i) => {
    const vector: number[] = [];
    for (let d = 0; d < dimensions; d += 1) vector.push(vectors[d][i] * Math.sqrt(Math.abs(values[d])));
    return vector;
  });

  // View: the first three dimensions, centred and scaled to fit `viewRadius`.
  const xyz = raw.map((v) => [v[0] ?? 0, v[1] ?? 0, v[2] ?? 0]);
  const mean = [0, 1, 2].map((d) => xyz.reduce((s, p) => s + p[d], 0) / xyz.length);
  let maxAbs = 0;
  for (const p of xyz) for (let d = 0; d < 3; d += 1) maxAbs = Math.max(maxAbs, Math.abs(p[d] - mean[d]));
  const scale = maxAbs > 0 ? viewRadius / maxAbs : 1;

  const words: EmbeddingWord[] = vocabulary.map((word, index) => ({
    index,
    word,
    count: frequency.get(word) ?? 0,
    theme: themeOf(word),
    vector: raw[index],
    position: [(xyz[index][0] - mean[0]) * scale, (xyz[index][1] - mean[1]) * scale, (xyz[index][2] - mean[2]) * scale],
  }));

  const themeCenters: EmbeddingSpace['themeCenters'] = {};
  for (const theme of ['kitchen', 'weather', 'sea', 'shared'] as const) {
    const members = words.filter((w) => w.theme === theme);
    if (members.length === 0) continue;
    themeCenters[theme] = [0, 1, 2].map((d) => members.reduce((s, w) => s + w.position[d], 0) / members.length) as unknown as Vec3;
  }

  return {
    words,
    dimensions,
    sentences: corpus.length,
    tokens,
    retainedEnergy: totalEnergy > 0 ? keptEnergy / totalEnergy : 0,
    themeCenters,
  };
}

let cached: EmbeddingSpace | null = null;

/** The built-in corpus's space, computed once per page. */
export function defaultEmbeddingSpace(): EmbeddingSpace {
  if (!cached) cached = buildEmbeddingSpace();
  return cached;
}

/** The `k` most cosine-similar other words (ties: lower index first). */
export function nearestNeighbors(space: EmbeddingSpace, index: number, k = 6): Neighbor[] {
  const target = space.words[index];
  if (!target) return [];
  return space.words
    .filter((w) => w.index !== index)
    .map((w) => ({ index: w.index, word: w.word, similarity: cosineSimilarity(target.vector, w.vector) }))
    .sort((a, b) => b.similarity - a.similarity || a.index - b.index)
    .slice(0, Math.max(0, k));
}

/**
 * Words matching `query`: exact match first, then prefix matches, then
 * substring matches, each group alphabetical. Empty query -> no results.
 */
export function searchWords(space: EmbeddingSpace, query: string, limit = 8): EmbeddingWord[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const rank = (w: string) => (w === q ? 0 : w.startsWith(q) ? 1 : w.includes(q) ? 2 : 3);
  return space.words
    .filter((w) => rank(w.word) < 3)
    .sort((a, b) => rank(a.word) - rank(b.word) || (a.word < b.word ? -1 : a.word > b.word ? 1 : 0))
    .slice(0, limit);
}

/** Share of each theme's words whose single nearest neighbour has the same theme (a quick sanity check). */
export function neighborThemeAgreement(space: EmbeddingSpace): number {
  const themed = space.words.filter((w) => w.theme !== 'shared');
  if (themed.length === 0) return 0;
  let agree = 0;
  for (const w of themed) {
    const [nearest] = nearestNeighbors(space, w.index, 1);
    if (nearest && space.words[nearest.index].theme === w.theme) agree += 1;
  }
  return agree / themed.length;
}
