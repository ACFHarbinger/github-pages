'use client';

import { useEffect, useMemo, useState } from 'react';
import { RESEARCH_GRAPH } from '../../../../../constants/researchGraph';
import { SEARCH_INDEX_PATH } from '../../../../../interfaces/search';
import type { SearchDoc } from '../../../../../interfaces/search';
import { buildResearchGraph, readSearchDocs } from '../../../../../simulations/three/researchGraph';
import type { ResearchMapGraph } from '../../../../../simulations/three/researchGraph';
import { withBasePath } from '../../../../../utils/basePath';

export type ResearchMapDataStatus = 'loading' | 'ready' | 'partial';

export interface ResearchMapData {
  /**
   * `loading` while the search index downloads (the graph holds research areas
   * only), `ready` once documents are in, `partial` when the index failed and
   * only the research areas are shown.
   */
  status: ResearchMapDataStatus;
  graph: ResearchMapGraph;
}

export type SearchDocsLoader = (signal: AbortSignal) => Promise<SearchDoc[]>;

/** Fetches `/search-index.json` from this site (basePath-aware). No third-party requests. */
export const loadSearchDocs: SearchDocsLoader = async (signal) => {
  const url = new URL(withBasePath(SEARCH_INDEX_PATH), window.location.href);
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`search index: HTTP ${response.status}`);
  const docs = readSearchDocs(await response.json());
  if (!docs) throw new Error('search index: unexpected shape');
  return docs;
};

/**
 * Builds the research-map graph from the hand-written research areas plus the
 * site's search index. LIGHT: no three.js import. The request is aborted on unmount.
 */
export function useResearchMapData(loader: SearchDocsLoader = loadSearchDocs): ResearchMapData {
  const [docs, setDocs] = useState<SearchDoc[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    loader(controller.signal).then(
      (result) => {
        if (!controller.signal.aborted) setDocs(result);
      },
      () => {
        if (!controller.signal.aborted) setFailed(true);
      },
    );
    return () => controller.abort();
  }, [loader]);

  const graph = useMemo(() => buildResearchGraph(docs ?? [], RESEARCH_GRAPH), [docs]);
  const status: ResearchMapDataStatus = docs ? 'ready' : failed ? 'partial' : 'loading';
  return { status, graph };
}
