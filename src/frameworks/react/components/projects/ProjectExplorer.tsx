'use client';

import React, { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { ProjectRecord, ProjectView } from '@/src/interfaces/project';
import { PROJECT_VIEWS } from '@/src/interfaces/project';
import {
  clearFilters,
  filterProjects,
  groupProjects,
  hasActiveFilters,
  parseProjectQuery,
  projectsByIds,
  serializeProjectQuery,
  toggleCompare,
  toggleValue,
} from '@/src/projects/query';
import type { ProjectQueryState } from '@/src/projects/query';
import { EMPTY_PROJECT_QUERY, MAX_PROJECT_COMPARE } from '@/src/projects/query';
import { captureProjectRects, flipProjectCards, projectMotionMode, runProjectUpdate, supportsViewTransitions } from '@/src/projects/motion';
import type { ProjectRect } from '@/src/projects/motion';
import { useReducedMotion } from '@/src/hooks/useReducedMotion';
import Badge from '../ui/Badge';
import GlassCard from '../ui/GlassCard';
import SectionHeading from '../ui/SectionHeading';
import ProjectAnchor from './ProjectAnchor';
import './project-explorer.css';

export interface ProjectExplorerProps {
  projects: readonly ProjectRecord[];
  /** When set, skips the media-query hook. Tests use this. */
  reducedMotion?: boolean;
}

const VIEW_LABEL: Record<ProjectView, string> = {
  bento: 'Bento',
  list: 'List',
  table: 'Table',
};

function writeQuery(next: ProjectQueryState) {
  if (typeof window === 'undefined') return;
  const qs = serializeProjectQuery(next);
  const url = `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`;
  window.history.replaceState(null, '', url);
}

function ProjectLinks({ project }: { project: ProjectRecord }) {
  const links = [
    ...(project.writeupHref ? [{ label: project.isDraft ? 'Draft write-up' : 'Write-up', href: project.writeupHref }] : []),
    ...project.links,
  ];
  if (links.length === 0) return null;
  return (
    <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-2">
      {links.map((link) => (
        <li key={`${link.href}-${link.label}`}>
          <ProjectAnchor href={link.href}>{link.label}</ProjectAnchor>
        </li>
      ))}
    </ul>
  );
}

function CompareBox({
  project,
  checked,
  onToggle,
}: {
  project: ProjectRecord;
  checked: boolean;
  onToggle: (id: string) => void;
}) {
  const id = `compare-${project.id}`;
  return (
    <label htmlFor={id} className="inline-flex min-h-[44px] items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
      <input id={id} type="checkbox" checked={checked} onChange={() => onToggle(project.id)} />
      Compare
      <span className="sr-only">{project.title}</span>
    </label>
  );
}

export default function ProjectExplorer({ projects, reducedMotion }: ProjectExplorerProps) {
  const mediaReduced = useReducedMotion();
  const reduced = reducedMotion ?? mediaReduced;
  const uid = useId().replace(/:/g, '');
  const resultsRef = useRef<HTMLDivElement>(null);
  const pendingFlip = useRef<Map<string, ProjectRect> | null>(null);
  const [query, setQuery] = useState<ProjectQueryState>(EMPTY_PROJECT_QUERY);
  const [announcement, setAnnouncement] = useState('');
  const mounted = useRef(false);

  useEffect(() => {
    const parsed = parseProjectQuery(window.location.search);
    setQuery(parsed);
    if (parsed.focus) {
      document.getElementById(`project-${parsed.focus}`)?.scrollIntoView({ block: 'nearest' });
    }
  }, []);

  const visible = useMemo(() => filterProjects(projects, query), [projects, query]);
  const groups = useMemo(() => groupProjects(visible, projects), [visible, projects]);
  const technologies = useMemo(() => {
    const values: string[] = [];
    for (const project of projects) {
      for (const tech of project.technologies) {
        if (!values.includes(tech)) values.push(tech);
      }
    }
    return values;
  }, [projects]);
  const categories = useMemo(() => {
    const values: string[] = [];
    for (const project of projects) {
      if (!values.includes(project.category)) values.push(project.category);
    }
    return values;
  }, [projects]);
  const compared = useMemo(() => projectsByIds(projects, query.compare), [projects, query.compare]);

  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    const noun = visible.length === 1 ? 'project' : 'projects';
    setAnnouncement(`${visible.length} ${noun}`);
  }, [visible.length]);

  useLayoutEffect(() => {
    const previous = pendingFlip.current;
    pendingFlip.current = null;
    if (!previous) return;
    flipProjectCards(resultsRef.current, previous, reduced);
  }, [query, reduced]);

  const commit = (next: ProjectQueryState) => {
    const mode = projectMotionMode(reduced, supportsViewTransitions());
    pendingFlip.current = mode === 'flip' ? captureProjectRects(resultsRef.current) : null;
    runProjectUpdate(mode, () => {
      setQuery(next);
      writeQuery(next);
    });
  };

  const onCompare = (id: string) => {
    const result = toggleCompare(query.compare, id);
    if (result.rejected) {
      setAnnouncement(`Compare holds up to ${MAX_PROJECT_COMPARE} projects. Remove one to add another.`);
      return;
    }
    commit({ ...query, compare: result.compare });
  };

  const onViewKeyDown = (event: React.KeyboardEvent<HTMLElement>) => {
    const index = PROJECT_VIEWS.indexOf(query.view);
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowDown' && event.key !== 'ArrowLeft' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    const delta = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : -1;
    const nextIndex = (index + delta + PROJECT_VIEWS.length) % PROJECT_VIEWS.length;
    const view = PROJECT_VIEWS[nextIndex];
    const buttons = event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="radio"]');
    buttons?.[nextIndex]?.focus();
    commit({ ...query, view });
  };

  return (
    <section className="project-explorer space-y-6" aria-labelledby={`${uid}-heading`}>
      <h2 id={`${uid}-heading`} className="sr-only">
        Project explorer
      </h2>
      <div className="sr-only" aria-live="polite">
        {announcement}
      </div>

      <form role="search" className="space-y-2" onSubmit={(event) => event.preventDefault()}>
        <label htmlFor="project-search" className="block text-sm font-medium text-slate-800 dark:text-slate-200">
          Search projects
        </label>
        <input
          id="project-search"
          type="search"
          value={query.q}
          autoComplete="off"
          placeholder="Title, technology, or outcome"
          onChange={(event) => commit({ ...query, q: event.target.value })}
          className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-slate-900 dark:border-slate-600 dark:bg-slate-900 dark:text-white"
        />
      </form>

      <fieldset>
        <legend className="text-sm font-medium text-slate-800 dark:text-slate-200">Category</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          <button
            type="button"
            aria-pressed={query.categories.length === 0}
            className="min-h-[44px] rounded-full border border-slate-300 px-3 text-sm text-slate-800 dark:border-slate-600 dark:text-slate-100"
            onClick={() => commit({ ...query, categories: [] })}
          >
            All
          </button>
          {categories.map((category) => {
            const pressed = query.categories.includes(category);
            return (
              <button
                key={category}
                type="button"
                aria-pressed={pressed}
                className="min-h-[44px] rounded-full border border-slate-300 px-3 text-sm text-slate-800 dark:border-slate-600 dark:text-slate-100"
                onClick={() => commit({ ...query, categories: toggleValue(query.categories, category) })}
              >
                {category}
              </button>
            );
          })}
        </div>
      </fieldset>

      {technologies.length > 0 ? (
        <fieldset>
          <legend className="text-sm font-medium text-slate-800 dark:text-slate-200">Technology</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {technologies.map((tech) => {
              const pressed = query.technologies.includes(tech);
              return (
                <button
                  key={tech}
                  type="button"
                  aria-pressed={pressed}
                  className="min-h-[44px] rounded-full border border-slate-300 px-3 text-sm text-slate-800 dark:border-slate-600 dark:text-slate-100"
                  onClick={() => commit({ ...query, technologies: toggleValue(query.technologies, tech) })}
                >
                  {tech}
                </button>
              );
            })}
          </div>
        </fieldset>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="radiogroup" aria-label="Layout" className="flex flex-wrap gap-2">
          {PROJECT_VIEWS.map((view) => (
            <button
              key={view}
              type="button"
              role="radio"
              aria-checked={query.view === view}
              tabIndex={query.view === view ? 0 : -1}
              className="min-h-[44px] rounded-lg border border-slate-300 px-3 text-sm text-slate-800 dark:border-slate-600 dark:text-slate-100"
              onClick={() => commit({ ...query, view })}
              onKeyDown={onViewKeyDown}
            >
              {VIEW_LABEL[view]}
            </button>
          ))}
        </div>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          {visible.length} {visible.length === 1 ? 'project' : 'projects'}
          {hasActiveFilters(query) ? (
            <>
              {' '}
              <button type="button" className="min-h-[44px] underline" onClick={() => commit(clearFilters(query))}>
                Clear filters
              </button>
            </>
          ) : null}
        </p>
      </div>

      <div id="project-results" ref={resultsRef} className="project-explorer__results" data-view={query.view}>
        {visible.length === 0 ? (
          <p className="text-slate-600 dark:text-slate-300" role="status">
            No projects match these filters.
          </p>
        ) : query.view === 'table' ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[40rem] text-left text-sm">
              <caption className="sr-only">Projects matching the current filters</caption>
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-700">
                  <th scope="col" className="py-2 pr-3 font-semibold text-slate-900 dark:text-white">Project</th>
                  <th scope="col" className="py-2 pr-3 font-semibold text-slate-900 dark:text-white">Category</th>
                  <th scope="col" className="py-2 pr-3 font-semibold text-slate-900 dark:text-white">Technologies</th>
                  <th scope="col" className="py-2 pr-3 font-semibold text-slate-900 dark:text-white">Outcome</th>
                  <th scope="col" className="py-2 font-semibold text-slate-900 dark:text-white">Compare</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((project) => (
                  <tr
                    key={project.id}
                    id={`project-${project.id}`}
                    data-project-id={project.id}
                    className="border-b border-slate-100 align-top dark:border-slate-800"
                    style={reduced ? undefined : { viewTransitionName: `project-${project.id}` }}
                  >
                    <th scope="row" className="py-3 pr-3 font-semibold text-slate-900 dark:text-white">
                      {project.title}
                      {project.isDraft ? <span className="ml-2 text-xs font-medium text-amber-700 dark:text-amber-300">Draft</span> : null}
                    </th>
                    <td className="py-3 pr-3 text-slate-700 dark:text-slate-300">{project.category}</td>
                    <td className="py-3 pr-3 text-slate-700 dark:text-slate-300">{project.technologies.join(', ') || '—'}</td>
                    <td className="py-3 pr-3 text-slate-700 dark:text-slate-300">{project.outcomes[0] ?? project.excerpt}</td>
                    <td className="py-3">
                      <CompareBox project={project} checked={query.compare.includes(project.id)} onToggle={onCompare} />
                      <ProjectLinks project={project} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="space-y-8">
            {groups.map((group) => (
              <section key={group.category}>
                <SectionHeading title={group.category} icon={<span aria-hidden="true" className="h-3 w-3 rounded-full bg-purple-500" />} />
                <ul className={query.view === 'bento' ? 'grid gap-6 md:grid-cols-2' : 'space-y-4'} role="list">
                  {group.projects.map((project) => (
                    <li
                      key={project.id}
                      id={`project-${project.id}`}
                      data-project-id={project.id}
                      style={reduced ? undefined : { viewTransitionName: `project-${project.id}` }}
                    >
                      <GlassCard className="project-card h-full p-6">
                        <h3 className="text-xl font-bold text-slate-900 dark:text-white">{project.title}</h3>
                        {project.isDraft ? (
                          <p className="mt-1 text-xs font-medium text-amber-700 dark:text-amber-300">Draft write-up</p>
                        ) : null}
                        <p className="mt-2 text-slate-600 dark:text-slate-300">{project.excerpt}</p>
                        {project.technologies.length > 0 ? (
                          <ul className="mt-4 flex flex-wrap gap-2" aria-label={`${project.title} technologies`}>
                            {project.technologies.map((tech) => (
                              <li key={tech}>
                                <Badge>{tech}</Badge>
                              </li>
                            ))}
                          </ul>
                        ) : null}
                        <ProjectLinks project={project} />
                        <div className="mt-3">
                          <CompareBox project={project} checked={query.compare.includes(project.id)} onToggle={onCompare} />
                        </div>
                      </GlassCard>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>

      {compared.length >= 2 ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[36rem] text-left text-sm">
            <caption className="mb-2 text-left text-lg font-semibold text-slate-900 dark:text-white">Comparison</caption>
            <thead>
              <tr>
                <th scope="col" className="py-2 pr-3 font-semibold text-slate-900 dark:text-white">Field</th>
                {compared.map((project) => (
                  <th key={project.id} scope="col" className="py-2 pr-3 font-semibold text-slate-900 dark:text-white">
                    {project.title}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {(
                [
                  ['Category', (project: ProjectRecord) => project.category],
                  ['Technologies', (project: ProjectRecord) => project.technologies.join(', ') || '—'],
                  ['Outcome', (project: ProjectRecord) => project.outcomes[0] ?? '—'],
                  ['Architecture', (project: ProjectRecord) => project.architecture.join(' → ') || 'Not published'],
                ] as const
              ).map(([label, read]) => (
                <tr key={label} className="border-t border-slate-200 align-top dark:border-slate-700">
                  <th scope="row" className="py-2 pr-3 font-medium text-slate-800 dark:text-slate-200">
                    {label}
                  </th>
                  {compared.map((project) => (
                    <td key={project.id} className="py-2 pr-3 text-slate-700 dark:text-slate-300">
                      {read(project)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-sm text-slate-500 dark:text-slate-400">Select two or three projects to compare them in a table.</p>
      )}
    </section>
  );
}
