import React from 'react';
import type { ProjectRecord } from '@/src/interfaces/project';
import { withBasePath } from '@/src/utils/basePath';
import ProjectAnchor from './ProjectAnchor';
import './project-explorer.css';

export interface CaseStudyProps {
  project: ProjectRecord;
}

/**
 * Scrollytelling case-study chrome (UI10).
 * Chapters, metrics, the architecture list, and the media gallery are ordinary
 * HTML, so they remain when JavaScript, WebGL, or motion is unavailable.
 * Sticky positioning is the only "scroll" effect; reduced motion does not add another.
 */
export default function CaseStudy({ project }: CaseStudyProps) {
  if (project.chapters.length === 0) return null;
  const labelledBy = `case-study-${project.id}`;

  return (
    <section className="case-study my-8 rounded-2xl border border-slate-200 bg-white/60 p-4 dark:border-slate-700 dark:bg-slate-900/40 sm:p-6" aria-labelledby={labelledBy}>
      <h2 id={labelledBy} className="text-xl font-bold text-slate-900 dark:text-white">
        Case study
      </h2>
      <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
        Short blocks for this project. The article below is the full write-up. Nothing here is a measured score unless the metric says where it came from.
      </p>
      <div className="case-study__layout mt-6">
        <nav className="case-study__nav" aria-label="Case study chapters">
          <ol className="space-y-2 text-sm">
            {project.chapters.map((chapter) => (
              <li key={chapter.id}>
                <a className="text-purple-700 hover:text-purple-600 dark:text-purple-400 dark:hover:text-purple-300" href={`#case-${project.id}-${chapter.id}`}>
                  {chapter.title}
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <div className="space-y-8">
          {project.chapters.map((chapter) => (
            <section key={chapter.id} id={`case-${project.id}-${chapter.id}`} className="case-study__chapter" aria-labelledby={`case-${project.id}-${chapter.id}-title`}>
              <h3 id={`case-${project.id}-${chapter.id}-title`} className="text-lg font-semibold text-slate-900 dark:text-white">
                {chapter.title}
              </h3>
              <p className="mt-2 text-slate-700 dark:text-slate-300">{chapter.summary}</p>
              {chapter.role === 'architecture' && project.architecture.length > 0 ? (
                <ol className="case-study__flow mt-4" aria-label={`${project.title} architecture`}>
                  {project.architecture.map((step) => (
                    <li key={step} className="text-sm text-slate-800 dark:text-slate-200">
                      {step}
                    </li>
                  ))}
                </ol>
              ) : null}
              {chapter.role === 'related' && project.related.length > 0 ? (
                <ul className="mt-3 space-y-2">
                  {project.related.map((link) => (
                    <li key={link.href}>
                      <ProjectAnchor href={link.href}>{link.label}</ProjectAnchor>
                    </li>
                  ))}
                </ul>
              ) : null}
              {chapter.anchor ? (
                <p className="mt-3">
                  <a className="text-sm font-medium text-purple-700 hover:text-purple-600 dark:text-purple-400" href={`#${chapter.anchor}`}>
                    Read this in the article
                  </a>
                </p>
              ) : null}
            </section>
          ))}

          {project.media.length > 0 ? (
            <section aria-labelledby={`case-${project.id}-media`}>
              <h3 id={`case-${project.id}-media`} className="text-lg font-semibold text-slate-900 dark:text-white">
                Media
              </h3>
              <ul className="mt-3 space-y-4">
                {project.media.map((item) => (
                  <li key={item.kind === 'image' ? item.src : item.href}>
                    <figure>
                      {item.kind === 'image' ? (
                        <img src={withBasePath(item.src)} alt={item.alt} loading="lazy" className="max-h-80 w-full rounded-xl object-contain" />
                      ) : (
                        <ProjectAnchor href={item.href}>{item.label}</ProjectAnchor>
                      )}
                      {item.caption ? <figcaption className="mt-2 text-sm text-slate-600 dark:text-slate-400">{item.caption}</figcaption> : null}
                    </figure>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {project.visualization ? (
            <section aria-labelledby={`case-${project.id}-viz`}>
              <h3 id={`case-${project.id}-viz`} className="text-lg font-semibold text-slate-900 dark:text-white">
                {project.visualization.title}
              </h3>
              <p className="mt-2 text-slate-700 dark:text-slate-300">{project.visualization.summary}</p>
              <table className="mt-3 w-full text-left text-sm">
                <caption className="sr-only">{project.visualization.summary}</caption>
                <thead>
                  <tr>
                    <th scope="col" className="py-1 pr-3 font-semibold text-slate-900 dark:text-white">Label</th>
                    <th scope="col" className="py-1 pr-3 font-semibold text-slate-900 dark:text-white">Value</th>
                    <th scope="col" className="py-1 font-semibold text-slate-900 dark:text-white">Source</th>
                  </tr>
                </thead>
                <tbody>
                  {project.visualization.points.map((point) => (
                    <tr key={point.label} className="border-t border-slate-200 dark:border-slate-700">
                      <th scope="row" className="py-1 pr-3 font-medium text-slate-800 dark:text-slate-200">{point.label}</th>
                      <td className="py-1 pr-3 text-slate-700 dark:text-slate-300">{point.value}</td>
                      <td className="py-1 text-slate-600 dark:text-slate-400">{point.source}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          ) : null}
        </div>

        <aside className="case-study__metrics" aria-label="Project metrics">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Metrics</h3>
          {project.metrics.length === 0 ? (
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">No metrics are published for this project.</p>
          ) : (
            <dl className="mt-3 space-y-3">
              {project.metrics.map((metric) => (
                <div key={metric.label}>
                  <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">{metric.label}</dt>
                  <dd className="text-sm text-slate-900 dark:text-white">{metric.value}</dd>
                  {metric.note ? <dd className="text-xs text-slate-500 dark:text-slate-400">{metric.note}</dd> : null}
                  {metric.kind === 'measured' && metric.source ? (
                    <dd className="text-xs text-slate-500 dark:text-slate-400">Source: {metric.source}</dd>
                  ) : null}
                </div>
              ))}
            </dl>
          )}
        </aside>
      </div>
    </section>
  );
}
