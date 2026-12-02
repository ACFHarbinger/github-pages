/**
 * Byte-pair encoding (BPE) trained from scratch, for the tokenizer playground.
 *
 * Follows the word-level scheme of Sennrich, Haddow and Birch (2016): text is
 * split into words, each word becomes its characters plus an end-of-word
 * symbol `</w>`, and training repeatedly merges the most frequent adjacent
 * pair of symbols (counted over word frequencies).
 *
 * Deterministic tie-break: the highest count wins; among equal counts the
 * pair whose first symbol is lexicographically smallest (by UTF-16 code
 * units) wins, then the smallest second symbol.
 *
 * Characters are Unicode code points (`Array.from`), not UTF-8 bytes, so
 * this is character-level BPE (GPT-2 style byte-level BPE differs). Pure: no
 * React, DOM, randomness or network.
 */

export const END_OF_WORD = '</w>';

/** Hard caps that keep training well under a frame budget per slice. */
export const MAX_TEXT_CHARS = 6000;
export const MAX_MERGES = 300;

function isWordChar(ch: string): boolean {
  return (ch >= '0' && ch <= '9') || ch === "'" || ch === '’' || ch.toLowerCase() !== ch.toUpperCase();
}

function isSpace(ch: string): boolean {
  return ch.trim() === '';
}

/**
 * Split text into words: runs of letters, digits and apostrophes; every other
 * non-space character (punctuation) is its own word; whitespace separates.
 */
export function pretokenize(text: string): string[] {
  const words: string[] = [];
  let current = '';
  for (const ch of Array.from(text)) {
    if (isSpace(ch)) {
      if (current) words.push(current);
      current = '';
    } else if (isWordChar(ch)) {
      current += ch;
    } else {
      if (current) words.push(current);
      current = '';
      words.push(ch);
    }
  }
  if (current) words.push(current);
  return words;
}

export interface BpeMerge {
  /** 0-based merge order (lower = learned earlier = applied first). */
  rank: number;
  a: string;
  b: string;
  merged: string;
  /** How many times the pair occurred in the corpus when it was merged. */
  count: number;
}

export interface BpeModel {
  merges: BpeMerge[];
  /** Single characters seen in training, in code-point order, then `</w>`. */
  baseVocab: string[];
  /** Full vocabulary: baseVocab followed by each merge's symbol. Token id = index. */
  vocab: string[];
  /** Number of word occurrences and distinct words in the training text. */
  wordCount: number;
  uniqueWords: number;
  /** True when training stopped because no pair reached `minCount`. */
  exhausted: boolean;
}

export interface TrainOptions {
  /** Number of merges to learn (capped at MAX_MERGES). */
  merges: number;
  /** Stop when the best pair occurs fewer times than this (default 2). */
  minCount?: number;
}

const SEP = '\u0000';

function compareStrings(x: string, y: string): number {
  return x < y ? -1 : x > y ? 1 : 0;
}

function mergeSymbols(symbols: readonly string[], a: string, b: string, merged: string): string[] {
  const out: string[] = [];
  let i = 0;
  while (i < symbols.length) {
    if (i < symbols.length - 1 && symbols[i] === a && symbols[i + 1] === b) {
      out.push(merged);
      i += 2;
    } else {
      out.push(symbols[i]);
      i += 1;
    }
  }
  return out;
}

/**
 * Training as a generator job: yields progress in [0, 1] after each merge and
 * returns the model. Drive it with `runChunked`/`useChunkedTask`, or call
 * `trainBpe` to run it synchronously.
 */
export function* bpeTrainJob(text: string, { merges: wanted, minCount = 2 }: TrainOptions): Generator<number, BpeModel, void> {
  const target = Math.max(0, Math.min(MAX_MERGES, Math.floor(wanted)));
  const counts = new Map<string, number>();
  for (const w of pretokenize(text)) counts.set(w, (counts.get(w) ?? 0) + 1);
  const words = Array.from(counts.entries()).map(([word, count]) => ({ symbols: [...Array.from(word), END_OF_WORD], count }));

  const chars = new Set<string>();
  for (const w of words) for (const s of w.symbols) if (s !== END_OF_WORD) chars.add(s);
  const baseVocab = [...Array.from(chars).sort(compareStrings), END_OF_WORD];

  const merges: BpeMerge[] = [];
  let exhausted = false;
  while (merges.length < target) {
    const pairs = new Map<string, number>();
    for (const w of words) {
      for (let i = 0; i < w.symbols.length - 1; i += 1) {
        const key = w.symbols[i] + SEP + w.symbols[i + 1];
        pairs.set(key, (pairs.get(key) ?? 0) + w.count);
      }
    }
    let bestKey: string | null = null;
    let bestCount = 0;
    pairs.forEach((count, key) => {
      if (count > bestCount) {
        bestKey = key;
        bestCount = count;
      } else if (count === bestCount && bestKey !== null) {
        const [ka, kb] = key.split(SEP);
        const [ba, bb] = (bestKey as string).split(SEP);
        const order = compareStrings(ka, ba) || compareStrings(kb, bb);
        if (order < 0) bestKey = key;
      }
    });
    if (bestKey === null || bestCount < minCount) {
      exhausted = true;
      break;
    }
    const [a, b] = (bestKey as string).split(SEP);
    const merged = a + b;
    merges.push({ rank: merges.length, a, b, merged, count: bestCount });
    for (const w of words) w.symbols = mergeSymbols(w.symbols, a, b, merged);
    yield target === 0 ? 1 : merges.length / target;
  }

  const total = Array.from(counts.values()).reduce((s, c) => s + c, 0);
  return {
    merges,
    baseVocab,
    vocab: [...baseVocab, ...merges.map((m) => m.merged)],
    wordCount: total,
    uniqueWords: counts.size,
    exhausted,
  };
}

/** Train synchronously (drains `bpeTrainJob`). */
export function trainBpe(text: string, options: TrainOptions): BpeModel {
  const job = bpeTrainJob(text, options);
  for (;;) {
    const step = job.next();
    if (step.done) return step.value;
  }
}

/**
 * Split one word with the first `k` merges: start from characters + `</w>`
 * and repeatedly apply the lowest-rank merge present (the standard BPE
 * encoding procedure; on training words it reproduces the training splits).
 */
export function encodeWord(word: string, merges: readonly BpeMerge[], k = merges.length): string[] {
  const ranks = new Map<string, number>();
  for (const m of merges.slice(0, k)) ranks.set(m.a + SEP + m.b, m.rank);
  let symbols = [...Array.from(word), END_OF_WORD];
  for (;;) {
    let best = -1;
    let bestRank = Infinity;
    for (let i = 0; i < symbols.length - 1; i += 1) {
      const r = ranks.get(symbols[i] + SEP + symbols[i + 1]);
      if (r !== undefined && r < bestRank) {
        bestRank = r;
        best = i;
      }
    }
    if (best < 0) return symbols;
    const m = merges[bestRank];
    symbols = mergeSymbols(symbols, m.a, m.b, m.merged);
  }
}

export interface Token {
  /** Symbol text, possibly ending in `</w>`. */
  text: string;
  /** Index in `model.vocab`, or -1 for a character never seen in training. */
  id: number;
  /** Index of the word this token belongs to. */
  word: number;
  /** True for the last token of a word. */
  endOfWord: boolean;
}

/** Tokenize `text` with the first `k` merges of `model`. */
export function encode(text: string, model: BpeModel, k = model.merges.length): Token[] {
  const ids = new Map<string, number>();
  model.vocab.forEach((sym, i) => {
    if (!ids.has(sym)) ids.set(sym, i);
  });
  const cache = new Map<string, string[]>();
  const tokens: Token[] = [];
  pretokenize(text).forEach((word, w) => {
    let parts = cache.get(word);
    if (!parts) {
      parts = encodeWord(word, model.merges, k);
      cache.set(word, parts);
    }
    parts.forEach((sym, i) => {
      tokens.push({ text: sym, id: ids.get(sym) ?? -1, word: w, endOfWord: i === parts!.length - 1 });
    });
  });
  return tokens;
}

export interface TokenCounts {
  /** Non-whitespace characters (code points): a character-level tokenizer without a space token. */
  characters: number;
  /** Whitespace-separated chunks. */
  whitespace: number;
  /** BPE tokens with the chosen number of merges, including `</w>` markers that are still separate. */
  bpe: number;
}

export function countTokens(text: string, model: BpeModel, k = model.merges.length): TokenCounts {
  return {
    characters: Array.from(text).filter((ch) => !isSpace(ch)).length,
    whitespace: text.split(/\s+/).filter(Boolean).length,
    bpe: encode(text, model, k).length,
  };
}

/** Human-readable symbol: `</w>` shown as a trailing `_`. */
export function displaySymbol(symbol: string): string {
  return symbol.endsWith(END_OF_WORD) ? `${symbol.slice(0, -END_OF_WORD.length)}_` : symbol;
}

/** Sennrich et al.'s toy corpus: low ×5, lower ×2, newest ×6, widest ×3. */
export const TOY_CORPUS = [
  ...Array(5).fill('low'),
  ...Array(2).fill('lower'),
  ...Array(6).fill('newest'),
  ...Array(3).fill('widest'),
].join(' ');

export interface SampleText {
  id: 'alice' | 'toy';
  label: string;
  text: string;
  source: { title: string; url: string } | null;
}

/**
 * Built-in texts. The Alice excerpt is the opening of Lewis Carroll's
 * "Alice's Adventures in Wonderland" (1865), public domain; Project Gutenberg eBook #11,
 * checked verbatim against the PG text file (11-0.txt) via the gutenberg.pglaf.org mirror.
 */
export const SAMPLE_TEXTS: readonly SampleText[] = [
  {
    id: 'alice',
    label: 'Alice in Wonderland (opening)',
    text:
      'Alice was beginning to get very tired of sitting by her sister on the bank, and of having nothing to do: ' +
      'once or twice she had peeped into the book her sister was reading, but it had no pictures or conversations in it, ' +
      '“and what is the use of a book,” thought Alice “without pictures or conversations?”',
    source: {
      title: "Lewis Carroll, Alice's Adventures in Wonderland (1865), Project Gutenberg eBook #11 (opening paragraph)",
      url: 'https://www.gutenberg.org/ebooks/11',
    },
  },
  {
    id: 'toy',
    label: 'Toy corpus: low, lower, newest, widest',
    text: TOY_CORPUS,
    source: { title: 'Sennrich, Haddow and Birch (2016), Neural Machine Translation of Rare Words with Subword Units', url: 'https://arxiv.org/abs/1508.07909' },
  },
];
