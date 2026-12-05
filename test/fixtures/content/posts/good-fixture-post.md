---
title: "A fixture post"
date: "2026-12-02"
category: "Optimization"
tags: ["Optimization", "Math"]
excerpt: "A small fixture that exercises math, citations, callouts and demo embeds."
status: published
series: fixture-series
seriesOrder: 1
bibliography: ["co_refs.bib"]
kind: explainer
difficulty: intro
---

## Setup

Inline math $f(x) = x^\top Q x$ and display math:

$$
\min_{x \in \mathbb{R}^n} \; c^\top x \quad \text{s.t.} \quad Ax \le b
$$

> [!NOTE]
> Discrete optimization is taught early in some curricula [@BERNARDO20172947].

A footnote.[^1] Email-like text such as user@example.com is not a citation.

```python
def f(x):
    return x @ x  # [@not-a-citation]
```

::demo{id="simplex-2d" preset="classic"}

[^1]: Footnote text.
