'use client';

/**
 * `research-map-3d` demo (DemoProps contract, src/demos/types.ts). Code-split:
 * reached only through `src/demos/registry/three.ts` or the home hero's
 * `next/dynamic` import, never from the home page's initial bundle.
 */

import { useCallback, useId, useMemo, useState } from 'react';
import type { KeyboardEvent } from 'react';
import type { DemoProps } from '../../../../../demos/types';
import { countByKind, layoutResearchGraph, neighborIds, NODE_KIND_LABELS } from '../../../../../simulations/three/researchGraph';
import type { ResearchMapGraph } from '../../../../../simulations/three/researchGraph';
import { cycleId, keyToStep } from '../../../../../simulations/three/selection';
import { EmbedDisclosure } from '../shared/EmbedDisclosure';
import { SceneShell } from '../shared/SceneShell';
import { sceneHintClass, sceneStackClass } from '../shared/sceneUi';
import { ResearchMapCard } from './ResearchMapCard';
import { ResearchMapList } from './ResearchMapList';
import { ResearchMapScene } from './ResearchMapScene';
import { useResearchMapData } from './useResearchMapData';
import type { SearchDocsLoader } from './useResearchMapData';

export interface ResearchMap3DProps extends DemoProps {
  /** Test seam: replaces the search-index request. */
  loadDocs?: SearchDocsLoader;
  /** Heading level for the demo title (default: h2 in full mode, h3 in embed mode). */
  headingLevel?: 2 | 3;
}

function overviewSentence(graph: ResearchMapGraph): string {
  const parts = countByKind(graph)
    .filter((entry) => entry.count > 0)
    .map((entry) => `${entry.count} ${(entry.count === 1 ? NODE_KIND_LABELS[entry.kind].singular : NODE_KIND_LABELS[entry.kind].plural).toLowerCase()}`);
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : parts[0] ?? 'no items';
  return `The map shows ${list}, joined by ${graph.edges.length} links.`;
}

export default function ResearchMap3D({ mode, loadDocs, headingLevel }: ResearchMap3DProps) {
  const { status, graph } = useResearchMapData(loadDocs);
  const positions = useMemo(() => layoutResearchGraph(graph), [graph]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const titleId = useId();

  const nodesById = useMemo(() => new Map(graph.nodes.map((node) => [node.id, node] as const)), [graph]);
  const order = useMemo(() => graph.nodes.map((node) => node.id), [graph]);
  const selected = selectedId ? nodesById.get(selectedId) ?? null : null;
  const neighborSet = useMemo(() => (selected ? neighborIds(graph, selected.id) : new Set<string>()), [graph, selected]);
  const neighbors = useMemo(
    () => order.filter((id) => neighborSet.has(id)).map((id) => nodesById.get(id)!),
    [order, neighborSet, nodesById],
  );
  const focusIds = useMemo(() => (selected ? new Set([selected.id, ...Array.from(neighborSet)]) : new Set<string>()), [selected, neighborSet]);

  const select = useCallback((id: string) => setSelectedId((current) => (current === id ? null : id)), []);
  const jump = useCallback((id: string) => setSelectedId(id), []);
  const clear = useCallback(() => setSelectedId(null), []);

  const handleKey = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      if (event.key === 'Escape') {
        if (!selectedId) return false;
        setSelectedId(null);
        return true;
      }
      const step = keyToStep(event.key);
      if (step === 0) return false;
      setSelectedId((current) => cycleId(order, current, step));
      return true;
    },
    [order, selectedId],
  );

  const summary = selected
    ? `Selected ${NODE_KIND_LABELS[selected.kind].singular.toLowerCase()}: ${selected.label}. Connected to ${neighbors.length} ${neighbors.length === 1 ? 'node' : 'nodes'}.`
    : overviewSentence(graph);

  const Heading = (headingLevel ?? (mode === 'full' ? 2 : 3)) === 2 ? 'h2' : 'h3';

  return (
    <section className={sceneStackClass(mode)} aria-labelledby={titleId} data-demo="research-map-3d" data-data-status={status}>
      <header className="space-y-1">
        <Heading id={titleId} className="text-lg font-semibold text-slate-900 dark:text-white">
          Research map in 3D
        </Heading>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Research areas, articles, projects and demos on this site, linked through the tags they share.
        </p>
        {status === 'loading' ? (
          <p className={sceneHintClass} role="status">
            Loading the site index; research areas are shown meanwhile.
          </p>
        ) : null}
        {status === 'partial' ? (
          <p className={sceneHintClass} role="status">
            The site index couldn&rsquo;t be loaded, so only the research areas are shown.
          </p>
        ) : null}
      </header>

      <SceneShell
        mode={mode}
        label="Research map, 3D view"
        description="A 3D graph. Spheres are articles, cubes are projects, octahedra are demos, small tetrahedra are tags and large icosahedra are research areas. Lines join items that share a tag or reference."
        summary={summary}
        initialOrbit={{ distance: 15 }}
        orbitLimits={{ minDistance: 4, maxDistance: 36 }}
        onReset={clear}
        onKeyCommand={handleKey}
        keyHelp="N and P step through nodes; Escape clears the selection."
        fallbackToggleLabel="List view"
        fallback={<ResearchMapList graph={graph} selectedId={selectedId} onSelect={select} />}
      >
        <ResearchMapScene graph={graph} positions={positions} selectedId={selectedId} focusIds={focusIds} onSelect={select} />
      </SceneShell>

      <EmbedDisclosure mode={mode} summary={selected ? `Details: ${selected.label}` : 'Node details'} testId="research-map-card-disclosure">
        <ResearchMapCard node={selected} neighbors={neighbors} onSelect={jump} onClear={clear} />
      </EmbedDisclosure>
    </section>
  );
}
