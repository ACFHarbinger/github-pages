import { describe, expect, it } from 'vitest';
import { CORPUS } from '../../../../src/simulations/three/embeddingCorpus';
import {
  buildEmbeddingSpace,
  cooccurrence,
  defaultEmbeddingSpace,
  nearestNeighbors,
  neighborThemeAgreement,
  ppmi,
  searchWords,
  themeOf,
  tokenize,
} from '../../../../src/simulations/three/embeddings';

describe('tokenize and themes', () => {
  it('lower-cases and splits on non-letters', () => {
    expect(tokenize('Mix flour, sugar and butter!')).toEqual(['mix', 'flour', 'sugar', 'and', 'butter']);
    expect(tokenize('123 ...')).toEqual([]);
  });
  it('maps words to their hand-assigned theme', () => {
    expect(themeOf('bread')).toBe('kitchen');
    expect(themeOf('storm')).toBe('weather');
    expect(themeOf('anchor')).toBe('sea');
    expect(themeOf('zebra')).toBe('shared');
  });
});

describe('cooccurrence and ppmi', () => {
  it('counts symmetric pairs inside the window only', () => {
    const counts = cooccurrence([['a', 'b', 'c', 'd']], ['a', 'b', 'c', 'd'], 2);
    expect(counts[0][1]).toBe(1);
    expect(counts[0][2]).toBe(1);
    expect(counts[0][3]).toBe(0);
    expect(counts[3][1]).toBe(counts[1][3]);
  });
  it('is non-negative and symmetric, and zero for an all-zero matrix', () => {
    const m = ppmi([
      [0, 3, 0],
      [3, 0, 1],
      [0, 1, 0],
    ]);
    m.forEach((row, i) => row.forEach((v, j) => {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeCloseTo(m[j][i], 12);
    }));
    expect(ppmi([[0, 0], [0, 0]])).toEqual([[0, 0], [0, 0]]);
  });
});

describe('buildEmbeddingSpace', () => {
  const space = defaultEmbeddingSpace();

  it('is deterministic and cached', () => {
    expect(defaultEmbeddingSpace()).toBe(space);
    expect(buildEmbeddingSpace(CORPUS).words.map((w) => w.vector)).toEqual(space.words.map((w) => w.vector));
  });

  it('keeps frequent content words with 12-dimensional vectors scaled into the view', () => {
    expect(space.words.length).toBeGreaterThan(30);
    expect(space.dimensions).toBe(12);
    expect(space.sentences).toBe(CORPUS.length);
    expect(space.words.every((w) => w.count >= 3 && w.vector.length === 12)).toBe(true);
    expect(space.words.some((w) => w.word === 'the')).toBe(false);
    const extent = Math.max(...space.words.flatMap((w) => w.position.map(Math.abs)));
    expect(extent).toBeCloseTo(4.5, 6);
    expect(space.retainedEnergy).toBeGreaterThan(0);
    expect(space.retainedEnergy).toBeLessThanOrEqual(1);
  });

  it('places theme-mates as nearest neighbours most of the time', () => {
    expect(neighborThemeAgreement(space)).toBeGreaterThan(0.75);
    const ship = space.words.find((w) => w.word === 'ship')!;
    const top = nearestNeighbors(space, ship.index, 3);
    expect(top.every((n) => space.words[n.index].theme === 'sea')).toBe(true);
    expect(top[0].similarity).toBeGreaterThanOrEqual(top[1].similarity);
  });

  it('separates the three theme centres in 3D', () => {
    const { kitchen, weather, sea } = space.themeCenters;
    const d = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    expect(d(kitchen!, weather!)).toBeGreaterThan(1);
    expect(d(kitchen!, sea!)).toBeGreaterThan(1);
    expect(d(weather!, sea!)).toBeGreaterThan(1);
  });

  it('returns an empty space for a corpus without repeated words', () => {
    const empty = buildEmbeddingSpace(['One lonely sentence.']);
    expect(empty.words).toEqual([]);
    expect(nearestNeighbors(empty, 0)).toEqual([]);
    expect(neighborThemeAgreement(empty)).toBe(0);
  });
});

describe('searchWords', () => {
  const space = defaultEmbeddingSpace();
  it('ranks exact, then prefix, then substring matches', () => {
    expect(searchWords(space, 'sail')[0].word).toBe('sail');
    const results = searchWords(space, 'st', 50).map((w) => w.word);
    expect(results).toContain('storm');
    expect(results).toContain('forecast');
    expect(results.indexOf('storm')).toBeLessThan(results.indexOf('forecast'));
    expect(searchWords(space, 'ain').map((w) => w.word)).toContain('rain');
    expect(searchWords(space, '   ')).toEqual([]);
    expect(searchWords(space, 'qqq')).toEqual([]);
  });
});
