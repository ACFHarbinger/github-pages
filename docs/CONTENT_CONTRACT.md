# Content Contract

This page defines how Markdown content is authored and what the content engine must render. New long-form content lives as Markdown files at `app/content/<section>/<slug>.md`, next to the existing section routes. Legacy pre-rendered HTML posts and reports in `public/` remain and keep their URLs. The types live in `src/interfaces/content.ts`. `lib/content/validate.ts` enforces this contract in `test/unit/content/contentContract.test.ts`, so `npm test` fails on a malformed file.

## Files and URLs

| Item | Rule |
| --- | --- |
| Location | `app/content/<section>/<slug>.md`, one level deep. Sections: `posts`, `reports`, `projects`, `tools`, `media`, `about`, `other`. |
| Slug | The file name, in kebab-case (`policy-gradients-from-scratch.md`). It must not reuse a legacy slug (`lib/content/legacy.ts`). |
| URL | `/content/<section>/<slug>`. Write links without basePath. The renderer prefixes root-relative URLs with `NEXT_PUBLIC_BASE_PATH`. |
| Images | Self-made SVG/PNG under `public/images/<section>/<slug>/`, referenced as `/images/<section>/<slug>/figure.svg`. Every image needs alt text. Third-party images are not allowed unless their license permits it and is recorded next to the file. |
| Bibliography | BibTeX files under `public/docs/bibliography/`. Reuse existing files where they fit; otherwise add one per topic (e.g. `rl-foundations.bib`). |

## Front matter

```yaml
---
title: "Policy Gradients from Scratch"   # required
date: "2026-12-02"                       # required, YYYY-MM-DD, quoted
category: "Reinforcement Learning"       # required
tags: ["Reinforcement Learning", "Policy Gradient"]  # required, 1+
excerpt: "One or two sentences, 20-320 characters."  # required
status: published        # published (default) | draft
updated: "2026-12-10"    # optional
series: rl-foundations   # optional kebab-case slug ...
seriesOrder: 3           # ... with a 1-based position
bibliography: ["rl-foundations.bib"]     # required if the body cites
kind: derivation         # explainer | derivation | paper-notes | survey | tutorial | glossary | learning-path | project | timeline | note
difficulty: intermediate # intro | intermediate | advanced
draftReason: "..."       # optional note shown in the draft banner
---
```

Unknown keys fail validation, which catches typos. To add a field, update `FRONTMATTER_KEYS`, the validator and this page together.

### Drafts

`status: draft` pages are built and rendered with a **"Draft: pending author review"** banner. They carry `noindex`, are excluded from RSS, Atom, the sitemap and the home page, and are listed in section indexes with a Draft badge. **Anything about the site author's own work must be a draft**, including projects, the research timeline and descriptions of their research or results. The validator enforces this for the `projects` and `about` sections and for the `project` and `timeline` kinds. Never invent publications, results, numbers, affiliations or quotes about the author.

## Markdown features

The body starts at `##`. The title is the page's only `<h1>`.

| Feature | Syntax | Notes |
| --- | --- | --- |
| Inline math | `$\nabla_\theta J(\theta)$` | KaTeX. Every formula must render with `throwOnError: true`, and the validator checks this. |
| Display math | `$$ ... $$` on their own lines | Use `\begin{aligned}` for multi-line derivations. Avoid `\label`/`\eqref`. |
| Code | Fenced block with a language: ` ```python ` | Highlighted at build time (Shiki). Optional `title="file.py"` meta. |
| Callouts | `> [!NOTE]`, `> [!TIP]`, `> [!IMPORTANT]`, `> [!WARNING]`, `> [!CAUTION]`, `> [!DEFINITION]`, `> [!THEOREM]`, `> [!PROOF]`, `> [!EXAMPLE]` | GitHub alert syntax. The first line holds only the marker. |
| Footnotes | `text[^note]` + `[^note]: ...` | GFM footnotes. |
| Tables, task lists, strikethrough | GFM | |
| Citations | `[@key]`, `[@a; @b]`, `[see @key, p. 3]` | Pandoc style. Keys must exist in a file listed in `bibliography`, and each cited entry needs a `url`, `doi` or `eprint` field. A numbered bibliography of the cited entries is rendered at the end. |
| Demo embeds | `::demo{id="optimizer-playground" preset="rosenbrock"}` on its own line | Ids come from `src/demos/catalog.ts`. Other attributes pass through as `params`. A demo that isn't available renders its static fallback and a link to `/lab/<id>`. |
| Cross-links | `[text](/content/posts/other-slug)` | Site-relative, without basePath. |

Raw HTML is not part of the contract. Use the features above.

## Citations and honesty

- Cite only real, verifiable sources: papers with arXiv ids or DOIs, books with ISBN or publisher pages, official docs. Each BibTeX entry carries a link (`url`, `doi` or `eprint` + `archivePrefix = {arXiv}`).
- Paper notes summarize what the paper says. Mark your own interpretation as such, and only quote numbers that appear in the cited source, with the source cited.
- Adversarial-ML content stays educational and defensive: concepts, published attack families, robustness and evaluation. No working jailbreak strings, payloads or exploit kits against live products.

## Engine responsibilities

The content engine (`lib/content/*`, section `[slug]` routes) parses front matter with `gray-matter` and renders the body with unified: `remark-parse`, `remark-gfm`, `remark-math`, `remark-directive`, `remark-rehype`, `rehype-katex`, `rehype-slug`, `rehype-autolink-headings`, `rehype-pretty-code` (Shiki) and `rehype-stringify`, or an equivalent React renderer. It also produces:

- table of contents and reading time
- tags, series and related-post pages
- RSS and Atom feeds and `sitemap.xml`, excluding drafts
- OG images at build time
- the client search index at `/search-index.json` (`src/interfaces/search.ts`)

It mounts demo embeds through `src/demos/DemoEmbed.tsx`.

### Engine modules

| Module | Purpose |
| --- | --- |
| `lib/content/loader.ts` | `getAllContent`, `getPublishedContent`, `getSectionContent`, `getRecord`; validates every file and throws `ContentValidationError` on the first load, so `next build` fails on a bad file. |
| `lib/content/render.ts` | `renderMarkdown(md, options)` and the memoized `renderEntry(entry, options)` returning HTML, TOC, reading time, cited entries, the bibliography HTML and demo ids. `absoluteUrls: true` produces feed-ready HTML. |
| `lib/content/bibtex.ts` | BibTeX parser and reference formatter. |
| `lib/content/site.ts` | Site URL, section labels, URL builders and `CONTENT_FEATURES` switches. |
| `lib/content/listing.ts` | `ContentCardItem` list data for Markdown records and legacy items. |
| `lib/content/{series,related,metadata,routes}.ts` | Series navigation, related records, page metadata (drafts get `noindex`) and `generateStaticParams` helpers. |
| `lib/content/related.ts` | Related reading: shared tags (3 each), same category (2), same series (1), plus 6 x TF-IDF cosine over title, excerpt, tags and plain-text body. A record needs shared metadata or cosine >= 0.12 to count; ties are broken by status, date, then `section/slug`, so results are deterministic. Top 3 by default, 5 at most. |
| `lib/content/taxonomy.ts` | Tags grouped by `tagSlug` across Markdown records (drafts flagged) and legacy items, plus ordered series overviews. It drives `/tags`, `/tags/<slug>`, `/series` and `/series/<slug>`, and its static-param helpers emit `__empty__` when there is nothing to build. |
| `lib/content/search.ts` | `buildSearchIndex()` for `/search-index.json`. It covers section pages, legacy items, every Markdown record (`status` set, body as plain text up to 6000 chars), tag and series pages, registered demos, and project-explorer filter pages. |
| `lib/content/projectCatalog.ts` | Build-generated project records for the explorer and case-study template. Schema: `docs/PROJECTS.md`. |
| `src/frameworks/react/components/content/` | `ArticleLayout`, `ContentArticlePage`, `DemoHydrator`, `ContentCard`/`ContentList`, `TagList`, `SeriesNav`, `RelatedContent`, `DraftBanner`; `article.css` (callouts, code, math, bibliography) and KaTeX CSS load only on article routes. |

A section with no Markdown file and no legacy page emits a single `__empty__` param (a 404 page) because static export needs at least one param. Feeds, sitemap and search must skip it.
