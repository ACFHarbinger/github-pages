import path from 'path';
import React from 'react';
import { render, screen, within } from '@testing-library/react';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { clearContentCache, getRecord, setContentRoot } from '@/lib/content/loader';
import { buildTagIndex, getAllTags } from '@/lib/content/taxonomy';
import TagIndex from '@/src/frameworks/react/components/content/discovery/TagIndex';
import SeriesProgress from '@/src/frameworks/react/components/content/discovery/SeriesProgress';
import SeriesRoute from '@/src/frameworks/react/components/content/discovery/SeriesRoute';
import RelatedContent from '@/src/frameworks/react/components/content/RelatedContent';
import TagsPage from '@/app/tags/page';
import TagPage, { generateMetadata as tagMetadata, generateStaticParams as tagParams } from '@/app/tags/[tag]/page';
import SeriesIndexPage from '@/app/series/page';
import SeriesPage, { generateMetadata as seriesMetadata, generateStaticParams as seriesParams } from '@/app/series/[series]/page';

vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND');
  },
}));

beforeAll(() => {
  clearContentCache();
  setContentRoot(path.join(process.cwd(), 'test', 'fixtures', 'content', 'site'));
});
afterAll(() => {
  setContentRoot();
  clearContentCache();
});

describe('TagIndex', () => {
  it('lists tags alphabetically with counts in the accessible name', () => {
    render(<TagIndex tags={getAllTags()} />);
    const list = screen.getByRole('list', { name: 'All tags' });
    const links = within(list).getAllByRole('link');
    const names = links.map((l) => l.textContent ?? '');
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' })));
    const optimization = screen.getByRole('link', { name: /^Optimization \d+ items$/ });
    expect(optimization).toHaveAttribute('href', '/tags/optimization');
    expect(optimization.getAttribute('data-weight')).toBe('5');
  });

  it('shows an empty state', () => {
    render(<TagIndex tags={buildTagIndex([])} />);
    expect(screen.queryByRole('list')).toBeNull();
    expect(screen.getByText(/No tags yet/)).toBeInTheDocument();
  });
});

describe('Series components', () => {
  it('SeriesProgress states published parts in text', () => {
    const { container } = render(<SeriesProgress parts={[{ isDraft: false }, { isDraft: true }, { isDraft: false }]} />);
    expect(screen.getByText('2 of 3 parts published')).toBeInTheDocument();
    expect(container.querySelectorAll('[data-status="draft"]')).toHaveLength(1);
  });

  it('SeriesRoute renders an empty state', () => {
    render(<SeriesRoute parts={[]} />);
    expect(screen.getByText(/no parts yet/)).toBeInTheDocument();
  });
});

describe('tag pages', () => {
  it('index lists every tag', () => {
    render(<TagsPage />);
    expect(screen.getByRole('heading', { level: 1, name: 'Tags' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^VRP \d+ items?$/ })).toHaveAttribute('href', '/tags/vrp');
  });

  it('tag page mixes Markdown, drafts and legacy items, newest first', async () => {
    expect(tagParams().map((p) => p.tag)).toContain('optimization');
    render(await TagPage({ params: Promise.resolve({ tag: 'optimization' }) }));
    expect(screen.getByRole('heading', { level: 1, name: 'Optimization' })).toBeInTheDocument();
    expect(screen.getByText(/are drafts pending author review/)).toBeInTheDocument();
    const cards = document.querySelectorAll('[data-content-card]');
    const keys = [...cards].map((c) => c.getAttribute('data-content-card'));
    expect(keys[0]).toBe('posts/fixture-draft-note');
    expect(keys).toContain('reports/vrp');
    expect(document.querySelector('[data-content-card="posts/fixture-draft-note"]')).toHaveAttribute('data-status', 'draft');
    expect(screen.getAllByText('Draft').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByRole('link', { name: 'All tags' })).toHaveAttribute('href', '/tags');
  });

  it('metadata has an absolute canonical; unknown and placeholder tags 404', async () => {
    expect((await tagMetadata({ params: Promise.resolve({ tag: 'optimization' }) })).alternates?.canonical).toBe('https://acfharbinger.github.io/github-pages/tags/optimization');
    await expect(TagPage({ params: Promise.resolve({ tag: '__empty__' }) })).rejects.toThrow('NEXT_NOT_FOUND');
    await expect(TagPage({ params: Promise.resolve({ tag: 'no-such-tag' }) })).rejects.toThrow('NEXT_NOT_FOUND');
    expect((await tagMetadata({ params: Promise.resolve({ tag: '__empty__' }) })).robots).toEqual({ index: false, follow: true });
  });
});

describe('series pages', () => {
  it('index lists each series with progress and parts in order', () => {
    render(<SeriesIndexPage />);
    const section = screen.getByRole('region', { name: 'Fixture Series' });
    expect(within(section).getByText('2 of 2 parts published')).toBeInTheDocument();
    const parts = within(section).getAllByRole('listitem').map((li) => li.textContent);
    expect(parts[0]).toMatch(/Linear Programs/);
    expect(parts[1]).toMatch(/LP Relaxations/);
  });

  it('series page shows ordered parts as numbered stops', async () => {
    expect(seriesParams()).toEqual([{ series: 'fixture-series' }]);
    render(await SeriesPage({ params: Promise.resolve({ series: 'fixture-series' }) }));
    expect(screen.getByRole('heading', { level: 1, name: 'Fixture Series' })).toBeInTheDocument();
    const route = screen.getByRole('list', { name: 'Parts in reading order' });
    const headings = within(route).getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    expect(headings).toEqual(['Part 1: Fixture: Linear Programs and Their Vertices', 'Part 2: Fixture: Bounds from LP Relaxations']);
    expect(screen.getByRole('link', { name: 'Start with part 1' })).toHaveAttribute('href', '/content/posts/fixture-linear-programs');
    expect((await seriesMetadata({ params: Promise.resolve({ series: 'fixture-series' }) })).alternates?.canonical).toBe('https://acfharbinger.github.io/github-pages/series/fixture-series');
  });

  it('placeholder and unknown series 404', async () => {
    await expect(SeriesPage({ params: Promise.resolve({ series: '__empty__' }) })).rejects.toThrow('NEXT_NOT_FOUND');
    await expect(SeriesPage({ params: Promise.resolve({ series: 'nope' }) })).rejects.toThrow('NEXT_NOT_FOUND');
  });
});

describe('RelatedContent', () => {
  it('renders related records with Draft badges', () => {
    render(<RelatedContent entry={getRecord('posts', 'fixture-linear-programs')!} limit={5} />);
    const region = screen.getByRole('region', { name: 'Related reading' });
    const links = within(region).getAllByRole('link');
    expect(links.map((l) => l.getAttribute('href'))).toContain('/content/posts/fixture-series-part-two');
    expect(links.map((l) => l.getAttribute('href'))).not.toContain('/content/posts/fixture-linear-programs');
  });
});
