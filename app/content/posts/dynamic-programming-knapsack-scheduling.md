---
title: "Dynamic Programming, the Knapsack Problem and Classic Scheduling Rules"
date: "2026-12-02"
category: "Operations Research"
tags: ["Dynamic Programming", "Scheduling", "Combinatorial Optimization", "Operations Research"]
excerpt: "Bellman's principle of optimality, the 0/1 knapsack DP and why it is only pseudo-polynomial, greedy and fractional bounds, the FPTAS idea, and the classic single-machine and flow-shop rules (SPT, EDD, Moore-Hodgson, Johnson) proved by exchange arguments."
status: published
series: operations-research-essentials
seriesOrder: 5
bibliography: ["operations-research.bib"]
kind: tutorial
difficulty: intro
---

## Two ways to beat brute force

Many combinatorial problems have exponentially many candidate solutions, yet some can be solved exactly and quickly. This post covers two of the most reusable techniques for that. The first is **dynamic programming** (DP), which decomposes a problem into overlapping subproblems and solves each one once. The second is the **exchange argument**, which proves that a simple sorting rule is optimal by showing that any deviation from it can be repaired without loss. We apply DP to the 0/1 knapsack problem, see exactly where its efficiency ends, and turn it into an approximation scheme. We then use exchange arguments to prove the classic scheduling rules taught in every operations research course.

The DP ideas here are the deterministic ancestors of the Bellman equations of reinforcement learning, which are derived in [the MDP post](/content/posts/mdps-and-bellman-equations).

## Bellman's principle of optimality

Richard Bellman developed dynamic programming in the early 1950s [@bellman1954theory] and gave it book form in 1957 [@bellman2010dynamic]. He stated its central idea as the **principle of optimality**:

> "An optimal policy has the property that whatever the initial state and initial decision are, the remaining decisions must constitute an optimal policy with regard to the state resulting from the first decision." [@bellman2010dynamic]

To use it, cast the problem as a sequence of **stages** $k = 1, \dots, n$. At each stage the system is in a **state** $x$, a **decision** $u$ is taken at cost $g_k(x, u)$, and the state moves to $x' = \phi_k(x, u)$. If the optimal cost-to-go $F_k(x)$ from state $x$ at stage $k$ depends only on $(k, x)$ and not on how we got there, the principle gives the **recursion**

$$
F_k(x) = \min_{u \in U_k(x)} \Big\{ g_k(x, u) + F_{k+1}\big(\phi_k(x, u)\big) \Big\}, \qquad F_{n+1}(x) = 0.
$$

The work is (number of stages) × (number of states) × (decisions per state). DP is efficient exactly when the state space is small. Designing a DP is therefore mostly about finding a compact state that summarizes everything the future needs to know about the past.

## The 0/1 knapsack problem

> [!DEFINITION]
> **0/1 knapsack.** Given $n$ items with values $v_i > 0$ and integer weights $w_i > 0$, and an integer capacity $W$, solve
> $$
> \max \Big\{ \sum_{i=1}^n v_i x_i \;:\; \sum_{i=1}^n w_i x_i \le W,\ x \in \{0, 1\}^n \Big\}.
> $$

Its decision version is NP-complete. Knapsack is on Karp's 1972 list [@karp1972reducibility]. Kellerer, Pferschy and Pisinger's monograph covers the problem and its many relatives [@kellerer2004knapsack].

### The DP over capacities

Process the items one at a time. After deciding items $1, \dots, i$, the only information the remaining decisions need is how much capacity is left. So let

$$
F(i, c) = \text{best value achievable using items } 1, \dots, i \text{ with capacity } c.
$$

Item $i$ is either left out, leaving capacity $c$ for items $1, \dots, i-1$, or put in if $w_i \le c$, leaving capacity $c - w_i$. By the principle of optimality, in either case the remaining choice must be optimal for the smaller problem:

$$
\begin{aligned}
F(0, c) &= 0 && c = 0, \dots, W, \\
F(i, c) &= F(i-1, c) && \text{if } w_i > c, \\
F(i, c) &= \max\big\{ F(i-1, c),\ F(i-1, c - w_i) + v_i \big\} && \text{if } w_i \le c.
\end{aligned}
$$

The optimum is $F(n, W)$. To recover the chosen items, walk the table backwards: item $i$ was taken exactly when $F(i, c) \ne F(i-1, c)$. The table has $(n+1)(W+1)$ entries, each computed in $O(1)$, so the algorithm runs in $O(nW)$ time.

```python title="knapsack_dp.py"
import numpy as np

def knapsack_dp(v, w, W):
    """0/1 knapsack by DP over capacities: O(nW) time, table kept for reconstruction."""
    n = len(v)
    F = np.zeros((n + 1, W + 1), dtype=np.int64)   # F[i, c]: best value, items < i, cap c
    for i in range(1, n + 1):
        F[i] = F[i - 1]                             # option 1: skip item i-1
        if w[i - 1] <= W:                           # option 2: take it (if it fits)
            take = F[i - 1, : W + 1 - w[i - 1]] + v[i - 1]
            F[i, w[i - 1]:] = np.maximum(F[i, w[i - 1]:], take)
    chosen, c = [], W                               # walk the table backwards
    for i in range(n, 0, -1):
        if F[i, c] != F[i - 1, c]:
            chosen.append(i - 1); c -= w[i - 1]
    return int(F[n, W]), sorted(chosen)

def greedy_and_fractional(v, w, W):
    order = np.argsort(-v / w)                      # best value density first
    room, greedy, frac, split = W, 0, None, False
    for i in order:
        if w[i] <= room:
            room -= w[i]; greedy += v[i]
        elif not split:                             # first item that does not fit:
            frac = greedy + v[i] * room / w[i]      # Dantzig's fractional (LP) bound
            split = True
    return greedy, (frac if split else greedy)

v = np.array([60, 100, 120, 80, 30])
w = np.array([10, 20, 30, 25, 5])
W = 50
best, items = knapsack_dp(v, w, W)
g, ub = greedy_and_fractional(v, w, W)
print(f"DP optimum {best} using items {items}")
print(f"greedy-by-density {g}, fractional (LP) bound {ub:.1f}")
```

```text
DP optimum 220 using items [1, 2]
greedy-by-density 190, fractional (LP) bound 250.0
```

The vectorized inner step updates a whole row of the table at once. `take` shifts the previous row right by $w_i$ and adds $v_i$. That is the recursion written for all $c$ simultaneously.

### Why $O(nW)$ is not polynomial

$O(nW)$ looks polynomial, but it is not polynomial in the **input size**. The number $W$ is written with about $\log_2 W$ bits, so the running time is exponential in the length of its encoding. Doubling the number of digits of $W$ squares the table width. Algorithms that are polynomial in the numeric values rather than in their bit lengths are called **pseudo-polynomial**. Knapsack is therefore *weakly* NP-hard: hard only when the numbers are huge. The DP is excellent when $W$ is in the thousands and useless when weights are measured in micrograms on a scale of tonnes. A symmetric DP over **values** runs in $O(n \sum_i v_i)$ time. It is useful when values are small and is the basis of the approximation scheme below.

## Greedy, the fractional bound and a 1/2-approximation

Sort the items by **value density** $v_i / w_i$ in decreasing order. If items may be taken fractionally, the greedy rule is optimal. Take items in density order until the first item $s$ that does not fit, the **split item**, and take the fraction of it that fills the knapsack. An exchange argument proves this: moving weight from a lower-density item to a higher-density one never decreases value. This **fractional bound** is the LP relaxation of knapsack, and it is the bound Dantzig used [@dantzig1957discrete] and the one inside the branch-and-bound code of [the integer programming post](/content/posts/integer-programming-branch-and-cut).

Integral greedy, which takes items in density order whenever they fit, can be arbitrarily bad. With items $(v, w) = (2, 1)$ and $(W, W)$, greedy takes the first item, then the second no longer fits, and it ends with value $2$ while the optimum is $W$. A one-line fix rescues it. Let $z_{\text{G}}$ be the value of the greedy prefix before the split item and $v_{\max}$ the largest single item value (assume every item fits alone). Then

$$
\begin{aligned}
z^\ast \le z_{\text{LP}} &\le z_{\text{G}} + v_s \\
&\le 2 \max\{z_{\text{G}},\ v_{\max}\},
\end{aligned}
$$

so returning the better of the greedy prefix and the best single item gives at least $z^\ast / 2$. In the example above, the greedy value is $190$, the fractional bound $250$ and the optimum $220$. Greedy fills 35 of the 50 units with the three densest items (indices 0, 4 and 1), which leaves too little room for item 2. Items 1 and 2 together form the optimal pair.

## The FPTAS idea

Knapsack has a **fully polynomial-time approximation scheme** (FPTAS): for any $\varepsilon > 0$ it finds a solution of value at least $(1 - \varepsilon) z^\ast$ in time polynomial in both $n$ and $1/\varepsilon$. The first such scheme is due to Ibarra and Kim [@ibarra1975fast]. A simplified version shows the idea. Round the values down to a coarse grid, then run the exact DP over values on the rounded instance.

Let $K = \varepsilon v_{\max} / n$ and $v'_i = \lfloor v_i / K \rfloor$. Let $S$ be optimal for the rounded values and $O$ optimal for the true values. Then, using $v_i - K \le K v'_i \le v_i$ and $v(O) \ge v_{\max}$,

$$
\begin{aligned}
v(S) \ge K \sum_{i \in S} v'_i &\ge K \sum_{i \in O} v'_i \\
&\ge \sum_{i \in O} (v_i - K) \\
&\ge v(O) - nK \\
&= v(O) - \varepsilon\, v_{\max} \\
&\ge (1 - \varepsilon)\, v(O).
\end{aligned}
$$

The rounded values satisfy $v'_i \le n / \varepsilon$, so the value-indexed DP has at most $n \cdot n \cdot n/\varepsilon$ entries and runs in $O(n^3 / \varepsilon)$ time. Precision is traded for speed explicitly and with a guarantee, something no metaheuristic offers.

::demo{id="knapsack-dp"}

The demo fills the DP table cell by cell and compares the result against greedy and bounding. Step through a few rows and check each cell against the recursion above.

## Scheduling: notation first

Scheduling theory uses the three-field notation $\alpha \mid \beta \mid \gamma$ of Graham, Lawler, Lenstra and Rinnooy Kan [@graham1979optimization]:

- $\alpha$ is the **machine environment**: $1$ (single machine), $P$ (identical parallel machines), $F2$ (two-machine flow shop), $J$ (job shop), and others.
- $\beta$ lists **job characteristics**: release dates $r_j$, precedence constraints $\text{prec}$, preemption $\text{pmtn}$, and so on. Empty means none.
- $\gamma$ is the **objective**, built from each job's completion time $C_j$: total completion time $\sum C_j$, maximum lateness $L_{\max} = \max_j (C_j - d_j)$ for due dates $d_j$, number of late jobs $\sum U_j$ with $U_j = [C_j > d_j]$, or makespan $C_{\max} = \max_j C_j$.

Each job $j$ has a processing time $p_j$. Thus $1 \mid\mid \sum C_j$ means one machine, no side constraints, minimize total completion time. Potts and Strusevich survey fifty years of results in this framework [@potts2009fifty]. Pinedo's textbook [@pinedo2016scheduling] and Lenstra and Shmoys's *Elements of Scheduling* [@lenstra2020elements] are the standard texts.

## SPT is optimal for total completion time

> [!THEOREM]
> For $1 \mid\mid \sum C_j$, sequencing jobs in order of **shortest processing time** (SPT) first is optimal. More generally, for $1 \mid\mid \sum w_j C_j$, sequencing in non-decreasing order of $p_j / w_j$ is optimal (Smith's ratio rule, WSPT) [@smith1956various].

> [!PROOF]
> **Exchange argument.** Take any schedule in which job $j$ immediately precedes job $k$ and $p_j / w_j > p_k / w_k$. Let $t$ be the time at which $j$ starts. Swapping $j$ and $k$ leaves every other completion time unchanged, so only these two terms change:
> $$
> \begin{aligned}
> \text{before:}\quad & w_j (t + p_j) + w_k (t + p_j + p_k), \\
> \text{after:}\quad & w_k (t + p_k) + w_j (t + p_k + p_j), \\
> \text{before} - \text{after} &= w_k p_j - w_j p_k > 0.
> \end{aligned}
> $$
> The last inequality is $p_j / w_j > p_k / w_k$ multiplied by $w_j w_k > 0$. So any schedule with an adjacent "inversion" can be strictly improved. An optimal schedule exists because there are finitely many, so an optimal schedule has no inversions. A schedule without adjacent inversions is sorted by the ratio. Ties do not affect the objective. With all $w_j = 1$ this is SPT.

## EDD is optimal for maximum lateness

> [!THEOREM]
> For $1 \mid\mid L_{\max}$, sequencing jobs in order of **earliest due date** (EDD) is optimal. The rule is due to Jackson (1955); see [@pinedo2016scheduling] for a textbook proof.

> [!PROOF]
> Again exchange adjacent jobs. Suppose $j$ immediately precedes $k$ with $d_j > d_k$, and $j$ starts at $t$. Before the swap, $L_k = t + p_j + p_k - d_k$, which is the larger of the two lateness values because $k$ finishes last and has the earlier due date. After the swap,
> $$
> \begin{aligned}
> L'_k &= t + p_k - d_k \le L_k, \\
> L'_j &= t + p_k + p_j - d_j < t + p_j + p_k - d_k = L_k.
> \end{aligned}
> $$
> Neither new lateness exceeds the old $L_k$, and other jobs are unaffected, so $L_{\max}$ does not increase. Repeatedly removing inversions turns any optimal schedule into the EDD schedule without increasing $L_{\max}$.

The swap argument is the same for both rules; only the bookkeeping differs. With SPT the objective strictly improves; with EDD it merely does not get worse, which is all that a "max" objective requires.

## Number of late jobs: Moore-Hodgson

For $1 \mid\mid \sum U_j$ no simple sort is optimal, but a greedy repair is. Moore published an efficient algorithm for this problem [@moore1968n]. The version usually taught, known as the **Moore-Hodgson algorithm**, runs in $O(n \log n)$ time with a priority queue and works as follows. Schedule the jobs in EDD order. Whenever the job just added finishes late, remove the **longest** job scheduled so far and move it to the end, where it will be late anyway. The longest job frees the most time for the jobs that follow. An exchange-style argument shows that this keeps the maximum possible number of on-time jobs [@pinedo2016scheduling]. The weighted version $1 \mid\mid \sum w_j U_j$ is NP-hard, but it has a pseudo-polynomial DP due to Lawler and Moore [@lawler1969functional], much like knapsack.

## Two-machine flow shop: Johnson's rule

In $F2 \mid\mid C_{\max}$ every job is processed first on machine 1 for time $a_j$, then on machine 2 for time $b_j$, and we minimize the time the last job leaves machine 2. Johnson proved that the following rule is optimal [@johnson1954optimal]:

1. Put the jobs with $a_j < b_j$ first, in increasing order of $a_j$.
2. Put the remaining jobs (with $a_j \ge b_j$) last, in decreasing order of $b_j$.

The intuition is to start machine 2 working as early as possible (short first operations up front) and to leave it as little to do as possible after machine 1 finishes (short second operations at the end). With three or more machines the flow shop makespan problem is NP-hard, and Johnson's rule becomes a heuristic.

## Checking the rules against brute force

The script below implements SPT, EDD, Moore-Hodgson and Johnson's rule. On a random 7-job instance it compares each one with exhaustive search over all $7! = 5040$ sequences:

```python title="scheduling_rules.py"
import itertools
import numpy as np

def completion(p, seq):
    return np.cumsum([p[j] for j in seq])

def moore_hodgson(p, d):
    """1||sum U_j: EDD order; whenever a job is late, drop the longest job so far."""
    on_time, t = [], 0
    for j in sorted(range(len(p)), key=lambda j: d[j]):
        on_time.append(j); t += p[j]
        if t > d[j]:
            k = max(on_time, key=lambda i: p[i])
            on_time.remove(k); t -= p[k]
    return on_time                     # late jobs go at the end, in any order

def johnson(a, b):
    """F2||C_max: jobs with a_j < b_j first by increasing a_j, the rest by decreasing b_j."""
    first = sorted([j for j in range(len(a)) if a[j] < b[j]], key=lambda j: a[j])
    last = sorted([j for j in range(len(a)) if a[j] >= b[j]], key=lambda j: -b[j])
    return first + last

def makespan_f2(a, b, seq):
    t1 = t2 = 0
    for j in seq:
        t1 += a[j]; t2 = max(t2, t1) + b[j]
    return t2

rng = np.random.default_rng(3)
n = 7
p, d = rng.integers(1, 10, n), rng.integers(5, 30, n)
perms = list(itertools.permutations(range(n)))
spt = sorted(range(n), key=lambda j: p[j])
edd = sorted(range(n), key=lambda j: d[j])
print("sum C_j : SPT", completion(p, spt).sum(),
      "| brute force", min(completion(p, s).sum() for s in perms))
print("L_max   : EDD", max(completion(p, edd) - d[edd]),
      "| brute force", min(max(completion(p, s) - d[list(s)]) for s in perms))
print("sum U_j : Moore-Hodgson", n - len(moore_hodgson(p, d)),
      "| brute force", min(int((completion(p, s) > d[list(s)]).sum()) for s in perms))
a, b = rng.integers(1, 10, n), rng.integers(1, 10, n)
print("C_max F2: Johnson", makespan_f2(a, b, johnson(a, b)),
      "| brute force", min(makespan_f2(a, b, s) for s in perms))
```

```text
sum C_j : SPT 89 | brute force 89
L_max   : EDD 12 | brute force 12
sum U_j : Moore-Hodgson 2 | brute force 2
C_max F2: Johnson 38 | brute force 38
```

All four rules match the exhaustive optimum, as the theorems promise. The brute force grows as $n!$, while each rule needs only a sort. Exhaustive checks like this are a cheap way to catch implementation bugs in scheduling code before trusting it on large instances.

::demo{id="scheduling-gantt"}

The demo shows SPT, EDD, LPT and Johnson's rule on Gantt charts, together with the objectives they optimize. Compare the schedules each rule produces and check which objective each one wins, as the theorems above predict.

## Where DP meets harder sequencing problems

DP also handles sequencing problems that no sorting rule solves, at exponential but much-better-than-factorial cost. Held and Karp's DP for the traveling salesman problem and related sequencing problems [@held1962dynamic] uses the state "set of jobs already done, last job". It solves the TSP in $O(n^2 2^n)$ time instead of $O(n!)$. That is still exponential, but it is the basis of exact methods for small sequencing problems and of the state-space relaxations used in vehicle routing. Problems with release dates and preemption, parallel machines ($P \mid\mid C_{\max}$ is NP-hard already for two machines) and job shops call for the integer programming and metaheuristic tools of the [branch-and-cut](/content/posts/integer-programming-branch-and-cut) and [metaheuristics](/content/posts/metaheuristics-for-combinatorial-optimization) posts.

## Pitfalls

> [!WARNING]
> - **Calling $O(nW)$ polynomial.** It is pseudo-polynomial. If capacities come from measurements with many significant digits, scale or round them first and accept the approximation, or use branch and bound.
> - **A state that is too small.** A DP is correct only if the state captures everything the future depends on. Adding a constraint, such as a cardinality limit on the knapsack, usually requires a larger state, for example (items, capacity, count).
> - **Memory.** Storing the whole $n \times W$ table to reconstruct the solution can dominate. A single rolling row suffices for the optimal value. Hirschberg-style divide and conquer recovers the solution in linear memory.
> - **Applying a rule outside its theorem.** SPT is optimal for $1 \mid\mid \sum C_j$, not with release dates, and not for $L_{\max}$. EDD is optimal for $L_{\max}$, not for $\sum U_j$. Johnson's rule is exact for two machines only.
> - **Ties and floating-point keys.** Sorting on computed ratios such as $p_j / w_j$ can order ties differently across platforms. Use exact rational comparisons ($p_j w_k$ vs $p_k w_j$) when reproducibility matters.

## Key takeaways

- Dynamic programming applies when an optimal solution's remaining decisions are optimal for the resulting state (Bellman's principle). Its cost is stages × states × decisions.
- The 0/1 knapsack DP $F(i, c) = \max\{F(i-1, c),\ F(i-1, c - w_i) + v_i\}$ runs in $O(nW)$ time. That is pseudo-polynomial, so knapsack is only weakly NP-hard.
- The fractional (LP) bound comes from greedy by density. The better of greedy and the best single item is a 1/2-approximation. Rounding values gives an FPTAS in $O(n^3/\varepsilon)$ time.
- Exchange arguments prove SPT and WSPT (total weighted completion time) and EDD (maximum lateness). Moore-Hodgson minimizes the number of late jobs, and Johnson's rule solves the two-machine flow shop.
- Graham et al.'s $\alpha \mid \beta \mid \gamma$ notation tells you which theorem applies. Small changes to any field can turn an easy problem into an NP-hard one.

## Further reading

- Bellman, *Dynamic Programming* [@bellman2010dynamic] and the original 1954 paper [@bellman1954theory].
- Kellerer, Pferschy and Pisinger, *Knapsack Problems* [@kellerer2004knapsack]: exact algorithms, approximation schemes and many variants.
- Pinedo, *Scheduling: Theory, Algorithms, and Systems* [@pinedo2016scheduling], and Lenstra and Shmoys, *Elements of Scheduling* [@lenstra2020elements].
- Graham et al. [@graham1979optimization] for the notation and classification, and Potts and Strusevich [@potts2009fifty] for the history.
- In this series: [linear programming](/content/posts/linear-programming-and-simplex), [integer programming](/content/posts/integer-programming-branch-and-cut) and [metaheuristics](/content/posts/metaheuristics-for-combinatorial-optimization). For the stochastic, infinite-horizon version of Bellman's recursion, see [MDPs and the Bellman equations](/content/posts/mdps-and-bellman-equations) and the [ML, RL and OR glossary](/content/posts/ml-rl-or-glossary).
