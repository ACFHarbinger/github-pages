# 4. Licensed media stays original; the export ships derivatives

Date: 2026-12-05

## Status

Accepted

## Context

The static export copied multi-megabyte section heroes into `_next/static/media` because pages imported the files in `assets/images`. The 2026-08-08 benchmark's largest asset (20.8 MB) is one of those files. Recompressing it in place would destroy the licensed original. The site is a static export, so Next's image optimizer cannot resize files at request time.

## Decision

Originals stay where they are and are never rewritten. `scripts/media/derivatives.mjs` reads `scripts/media/sources.json` and writes width-capped WebP derivatives under `public/media/derivatives/`. Pages reference those files with `srcset`, a static `<img>` fallback, and lazy loading. An exported file that must remain over the 1 MB largest-asset budget ships only with an entry in `benchmark/asset-exceptions.json`.

## Consequences

The export no longer contains the original hero bytes. The originals remain in git. Adding a hero means a `sources.json` entry, not a static import of the original. `npm run quality:payload` compares aggregate JavaScript, CSS, and the largest asset with the 2026-08-08 baseline.
