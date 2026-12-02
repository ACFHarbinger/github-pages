---
title: "Interior-Point Methods: Barriers and the Central Path"
date: "2026-12-02"
category: "Mathematical Optimization"
tags: ["Mathematical Optimization", "Linear Programming", "Convex Optimization", "Operations Research"]
excerpt: "How logarithmic barriers turn inequality constraints into a smooth central path, how primal-dual interior-point methods follow it with Newton steps, why that gives polynomial-time linear programming, and how the approach compares with the simplex method."
status: published
series: optimization-foundations
seriesOrder: 5
bibliography: ["optimization-foundations.bib"]
kind: explainer
difficulty: advanced
---

## Two ways through a polytope

The feasible set of a linear program is a polyhedron, and if an optimum exists, one is found at a vertex. Dantzig's **simplex method** [@dantzig1963linear] exploits that: it walks along the edges of the polyhedron from vertex to vertex, improving the objective at each step (see [linear programming and the simplex method](/content/posts/linear-programming-and-simplex)). It is extremely effective in practice, but its worst case is exponential. Klee and Minty built a family of deformed cubes on which the classical pivoting rule visits every one of the $2^n$ vertices [@gondzio2012interior]. Spielman and Teng's smoothed analysis later explained why such cases are rare: under small random perturbations of the data, the expected running time of a simplex variant is polynomial [@spielman2004smoothed].

Whether linear programming could be solved in polynomial time at all was settled in 1979 by Khachiyan's ellipsoid method, which was polynomial in theory but slow in practice [@wright1997primal; @gondzio2012interior]. In 1984 Karmarkar published a **projective** algorithm that moves through the *interior* of the polyhedron, with a worst-case bound of $O(n^{3.5} L)$ arithmetic operations, where $L$ is the bit length of the input [@karmarkar1984new]. That paper started the field of **interior-point methods** (IPMs). Within a few years it became clear that Karmarkar's method was closely related to the logarithmic barrier methods of the 1960s, studied by Fiacco and McCormick [@fiacco1990nonlinear], and to Newton's method. Renegar showed a path-following Newton method with an $O(\sqrt{n}\,L)$ iteration bound [@renegar1988polynomial], and primal-dual methods [@kojima1989primal; @mehrotra1992implementation] became the basis of modern solvers.

This post derives the core ideas: the log barrier, the central path, the primal-dual Newton system and the path-following algorithm. It ends with a from-scratch NumPy solver and a comparison with simplex. The main references are Wright's *Primal-Dual Interior-Point Methods* [@wright1997primal], chapter 14 of Nocedal and Wright [@nocedal2006numerical] and chapter 11 of Boyd and Vandenberghe [@boyd2004convex]. It uses LP duality and the KKT conditions from [Lagrangian Duality and the KKT Conditions](/content/posts/lagrangian-duality-and-kkt), and Newton's method from [Newton, Quasi-Newton and L-BFGS](/content/posts/newton-quasi-newton-lbfgs).

## The problem and its optimality conditions

Take a linear program in standard form and its dual:

$$
\begin{aligned}
&\text{(P)} \quad \min_x \ c^\top x \quad \text{s.t.} \quad Ax = b,\ x \ge 0, \\
&\text{(D)} \quad \max_{y, s} \ b^\top y \quad \text{s.t.} \quad A^\top y + s = c,\ s \ge 0,
\end{aligned}
$$

with $A \in \mathbb{R}^{m \times n}$ of full row rank. Here $s$ is the vector of dual slacks. The KKT conditions for this pair, derived in the duality post, are

$$
\begin{aligned}
Ax &= b, \\
A^\top y + s &= c, \\
x_i s_i &= 0, \quad i = 1, \dots, n, \\
x \ge 0, \quad s &\ge 0.
\end{aligned}
$$

The first two blocks are linear and easy. The third, complementary slackness, is the combinatorial heart of the problem: for each $i$, either $x_i = 0$ or $s_i = 0$. Deciding *which* is what the simplex method does by pivoting, one basis at a time. Interior-point methods avoid the decision by smoothing it.

## The logarithmic barrier

Replace the hard constraint $x \ge 0$ by a penalty that becomes infinite at the boundary:

$$
\min_x \ c^\top x - \mu \sum_{i=1}^n \log x_i \quad \text{s.t.} \quad Ax = b,
$$

with a parameter $\mu > 0$ and the implicit domain $x > 0$. The function $-\log x_i$ is convex and blows up as $x_i \to 0^+$, so any minimizer stays strictly inside the positive orthant. As $\mu \to 0$ the barrier term matters less and less except very close to the boundary, and the minimizer approaches a solution of the LP.

> [!DEFINITION]
> The **logarithmic barrier** for constraints $f_i(x) \le 0$ is $\phi(x) = -\sum_i \log(-f_i(x))$, defined where all $f_i(x) < 0$. For a convex problem, $\phi$ is convex, so the barrier problem $\min_x\ f_0(x) + \mu\,\phi(x)$ subject to equality constraints is a smooth convex problem.

The barrier problem has a smooth convex objective and only linear equality constraints, which is exactly the setting where Newton's method shines.

## The central path

Form the Lagrangian of the barrier problem with multipliers $y$ for $Ax = b$:

$$
L_\mu(x, y) = c^\top x - \mu \sum_i \log x_i + y^\top (b - Ax).
$$

Setting its gradient in $x$ to zero gives

$$
c - \mu X^{-1}\mathbf{1} - A^\top y = 0,
$$

where $X = \operatorname{diag}(x)$ and $\mathbf{1}$ is the all-ones vector. Now **define** $s = \mu X^{-1}\mathbf{1}$, that is $s_i = \mu / x_i$. Then the condition becomes $A^\top y + s = c$ with $s > 0$, and the definition of $s$ reads $x_i s_i = \mu$. Together with primal feasibility:

$$
\begin{aligned}
Ax &= b, \\
A^\top y + s &= c, \\
x_i s_i &= \mu, \quad i = 1, \dots, n, \\
x > 0, \quad s &> 0.
\end{aligned}
$$

These are the KKT conditions of the LP with complementary slackness relaxed from $x_i s_i = 0$ to $x_i s_i = \mu$. Under mild conditions (both problems have strictly feasible points), this system has a unique solution $(x(\mu), y(\mu), s(\mu))$ for every $\mu > 0$ [@wright1997primal].

> [!DEFINITION]
> The **central path** is the curve $\mu \mapsto (x(\mu), y(\mu), s(\mu))$ for $\mu > 0$. As $\mu \to 0$, it converges to a solution of the LP and its dual.

**The duality gap along the path is known exactly.** For any primal-feasible $x$ and dual-feasible $(y, s)$,

$$
\begin{aligned}
c^\top x - b^\top y &= c^\top x - (Ax)^\top y \\
&= x^\top (c - A^\top y) \\
&= x^\top s.
\end{aligned}
$$

On the central path every product $x_i s_i$ equals $\mu$, so the gap is exactly $n\mu$. A point on the central path with parameter $\mu$ is therefore guaranteed to be within $n\mu$ of optimal, in both the primal and the dual. To reach accuracy $\varepsilon$, it suffices to drive $\mu$ below $\varepsilon / n$.

The name "central" has a geometric meaning: $x(\mu)$ maximizes $\sum_i \log x_i$, a measure of distance from the boundary, among all points with the same objective value. For a bounded feasible set, as $\mu \to \infty$ the path starts at the *analytic center* of the feasible polyhedron and, as $\mu$ decreases, it curves smoothly towards the optimal vertex (or optimal face).

## Following the path with Newton's method

Solving the central-path system exactly for a sequence of decreasing $\mu$ would be wasteful. **Path-following methods** instead take one (or a few) Newton steps per value of $\mu$, staying in a neighbourhood of the path while $\mu$ shrinks.

Write the central-path conditions as $F(x, y, s) = 0$ with

$$
F(x, y, s) =
\begin{bmatrix}
Ax - b \\
A^\top y + s - c \\
XS\mathbf{1} - \sigma\mu\mathbf{1}
\end{bmatrix},
$$

where $S = \operatorname{diag}(s)$, $\mu = x^\top s / n$ is the current average complementarity, and $\sigma \in [0, 1]$ is a **centering parameter**. With $\sigma = 1$ the step aims at the point on the central path with the current $\mu$ (pure centering); with $\sigma = 0$ it aims straight at the LP solution (the affine-scaling direction). Path-following methods choose something in between.

The Jacobian of $F$ is block-structured, and the Newton step $(\Delta x, \Delta y, \Delta s)$ solves

$$
\begin{bmatrix}
A & 0 & 0 \\
0 & A^\top & I \\
S & 0 & X
\end{bmatrix}
\begin{bmatrix}
\Delta x \\ \Delta y \\ \Delta s
\end{bmatrix}
=
\begin{bmatrix}
r_p \\ r_d \\ r_c
\end{bmatrix},
\qquad
\begin{aligned}
r_p &= b - Ax, \\
r_d &= c - A^\top y - s, \\
r_c &= \sigma\mu\mathbf{1} - XS\mathbf{1}.
\end{aligned}
$$

The residuals $r_p$ and $r_d$ allow **infeasible** starting points: the method only needs $x > 0$ and $s > 0$, not $Ax = b$.

**Reducing to the normal equations.** The system has $2n + m$ unknowns but can be reduced to an $m \times m$ positive-definite system. From the third block row, $\Delta x = S^{-1}(r_c - X\Delta s)$. From the second, $\Delta s = r_d - A^\top \Delta y$. Substituting both into the first block row, $A\Delta x = r_p$:

$$
\begin{aligned}
A S^{-1}\big(r_c - X(r_d - A^\top \Delta y)\big) &= r_p \\
\Longrightarrow \quad A D A^\top \Delta y &= r_p + A\big(D r_d - S^{-1} r_c\big),
\qquad D = XS^{-1}.
\end{aligned}
$$

The matrix $A D A^\top$ is symmetric positive definite (since $D$ is a positive diagonal matrix and $A$ has full row rank), so it can be factored by Cholesky. Solving this system is the dominant cost of each iteration. Only the diagonal $D$ changes between iterations, so the sparsity pattern of $ADA^\top$ stays the same, and a solver can compute the fill-reducing ordering once and reuse it.

**Staying interior.** The full Newton step may make some $x_i$ or $s_i$ negative. A **fraction-to-boundary** rule takes the largest step $\alpha \le 1$ that keeps the variables positive, shrunk by a factor such as $0.99$:

$$
\alpha_p = \min\Big(1,\ 0.99 \min_{i : \Delta x_i < 0} \frac{-x_i}{\Delta x_i}\Big),
$$

and similarly $\alpha_d$ for $s$. Using separate primal and dual step lengths is common in practice.

### How many iterations?

Theory and practice differ here, and both are worth knowing.

- **Theory.** Short-step path-following methods, which keep iterates in a tight neighbourhood of the central path and reduce $\mu$ by a factor $1 - \delta/\sqrt{n}$ per iteration, need $O(\sqrt{n}\,\log(1/\varepsilon))$ iterations, or $O(\sqrt{n}\,L)$ for an exact solution of an LP with input length $L$ [@renegar1988polynomial; @wright1997primal]. Each iteration solves one linear system, so the whole method runs in polynomial time.
- **Practice.** Long-step methods and Mehrotra's predictor-corrector variant [@mehrotra1992implementation] reduce $\mu$ much more aggressively and have weaker worst-case bounds, yet they typically converge in a few dozen iterations, largely independently of problem size [@gondzio2012interior; @wright1997primal]. Mehrotra's method first computes the affine-scaling direction ($\sigma = 0$), uses how far it can go to choose $\sigma$ adaptively, and adds a second-order correction term to $r_c$, all for the price of one extra solve with the same factorization.

## A primal-dual interior-point method in NumPy

The solver below follows the recipe above with a fixed $\sigma = 0.1$, the normal equations and fraction-to-boundary steps. It solves a small production-planning LP,

$$
\max\ 3x_1 + 5x_2 \quad \text{s.t.} \quad x_1 \le 4,\ \ 2x_2 \le 12,\ \ 3x_1 + 2x_2 \le 18,\ \ x \ge 0,
$$

after adding slack variables $x_3, x_4, x_5$ and negating the objective to get standard form. The same LP appears, with its dual worked out by hand, in the [duality post](/content/posts/lagrangian-duality-and-kkt). Its optimum is $x^\star = (2, 6)$ with value $36$.

```python title="primal_dual_ipm.py"
import numpy as np

# maximize 3 x1 + 5 x2  s.t.  x1 <= 4,  2 x2 <= 12,  3 x1 + 2 x2 <= 18,  x >= 0
# standard form: minimize c^T x  s.t.  A x = b,  x >= 0  (slacks x3, x4, x5)
A = np.array([[1.0, 0, 1, 0, 0],
              [0, 2.0, 0, 1, 0],
              [3.0, 2.0, 0, 0, 1]])
b = np.array([4.0, 12.0, 18.0])
c = np.array([-3.0, -5.0, 0, 0, 0])
m, n = A.shape

def max_step(v, dv, frac=0.99):
    """Largest alpha in (0, 1] keeping v + alpha*dv > 0 (fraction to boundary)."""
    neg = dv < 0
    return min(1.0, frac * np.min(-v[neg] / dv[neg])) if neg.any() else 1.0

x, s, y = np.ones(n), np.ones(n), np.zeros(m)   # infeasible but interior start
sigma = 0.1                                     # centering parameter
print(" k      mu       |Ax-b|    |A'y+s-c|   c'x")
for k in range(30):
    mu = x @ s / n
    r_p, r_d = b - A @ x, c - A.T @ y - s
    print(f"{k:2d}  {mu:.2e}  {np.linalg.norm(r_p):.2e}  {np.linalg.norm(r_d):.2e}  {c @ x:9.5f}")
    if mu < 1e-9 and np.linalg.norm(r_p) < 1e-9 and np.linalg.norm(r_d) < 1e-9:
        break
    # Newton step on  A x = b,  A'y + s = c,  x_i s_i = sigma*mu,  via normal equations
    r_c = sigma * mu - x * s
    D = x / s
    M = A @ (D[:, None] * A.T)                  # A X S^{-1} A^T
    dy = np.linalg.solve(M, r_p + A @ (D * r_d - r_c / s))
    ds = r_d - A.T @ dy
    dx = (r_c - x * ds) / s
    a_p, a_d = max_step(x, dx), max_step(s, ds)
    x, y, s = x + a_p * dx, y + a_d * dy, s + a_d * ds

print("x* =", np.round(x[:2], 6), " objective =", round(-c @ x, 6))
```

Output:

```text
 k      mu       |Ax-b|    |A'y+s-c|   c'x
 0  1.00e+00  1.51e+01  7.42e+00   -8.00000
 1  7.90e-01  0.00e+00  6.00e+00  -33.48889
 2  1.75e-01  2.26e-13  1.68e+00  -35.82461
 3  1.75e-02  6.92e-14  2.45e-03  -35.95354
 4  1.75e-03  3.55e-15  1.12e-15  -35.99652
 5  1.75e-04  3.97e-15  6.89e-16  -35.99965
 6  1.75e-05  8.88e-16  6.75e-16  -35.99997
 7  1.75e-06  3.66e-15  8.56e-16  -36.00000
 8  1.75e-07  3.20e-15  4.65e-16  -36.00000
 9  1.75e-08  2.51e-15  3.68e-16  -36.00000
10  1.75e-09  8.88e-16  2.07e-16  -36.00000
11  1.75e-10  1.78e-15  6.55e-16  -36.00000
x* = [2. 6.]  objective = 36.0
```

The trace shows the main features of the method.

- **Feasibility is restored by Newton.** The primal residual $\|Ax - b\|$ drops to zero after the first iteration, because that step happened to be a full step ($\alpha_p = 1$) and the equations $Ax = b$ are linear, so one full Newton step satisfies them exactly. The dual residual follows by iteration 4.
- **Linear convergence of $\mu$.** Once full steps are taken, $\mu$ falls by a factor of about $\sigma = 0.1$ per iteration, so one more correct digit per iteration. Mehrotra's adaptive $\sigma$ would be much faster near the end.
- **Interior iterates.** At no point is a vertex visited. The iterates approach $(2, 6)$ from inside the polygon.

The final dual variables are $y \approx (0, -1.5, -1)$, the negatives of the shadow prices $(0, 1.5, 1)$ computed by hand in the duality post. The sign flip is only due to minimizing $-3x_1 - 5x_2$ instead of maximizing. The first resource, with slack $x_3 = 2$ at the optimum, has price zero, exactly as complementary slackness requires.

::demo{id="simplex-2d"}

The simplex demo plots a small two-variable LP like this one and steps the simplex method from vertex to vertex. As you step through, compare its path along the edges with the interior trajectory described here, which approaches the same optimal vertex from inside the polygon.

## Interior-point methods versus simplex

| Aspect | Simplex | Primal-dual IPM |
| --- | --- | --- |
| Path | Vertex to vertex along edges | Through the interior, near the central path |
| Worst-case complexity | Exponential for classical pivot rules | Polynomial, $O(\sqrt{n}\,L)$ iterations |
| Typical iterations | Grows with problem size | A few dozen, weakly size-dependent |
| Cost per iteration | Cheap basis update | One sparse Cholesky of $ADA^\top$ |
| Output | A vertex and an optimal basis | Near-optimal interior point; crossover needed for a basis |
| Warm start | Excellent (re-solve after small changes) | Difficult |
| Extends to | LP (and QP via active sets) | QP, SOCP, SDP and general convex programs |

Neither method dominates. A few practical observations:

- **Large, sparse LPs** often favour IPMs, because their iteration count barely grows with size [@gondzio2012interior].
- **Re-solving** after small changes, as in [branch-and-bound for integer programming](/content/posts/integer-programming-branch-and-cut) or column generation for [vehicle routing](/content/posts/vehicle-routing-field-guide), favours the dual simplex method, which can restart from the previous optimal basis. IPMs end near the analytic center of the optimal face and do not warm-start easily.
- **Vertex solutions.** When a basic solution is needed, IPM solvers run a **crossover** procedure that moves from the interior solution to an optimal vertex.

This is why many LP solvers offer both algorithms.

## Beyond linear programming

The barrier idea is far more general than LP. Nesterov and Nemirovski identified the property that makes Newton's method on a barrier problem efficient: **self-concordance**, a bound on the third derivative of the barrier in terms of its second derivative [@nesterov1994interior]. Any convex set with a self-concordant barrier of parameter $\nu$ admits a path-following method with $O(\sqrt{\nu}\,\log(1/\varepsilon))$ Newton iterations. Logarithmic barriers exist for the non-negative orthant ($\nu = n$), the second-order cone ($\nu = 2$) and the PSD cone ($-\log\det X$, $\nu = n$). This is the theoretical basis of the modern conic solvers behind modelling tools such as CVXPY, and of the claim in the [first post of the series](/content/posts/convex-sets-and-functions) that broad classes of convex problems can be solved in polynomial time.

## Pitfalls

- **Ill-conditioning near the solution is expected.** As $\mu \to 0$, the entries of $D = XS^{-1}$ go to $0$ or $\infty$, and $ADA^\top$ becomes badly conditioned. Careful implementations rely on structure in the errors to keep the computed step accurate, and use regularization when needed [@wright1997primal].
- **Infeasible or unbounded problems.** A naive IPM simply diverges on them. Production solvers use homogeneous self-dual embeddings or infeasibility detection to return a certificate instead.
- **Dense columns.** A single dense column in $A$ makes $ADA^\top$ completely dense. Solvers detect and treat such columns separately.
- **Exact vertices need crossover.** An IPM stops at a tolerance, at a point strictly inside the feasible region. Rounding it to a vertex is not always trivial.
- **Iteration counts are not running times.** Each IPM iteration is a sparse factorization, which can be much more expensive than many simplex pivots.

## Key takeaways

- The log barrier $-\mu\sum_i \log x_i$ keeps iterates strictly feasible and turns the LP into a smooth problem with linear equality constraints.
- Its optimality conditions are the LP's KKT conditions with complementary slackness relaxed to $x_i s_i = \mu$. Their solutions form the central path, with duality gap exactly $n\mu$.
- Primal-dual path-following methods take Newton steps on these conditions while reducing $\mu$, using the normal equations $ADA^\top \Delta y = \cdots$ and fraction-to-boundary step lengths.
- Short-step methods need $O(\sqrt{n}\,L)$ iterations, so LP is solvable in polynomial time; practical predictor-corrector methods converge in tens of iterations.
- Simplex and IPMs are complementary: IPMs for large cold-start solves and conic problems, simplex for vertex solutions and warm-started re-solves.

## Further reading

- Wright, *Primal-Dual Interior-Point Methods* [@wright1997primal], the standard monograph for LP.
- Nocedal and Wright, chapter 14 [@nocedal2006numerical], and Boyd and Vandenberghe, chapter 11 [@boyd2004convex], for compact treatments of barrier and primal-dual methods.
- Nesterov and Nemirovski, *Interior-Point Polynomial Algorithms in Convex Programming* [@nesterov1994interior], for self-concordance and conic programming.
- Gondzio, *Interior point methods 25 years later* [@gondzio2012interior], a survey of the theory and the computational practice.
- The historical papers: Karmarkar [@karmarkar1984new], Renegar [@renegar1988polynomial], Kojima, Mizuno and Yoshise [@kojima1989primal], and Mehrotra [@mehrotra1992implementation]; Fiacco and McCormick [@fiacco1990nonlinear] for the barrier methods that preceded them.
- Luenberger and Ye, *Linear and Nonlinear Programming* [@luenberger2021linear], for a textbook that covers simplex and interior-point methods side by side.

Previous in the series: [Newton, Quasi-Newton and L-BFGS from Scratch](/content/posts/newton-quasi-newton-lbfgs). For the combinatorial side of operations research, continue with [linear programming and the simplex method](/content/posts/linear-programming-and-simplex) and [integer programming with branch-and-cut](/content/posts/integer-programming-branch-and-cut).
