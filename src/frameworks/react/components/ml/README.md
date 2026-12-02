# Lane 4: interactive ML demos

From-scratch machine learning demos that run in the browser, with no backend and no network calls. The demo contract is in `LANES.md` (swarm root), and the catalog ids are in `src/demos/catalog.ts`.

## Folder convention (one folder per demo)

```
src/simulations/ml/<demo>.ts                    pure, seeded, deterministic algorithm (no React, no DOM, no Math.random)
src/frameworks/react/components/ml/<demo>/      UI: <DemoName>.tsx (default export, 'use client'), optional *.worker.ts, local parts
test/unit/simulations/ml/<demo>.test.ts         algorithm tests (determinism, correctness on tiny cases)
test/unit/components/ml/<demo>/*.test.tsx       render, interaction, empty/error state, reduced-motion/fallback
```

`<demo>` is the catalog id, e.g. `components/ml/bandit-rl/BanditDemo.tsx` with `simulations/ml/bandit-rl.ts`. A large algorithm can be a folder, `simulations/ml/<demo>/index.ts`. Keep files demo-local. Put code in `shared/` (or `src/simulations/ml/{rng,linalg,nn,mlp,datasets}.ts`) only if two or more demos need it, and add tests when you do.

## Registry pattern (parallel-safe)

`src/demos/registry/ml.ts` and `src/demos/meta/ml.ts` only merge one fragment per worker unit, and nobody edits them:

| Unit | Demo ids | Loaders | Copy |
| --- | --- | --- | --- |
| `optim-conv-tok` | optimizer-playground, conv-explorer, tokenizer-playground | `units/optim-conv-tok.loaders.ts` | `units/optim-conv-tok.meta.ts` |
| `rl` | gridworld-rl, bandit-rl, policy-gradient | `units/rl.loaders.ts` | `units/rl.meta.ts` |
| `attn-gnn-adv` | attention-viewer, gnn-message-passing, adversarial-fgsm-pgd | `units/attn-gnn-adv.loaders.ts` | `units/attn-gnn-adv.meta.ts` |

Each unit edits only its own two files. The id unions in `units/ids.ts` make `tsc` reject an id that belongs to another unit.

```ts
// units/rl.loaders.ts: always a dynamic import, so each demo is its own chunk.
// The inline `typeof window` guard keeps the import out of the server graph, so the
// /lab server pages do not preload every demo (see units/serverStub.ts). Keep it inline.
export const rlLoaders: Partial<Record<RlId, DemoLoader>> = {
  'bandit-rl': typeof window === 'undefined' ? serverStub : () => import('../bandit-rl/BanditDemo'),
};
// units/rl.meta.ts: plain data only (no JSX, no component imports); real, verifiable links only
export const rlMeta: Partial<Record<RlId, DemoMeta>> = {
  'bandit-rl': { about: ['...'], howTo: ['...'], references: [{ title: '...', url: 'https://...' }] },
};
```

## Demo contract checklist and the shared pieces that implement it

| Requirement | Use |
| --- | --- |
| `export default function X(props: DemoProps)`, `'use client'` | your `<demo>/<Name>.tsx` |
| Heading, one-sentence claim, Reset | `shared/DemoFrame` (`title`, `claim`, `onReset`) |
| Compact embed (whole demo about 480px or less) | `stageHeight(mode)` from `shared/styles` (220 embed / 400 full); fewer controls in embed |
| Keyboard controls | `shared/ParamSlider`, `shared/fields` (`SelectField`, `ChoiceGroup`, `CheckboxField`), `shared/PlaybackControls`, interactive `plot/Heatmap` |
| Text summary of state | `DemoFrame summary={<Readout items=[...] />}`; table via `details={<DataTable .../>}` |
| Polite live region, at most one update per user step | `const { announcement, announce } = useAnnouncement()`; pass `announcement` to `DemoFrame`; call `announce()` on Step, on preset change, when a run finishes, never per frame |
| Reduced motion: no autoplay, stepping replaces animation | `usePlayback` + `PlaybackControls` (under reduced motion Play becomes "Run N steps") |
| Animation teardown, pause when the tab is hidden | `usePlayback` / `useAnimationLoop` (never call rAF directly) |
| Heavy compute off the main thread | `useWorkerTask` + `*.worker.ts` with `exposeWorker`, or `useChunkedTask` (generator jobs) |
| Seeded randomness | `createRng(seed)` from `src/simulations/ml/rng` |
| Light/dark colours | `useChartTheme()`, `seriesColor`, `sequentialColor` / `divergingColor` |

## Web Worker pattern

Write the `new URL(...)` call literally in the demo module so webpack bundles the worker. Under basePath it resolves to `/github-pages/_next/static/chunks/<n>.js`; this was verified with a production build.

```ts
// components/ml/<demo>/train.worker.ts
import { exposeWorker } from '../shared/worker/exposeWorker';
import { train, type TrainInput } from '@/src/simulations/ml/<demo>';
exposeWorker((input: TrainInput, ctx) => train(input, ctx)); // ctx.progress(f), ctx.isCancelled()

// components/ml/<demo>/<Demo>.tsx
const task = useWorkerTask<TrainInput, TrainOutput>({
  createWorker: () => new Worker(new URL('./train.worker.ts', import.meta.url)),
  fallback: (input, ctx) => train(input, ctx), // same pure function, used when workers are unavailable (and in jsdom)
});
```

Payloads and results must be structured-cloneable plain data: no functions or class instances.

## Worker gates

Workers must not run `npm install`, `npm run build` or `npm run dev`. Run these from the worktree:

```bash
npx tsc --noEmit && npm run lint && npx vitest run test/unit/simulations/ml test/unit/components/ml
```

Test helpers are in `test/unit/components/ml/helpers.ts`: `installRaf`, `mockMatchMedia`, `mockCanvasContext`, `stubResizeObserver`.
