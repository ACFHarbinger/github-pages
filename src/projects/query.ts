import type { ProjectQueryState } from './query-types';
import { EMPTY_PROJECT_QUERY, MAX_PROJECT_COMPARE, PROJECT_VIEWS } from './query-types';
import type { ProjectRecord, ProjectView } from '@/src/interfaces/project';

export type { ProjectQueryState } from './query-types';
export { EMPTY_PROJECT_QUERY, MAX_PROJECT_COMPARE } from './query-types';

function readList(params: URLSearchParams, key: string): string[] {
  const raw = params.get(key);
  if (!raw) return [];
  const seen = new Set<string>();
  const values: string[] = [];
  for (const part of raw.split(',')) {
    const value = part.trim();
    if (!value || seen.has(value)) continue;
    seen.add(value);
    values.push(value);
  }
  return values;
}

function isView(value: string | null): value is ProjectView {
  return PROJECT_VIEWS.some((view) => view === value);
}

/** Parses a search string (`?a=b` or `a=b`) into explorer state. Unknown keys are ignored. */
export function parseProjectQuery(search: string): ProjectQueryState {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  const view = params.get('view');
  return {
    q: (params.get('q') ?? '').trim(),
    categories: readList(params, 'category'),
    technologies: readList(params, 'tech'),
    view: isView(view) ? view : 'bento',
    compare: readList(params, 'compare').slice(0, MAX_PROJECT_COMPARE),
    focus: (params.get('focus') ?? '').trim(),
  };
}

/** Serializes explorer state. Default values are omitted so a clean page has no query string. */
export function serializeProjectQuery(query: ProjectQueryState): string {
  const params = new URLSearchParams();
  if (query.q) params.set('q', query.q);
  if (query.categories.length > 0) params.set('category', query.categories.join(','));
  if (query.technologies.length > 0) params.set('tech', query.technologies.join(','));
  if (query.view !== 'bento') params.set('view', query.view);
  if (query.compare.length > 0) params.set('compare', query.compare.slice(0, MAX_PROJECT_COMPARE).join(','));
  if (query.focus) params.set('focus', query.focus);
  return params.toString();
}

export function projectMatchesQuery(project: ProjectRecord, query: ProjectQueryState): boolean {
  if (query.categories.length > 0 && !query.categories.includes(project.category)) return false;
  if (query.technologies.length > 0 && !project.technologies.some((tech) => query.technologies.includes(tech))) return false;
  const needle = query.q.trim().toLowerCase();
  if (!needle) return true;
  const haystack = [project.title, project.excerpt, project.category, ...project.technologies, ...project.outcomes]
    .join('\n')
    .toLowerCase();
  return haystack.includes(needle);
}

export function filterProjects(projects: readonly ProjectRecord[], query: ProjectQueryState): ProjectRecord[] {
  return projects.filter((project) => projectMatchesQuery(project, query));
}

export interface ProjectGroup {
  category: string;
  projects: ProjectRecord[];
}

/** Groups filtered projects in catalog category order. */
export function groupProjects(projects: readonly ProjectRecord[], catalog: readonly ProjectRecord[]): ProjectGroup[] {
  const order: string[] = [];
  for (const project of catalog) {
    if (!order.includes(project.category)) order.push(project.category);
  }
  return order
    .map((category) => ({ category, projects: projects.filter((project) => project.category === category) }))
    .filter((group) => group.projects.length > 0);
}

export function toggleValue(values: readonly string[], value: string): string[] {
  return values.includes(value) ? values.filter((item) => item !== value) : [...values, value];
}

/** Adds `id` to the comparison unless it is already there or the list is full. */
export function toggleCompare(compare: readonly string[], id: string): { compare: string[]; rejected: boolean } {
  if (compare.includes(id)) return { compare: compare.filter((item) => item !== id), rejected: false };
  if (compare.length >= MAX_PROJECT_COMPARE) return { compare: [...compare], rejected: true };
  return { compare: [...compare, id], rejected: false };
}

export function projectsByIds(catalog: readonly ProjectRecord[], ids: readonly string[]): ProjectRecord[] {
  const byId = new Map(catalog.map((project) => [project.id, project]));
  return ids.map((id) => byId.get(id)).filter((project): project is ProjectRecord => Boolean(project));
}

export function hasActiveFilters(query: ProjectQueryState): boolean {
  return query.q.length > 0 || query.categories.length > 0 || query.technologies.length > 0;
}

export function clearFilters(query: ProjectQueryState): ProjectQueryState {
  return { ...EMPTY_PROJECT_QUERY, view: query.view, compare: query.compare, focus: '' };
}
