import type { DemoId, DemoMeta } from '@/src/demos/types';

/** Plain-data copy for notebook-viewer (shown on /lab/notebook-viewer). */
export const notebooksMeta: Partial<Record<DemoId, DemoMeta>> = {
  'notebook-viewer': {
    about: [
      'Lists the research notebooks that have been exported to static pages. A build-time script reads an allowlist, converts each Jupyter notebook to sanitized JSON and saves its figures as image files, so the site never runs Python or loads a notebook runtime.',
      'Markdown and HTML outputs are sanitized with rehype-sanitize, code is highlighted with Shiki at export time, and local file paths in outputs are shortened. Every notebook page is a draft pending the author’s review and is excluded from search engines.',
    ],
    howTo: [
      'Use Tab to move between notebooks and Enter to open one.',
      'On a notebook page, code cells start collapsed: open a cell’s summary (Enter or Space) to read its source. Long outputs and code scroll horizontally.',
    ],
    references: [
      { title: 'Jupyter notebook file format (nbformat) documentation', url: 'https://nbformat.readthedocs.io/en/latest/format_description.html' },
      { title: 'rehype-sanitize', url: 'https://github.com/rehypejs/rehype-sanitize' },
      { title: 'Shiki syntax highlighter', url: 'https://shiki.style/' },
    ],
  },
};
