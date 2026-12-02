// @vitest-environment node
import path from 'path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { clearContentCache, setContentRoot } from '@/lib/content/loader';
import type { ContentCardItem } from '@/lib/content/listing';
import { getAllLegacyCardItems, toCardItem } from '@/lib/content/listing';
import {
  EMPTY_TAXONOMY_PARAM,
  buildTagIndex,
  getAllSeriesOverviews,
  getAllTaggableItems,
  getSeriesOverview,
  getSeriesStaticParams,
  getTag,
  getTagStaticParams,
  tagSlug,
  tagWeight,
} from '@/lib/content/taxonomy';
import { syntheticEntry } from './helpers/syntheticEntry';

beforeAll(() => {
  clearContentCache();
  setContentRoot(path.join(process.cwd(), 'test', 'fixtures', 'content', 'site'));
});
afterAll(() => {
  setContentRoot();
  clearContentCache();
});

describe('tagSlug', () => {
  it.each([
    ['Reinforcement Learning', 'reinforcement-learning'],
    ['reinforcement learning', 'reinforcement-learning'],
    ['  Graph ML  ', 'graph-ml'],
    ['C++', 'c-plus-plus'],
    ['C#', 'c-sharp'],
    ['R&D', 'r-and-d'],
    ['3D', '3d'],
    ['2D/3D Vision', '2d-3d-vision'],
    ['Optimización', 'optimizacion'],
    ['NLP / NLU', 'nlp-nlu'],
  ])('%s -> %s', (tag, slug) => {
    expect(tagSlug(tag)).toBe(slug);
    // Stable: slugging a slug is a no-op.
    expect(tagSlug(slug)).toBe(slug);
  });
});

function card(key: string, tags: string[], extra: Partial<ContentCardItem> = {}): ContentCardItem {
  const [section, slug] = key.split('/');
  return {
    key,
    section: section as ContentCardItem['section'],
    slug,
    href: `/content/${key}`,
    title: slug,
    excerpt: '',
    category: 'X',
    tags,
    isDraft: false,
    isLegacy: false,
    sectionLabel: 'post',
    ...extra,
  };
}

describe('tag index', () => {
  it('merges spellings by slug, picks the most frequent name and counts drafts', () => {
    const tags = buildTagIndex([
      card('posts/a', ['Reinforcement Learning'], { date: '2026-01-02' }),
      card('posts/b', ['reinforcement learning', 'Math'], { date: '2026-03-01', isDraft: true }),
      card('posts/c', ['Reinforcement Learning', 'Reinforcement Learning'], { date: '2026-02-01' }),
      card('posts/d', ['!!!']),
    ]);
    expect(tags.map((t) => t.slug)).toEqual(['reinforcement-learning', 'math']);
    const rl = tags[0];
    expect(rl.name).toBe('Reinforcement Learning');
    expect(rl.url).toBe('/tags/reinforcement-learning');
    expect(rl.count).toBe(3);
    expect(rl.draftCount).toBe(1);
    expect(rl.publishedCount).toBe(2);
    expect(rl.items.map((i) => i.key)).toEqual(['posts/b', 'posts/c', 'posts/a']);
  });

  it('includes Markdown records (drafts too) and legacy items', () => {
    const all = getAllTaggableItems();
    expect(all.some((i) => i.isLegacy)).toBe(true);
    expect(all.some((i) => i.isDraft)).toBe(true);
    const optimization = getTag('optimization')!;
    const keys = optimization.items.map((i) => i.key);
    expect(keys).toContain('posts/fixture-draft-note');
    expect(keys).toContain('projects/fixture-project');
    expect(keys).toContain('reports/vrp');
    expect(keys).toContain('posts/Combinatorial_Optimization_an_Introduction');
    expect(optimization.draftCount).toBeGreaterThanOrEqual(2);
    // Every legacy tag gets a page.
    const slugs = new Set(getTagStaticParams().map((p) => p.tag));
    for (const item of getAllLegacyCardItems()) for (const tag of item.tags) expect(slugs.has(tagSlug(tag))).toBe(true);
  });

  it('emits a placeholder param when there are no tags', () => {
    expect(getTagStaticParams([])).toEqual([{ tag: EMPTY_TAXONOMY_PARAM }]);
    expect(getTag('anything', [])).toBeUndefined();
  });

  it('weights tags on a 1..5 log scale', () => {
    expect(tagWeight(1, 1)).toBe(1);
    expect(tagWeight(1, 20)).toBe(1);
    expect(tagWeight(20, 20)).toBe(5);
    const mid = tagWeight(5, 20);
    expect(mid).toBeGreaterThan(1);
    expect(mid).toBeLessThan(5);
  });
});

describe('series', () => {
  const entries = [
    syntheticEntry('posts', 'part-three', { series: 'rl-foundations', seriesOrder: 3, date: '2026-01-01', tags: ['RL'] }),
    syntheticEntry('posts', 'part-one', { series: 'rl-foundations', seriesOrder: 1, date: '2026-03-01', tags: ['RL', 'Math'] }),
    syntheticEntry('posts', 'part-two', { series: 'rl-foundations', seriesOrder: 2, date: '2026-02-01', draft: true, tags: ['rl'] }),
    syntheticEntry('posts', 'loose', { tags: ['RL'] }),
  ];

  it('orders parts by seriesOrder regardless of date or input order', () => {
    for (const input of [entries, [...entries].reverse()]) {
      const series = getSeriesOverview('rl-foundations', input)!;
      expect(series.parts.map((p) => [p.position, p.item.slug])).toEqual([
        [1, 'part-one'],
        [2, 'part-two'],
        [3, 'part-three'],
      ]);
      expect(series.total).toBe(3);
      expect(series.publishedCount).toBe(2);
      expect(series.draftCount).toBe(1);
      expect(series.parts[1].item.isDraft).toBe(true);
      expect(series.tags).toEqual(['RL', 'Math']);
      expect(series.latestDate).toBe('2026-03-01');
      expect(series.info.title).toBe('RL Foundations');
      expect(series.info.url).toBe('/series/rl-foundations');
    }
  });

  it('lists fixture series and emits a placeholder param when there are none', () => {
    const all = getAllSeriesOverviews();
    expect(all.map((s) => s.info.slug)).toEqual(['fixture-series']);
    expect(all[0].parts.map((p) => p.item.slug)).toEqual(['fixture-linear-programs', 'fixture-series-part-two']);
    expect(getSeriesStaticParams()).toEqual([{ series: 'fixture-series' }]);
    expect(getSeriesStaticParams([])).toEqual([{ series: EMPTY_TAXONOMY_PARAM }]);
    expect(getAllSeriesOverviews([syntheticEntry('posts', 'solo')])).toEqual([]);
  });

  it('series parts are card items', () => {
    const entry = syntheticEntry('posts', 'x', { series: 's', seriesOrder: 1 });
    expect(getSeriesOverview('s', [entry])!.parts[0].item).toEqual(toCardItem(entry));
  });
});
