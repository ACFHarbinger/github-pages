import { PROJECT_CHAPTER_ROLES } from '@/src/interfaces/project';
import type { ProjectInput, ProjectRecord } from '@/src/interfaces/project';

const ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function push(issues: string[], id: string, message: string) {
  issues.push(`${id}: ${message}`);
}

/** Checks one authoring record. Returns human-readable issues; an empty list means it is valid. */
export function validateProjectInput(project: ProjectInput): string[] {
  const issues: string[] = [];
  const id = project.id || '(missing id)';
  if (!ID_PATTERN.test(project.id ?? '')) push(issues, id, 'id must be a kebab-case slug');
  if (!project.title?.trim()) push(issues, id, 'title is required');
  if (!project.excerpt?.trim() || project.excerpt.trim().length < 20) push(issues, id, 'excerpt must be at least 20 characters');
  if (!project.category?.trim()) push(issues, id, 'category is required');
  if (project.writeupSlug !== undefined && !ID_PATTERN.test(project.writeupSlug)) push(issues, id, 'writeupSlug must be a kebab-case slug');

  const roles = new Set<string>();
  for (const chapter of project.chapters) {
    if (!ID_PATTERN.test(chapter.id)) push(issues, id, `chapter id "${chapter.id}" must be kebab-case`);
    if (!PROJECT_CHAPTER_ROLES.includes(chapter.role)) push(issues, id, `chapter "${chapter.id}" has an unknown role`);
    if (roles.has(chapter.role)) push(issues, id, `role "${chapter.role}" is repeated`);
    roles.add(chapter.role);
    if (!chapter.summary.trim()) push(issues, id, `chapter "${chapter.id}" needs a summary`);
  }

  for (const metric of project.metrics) {
    if (!metric.label.trim() || !metric.value.trim()) push(issues, id, 'metrics need a label and a value');
    if (metric.kind === 'measured' && !metric.source?.trim()) {
      push(issues, id, `measured metric "${metric.label}" needs a source`);
    }
  }

  for (const point of project.visualization?.points ?? []) {
    if (!Number.isFinite(point.value)) push(issues, id, `visualization point "${point.label}" needs a finite value`);
    if (!point.source?.trim()) push(issues, id, `visualization point "${point.label}" needs a source`);
  }
  if (project.visualization && !project.visualization.summary.trim()) {
    push(issues, id, 'visualization needs a plain-language summary');
  }

  for (const item of project.media) {
    if (item.kind === 'image' && !item.alt.trim()) push(issues, id, 'image media needs alt text');
    if (item.kind === 'image' && !item.src.startsWith('/')) push(issues, id, 'image src must be a site-relative path');
    if (item.kind === 'document' && !item.label.trim()) push(issues, id, 'document media needs a label');
  }

  for (const link of [...project.links, ...project.related]) {
    if (!link.label.trim()) push(issues, id, 'links need a label');
    if (!link.href.startsWith('/') && !/^https?:\/\//i.test(link.href)) {
      push(issues, id, `link "${link.label}" must be site-relative or absolute http(s)`);
    }
  }
  return issues;
}

export function validateProjectInputs(projects: readonly ProjectInput[]): string[] {
  const issues = projects.flatMap((project) => validateProjectInput(project));
  const ids = new Set<string>();
  for (const project of projects) {
    if (ids.has(project.id)) issues.push(`${project.id}: duplicate id`);
    ids.add(project.id);
  }
  return issues;
}

/** Assembled records keep the same rules, plus a write-up link only for draft pages. */
export function validateProjectRecord(project: ProjectRecord): string[] {
  const issues = validateProjectInput(project);
  if (project.writeupHref && !project.isDraft) {
    issues.push(`${project.id}: a write-up about the author's work must stay a draft`);
  }
  if (project.writeupHref && project.writeupHref !== `/content/projects/${project.id}`) {
    issues.push(`${project.id}: writeupHref must be /content/projects/${project.id}`);
  }
  return issues;
}
