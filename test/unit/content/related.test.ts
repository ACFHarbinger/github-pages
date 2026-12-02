// @vitest-environment node
import path from 'path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { clearContentCache, getAllContent, getRecord, setContentRoot } from '@/lib/content/loader';
import { MAX_RELATED, buildTfIdf, cosine, getRelatedContent, scoreRelated, tokenize } from '@/lib/content/related';
import { syntheticEntry } from './helpers/syntheticEntry';

beforeAll(() => {
  clearContentCache();
  setContentRoot(path.join(process.cwd(), 'test', 'fixtures', 'content', 'site'));
});
afterAll(() => {
  setContentRoot();
  clearContentCache();
});

const corpus = [
  syntheticEntry('posts', 'policy-gradients', {
    category: 'Reinforcement Learning',
    tags: ['Policy Gradient'],
    body: 'The policy gradient theorem gives an unbiased estimator of the return gradient. REINFORCE samples trajectories and weights log-probabilities by returns; a baseline reduces variance.',
  }),
  syntheticEntry('posts', 'actor-critic', {
    category: 'Deep Learning',
    tags: ['Actor Critic'],
    body: 'Actor-critic methods combine a policy gradient actor with a learned value baseline. The critic reduces the variance of the return estimator used by REINFORCE-style trajectories.',
  }),
  syntheticEntry('posts', 'simplex', {
    category: 'Optimization',
    tags: ['Linear Programming'],
    body: 'The simplex method pivots between vertices of the feasible polyhedron, improving the objective with every pivot until reduced costs are nonnegative.',
  }),
  syntheticEntry('posts', 'interior-point', {
    category: 'Optimization',
    tags: ['Convex Optimization'],
    body: 'Interior point methods follow the central path through the polyhedron using barrier functions and Newton steps.',
  }),
  syntheticEntry('media', 'anime-notes', {
    category: 'Anime',
    tags: ['Anime'],
    body: 'Notes on the animation style, soundtrack and character writing of a television series.',
  }),
];

describe('TF-IDF', () => {
  it('tokenizes with stop words removed and light stemming', () => {
    expect(tokenize('The Policies of the agents, and 3D vision!')).toEqual(['policy', 'agent', '3d', 'vision']);
  });

  it('builds unit-length vectors; cosine is symmetric and in [0, 1]', () => {
    const vectors = buildTfIdf(corpus);
    for (const vec of vectors.values()) {
      const norm = Math.sqrt([...vec.values()].reduce((s, w) => s + w * w, 0));
      expect(norm).toBeCloseTo(1, 10);
    }
    const a = vectors.get('posts/policy-gradients');
    const b = vectors.get('posts/actor-critic');
    expect(cosine(a, b)).toBeCloseTo(cosine(b, a), 12);
    expect(cosine(a, a)).toBeCloseTo(1, 10);
    expect(cosine(a, undefined)).toBe(0);
  });
});

describe('getRelatedContent', () => {
  it('finds text-similar records with no shared tag or category', () => {
    const related = getRelatedContent(corpus[0], {}, corpus);
    expect(related[0].slug).toBe('actor-critic');
    const scored = scoreRelated(corpus[0], {}, corpus);
    expect(scored[0].metadata).toBe(0);
    expect(scored[0].similarity).toBeGreaterThan(0.12);
  });

  it('never returns unrelated records or the record itself', () => {
    const related = getRelatedContent(corpus[4], {}, corpus);
    expect(related).toEqual([]);
    expect(getRelatedContent(corpus[2], {}, corpus).map((e) => e.slug)).not.toContain('simplex');
    expect(getRelatedContent(corpus[2], {}, corpus).map((e) => e.slug)[0]).toBe('interior-point');
  });

  it('is deterministic regardless of candidate order', () => {
    const forward = getRelatedContent(corpus[1], { limit: 5 }, corpus).map((e) => e.url);
    const reversed = getRelatedContent(corpus[1], { limit: 5 }, [...corpus].reverse()).map((e) => e.url);
    const rotated = getRelatedContent(corpus[1], { limit: 5 }, [...corpus.slice(2), ...corpus.slice(0, 2)]).map((e) => e.url);
    expect(reversed).toEqual(forward);
    expect(rotated).toEqual(forward);
  });

  it('breaks exact ties by date, then section/slug', () => {
    const base = syntheticEntry('posts', 'base', { tags: ['T'], category: 'C' });
    const twins = [
      syntheticEntry('posts', 'zeta', { tags: ['T'], category: 'C', date: '2026-01-01' }),
      syntheticEntry('posts', 'alpha', { tags: ['T'], category: 'C', date: '2026-01-01' }),
      syntheticEntry('posts', 'newer', { tags: ['T'], category: 'C', date: '2026-06-01' }),
      syntheticEntry('posts', 'draft', { tags: ['T'], category: 'C', date: '2026-12-01', draft: true }),
    ];
    expect(getRelatedContent(base, { limit: 5 }, [base, ...twins]).map((e) => e.slug)).toEqual(['newer', 'alpha', 'zeta', 'draft']);
    expect(getRelatedContent(base, { limit: 5, includeDrafts: false }, [base, ...twins]).map((e) => e.slug)).not.toContain('draft');
  });

  it(`clamps the limit to ${MAX_RELATED}`, () => {
    const base = syntheticEntry('posts', 'base', { tags: ['T'] });
    const many = Array.from({ length: 9 }, (_, i) => syntheticEntry('posts', `p${i}`, { tags: ['T'] }));
    expect(getRelatedContent(base, { limit: 50 }, [base, ...many])).toHaveLength(MAX_RELATED);
    expect(getRelatedContent(base, {}, [base, ...many])).toHaveLength(3);
  });

  it('works on the fixture site (series sibling first when drafts are excluded)', () => {
    const entry = getRecord('posts', 'fixture-linear-programs')!;
    const first = getRelatedContent(entry).map((e) => e.url);
    const second = getRelatedContent(entry).map((e) => e.url);
    expect(second).toEqual(first);
    expect(getRelatedContent(entry, { includeDrafts: false })[0].slug).toBe('fixture-series-part-two');
    expect(getAllContent().length).toBeGreaterThan(0);
  });
});
