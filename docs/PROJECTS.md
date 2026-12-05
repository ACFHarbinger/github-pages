# Project explorer and case studies

The projects page (`/content/projects`) is a static catalog with a client explorer. WebGL, WebGPU, and Gaussian splats are not part of this page. The catalog is ordinary data, and the case-study template is ordinary HTML.

## Schema

Types live in `src/interfaces/project.ts`. The authoring records live in `src/projects/catalog.ts` (`SHOWCASE_PROJECTS`). `assembleProjectCatalog` adds `writeupHref` only when `app/content/projects/<slug>.md` exists, and marks that record as a draft. `lib/content/projectCatalog.ts` is the build-time entry point. Do not import it from a client component.

| Field | Rule |
| --- | --- |
| `id` | Kebab-case slug. Matches the Markdown file when there is a write-up. |
| `category` | Group heading: AI Research, Web Development, Hardware & Software, Game Development. |
| `technologies` | Badges and filter chips. Only names the card or write-up already uses. |
| `outcomes` | Qualitative. Do not invent a measured result. |
| `metrics` | `descriptive`, or `measured` with a `source` (page, DOI, or file). |
| `visualization` | Optional series. Every point needs a finite `value` and a `source`. The accessible form is a table. |
| `media` | Image (`src` site-relative, `alt` required) or document link. |
| `chapters` | At most one of each role: problem, constraints, approach, architecture, experiment, outcome, limitations, related. |
| `architecture` | Ordered steps rendered as a text list, which is the diagram. |
| `related` / `links` | Site-relative paths or `http(s)` URLs. |

`src/projects/validate.ts` checks these rules when the catalog module loads. A broken record fails the build.

## Explorer

`ProjectExplorer` is a client component. The server render includes every project, so the content is in the HTML before JavaScript runs. After hydration the explorer reads `window.location.search`.

| Parameter | Meaning |
| --- | --- |
| `q` | Substring over title, excerpt, category, technologies, and outcomes. |
| `category` | Comma-separated category names. Empty means all. |
| `tech` | Comma-separated technologies. A project matches if it has any of them. |
| `view` | `bento` (default), `list`, or `table`. |
| `compare` | Up to three project ids. |
| `focus` | Element id to scroll into view. Not a filter. |

Bento and list views are `<ul>` elements. The table view is a `<table>` with a caption. Comparison is a second table and appears once two projects are selected.

Search opens with the existing command palette (Ctrl-K or Cmd-K, documented in `docs/QUALITY.md`). The index includes one page per category and technology, for example `/content/projects?tech=Deep%20Learning`.

## Motion

Hover and focus lift a card by 2px for 180ms. Filtering uses the View Transitions API when `document.startViewTransition` exists, and a FLIP translation (280ms) otherwise. `prefers-reduced-motion: reduce` uses neither. Durations are `--motion-duration-hover` and `--motion-duration-layout` on `.project-explorer`.

## Case study

`CaseStudy` renders on a project article when that record has chapters. Chapter links, metrics, the architecture list, and the media gallery are in the server HTML. Sticky positioning is CSS only. The Markdown article underneath remains the full write-up.

## Bundle

The explorer is DOM and React state. It does not import `three`, `@react-three/fiber`, `@react-three/drei`, or a splat renderer, so those chunks stay off the projects route.

Measured with `next build` on this change: `/content/projects` is 4.64 kB of page JS and 103 kB first-load JS. The shared first-load chunk is 89.2 kB. The previous baseline first-load for this route (`benchmark/baseline.json`) was 104,473 bytes. `/content/projects/[slug]` is 102 kB first-load.
