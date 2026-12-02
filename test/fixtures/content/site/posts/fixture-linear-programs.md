---
title: "Fixture: Linear Programs and Their Vertices"
date: "2026-11-20"
updated: "2026-11-28"
category: "Optimization"
tags: ["Optimization", "Linear Programming", "Math"]
excerpt: "A content-engine fixture covering math, code, callouts, footnotes, citations, tables and demo embeds, built around linear programming basics."
status: published
series: fixture-series
seriesOrder: 1
bibliography: ["co_refs.bib"]
kind: derivation
difficulty: intro
---

## Standard form

A linear program (LP) in standard form asks for $x \in \mathbb{R}^n$ that solves

$$
\begin{aligned}
\min_{x} \quad & c^\top x \\
\text{s.t.} \quad & Ax = b, \\
& x \ge 0,
\end{aligned}
$$

with $A \in \mathbb{R}^{m \times n}$ of full row rank $m$. Discrete and continuous optimization appear early in some engineering curricula [@BERNARDO20172947].

> [!DEFINITION] Basic feasible solution
> A feasible $x$ is a *basic feasible solution* if the columns of $A$ indexed by the positive entries of $x$ are linearly independent.

> [!THEOREM] Fundamental theorem of linear programming
> If a standard-form LP has a feasible solution, it has a basic feasible solution. If it has an optimal solution, it has an optimal basic feasible solution.

> [!PROOF]
> Take an optimal $x$ with the fewest positive entries. If its support columns were dependent, a direction $d \neq 0$ with $Ad = 0$ supported on them exists; moving along $\pm d$ keeps $Ax = b$, does not worsen $c^\top x$ (otherwise $x$ was not optimal), and drives some entry to zero first, contradicting minimality.

### A worked example in two variables

> [!EXAMPLE]
> Maximize $x_1 + x_2$ subject to $x_1 + 2x_2 \le 4$, $3x_1 + x_2 \le 6$ and $x \ge 0$. The vertices are $(0,0)$, $(2,0)$, $(0,2)$ and $(1.6, 1.2)$; the last one is optimal with value $2.8$.

| Vertex | $x_1 + x_2$ |
| --- | ---: |
| $(0, 0)$ | 0 |
| $(2, 0)$ | 2 |
| $(0, 2)$ | 2 |
| $(1.6, 1.2)$ | 2.8 |

```python title="solve_lp.py"
from scipy.optimize import linprog

# linprog minimizes, so negate the objective of the maximization.
res = linprog(c=[-1, -1], A_ub=[[1, 2], [3, 1]], b_ub=[4, 6], bounds=[(0, None), (0, None)])
print(res.x, -res.fun)  # approximately [1.6 1.2] 2.8
```

::demo{id="simplex-2d" preset="classic" speed="2"}

> [!TIP]
> Plain prose with colons such as 10:30 or ratio a:b stays intact.

## Beyond linear programs

The simplex method walks from vertex to vertex.[^dantzig] For an introduction to stochastic local search, see [see @HOOS200513, ch. 1]. Recent work couples combinatorial optimization layers with machine learning for dynamic routing [@baty2023combinatorial; @greif2024combinatorial].

- [x] Write the LP in standard form
- [ ] Read [part two](/content/posts/fixture-series-part-two)

> [!WARNING]
> A user@example.com address is not a citation, and `[@code]` stays code.

[^dantzig]: George Dantzig developed the simplex method in 1947.
