import type { DemoId, DemoMeta } from '../types';

/**
 * Lane 3 (3D and interactive) demo copy shown on `/lab/<id>`. Plain data only (no JSX, no imports of
 * components) so server components can import it. Owned exclusively by that lane.
 */
export const threeMeta: Partial<Record<DemoId, DemoMeta>> = {
  'research-map-3d': {
    about: [
      'Every research area, article, project and demo on this site is a node. Documents link to the tags they carry, tags link to the research area they belong to, and research areas link to each other and to the pages they point at. Draft pages are left out.',
      'Positions come from a seeded force-directed layout (after Fruchterman and Reingold): linked nodes attract, all nodes repel, and the layout cools over a fixed number of steps. The same site index always gives the same picture.',
      'Shape and colour both encode the kind of node, and the list view carries the same information as text, so nothing depends on colour or on WebGL.',
    ],
    howTo: [
      'Click a node, or focus the scene and press N (next) or P (previous) to step through nodes; Escape clears the selection.',
      'Drag to rotate. With the scene focused, arrow keys rotate, + and - zoom, and R resets the view. Ctrl + scroll or a pinch also zooms.',
      'The card under the scene links to the selected page and lists its neighbours. "List view" shows every node as text.',
    ],
    references: [
      {
        title: 'Fruchterman and Reingold (1991), Graph drawing by force-directed placement, Software: Practice and Experience 21(11)',
        url: 'https://doi.org/10.1002/spe.4380211102',
      },
      { title: 'react-three-fiber documentation', url: 'https://r3f.docs.pmnd.rs/' },
    ],
  },
};
