# Benchmarks

| Concern | Tool | Notes |
| --- | --- | --- |
| Build output size | `npm run build` output | Next.js prints per-route bundle sizes. Watch for regressions when adding large content. |
| Per-route first-load JS | `npm run quality:budgets` (`benchmark/budgets.mjs`) | Browserless and deterministic: computed from the `.next` manifests and compared with `benchmark/baseline.json`. Home may grow at most 5% over baseline. Other routes may use up to 200 kB. |
| Bundle composition | `npm run quality:bundle` | Markdown table of per-route first-load JS, plus the largest shared and lazy chunks. |
| Route payload | `npm run quality:payload` | Aggregate JS, CSS, and largest asset versus the 2026-08-08 baseline, plus per-route referenced media. See [PAYLOAD.md](PAYLOAD.md). |
| Asset transfer | `npm run benchmark` (`benchmark/measure.mjs`) | Status, bytes and timing per route, and the largest assets in `out/`. See `benchmark/README.md`. |
| Page performance | `npm run quality:lighthouse` | [Lighthouse](https://developer.chrome.com/docs/lighthouse/) against a locally served export, with thresholds in `benchmark/lighthouse-budgets.json`. The [`.github/workflows/benchmark.yml`](../.github/workflows/benchmark.yml) workflow can also run it against the static export. |

Current numbers, budgets and known pre-existing failures are in [QUALITY.md](QUALITY.md).
