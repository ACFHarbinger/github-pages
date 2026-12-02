import path from 'path';
import React from 'react';
import { act, render, screen, within } from '@testing-library/react';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { clearContentCache, getRecord, setContentRoot } from '@/lib/content/loader';
import { renderEntry } from '@/lib/content/render';
import { getSeriesNavigation } from '@/lib/content/series';
import { toCardItem, getLegacyCardItems } from '@/lib/content/listing';
import ArticleLayout from '@/src/frameworks/react/components/content/ArticleLayout';
import ContentCard from '@/src/frameworks/react/components/content/ContentCard';
import ContentList from '@/src/frameworks/react/components/content/ContentList';
import DemoHydrator, { parseDemoParams } from '@/src/frameworks/react/components/content/DemoHydrator';

beforeAll(() => {
  clearContentCache();
  setContentRoot(path.join(process.cwd(), 'test', 'fixtures', 'content', 'site'));
});
afterAll(() => {
  setContentRoot();
  clearContentCache();
});

describe('ArticleLayout', () => {
  it('renders header, TOC, body, references and series navigation', async () => {
    const entry = getRecord('posts', 'fixture-linear-programs')!;
    const rendered = await renderEntry(entry, { urlPrefix: '/github-pages' });
    render(<ArticleLayout entry={entry} rendered={rendered} series={getSeriesNavigation(entry)} />);
    expect(screen.getByRole('heading', { level: 1, name: entry.title })).toBeInTheDocument();
    expect(screen.queryByText('Draft: pending author review')).toBeNull();
    expect(screen.getByText(`${rendered.readingTimeMinutes} min`)).toBeInTheDocument();
    const tocs = screen.getAllByRole('navigation', { name: 'On this page' });
    expect(tocs).toHaveLength(2);
    expect(within(tocs[0]).getByRole('link', { name: 'References' })).toHaveAttribute('href', '#references');
    expect(screen.getByRole('heading', { level: 2, name: 'References' })).toBeInTheDocument();
    expect(document.querySelectorAll('.bibliography__item')).toHaveLength(4);
    expect(screen.getByText(/Part 1 of 2 in/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Next part/ })).toHaveAttribute('href', '/content/posts/fixture-series-part-two');
    expect(screen.getByRole('list', { name: 'Tags' })).toBeInTheDocument();
  });

  it('shows the draft banner and reason for drafts', async () => {
    const entry = getRecord('posts', 'fixture-draft-note')!;
    const rendered = await renderEntry(entry);
    render(<ArticleLayout entry={entry} rendered={rendered} />);
    expect(screen.getByText('Draft: pending author review')).toBeInTheDocument();
    expect(screen.getByText('Fixture used by the content-engine tests.')).toBeInTheDocument();
    expect(document.querySelector('article')).toHaveAttribute('data-status', 'draft');
  });

  it('links the RSS and Atom feeds in the article footer', async () => {
    const entry = getRecord('posts', 'fixture-draft-note')!;
    const rendered = await renderEntry(entry);
    render(<ArticleLayout entry={entry} rendered={rendered} />);
    const footer = document.querySelector('.article__footer') as HTMLElement;
    expect(within(footer).getByRole('link', { name: 'RSS' }).getAttribute('href')).toMatch(/\/feed\.xml$/);
    expect(within(footer).getByRole('link', { name: 'Atom' }).getAttribute('href')).toMatch(/\/atom\.xml$/);
  });
});

describe('DemoHydrator', () => {
  it('mounts DemoEmbed into slots, hiding the static fallback, and restores it on unmount', async () => {
    const entry = getRecord('posts', 'fixture-series-part-two')!;
    const rendered = await renderEntry(entry, { urlPrefix: '' });
    const { unmount } = render(<ArticleLayout entry={entry} rendered={rendered} related={null} />);
    const slot = document.querySelector<HTMLElement>('[data-demo-slot]')!;
    expect(slot).not.toBeNull();
    const staticFigure = slot.querySelector<HTMLElement>('.demo-embed--static')!;
    await act(async () => {});
    expect(staticFigure.hidden).toBe(true);
    const live = slot.querySelector('.demo-slot__live figure.demo-embed');
    expect(live).not.toBeNull();
    expect(live).toHaveAttribute('data-demo-id', 'branch-and-bound');
    unmount();
    expect(slot.querySelector('.demo-slot__live')).toBeNull();
    expect(staticFigure.hidden).toBe(false);
  });

  it('ignores a missing container and unknown ids', () => {
    document.body.innerHTML = '<div id="c"><div data-demo-slot data-demo-id="nope"></div></div>';
    render(<DemoHydrator containerId="missing" />);
    render(<DemoHydrator containerId="c" />);
    expect(document.querySelector('.demo-slot__live')).toBeNull();
  });

  it('parses params defensively', () => {
    expect(parseDemoParams('{"a":"1","b":2}')).toEqual({ a: '1' });
    expect(parseDemoParams('not json')).toBeUndefined();
    expect(parseDemoParams('[1]')).toBeUndefined();
    expect(parseDemoParams(undefined)).toBeUndefined();
  });
});

describe('ContentCard and ContentList', () => {
  it('marks drafts with a badge and links to the record', () => {
    render(<ContentCard item={toCardItem(getRecord('posts', 'fixture-draft-note')!)} />);
    expect(screen.getByText('Draft')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Fixture: A Draft Note' })).toHaveAttribute('href', '/content/posts/fixture-draft-note');
  });

  it('lists legacy items without a badge and renders an empty state', () => {
    const { unmount } = render(<ContentList items={getLegacyCardItems('posts')} />);
    expect(screen.getAllByRole('article')).toHaveLength(3);
    expect(screen.queryByText('Draft')).toBeNull();
    unmount();
    render(<ContentList items={[]} empty={<p>Nothing here.</p>} />);
    expect(screen.getByText('Nothing here.')).toBeInTheDocument();
  });
});
