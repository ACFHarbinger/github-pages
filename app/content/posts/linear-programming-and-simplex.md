---
title: "Linear Programming and the Simplex Method, Step by Step"
date: "2026-12-02"
category: "Operations Research"
tags: ["Operations Research", "Linear Programming", "Mathematical Optimization"]
excerpt: "Standard form, the geometry of vertices and basic feasible solutions, tableau pivots worked by hand and in NumPy, pivoting rules, degeneracy and Bland's rule, the two-phase method, and why an exponential worst case coexists with fast practice."
status: published
series: operations-research-essentials
seriesOrder: 1
bibliography: ["operations-research.bib"]
kind: tutorial
difficulty: intro
---

## Why linear programming is the place to start

Linear programming (LP) is the workhorse of operations research. Production planning, blending, transportation, network flows and staff rostering can all be written, at least approximately, as "optimize a linear objective subject to linear constraints". LP also sits inside almost every harder method. Branch-and-bound for integer programs solves one LP per node (see [the integer programming post](/content/posts/integer-programming-branch-and-cut)). Column generation for vehicle routing prices out routes with LP duals. Lagrangian methods bound combinatorial problems with LP-like relaxations.

The simplex method, developed by George Dantzig in 1947 and described in his own retrospective [@dantzig2002linear] and in his classic book [@dantzig1963linear], is still one of the two main algorithm families used by commercial solvers. The other is interior-point methods. This post builds the simplex method from the geometry up. It covers standard form, why optimal solutions live at vertices, the algebra of a pivot, a fully worked tableau example and a short NumPy implementation. It then turns to the practical issues of pivoting rules, degeneracy and cycling, getting started with the two-phase method, and the gap between the exponential worst case and good behaviour in practice. The notation follows Bertsimas and Tsitsiklis [@bertsimas1997introduction] and Vanderbei [@vanderbei2020linear].

## Standard form

> [!DEFINITION]
> A linear program in **standard form** is
> $$
> \min_{x \in \mathbb{R}^n} \; c^\top x \quad \text{subject to} \quad Ax = b,\; x \ge 0,
> $$
> where $A \in \mathbb{R}^{m \times n}$ has full row rank $m \le n$, $b \in \mathbb{R}^m$ and $c \in \mathbb{R}^n$. The set $P = \{x : Ax = b,\ x \ge 0\}$ is the **feasible region**.

Every LP can be brought into this form with three mechanical rewrites:

1. **Maximization.** $\max c^\top x$ is the same as $-\min (-c)^\top x$.
2. **Inequalities.** A constraint $a_i^\top x \le b_i$ becomes $a_i^\top x + s_i = b_i$ with a **slack** variable $s_i \ge 0$. A constraint $a_i^\top x \ge b_i$ becomes $a_i^\top x - s_i = b_i$ with a **surplus** variable $s_i \ge 0$.
3. **Free variables.** A variable $x_j$ without a sign constraint is replaced by $x_j^+ - x_j^-$ with $x_j^+, x_j^- \ge 0$.

Rows with $b_i < 0$ can be multiplied by $-1$, so we may also assume $b \ge 0$. That assumption matters for the two-phase method below. Full row rank costs nothing either: redundant equality rows can be detected and deleted.

The running example of this post is a small textbook-style production problem in two variables:

$$
\begin{aligned}
\max\quad & 3x_1 + 5x_2 \\
\text{s.t.}\quad & x_1 \le 4, \\
& 2x_2 \le 12, \\
& 3x_1 + 2x_2 \le 18, \\
& x_1, x_2 \ge 0.
\end{aligned}
$$

Adding slacks $s_1, s_2, s_3 \ge 0$ gives three equality constraints in five non-negative variables, so $m = 3$ and $n = 5$.

## Geometry: vertices are basic feasible solutions

The feasible region of an LP is a **polyhedron**, an intersection of finitely many half-spaces. In two dimensions you can draw it. For the running example it is a pentagon with corners $(0,0)$, $(4,0)$, $(4,3)$, $(2,6)$ and $(0,6)$. The level sets of the objective are parallel lines. Sliding the line $3x_1 + 5x_2 = z$ in the direction of increasing $z$, the last point it touches is a corner, here $(2,6)$ with $z = 36$.

That picture generalizes, and the algebraic counterpart of a corner is the central object of the simplex method.

> [!DEFINITION]
> Pick $m$ linearly independent columns of $A$, indexed by a set $\mathcal{B}$, and collect them into the **basis matrix** $B = A_{\mathcal{B}}$. Write $N = A_{\mathcal{N}}$ for the remaining columns. Setting the **non-basic** variables $x_{\mathcal{N}} = 0$ and solving $B x_{\mathcal{B}} = b$ gives a **basic solution**. If in addition $x_{\mathcal{B}} = B^{-1} b \ge 0$, it is a **basic feasible solution** (BFS).

> [!THEOREM]
> For a non-empty polyhedron $P = \{x : Ax = b,\ x \ge 0\}$:
> 1. $x$ is a vertex (extreme point) of $P$ if and only if $x$ is a basic feasible solution.
> 2. If the LP $\min\{c^\top x : x \in P\}$ has an optimal solution, it has an optimal solution at a vertex.

Both statements are proved in Chapter 2 of Bertsimas and Tsitsiklis [@bertsimas1997introduction]. The second one is sometimes called the *fundamental theorem of linear programming*. It turns a continuous problem into a finite one. There are at most $\binom{n}{m}$ bases, so we could in principle enumerate them all. That number grows explosively, though. The simplex method is a much smarter search over the same finite set: it walks from vertex to adjacent vertex along edges of $P$, never making the objective worse.

Two bases are **adjacent** when they differ in exactly one column, and for non-degenerate vertices adjacent bases correspond to vertices joined by an edge. Moving to an adjacent vertex therefore means one variable **enters** the basis and one **leaves**. That swap is called a **pivot**.

## The algebra of one pivot

Fix a BFS with basis $B$. The constraints $B x_{\mathcal{B}} + N x_{\mathcal{N}} = b$ express the basic variables in terms of the non-basic ones. Substituting this into the objective shows how the cost changes as non-basic variables are increased from zero:

$$
\begin{aligned}
x_{\mathcal{B}} &= B^{-1} b - B^{-1} N x_{\mathcal{N}}, \\
c^\top x &= c_{\mathcal{B}}^\top x_{\mathcal{B}} + c_{\mathcal{N}}^\top x_{\mathcal{N}} \\
&= c_{\mathcal{B}}^\top B^{-1} b + \left(c_{\mathcal{N}}^\top - c_{\mathcal{B}}^\top B^{-1} N\right) x_{\mathcal{N}} \\
&= c_{\mathcal{B}}^\top B^{-1} b + \bar{c}_{\mathcal{N}}^\top x_{\mathcal{N}}.
\end{aligned}
$$

The vector $\bar{c}_{\mathcal{N}} = c_{\mathcal{N}} - N^\top y$, with $y = B^{-\top} c_{\mathcal{B}}$, contains the **reduced costs**. The vector $y$ is the vector of **simplex multipliers**. At an optimal basis these are exactly the optimal dual variables, which is where the [Lagrangian duality post](/content/posts/lagrangian-duality-and-kkt) picks up.

The derivation tells us everything we need.

- **Optimality test.** If $\bar{c}_j \ge 0$ for every non-basic $j$, no feasible move from the current vertex reduces the cost. Since $P$ is convex and the objective linear, the vertex is globally optimal.
- **Entering variable.** Otherwise pick some $j$ with $\bar{c}_j < 0$. Increasing $x_j$ from $0$ to $\theta \ge 0$, with the other non-basic variables fixed at zero, changes the objective by $\theta \bar{c}_j < 0$.
- **Ratio test.** As $x_j$ grows, the basic variables move along the direction $d = -B^{-1} A_j$: $x_{\mathcal{B}}(\theta) = x_{\mathcal{B}} - \theta u$ with $u = B^{-1} A_j$. Feasibility requires $x_{\mathcal{B}}(\theta) \ge 0$, so the largest step is
$$
\theta^\ast = \min_{i \,:\, u_i > 0} \frac{(x_{\mathcal{B}})_i}{u_i}.
$$
The basic variable attaining the minimum hits zero and **leaves** the basis.
- **Unboundedness.** If $u \le 0$, no basic variable ever decreases, $\theta$ can grow forever and the cost goes to $-\infty$. The LP is unbounded.

If $\theta^\ast > 0$ the cost strictly decreases. Since no basis can then repeat and there are finitely many bases, the method terminates. The case $\theta^\ast = 0$ is the subject of the degeneracy section.

## A worked tableau example

The **tableau** is a bookkeeping device that stores $B^{-1}A$, $B^{-1}b$ and the reduced costs in one array. We keep the running example as a maximization and write the objective row as $z - 3x_1 - 5x_2 = 0$. A negative entry in that row then marks an improving column. This is the same rule as above applied to $\min\, -3x_1 - 5x_2$. The starting basis is the slack basis $\{s_1, s_2, s_3\}$, which is feasible because $b \ge 0$. It corresponds to the origin.

**Tableau 0** (vertex $(0,0)$, $z = 0$):

| basis | $x_1$ | $x_2$ | $s_1$ | $s_2$ | $s_3$ | rhs |
| --- | --- | --- | --- | --- | --- | --- |
| $s_1$ | 1 | 0 | 1 | 0 | 0 | 4 |
| $s_2$ | 0 | **2** | 0 | 1 | 0 | 12 |
| $s_3$ | 3 | 2 | 0 | 0 | 1 | 18 |
| $z$ | $-3$ | $-5$ | 0 | 0 | 0 | 0 |

Under Dantzig's rule, the most negative entry of the objective row, $x_2$ enters. The ratio test compares $12/2 = 6$ (row $s_2$) with $18/2 = 9$ (row $s_3$). Row $s_1$ is skipped because its entry in the $x_2$ column is zero. The minimum is in row $s_2$, so $s_2$ leaves. To pivot on the bold entry, divide row $s_2$ by 2, then subtract multiples of it from the other rows so the rest of the $x_2$ column becomes zero.

**Tableau 1** (vertex $(0,6)$, $z = 30$):

| basis | $x_1$ | $x_2$ | $s_1$ | $s_2$ | $s_3$ | rhs |
| --- | --- | --- | --- | --- | --- | --- |
| $s_1$ | 1 | 0 | 1 | 0 | 0 | 4 |
| $x_2$ | 0 | 1 | 0 | $1/2$ | 0 | 6 |
| $s_3$ | **3** | 0 | 0 | $-1$ | 1 | 6 |
| $z$ | $-3$ | 0 | 0 | $5/2$ | 0 | 30 |

Now $x_1$ is the only improving column. The ratios are $4/1 = 4$ for $s_1$ and $6/3 = 2$ for $s_3$, so $s_3$ leaves.

**Tableau 2** (vertex $(2,6)$, $z = 36$):

| basis | $x_1$ | $x_2$ | $s_1$ | $s_2$ | $s_3$ | rhs |
| --- | --- | --- | --- | --- | --- | --- |
| $s_1$ | 0 | 0 | 1 | $1/3$ | $-1/3$ | 2 |
| $x_2$ | 0 | 1 | 0 | $1/2$ | 0 | 6 |
| $x_1$ | 1 | 0 | 0 | $-1/3$ | $1/3$ | 2 |
| $z$ | 0 | 0 | 0 | $3/2$ | 1 | 36 |

Every entry of the objective row is non-negative, so the vertex $(x_1, x_2) = (2, 6)$ is optimal with $z^\ast = 36$. The objective-row entries under the slack columns, $y = (0, 3/2, 1)$, are the optimal dual prices of the three constraints. As a check, $b^\top y = 4 \cdot 0 + 12 \cdot \tfrac{3}{2} + 18 \cdot 1 = 36$, which matches the primal objective as strong duality says it must. The price of the first constraint is zero because it is slack at the optimum ($s_1 = 2$). That is complementary slackness at work.

The path $(0,0) \to (0,6) \to (2,6)$ walks along two edges of the pentagon. A different entering rule, choosing $x_1$ first, would have gone $(0,0) \to (4,0) \to (4,3) \to (2,6)$, one pivot longer. The choice of rule matters, and we return to it below.

::demo{id="simplex-2d"}

The demo pivots through the vertices of a two-variable LP with the tableau shown alongside. Step through it and match each pivot to an edge of the feasible polygon, as in the hand computation above.

## The same algorithm in NumPy

The implementation below follows the tableau exactly. It handles problems of the form $\max\, c^\top x$ subject to $Ax \le b$, $x \ge 0$ with $b \ge 0$, so the slack basis is a valid start. It supports two entering rules: Dantzig's most negative reduced cost, and Bland's smallest index. The leaving variable is always chosen by the ratio test, with ties broken by the smallest basic index.

```python title="simplex.py"
import numpy as np

def simplex(c, A, b, rule="dantzig", verbose=False):
    """Maximize c@x s.t. A@x <= b, x >= 0, with b >= 0 (slack basis is feasible)."""
    m, n = A.shape
    T = np.zeros((m + 1, n + m + 1))
    T[:m, :n], T[:m, n:n + m], T[:m, -1] = A, np.eye(m), b
    T[-1, :n] = -c                      # objective row holds reduced costs -c_j
    basis = list(range(n, n + m))
    pivots = 0
    while True:
        neg = np.where(T[-1, :-1] < -1e-12)[0]
        if neg.size == 0:
            break                       # no improving column: optimal
        if rule == "bland":
            j = neg[0]                  # smallest index with negative reduced cost
        else:
            j = neg[np.argmin(T[-1, neg])]  # most negative reduced cost
        col = T[:m, j]
        if np.all(col <= 1e-12):
            raise ValueError("LP is unbounded")
        ratios = np.full(m, np.inf)
        ratios[col > 1e-12] = T[:m, -1][col > 1e-12] / col[col > 1e-12]
        best = ratios.min()
        ties = np.where(np.isclose(ratios, best))[0]
        i = min(ties, key=lambda r: basis[r])   # Bland tie-break on leaving var
        T[i] /= T[i, j]
        for r in range(m + 1):
            if r != i:
                T[r] -= T[r, j] * T[i]
        basis[i] = j
        pivots += 1
        if verbose:
            x = np.zeros(n + m); x[basis] = T[:m, -1]
            print(f"pivot {pivots}: x{j+1} enters, x = {x[:n]}, z = {T[-1, -1]:g}")
    x = np.zeros(n + m); x[basis] = T[:m, -1]
    return x[:n], T[-1, -1], pivots

c = np.array([3.0, 5.0])
A = np.array([[1.0, 0.0], [0.0, 2.0], [3.0, 2.0]])
b = np.array([4.0, 12.0, 18.0])
x, z, k = simplex(c, A, b, verbose=True)
print("optimum", x, z, "after", k, "pivots")
```

Running it reproduces the hand computation:

```text
pivot 1: x2 enters, x = [0. 6.], z = 30
pivot 2: x1 enters, x = [2. 6.], z = 36
optimum [2. 6.] 36.0 after 2 pivots
```

Production codes do not store a dense tableau. The **revised simplex method** keeps a factorization of $B$ (typically an LU factorization with periodic refactorization) and computes only the pieces needed at each step: $y$ by solving $B^\top y = c_{\mathcal{B}}$, one column $u = B^{-1}A_j$, and the ratio test. That is far cheaper when $A$ is large and sparse [@bertsimas1997introduction; @vanderbei2020linear].

## Pivoting rules

The derivation leaves a free choice of entering variable among the improving columns. Common choices:

- **Dantzig's rule** picks the most negative $\bar{c}_j$. It is cheap, but it is not scale invariant: multiplying a column of $A$ by 10 changes which column looks most attractive.
- **Steepest edge** picks the column whose edge direction makes the sharpest angle with the objective. It normalizes $\bar{c}_j$ by the length of the edge direction $\lVert(-B^{-1}A_j, e_j)\rVert$. Forrest and Goldfarb showed how to update these norms efficiently. On large real-world LPs with tens of thousands of rows and columns, they reported that steepest-edge selection beat the standard pivoting rules [@forrest1992steepest].
- **Bland's rule** picks the improving column with the smallest index and, among tied leaving rows, the basic variable with the smallest index [@bland1977new]. It is slow in practice, but it comes with a termination guarantee, discussed next.

## Degeneracy, cycling and Bland's rule

A BFS is **degenerate** when some basic variable equals zero. Geometrically, more than $n - m$ of the inequality constraints $x \ge 0$ are tight at the vertex, so several bases describe the same point. At a degenerate vertex the ratio test can return $\theta^\ast = 0$. The basis changes but the point, and therefore the objective value, does not.

Degeneracy is common in practice. Combinatorial LPs such as assignment and network-flow problems are highly degenerate. Usually it only wastes a few pivots. It can also make the method **cycle**: a sequence of degenerate pivots that returns to a basis already visited, after which the algorithm loops forever. Beale constructed a small example in which the textbook rules cycle [@beale1955cycling].

Three classical remedies exist:

1. **Perturbation.** Replace $b$ by $b + (\varepsilon, \varepsilon^2, \dots, \varepsilon^m)$ for a symbolic tiny $\varepsilon > 0$. This makes every BFS non-degenerate without changing which basis is optimal in the limit [@charnes1952optimality].
2. **Lexicographic rule.** Break ties in the ratio test by comparing rows of $B^{-1}$ lexicographically. This is the combinatorial version of perturbation [@dantzig1955generalized].
3. **Bland's rule.** Choose both the entering and leaving variables by smallest index.

> [!THEOREM]
> With Bland's smallest-subscript rule for both the entering and the leaving variable, the simplex method cannot cycle. It therefore terminates after finitely many pivots, either at an optimal basis or with a certificate of unboundedness [@bland1977new].

> [!PROOF]
> Sketch, following the textbook proof in [@vanderbei2020linear]. Suppose the method cycles. Every pivot in the cycle is degenerate, so all variables that enter or leave during the cycle (call them *fickle*) are zero throughout. Let $t$ be the largest-index fickle variable, and look at the pivot where $t$ leaves, with $s$ entering, and a later pivot where $t$ enters. Writing the objective in terms of the two bases and comparing them gives a linear identity between the reduced costs at the second pivot and the column of $s$ at the first. Bland's rule forces signs on these quantities: $t$ is the smallest-index improving column when it enters, and $t$ is the smallest-index tied row when it leaves. Together they make one term of the identity strictly non-zero with the wrong sign. That contradiction shows that no cycle exists.

Termination does not mean speed. Avis and Chvátal studied Bland's rule empirically and theoretically [@avis1978notes]. On randomly generated problems with 50 variables and 50 inequalities, they report that it needed about 400 iterations on average, against about 100 for the largest-coefficient (Dantzig) rule. They also showed that on Klee-Minty-type examples it takes exponentially many pivots. Modern solvers rarely use it as the main rule. They rely on perturbation or randomized tie-breaking together with steepest-edge or a cheaper approximation of it.

## Getting started: the two-phase method

The slack basis works only when every constraint is $\le$ with $b \ge 0$. With equality or $\ge$ constraints there is no obvious starting BFS. The **two-phase method** constructs one by solving an auxiliary LP.

**Phase I.** Assume $b \ge 0$ (flip rows if needed). Add one **artificial variable** $a_i \ge 0$ per row and solve

$$
\begin{aligned}
\min_{x,\,a}\quad & \textstyle\sum_{i=1}^m a_i \\
\text{s.t.}\quad & Ax + a = b, \\
& x \ge 0,\; a \ge 0.
\end{aligned}
$$

This LP has the obvious feasible basis $a = b$, $x = 0$, and its optimal value is bounded below by zero. If the optimal value is positive, the original LP is **infeasible**: any feasible $x$ would give a Phase I solution with $a = 0$. If it is zero, the final basis gives a BFS of the original problem. Artificial variables left in the basis at value zero are pivoted out on any non-zero entry in their row, or their row is deleted as redundant if there is none.

**Phase II.** Drop the artificial columns, restore the original objective and run the simplex method from the basis found by Phase I.

A tiny example shows the mechanics. The constraint $x_1 + x_2 \ge 2$ becomes $x_1 + x_2 - s_1 + a_1 = 2$. Phase I starts with $a_1 = 2$ in the basis and minimizes $a_1$. The reduced cost of $x_1$ is $-1$, so $x_1$ enters, the ratio test sends $a_1$ out, and the Phase I optimum is $0$ with $x_1 = 2$. That is a feasible starting vertex for Phase II.

The **big-M method** folds both phases into one by adding $M \sum_i a_i$ to the original objective for a huge constant $M$. It is simpler to state, but a numerically "large enough" $M$ is awkward in floating point. That is one reason two-phase variants are standard in implementations [@vanderbei2020linear].

## Worst case versus practice

How many pivots does the simplex method need? Klee and Minty answered the worst-case question in 1972. For Dantzig's rule they built a family of LPs with $n$ variables and $n$ constraints whose feasible region is a slightly squashed $n$-dimensional cube. On these LPs the method visits all $2^n$ vertices [@klee1972good]. One standard scaled form of the family is

$$
\begin{aligned}
\max\quad & \sum_{j=1}^{n} 10^{\,n-j} x_j \\
\text{s.t.}\quad & 2 \sum_{j=1}^{i-1} 10^{\,i-j} x_j + x_i \le 100^{\,i-1}, \qquad i = 1, \dots, n, \\
& x \ge 0.
\end{aligned}
$$

Appending these lines to the script above confirms the exponential path:

```python
def klee_minty(n):
    c = np.array([10.0 ** (n - j) for j in range(1, n + 1)])
    A = np.zeros((n, n))
    for i in range(n):
        A[i, :i] = [2 * 10.0 ** (i - j) for j in range(i)]
        A[i, i] = 1.0
    b = np.array([100.0 ** i for i in range(n)])
    return c, A, b

for n in range(2, 8):
    _, z, k = simplex(*klee_minty(n))
    print(f"n={n}: Dantzig rule pivots = {k:3d}  (2^n - 1 = {2**n - 1}), z* = {z:g}")
```

```text
n=2: Dantzig rule pivots =   3  (2^n - 1 = 3), z* = 100
n=3: Dantzig rule pivots =   7  (2^n - 1 = 7), z* = 10000
n=4: Dantzig rule pivots =  15  (2^n - 1 = 15), z* = 1e+06
n=5: Dantzig rule pivots =  31  (2^n - 1 = 31), z* = 1e+08
n=6: Dantzig rule pivots =  63  (2^n - 1 = 63), z* = 1e+10
n=7: Dantzig rule pivots = 127  (2^n - 1 = 127), z* = 1e+12
```

Other pivoting rules do not escape this behaviour either. For example, Bland's rule also takes exponentially many pivots on Klee-Minty-type examples [@avis1978notes]. Whether *some* pivoting rule runs in polynomial time is still an **open problem**. A closely related question is also open: the **polynomial Hirsch conjecture**, which asks whether the graph of every polytope has diameter bounded by a polynomial in the dimension and the number of facets. The original Hirsch conjecture claimed that a $d$-dimensional polytope with $f$ facets has diameter at most $f - d$. Santos disproved it with a 43-dimensional polytope with 86 facets [@santos2012counterexample]. The polynomial version remains unresolved.

Polynomial-time algorithms for LP do exist, but they are not simplex methods. Khachiyan's ellipsoid method settled the complexity of LP in 1979 [@khachiyan1980polynomial]. It is impractical, but it proved that LP is in P. Karmarkar's projective algorithm [@karmarkar1984new] launched the interior-point methods covered in [the interior-point post](/content/posts/interior-point-methods), which are competitive with simplex on large problems.

On the problems people actually solve, the simplex method usually takes far fewer pivots than these constructions suggest, and this gap between theory and practice is the starting point of Spielman and Teng's work [@spielman2004smoothed]. They proposed a theoretical explanation. Under **smoothed analysis**, which takes the worst case over inputs of the expected running time after a small random perturbation of the data, a shadow-vertex simplex method has polynomial complexity [@spielman2004smoothed]. The dual simplex method is the usual choice for re-solving LPs inside branch-and-bound: after a bound or a cut is added, the previous optimal basis stays dual feasible, so a few dual pivots typically restore optimality.

## Pitfalls

> [!WARNING]
> - **Forgetting $b \ge 0$.** The slack basis is feasible only if every right-hand side is non-negative. A negative $b_i$ produces an "optimal" tableau that is not even feasible.
> - **Exact zero tests in floating point.** Production codes use feasibility and optimality tolerances (of order $10^{-9}$ to $10^{-6}$). Comparing with exactly zero misclassifies columns and can cause false cycling or false unboundedness.
> - **Dense tableaux.** The full tableau needs $O(mn)$ memory and work per pivot, and destroys sparsity. Use a revised simplex method with an LU-factorized basis beyond toy sizes.
> - **Reading duals off the wrong sign convention.** Whether the dual prices appear with a plus or minus sign depends on whether you maximize or minimize and on how the objective row is written. Check with $b^\top y = c^\top x$.
> - **Assuming degeneracy is rare.** Network, assignment and scheduling LPs are often heavily degenerate. Long runs of zero-step pivots ("stalling") are normal, and anti-cycling safeguards matter.

## Key takeaways

- Any LP can be rewritten in standard form $\min\{c^\top x : Ax = b,\ x \ge 0\}$.
- If an LP has an optimum, it has one at a vertex, and vertices are exactly the basic feasible solutions.
- One pivot is one derivation: express $x_{\mathcal{B}}$ through $x_{\mathcal{N}}$, read off the reduced costs $\bar{c}_{\mathcal{N}} = c_{\mathcal{N}} - N^\top B^{-\top} c_{\mathcal{B}}$, enter a column with $\bar{c}_j < 0$ and leave by the ratio test.
- The multipliers $y = B^{-\top} c_{\mathcal{B}}$ at the optimum are the dual prices.
- Degeneracy can cause cycling. Bland's rule, lexicographic ratio tests and perturbation all prevent it.
- The two-phase method finds a starting vertex or proves infeasibility.
- The Klee-Minty cube forces Dantzig's rule through $2^n - 1$ pivots, yet the simplex method is usually fast in practice. Smoothed analysis explains part of the gap. A polynomial pivoting rule remains an open problem.

## Further reading

- Bertsimas and Tsitsiklis, *Introduction to Linear Optimization* [@bertsimas1997introduction]: the clearest treatment of the geometry, the revised simplex method and duality.
- Vanderbei, *Linear Programming: Foundations and Extensions* [@vanderbei2020linear]: dictionary-based simplex, degeneracy, the Klee-Minty example and interior-point methods side by side.
- Dantzig, *Linear Programming and Extensions* [@dantzig1963linear], and his historical account [@dantzig2002linear].
- Spielman and Teng on smoothed analysis [@spielman2004smoothed].
- Next in this series: [integer programming, branch and bound and cutting planes](/content/posts/integer-programming-branch-and-cut), which runs this algorithm thousands of times per solve. For the continuous-optimization side, see [convex sets and functions](/content/posts/convex-sets-and-functions), [Lagrangian duality and KKT](/content/posts/lagrangian-duality-and-kkt) and [interior-point methods](/content/posts/interior-point-methods). The earlier [introduction to combinatorial optimization](/content/posts/Combinatorial_Optimization_an_Introduction) on this site gives broader context.
