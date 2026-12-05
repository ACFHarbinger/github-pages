import React from 'react';
import Link from 'next/link';
import '@/src/styles/katex-woff2.css';
import './article.css';
import type { ContentEntry } from '@/lib/content/loader';
import type { RenderResult } from '@/lib/content/render';
import type { SeriesNavigation } from '@/lib/content/series';
import { CONTENT_FEATURES, FEED_PATHS, SECTION_INFO } from '@/lib/content/site';
import { withBasePath } from '@/src/utils/basePath';
import type { TocItem } from '@/lib/content/plugins/rehypeContent';
import { projectBySlug } from '@/lib/content/projectCatalog';
import CaseStudy from '../projects/CaseStudy';
import DemoHydrator from './DemoHydrator';
import DraftBanner from './DraftBanner';
import SeriesNav from './SeriesNav';
import TableOfContents from './TableOfContents';
import TagList from './TagList';

export interface ArticleLayoutProps {
  entry: ContentEntry;
  rendered: Pick<RenderResult, 'html' | 'toc' | 'bibliographyHtml' | 'citedEntries' | 'demoIds' | 'readingTimeMinutes'>;
  series?: SeriesNavigation;
  /** Slot under the article, e.g. a related-posts list (the discovery unit fills it). */
  related?: React.ReactNode;
  /** Extra footer content (e.g. feed links). */
  footer?: React.ReactNode;
}

const DIFFICULTY_LABEL: Record<string, string> = { intro: 'Introductory', intermediate: 'Intermediate', advanced: 'Advanced' };
const KIND_LABEL: Record<string, string> = {
  explainer: 'Explainer',
  derivation: 'Derivation',
  'paper-notes': 'Paper notes',
  survey: 'Survey',
  tutorial: 'Tutorial',
  glossary: 'Glossary',
  'learning-path': 'Learning path',
  project: 'Project',
  timeline: 'Timeline',
  note: 'Note',
};

function formatDate(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}

/**
 * Article page for a Markdown record: header (title, dates, reading time,
 * tags, series), draft banner, TOC (sticky sidebar when the article is >= 60rem wide, collapsible
 * above the body otherwise), body HTML, references, series navigation and a
 * related slot. Server component; the only client JS is `DemoHydrator`, and
 * only when the article embeds demos.
 */
export default function ArticleLayout({ entry, rendered, series, related, footer }: ArticleLayoutProps) {
  const section = SECTION_INFO[entry.section];
  const bodyId = `article-body-${entry.slug}`;
  const hasReferences = rendered.bibliographyHtml.length > 0;
  const toc: TocItem[] = hasReferences
    ? [...rendered.toc, { id: 'references', depth: 2, text: 'References', html: 'References' }]
    : rendered.toc;
  const hasToc = toc.length >= 2;
  const fm = entry.frontmatter;
  const project = entry.section === 'projects' ? projectBySlug(entry.slug) : undefined;

  return (
    <article className="article mx-auto max-w-6xl py-4" data-status={entry.status} aria-labelledby="article-title">
      <div className={`article__grid${hasToc ? '' : ' article__grid--no-toc'}`}>
        <div className="article__main">
          <header className="article__header">
            <nav className="article__crumbs" aria-label="Breadcrumb">
              <Link href={section.href}>{section.label}</Link>
              <span aria-hidden="true"> / </span>
              <span>{entry.category}</span>
            </nav>
            {entry.isDraft ? <DraftBanner reason={fm.draftReason} /> : null}
            <h1 className="article__title" id="article-title">
              {entry.title}
            </h1>
            <p className="article__lede">{entry.excerpt}</p>
            <dl className="article__meta">
              <div>
                <dt>Published</dt>
                <dd>
                  <time dateTime={entry.date}>{formatDate(entry.date)}</time>
                </dd>
              </div>
              {entry.updated && entry.updated !== entry.date ? (
                <div>
                  <dt>Updated</dt>
                  <dd>
                    <time dateTime={entry.updated}>{formatDate(entry.updated)}</time>
                  </dd>
                </div>
              ) : null}
              <div>
                <dt>Reading time</dt>
                <dd>{rendered.readingTimeMinutes} min</dd>
              </div>
              {fm.kind ? (
                <div>
                  <dt>Type</dt>
                  <dd>{KIND_LABEL[fm.kind] ?? fm.kind}</dd>
                </div>
              ) : null}
              {fm.difficulty ? (
                <div>
                  <dt>Level</dt>
                  <dd>{DIFFICULTY_LABEL[fm.difficulty] ?? fm.difficulty}</dd>
                </div>
              ) : null}
              {series ? (
                <div>
                  <dt>Series</dt>
                  <dd>
                    {CONTENT_FEATURES.seriesPages ? <Link href={series.series.url}>{series.series.title}</Link> : series.series.title}
                    {` (part ${series.index + 1} of ${series.total})`}
                  </dd>
                </div>
              ) : null}
            </dl>
            <TagList tags={entry.tags} />
          </header>

          {project && project.chapters.length > 0 ? <CaseStudy project={project} /> : null}

          {hasToc ? (
            <details className="article__toc-mobile">
              <summary>Contents</summary>
              <TableOfContents items={toc} idPrefix="mobile" title="On this page" />
            </details>
          ) : null}

          <div className="article-body" id={bodyId} dangerouslySetInnerHTML={{ __html: rendered.html }} />

          {hasReferences ? (
            <section className="article__references" aria-labelledby="references">
              <h2 id="references">References</h2>
              <div dangerouslySetInnerHTML={{ __html: rendered.bibliographyHtml }} />
            </section>
          ) : null}

          {series || related || footer || CONTENT_FEATURES.feeds ? (
            <footer className="article__footer">
              {series ? <SeriesNav nav={series} /> : null}
              {related}
              {footer}
              {CONTENT_FEATURES.feeds ? (
                <p className="article__feeds">
                  Follow new posts via <a href={withBasePath(FEED_PATHS.rss)} type="application/rss+xml">RSS</a> or{' '}
                  <a href={withBasePath(FEED_PATHS.atom)} type="application/atom+xml">Atom</a>.
                </p>
              ) : null}
            </footer>
          ) : null}
        </div>

        {hasToc ? (
          <aside className="article__aside" aria-label="Table of contents">
            <TableOfContents items={toc} idPrefix="sidebar" />
          </aside>
        ) : null}
      </div>
      {rendered.demoIds.length > 0 ? <DemoHydrator containerId={bodyId} /> : null}
    </article>
  );
}
