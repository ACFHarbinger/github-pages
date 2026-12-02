import { describe, expect, it } from 'vitest';
import {
  END_OF_WORD,
  MAX_MERGES,
  SAMPLE_TEXTS,
  TOY_CORPUS,
  bpeTrainJob,
  countTokens,
  displaySymbol,
  encode,
  encodeWord,
  pretokenize,
  trainBpe,
} from '@/src/simulations/ml/tokenizer-playground';

describe('pretokenize', () => {
  it('splits on whitespace and isolates punctuation', () => {
    expect(pretokenize("Hello, world!  It's 2026.")).toEqual(['Hello', ',', 'world', '!', "It's", '2026', '.']);
    expect(pretokenize('   ')).toEqual([]);
    expect(pretokenize('café naïve')).toEqual(['café', 'naïve']);
  });
});

describe('BPE training on the Sennrich et al. toy corpus', () => {
  // low ×5, lower ×2, newest ×6, widest ×3. Hand-derived with the documented tie-break
  // (highest count, then lexicographically smallest pair):
  //  1. e+s (9; ties with s+t and t+</w>)   2. es+t (9; ties with t+</w>)   3. est+</w> (9)
  //  4. l+o (7; ties with o+w)               5. lo+w (7)
  //  6. e+w (6; ties with n+e, w+est</w>)    7. ew+est</w> (6; ties with n+ew)   8. n+ewest</w> (6)
  //  9. low+</w> (5)
  const model = trainBpe(TOY_CORPUS, { merges: 9 });

  it('learns the expected merges in order', () => {
    expect(model.merges.map((m) => [m.a, m.b])).toEqual([
      ['e', 's'],
      ['es', 't'],
      ['est', END_OF_WORD],
      ['l', 'o'],
      ['lo', 'w'],
      ['e', 'w'],
      ['ew', `est${END_OF_WORD}`],
      ['n', `ewest${END_OF_WORD}`],
      ['low', END_OF_WORD],
    ]);
    expect(model.merges.map((m) => m.count)).toEqual([9, 9, 9, 7, 7, 6, 6, 6, 5]);
    expect(model.merges.map((m) => m.rank)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it('builds the vocabulary: sorted characters, </w>, then merges', () => {
    expect(model.baseVocab).toEqual(['d', 'e', 'i', 'l', 'n', 'o', 'r', 's', 't', 'w', END_OF_WORD]);
    expect(model.vocab.slice(model.baseVocab.length)).toEqual(model.merges.map((m) => m.merged));
    expect(model.wordCount).toBe(16);
    expect(model.uniqueWords).toBe(4);
  });

  it('encodes an unseen word with the learned merges', () => {
    expect(encodeWord('lowest', model.merges)).toEqual(['low', `est${END_OF_WORD}`]);
    expect(encodeWord('lowest', model.merges, 0)).toEqual(['l', 'o', 'w', 'e', 's', 't', END_OF_WORD]);
    expect(encodeWord('newest', model.merges)).toEqual([`newest${END_OF_WORD}`]);
  });

  it('stops when no pair occurs at least minCount times', () => {
    const full = trainBpe(TOY_CORPUS, { merges: 100 });
    expect(full.exhausted).toBe(true);
    expect(full.merges.every((m) => m.count >= 2)).toBe(true);
  });
});

describe('encode and counts', () => {
  const model = trainBpe(TOY_CORPUS, { merges: 9 });

  it('maps tokens to vocabulary ids and marks word ends', () => {
    const tokens = encode('lowest low', model);
    expect(tokens.map((t) => t.text)).toEqual(['low', `est${END_OF_WORD}`, `low${END_OF_WORD}`]);
    expect(tokens.map((t) => t.id)).toEqual([model.vocab.indexOf('low'), model.vocab.indexOf(`est${END_OF_WORD}`), model.vocab.indexOf(`low${END_OF_WORD}`)]);
    expect(tokens.map((t) => t.word)).toEqual([0, 0, 1]);
    expect(tokens.map((t) => t.endOfWord)).toEqual([false, true, true]);
  });

  it('gives unknown characters id -1', () => {
    expect(encode('z', model)[0]).toMatchObject({ text: 'z', id: -1 });
  });

  it('compares character, whitespace and BPE counts', () => {
    expect(countTokens('newest low', model)).toEqual({ characters: 9, whitespace: 2, bpe: 2 });
    expect(countTokens('newest low', model, 0)).toEqual({ characters: 9, whitespace: 2, bpe: 11 });
  });

  it('shows </w> as a trailing underscore', () => {
    expect(displaySymbol(`est${END_OF_WORD}`)).toBe('est_');
    expect(displaySymbol('lo')).toBe('lo');
  });
});

describe('training job', () => {
  it('reports progress and is deterministic', () => {
    const text = SAMPLE_TEXTS[0].text;
    const job = bpeTrainJob(text, { merges: 20 });
    const progress: number[] = [];
    let step = job.next();
    while (!step.done) {
      progress.push(step.value);
      step = job.next();
    }
    expect(progress.length).toBe(step.value.merges.length);
    expect(progress[progress.length - 1]).toBeLessThanOrEqual(1);
    expect(step.value).toEqual(trainBpe(text, { merges: 20 }));
  });

  it('handles empty text and caps merges', () => {
    const empty = trainBpe('', { merges: 10 });
    expect(empty).toMatchObject({ merges: [], wordCount: 0, exhausted: true });
    expect(encode('', empty)).toEqual([]);
    const capped = trainBpe(SAMPLE_TEXTS[0].text.repeat(3), { merges: 10_000, minCount: 1 });
    expect(capped.merges.length).toBeLessThanOrEqual(MAX_MERGES);
  });

  it('cites a source for every sample text', () => {
    for (const s of SAMPLE_TEXTS) expect(s.source?.url).toMatch(/^https:\/\//);
  });
});
