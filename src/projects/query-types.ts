import { PROJECT_VIEWS } from '@/src/interfaces/project';
import type { ProjectView } from '@/src/interfaces/project';

export { PROJECT_VIEWS };

/** How many projects the comparison table will hold. */
export const MAX_PROJECT_COMPARE = 3;

/** URL-backed explorer state. All fields are plain strings so they round-trip through the query string. */
export interface ProjectQueryState {
  q: string;
  categories: string[];
  technologies: string[];
  view: ProjectView;
  compare: string[];
  focus: string;
}

export const EMPTY_PROJECT_QUERY: ProjectQueryState = {
  q: '',
  categories: [],
  technologies: [],
  view: 'bento',
  compare: [],
  focus: '',
};
