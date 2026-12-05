---
title: "Fixture: Bounds from LP Relaxations"
date: "2026-11-25"
category: "Optimization"
tags: ["Optimization", "Integer Programming"]
excerpt: "The second part of the fixture series: relaxing integrality gives a bound that branch and bound uses to prune its search tree."
series: fixture-series
seriesOrder: 2
kind: explainer
difficulty: intermediate
---

## Relaxation gives a bound

For a minimization integer program, dropping the integrality constraints gives its LP relaxation. Every integer-feasible point is feasible for the relaxation, so the relaxation's optimal value is a lower bound on the integer optimum.

> [!NOTE]
> Branch and bound uses this bound to prune subtrees whose relaxation is already worse than the best integer solution found so far.

::demo{id="branch-and-bound"}

See [part one](/content/posts/fixture-linear-programs#standard-form) for standard form, and the [Lab](/lab).
