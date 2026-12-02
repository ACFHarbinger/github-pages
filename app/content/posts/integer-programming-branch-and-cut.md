---
title: "Integer Programming: Branch and Bound, Cutting Planes and Branch-and-Cut"
date: "2026-12-02"
category: "Operations Research"
tags: ["Operations Research", "Integer Programming", "Linear Programming", "Combinatorial Optimization"]
excerpt: "How mixed-integer programs are solved: formulation strength and LP relaxation bounds, branch and bound from Land and Doig, Gomory and Chvátal-Gomory cuts with a worked example, branch-and-cut, and the anatomy of a modern MIP solver."
status: published
series: operations-research-essentials
seriesOrder: 2
bibliography: ["operations-research.bib"]
kind: explainer
difficulty: intermediate
---

## Why integrality changes everything

Many decisions are indivisible. A warehouse is open or closed, a truck takes an edge or does not, a job runs on machine 3 or does not. Linear programming, the subject of the [previous post in this series](/content/posts/linear-programming-and-simplex), cannot express "open or closed". Adding the requirement $x_j \in \{0, 1\}$ or $x_j \in \mathbb{Z}$ to some variables gives a **mixed-integer linear program** (MILP, or MIP). Expressiveness comes at a price: MIP feasibility is NP-hard. Even 0/1 integer programming was on Karp's original list of NP-complete problems [@karp1972reducibility].

Despite that, MIP solvers routinely solve industrial models with hundreds of thousands of variables. They do it by combining three ideas: relaxations that give bounds, **branch and bound** that splits the search space, and **cutting planes** that tighten the relaxation. This post explains each idea with derivations and a worked example, then dissects what a modern solver actually does. The standard references are Wolsey [@wolsey2020integer] and Conforti, Cornuéjols and Zambelli [@conforti2014integer].

## Definitions and the LP relaxation bound

> [!DEFINITION]
> A **mixed-integer linear program** in maximization form is
> $$
> z_{\text{IP}} = \max \left\{ c^\top x : Ax \le b,\; x \ge 0,\; x_j \in \mathbb{Z} \text{ for } j \in I \right\},
> $$
> where $I \subseteq \{1, \dots, n\}$ is the set of integer variables. Dropping the integrality requirement gives the **LP relaxation** with optimal value $z_{\text{LP}}$.

Because the relaxation's feasible set $P = \{x \ge 0 : Ax \le b\}$ contains every feasible integer point, its optimum can only be better:

$$
z_{\text{IP}} \le z_{\text{LP}}.
$$

Any feasible integer solution $\hat{x}$ gives a lower bound $c^\top \hat{x} \le z_{\text{IP}}$. A solver therefore always holds two numbers, the **incumbent** value (best solution found, a primal bound) and the **best bound** (a dual bound). It reports the **relative gap**

$$
\text{gap} = \frac{\lvert \text{best bound} - \text{incumbent} \rvert}{\lvert \text{incumbent} \rvert}
$$

and stops when the gap reaches zero or a user tolerance. Everything a MIP solver does either raises the incumbent or lowers the bound.

## Formulations and their strength

The same set of integer points $S = P \cap (\mathbb{Z}^{I} \times \mathbb{R}^{n-|I|})$ can be described by many polyhedra $P$. Those descriptions are not equally good.

> [!DEFINITION]
> A polyhedron $P$ is a **formulation** of $S$ if $S = P \cap (\mathbb{Z}^{I} \times \mathbb{R}^{n - |I|})$. Formulation $P_1$ is **stronger** than $P_2$ if $P_1 \subsetneq P_2$. The **ideal** formulation is the convex hull $\operatorname{conv}(S)$, whose vertices are integral. Over it, the LP relaxation solves the MIP.

A stronger formulation gives a $z_{\text{LP}}$ that is no larger (for maximization), so it prunes more of the search tree. The classical illustration is uncapacitated facility location [@wolsey2020integer]. We choose which of $m$ facilities to open ($y_j \in \{0,1\}$) and what fraction of client $i$'s demand facility $j$ serves ($x_{ij} \ge 0$, $\sum_j x_{ij} = 1$). Service from closed facilities must be forbidden. There are two natural ways to write that:

$$
\begin{aligned}
\text{(aggregated)}\quad & \textstyle\sum_{i=1}^{n} x_{ij} \le n\, y_j && j = 1,\dots,m, \\
\text{(disaggregated)}\quad & x_{ij} \le y_j && i = 1,\dots,n,\; j = 1,\dots,m.
\end{aligned}
$$

Both are valid formulations of the same integer set. Summing the disaggregated constraints over $i$ gives the aggregated one, so the disaggregated polyhedron is contained in the aggregated one. It is stronger. In the aggregated LP relaxation, a facility serving a single client fully needs only $y_j = 1/n$, so the fixed opening cost is almost ignored and the bound is weak. The disaggregated version forces $y_j \ge x_{ij}$ for each client, which is much closer to the truth. The price is $nm$ constraints instead of $m$. That is a typical trade: stronger formulations are often larger, and the best practical choice balances LP size against bound quality.

Two further lessons recur in practice:

- **Big-M constraints are weak.** Modelling "if $y = 0$ then $x = 0$" as $x \le M y$ with a huge $M$ lets the relaxation set $y = x/M \approx 0$. Use the tightest valid $M$, or better a formulation that avoids it.
- **Symmetry hurts.** If $k$ identical machines are interchangeable, every solution appears $k!$ times in the search tree. Symmetry-breaking constraints or symmetry-aware solvers are needed.

## Branch and bound

Land and Doig proposed the first general method for discrete programs in 1960 [@land1960automatic]. Dakin simplified it into the form used today: branch on a single variable by splitting its range [@dakin1965tree]. The scheme is a divide-and-conquer search guided by LP bounds.

> [!DEFINITION]
> **LP-based branch and bound** (maximization). Keep a list of open subproblems, starting with the original MIP, and an incumbent value $\underline{z} = -\infty$. Repeat until the list is empty:
> 1. Select and remove a subproblem and solve its LP relaxation, giving value $\bar{z}$ and solution $x^\ast$.
> 2. **Prune by infeasibility** if the LP is infeasible.
> 3. **Prune by bound** if $\bar{z} \le \underline{z}$: no solution in this subtree can beat the incumbent.
> 4. **Prune by integrality** if $x^\ast$ satisfies all integrality constraints. Update the incumbent if $\bar{z} > \underline{z}$.
> 5. Otherwise **branch**: pick $j \in I$ with fractional $x^\ast_j$ and create two children with the added constraints $x_j \le \lfloor x^\ast_j \rfloor$ and $x_j \ge \lceil x^\ast_j \rceil$.

**Why it is correct.** The two children partition the integer points of the parent, since no integer lies strictly between $\lfloor x^\ast_j \rfloor$ and $\lceil x^\ast_j \rceil$. The current fractional point $x^\ast$ is excluded from both, so the LP bound of each child is at most the parent's. Each pruning rule discards only subtrees that cannot contain a better integer solution. With bounded integer variables the tree is finite, so the method terminates with an optimal solution or a proof of infeasibility.

**Two key choices.** *Which subproblem next?* Depth-first search finds feasible solutions fast and re-solves LPs cheaply, because a child differs from its parent by one bound and the dual simplex method warm-starts. Best-bound search, which always expands the node with the largest $\bar{z}$, lowers the global bound fastest and explores the fewest nodes when a good incumbent is already known. Solvers mix the two. *Which variable to branch on?* "Most fractional" is a natural but poor choice. Achterberg, Koch and Martin proposed **reliability branching**, compared it computationally with the common rules, and found it performed best in their experiments [@achterberg2005branching]. It uses **pseudocosts**, the historical per-unit bound change from branching on a variable, and falls back to **strong branching**, tentatively solving both child LPs, until the pseudocosts are reliable.

### A compact implementation for 0/1 knapsack

For the 0/1 knapsack problem $\max\{v^\top x : w^\top x \le W,\ x \in \{0,1\}^n\}$ the LP relaxation has a closed-form solution. Sort the items by value density $v_i/w_i$, take them greedily and take a fraction of the first item that does not fit. That is Dantzig's bound, derived in [the dynamic programming and knapsack post](/content/posts/dynamic-programming-knapsack-scheduling). It makes for a self-contained branch and bound with no LP solver:

```python title="bnb_knapsack.py"
import numpy as np

def lp_bound(v, w, cap, fixed):
    """LP relaxation of 0/1 knapsack with some variables fixed (Dantzig's greedy bound)."""
    val, room, x = 0.0, cap, np.zeros(len(v))
    for i, f in fixed.items():
        if f == 1:
            val += v[i]; room -= w[i]; x[i] = 1
    if room < 0:
        return -np.inf, None            # infeasible node
    for i in np.argsort(-v / w):        # best value density first
        if i in fixed:
            continue
        take = min(1.0, room / w[i])
        x[i], val, room = take, val + take * v[i], room - take * w[i]
        if take < 1.0:
            break
    return val, x

def branch_and_bound(v, w, cap):
    best_val, best_x, nodes = -np.inf, None, 0
    stack = [{}]                        # depth-first search over partial fixings
    while stack:
        fixed = stack.pop(); nodes += 1
        bound, x = lp_bound(v, w, cap, fixed)
        if bound <= best_val + 1e-9:
            continue                    # prune: infeasible or cannot beat incumbent
        frac = [i for i in range(len(v)) if 1e-9 < x[i] < 1 - 1e-9]
        if not frac:                    # LP solution is integral: new incumbent
            best_val, best_x = bound, x.copy()
            continue
        i = frac[0]                     # branch on the fractional variable
        stack.append({**fixed, i: 0})
        stack.append({**fixed, i: 1})   # explored first (depth-first, "up" branch)
    return best_val, best_x, nodes

rng = np.random.default_rng(0)
n = 30
w = rng.integers(10, 60, n).astype(float)
v = w + rng.integers(0, 15, n)          # values correlated with weights
cap = w.sum() / 2
root, _ = lp_bound(v, w, cap, {})
val, x, nodes = branch_and_bound(v, w, cap)
print(f"root LP bound {root:.2f}, optimum {val:.0f}, gap closed by B&B: {root - val:.2f}")
print(f"nodes explored: {nodes} (full enumeration would be 2^{n} = {2**n:,})")
```

```text
root LP bound 702.86, optimum 701, gap closed by B&B: 1.86
nodes explored: 1741 (full enumeration would be 2^30 = 1,073,741,824)
```

The root bound is within 0.3% of the optimum, yet proving optimality still takes 1741 nodes. Values correlated with weights are deliberately hard for knapsack. Many items have nearly the same density, so the bound separates subtrees poorly. This illustrates a general fact: the time to *prove* optimality is often far larger than the time to *find* the optimal solution. A tighter bound, here integer rounding $\lfloor \bar{z} \rfloor$ since all values are integers, would prune more.

::demo{id="branch-and-bound"}

The demo grows a branch-and-bound tree for a small integer program. Expand it step by step and watch the incumbent and the best bound close in on each other, as the pruning rules above predict.

## Cutting planes

Branching splits the feasible region. **Cutting planes** shrink it instead: they add inequalities that every integer solution satisfies but the current fractional LP optimum violates.

> [!DEFINITION]
> An inequality $\pi^\top x \le \pi_0$ is **valid** for $S$ if it holds for every $x \in S$. A valid inequality **cuts off** a point $x^\ast$ if $\pi^\top x^\ast > \pi_0$. The **separation problem** is: given $x^\ast$, find a valid inequality that cuts it off, or prove that none exists in a given family.

### The Chvátal-Gomory procedure

Let $S = \{x \in \mathbb{Z}^n_{\ge 0} : Ax \le b\}$ and take any multipliers $u \ge 0$. Each step below preserves validity for $S$:

$$
\begin{aligned}
& u^\top A x \le u^\top b && \text{(non-negative combination of valid rows)} \\
& \lfloor u^\top A \rfloor x \le u^\top b && \text{(since } x \ge 0 \text{ and } \lfloor a \rfloor \le a\text{)} \\
& \lfloor u^\top A \rfloor x \le \lfloor u^\top b \rfloor && \text{(the left side is an integer for } x \in \mathbb{Z}^n\text{)}.
\end{aligned}
$$

Only the last rounding uses integrality, and it is what makes the cut bite. Chvátal proved that for bounded polyhedra, finitely many rounds of this procedure produce every valid inequality for $\operatorname{conv}(S)$ [@chvatal1973edmonds]. The number of rounds needed is the **Chvátal rank**.

### Gomory's fractional cut, derived

Gomory showed how to read a violated Chvátal-Gomory cut directly off an optimal simplex tableau [@gomory1958outline]. Assume all of $A$ and $b$ are integral, so the slack variables are integers too. Take a tableau row whose basic variable $x_i$ has fractional value $\bar{b}_i$:

$$
x_i + \sum_{j \in \mathcal{N}} \bar{a}_{ij} x_j = \bar{b}_i.
$$

Write $f(a) = a - \lfloor a \rfloor \in [0, 1)$ for the fractional part. Rounding the coefficients down and using $x \ge 0$ gives $x_i + \sum_j \lfloor \bar{a}_{ij} \rfloor x_j \le \bar{b}_i$. The left side is an integer, so it is at most $\lfloor \bar{b}_i \rfloor$. Subtracting this from the row equation gives

$$
\begin{aligned}
x_i + \sum_{j} \bar{a}_{ij} x_j - \Big(x_i + \sum_{j} \lfloor \bar{a}_{ij} \rfloor x_j\Big) &\ge \bar{b}_i - \lfloor \bar{b}_i \rfloor \\
\sum_{j \in \mathcal{N}} f(\bar{a}_{ij})\, x_j &\ge f(\bar{b}_i).
\end{aligned}
$$

At the current LP optimum every non-basic $x_j = 0$, so the left side is $0 < f(\bar{b}_i)$: the cut is violated. Gomory showed that a careful version of this loop (add a cut, re-optimize, repeat) terminates finitely with an integer optimum [@gomory1958outline].

> [!EXAMPLE]
> Consider $\max x_2$ subject to $3x_1 + 2x_2 \le 6$, $-3x_1 + 2x_2 \le 0$, $x \in \mathbb{Z}^2_{\ge 0}$. With slacks $s_1, s_2$, the LP optimum has both constraints tight. Solving the two equations for the basic variables gives
> $$
> \begin{aligned}
> x_2 + \tfrac{1}{4} s_1 + \tfrac{1}{4} s_2 &= \tfrac{3}{2}, \\
> x_1 + \tfrac{1}{6} s_1 - \tfrac{1}{6} s_2 &= 1,
> \end{aligned}
> $$
> so the LP optimum is $(x_1, x_2) = (1, 1.5)$ with $z_{\text{LP}} = 1.5$. The $x_2$ row has fractional right-hand side $3/2$, and its Gomory cut is
> $$
> \tfrac{1}{4} s_1 + \tfrac{1}{4} s_2 \ge \tfrac{1}{2} \iff s_1 + s_2 \ge 2.
> $$
> Substituting $s_1 = 6 - 3x_1 - 2x_2$ and $s_2 = 3x_1 - 2x_2$ gives $6 - 4x_2 \ge 2$, that is, $x_2 \le 1$. After adding the cut, the LP bound drops from $1.5$ to $1$, which is exactly the value of the integer point $(1, 1)$. A single cut closed the whole integrality gap. The new LP optimum is the edge $\{x_2 = 1,\ 2/3 \le x_1 \le 4/3\}$, so a simplex code might return the fractional vertex $(2/3, 1)$. One branch on $x_1$, or a heuristic that rounds to $(1, 1)$, then finds an integer solution that the bound already proves optimal.

Pure cutting-plane methods were long considered numerically unreliable: cuts become dense and nearly parallel, and progress stalls. Balas, Ceria, Cornuéjols and Natraj showed that Gomory mixed-integer cuts become very effective when generated in rounds and combined with branch and bound [@balas1996gomory]. Cuts are now a central component of every competitive solver [@bixby2012brief].

## Branch-and-cut

Branch-and-cut runs a cutting-plane loop at the nodes of the branch-and-bound tree, not just at the root. Padberg and Rinaldi developed and named the method for the symmetric traveling salesman problem [@padberg1991branch]. The TSP formulation has an exponential number of **subtour elimination constraints**

$$
\sum_{i \in Q,\, j \notin Q} x_{ij} \ge 2 \qquad \text{for all } \emptyset \ne Q \subsetneq V,
$$

which cannot all be written down. Instead they are **separated** on demand: given a fractional LP solution, a minimum-cut computation finds a violated subtour constraint if one exists. Padberg and Rinaldi combined this with separation routines for stronger TSP facets (comb inequalities and others). As reported in their paper, the algorithm solved 42 instances with 48 to 2,392 nodes to optimality [@padberg1991branch]. Because these TSP inequalities are valid for the whole problem, cuts found at one node remain valid everywhere, so they are stored in a **cut pool** and reused elsewhere in the tree.

The same pattern of a compact model plus exponentially many constraints separated lazily is the backbone of exact methods for vehicle routing, discussed in [the VRP field guide](/content/posts/vehicle-routing-field-guide).

## Anatomy of a modern MIP solver

A modern solver such as SCIP [@achterberg2009scip] or a commercial code wraps branch-and-cut in many further components. Roughly, in the order they act:

1. **Presolve.** Before any LP is solved, the model is simplified. Redundant constraints are removed, fixed variables are eliminated, bounds are tightened by propagation, coefficients are strengthened (shrinking big-M values), and duplicate rows and columns are detected. Presolve is repeated at nodes in lighter form.
2. **Root LP.** The relaxation is solved, usually by the dual simplex method. It is re-solved at each node from the parent's basis.
3. **Cutting-plane rounds at the root.** Separators generate Gomory mixed-integer, mixed-integer rounding, knapsack cover, flow cover, clique and implied-bound cuts. Cuts are filtered by violation, by efficacy (distance cut off) and by parallelism to existing rows, so the LP does not grow uselessly.
4. **Primal heuristics.** Rounding, diving (fix variables and re-solve repeatedly), large-neighbourhood searches that solve a sub-MIP around the incumbent, and the **feasibility pump**. The pump alternates between rounding an LP solution and projecting the rounded point back onto the LP polytope [@fischetti2005feasibility]. A good early incumbent prunes the tree dramatically.
5. **Branching** with reliability or pseudocost rules [@achterberg2005branching], and node selection that mixes best-bound and depth-first ("plunging").
6. **Domain propagation and conflict analysis.** At each node, bound changes are propagated through constraints. When a node is infeasible, the solver learns a short reason, a conflict constraint, which prunes other parts of the tree. The idea is borrowed from SAT solving [@achterberg2009scip].
7. **Symmetry handling, restarts and parallelism** on harder models.

Achterberg and Wunderling analysed the progress of one commercial solver across a decade of versions [@achterberg2013mixed]. They measured how performance degrades when individual components such as presolve, cutting planes, primal heuristics or the branching rule are switched off. Bixby gives a broader historical account [@bixby2012brief]. Solver progress is measured on **MIPLIB**. Its 2017 edition was selected from an initial pool of 5,721 instances and contains 1,065 instances, with a benchmark subset of 240 [@gleixner2021miplib].

> [!NOTE]
> A growing research line uses machine learning inside these components: learned branching scores, cut selection and heuristic scheduling. It is introduced in [RL for combinatorial optimization](/content/posts/rl-for-combinatorial-optimization). Such learned components plug into the exactness guarantees of branch-and-cut. Wherever the learned policy decides, the bound still certifies optimality.

## Pitfalls

> [!WARNING]
> - **Judging a model by its size.** A model with more constraints but a stronger relaxation often solves orders of magnitude faster. Look at the root gap, not the row count.
> - **Huge big-M constants.** They weaken the bound and cause numerical trouble: a value like $10^{-7} \cdot 10^{6}$ is not reliably zero. Derive the tightest $M$ from variable bounds.
> - **Trusting a "solution" with a large gap.** A time-limited run with a 15% gap gives no guarantee beyond those 15%. Always report the bound with the incumbent.
> - **Integrality tolerances.** Solvers accept $x_j$ within about $10^{-5}$ of an integer. With big-M indicator logic, a binary at $10^{-6}$ multiplied by $10^{6}$ can switch on behaviour that the model intended to be off.
> - **Ignoring symmetry.** Interchangeable identical resources (vehicles, machines, bins) multiply the tree size. Break the symmetry in the model or enable the solver's symmetry handling.

## Key takeaways

- The LP relaxation gives a bound: $z_{\text{IP}} \le z_{\text{LP}}$ for maximization. Solvers close the gap between the best bound and the incumbent.
- Formulations differ in strength. The ideal one is $\operatorname{conv}(S)$, and disaggregation and tight big-M values move a model toward it.
- Branch and bound (Land and Doig; Dakin) splits on a fractional variable and prunes by infeasibility, bound and integrality. Node and variable selection drive its efficiency.
- Chvátal-Gomory rounding produces valid cuts. Gomory's fractional cut $\sum_j f(\bar{a}_{ij}) x_j \ge f(\bar{b}_i)$ is read directly off a tableau row.
- Branch-and-cut, introduced by Padberg and Rinaldi for the TSP, separates exponentially many constraints lazily throughout the tree.
- Modern solvers combine presolve, cuts, primal heuristics, reliability branching, propagation and conflict analysis. Each targets a different bottleneck: model size, bound quality, incumbent quality or tree size.

## Further reading

- Wolsey, *Integer Programming* [@wolsey2020integer]: the standard first textbook, strong on formulations.
- Conforti, Cornuéjols and Zambelli, *Integer Programming* [@conforti2014integer]: the polyhedral theory in depth.
- Achterberg's SCIP paper [@achterberg2009scip] for a full description of a solver's architecture, and MIPLIB 2017 [@gleixner2021miplib] for benchmarking practice.
- In this series: [linear programming and the simplex method](/content/posts/linear-programming-and-simplex) (the LP engine underneath), [the vehicle routing field guide](/content/posts/vehicle-routing-field-guide) (branch-and-cut-and-price in action), [metaheuristics](/content/posts/metaheuristics-for-combinatorial-optimization) (when proofs of optimality are out of reach) and [dynamic programming and knapsack](/content/posts/dynamic-programming-knapsack-scheduling) (an exact alternative for knapsack). The site's earlier [introduction to combinatorial optimization](/content/posts/Combinatorial_Optimization_an_Introduction) gives broader context.
