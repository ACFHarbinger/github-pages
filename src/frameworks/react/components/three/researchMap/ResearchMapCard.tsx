'use client';

import { ArrowUpRight, X } from 'lucide-react';
import { NODE_KIND_LABELS } from '../../../../../simulations/three/researchGraph';
import type { ResearchMapNode } from '../../../../../simulations/three/researchGraph';
import { withBasePath } from '../../../../../utils/basePath';
import { sceneButtonClass, sceneHintClass, scenePanelClass } from '../shared/sceneUi';

interface ResearchMapCardProps {
  node: ResearchMapNode | null;
  neighbors: ResearchMapNode[];
  onSelect: (id: string) => void;
  onClear: () => void;
}

const MAX_NEIGHBORS = 8;

/** Details for the selected node: kind, description, link and a few neighbours to hop to. */
export function ResearchMapCard({ node, neighbors, onSelect, onClear }: ResearchMapCardProps) {
  if (!node) {
    return (
      <p className={`${scenePanelClass} px-4 py-3 ${sceneHintClass}`} data-testid="research-map-card">
        Select a node (click it, or focus the scene and press N / P) to see what it is and where it leads.
      </p>
    );
  }
  const shown = neighbors.slice(0, MAX_NEIGHBORS);
  return (
    <div className={`${scenePanelClass} space-y-2 px-4 py-3`} data-testid="research-map-card">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{NODE_KIND_LABELS[node.kind].singular}</p>
          <p className="font-semibold text-slate-900 dark:text-white">{node.label}</p>
        </div>
        <button type="button" className={sceneButtonClass} onClick={onClear}>
          <X aria-hidden="true" size={15} /> Clear
        </button>
      </div>
      {node.description ? <p className="text-sm text-slate-700 dark:text-slate-300">{node.description}</p> : null}
      {node.href ? (
        <a
          href={withBasePath(node.href)}
          className="inline-flex items-center gap-1 text-sm font-medium text-sky-700 underline-offset-2 hover:underline dark:text-sky-300"
        >
          Open {node.label} <ArrowUpRight aria-hidden="true" size={15} />
        </a>
      ) : null}
      {shown.length > 0 ? (
        <div className="text-sm">
          <span className={sceneHintClass}>Connected: </span>
          {shown.map((neighbor, index) => (
            <span key={neighbor.id}>
              {index > 0 ? ', ' : ''}
              <button
                type="button"
                className="text-slate-700 underline decoration-dotted underline-offset-2 hover:text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-500 dark:text-slate-300 dark:hover:text-white"
                onClick={() => onSelect(neighbor.id)}
              >
                {neighbor.label}
              </button>
            </span>
          ))}
          {neighbors.length > shown.length ? <span className={sceneHintClass}> and {neighbors.length - shown.length} more</span> : null}
        </div>
      ) : null}
    </div>
  );
}
