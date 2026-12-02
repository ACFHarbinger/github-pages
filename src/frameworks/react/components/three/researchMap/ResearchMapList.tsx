'use client';

import { ArrowUpRight } from 'lucide-react';
import { useId } from 'react';
import { NODE_KIND_LABELS, NODE_KIND_ORDER } from '../../../../../simulations/three/researchGraph';
import type { ResearchMapGraph, ResearchMapNode } from '../../../../../simulations/three/researchGraph';
import { withBasePath } from '../../../../../utils/basePath';
import { scenePanelClass } from '../shared/sceneUi';

interface ResearchMapListProps {
  graph: ResearchMapGraph;
  selectedId: string | null;
  onSelect: (id: string) => void;
}

const chipClass =
  'inline-flex min-h-[2.25rem] items-center rounded-full border px-3 text-left text-sm transition-colors ' +
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500';
const chipIdle =
  'border-slate-300 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800';
const chipActive = 'border-slate-800 bg-slate-800 text-white dark:border-slate-200 dark:bg-slate-200 dark:text-slate-900';

function NodeChip({ node, selected, onSelect }: { node: ResearchMapNode; selected: boolean; onSelect: (id: string) => void }) {
  return (
    <li className="flex items-center gap-1">
      <button type="button" aria-pressed={selected} className={`${chipClass} ${selected ? chipActive : chipIdle}`} onClick={() => onSelect(node.id)}>
        {node.label}
      </button>
      {node.href ? (
        <a
          href={withBasePath(node.href)}
          className="inline-grid h-9 w-9 place-items-center rounded-full text-slate-500 hover:text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-500 dark:text-slate-400 dark:hover:text-white"
        >
          <ArrowUpRight aria-hidden="true" size={15} />
          <span className="sr-only">Open {node.label}</span>
        </a>
      ) : null}
    </li>
  );
}

/**
 * Text equivalent of the 3D research map: every node grouped by kind, each
 * selectable (same selection as the 3D view) and linked to its page. This is
 * what visitors without WebGL 2, or who pick "Text view", get.
 */
export function ResearchMapList({ graph, selectedId, onSelect }: ResearchMapListProps) {
  const baseId = useId();
  return (
    <div className={`${scenePanelClass} max-h-[28rem] space-y-4 overflow-y-auto p-4`} data-testid="research-map-list">
      {NODE_KIND_ORDER.map((kind) => {
        const nodes = graph.nodes.filter((node) => node.kind === kind);
        if (nodes.length === 0) return null;
        const headingId = `${baseId}-${kind}`;
        return (
          <section key={kind} aria-labelledby={headingId}>
            <h3 id={headingId} className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              {NODE_KIND_LABELS[kind].plural} ({nodes.length})
            </h3>
            <ul className="flex flex-wrap gap-x-2 gap-y-1">
              {nodes.map((node) => (
                <NodeChip key={node.id} node={node} selected={node.id === selectedId} onSelect={onSelect} />
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
