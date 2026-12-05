---
title: "Convex Sets and Functions: Why Convexity Makes Optimization Tractable"
date: "2026-12-02"
category: "Mathematical Optimization"
tags: ["Mathematical Optimization", "Convex Optimization", "Math"]
excerpt: "Convex sets, convex functions, the first- and second-order characterizations, the operations that preserve convexity, and the short proof that every local minimum of a convex problem is global, with examples, counterexamples and a NumPy sanity check."
status: published
series: optimization-foundations
seriesOrder: 1
bibliography: ["optimization-foundations.bib"]
kind: explainer
difficulty: intro
---

## Why convexity is the dividing line

Optimization problems differ a lot in difficulty. Minimizing a least-squares objective over $\mathbb{R}^n$ takes one linear solve. Minimizing a polynomial of degree four over the same space is NP-hard in general. Many problems in between look similar on paper, so how do we know which side of the line a given model falls on?

For continuous optimization, the most useful single answer is **convexity**. In his 1993 SIAM Review survey on Lagrange multipliers, Rockafellar argued that the great watershed in optimization lies between convexity and non-convexity, not between linearity and non-linearity [@rockafellar1993lagrange]. The textbook by Boyd and Vandenberghe [@boyd2004convex], which is free to read online, is organized around that idea. A convex problem has three properties that matter in practice:

1. Every local minimum is a global minimum, so an algorithm that only sees local information (gradients, Hessians) cannot get trapped.
2. Optimality can be *certified*. Duality gives a lower bound that closes on the optimum, so a solver can prove it is done (see the companion post on [Lagrangian duality and the KKT conditions](/content/posts/lagrangian-duality-and-kkt)).
3. There are algorithms with polynomial worst-case complexity for broad problem classes, most notably the [interior-point methods](/content/posts/interior-point-methods) [@nesterov1994interior].

This post builds the vocabulary that the rest of the *optimization foundations* series uses. It defines convex sets and functions, proves the first- and second-order characterizations, lists the operations that preserve convexity, and proves that local minima are global. It closes with the standard form of a convex problem. The notation follows Boyd and Vandenberghe; Rockafellar [@rockafellar1970convex] and Hiriart-Urruty and Lemaréchal [@hiriarturruty2001fundamentals] are the classical references for the analysis.

**Notation.** Vectors are columns in $\mathbb{R}^n$, $x^\top y$ is the inner product, $\|x\|$ the Euclidean norm. $\mathbb{S}^n$ is the set of symmetric $n \times n$ matrices, and $X \succeq 0$ means $X$ is positive semidefinite. For a function $f$, $\operatorname{dom} f$ is its domain, $\nabla f$ its gradient and $\nabla^2 f$ its Hessian.

## Convex sets

> [!DEFINITION]
> A set $C \subseteq \mathbb{R}^n$ is **convex** if for any two points $x, y \in C$ and any $\theta \in [0, 1]$, the point $\theta x + (1 - \theta) y$ also lies in $C$.

Geometrically, the whole line segment between any two points of the set stays inside the set. A disk is convex. A crescent moon is not, since a chord between its two tips leaves the shape.

A point of the form $\sum_{i=1}^k \theta_i x_i$ with $\theta_i \ge 0$ and $\sum_i \theta_i = 1$ is a **convex combination** of $x_1, \dots, x_k$. A short induction on $k$ shows that a convex set contains all convex combinations of its points. The set of all convex combinations of points in an arbitrary set $S$ is its **convex hull** $\operatorname{conv} S$, the smallest convex set containing $S$.

### The examples you will meet constantly

| Set | Description | Why it is convex |
| --- | --- | --- |
| Hyperplane | $\{x : a^\top x = b\}$ | Linear equation preserved by combinations |
| Halfspace | $\{x : a^\top x \le b\}$ | $a^\top(\theta x + (1-\theta)y) \le \theta b + (1-\theta) b$ |
| Euclidean ball | $\{x : \lVert x - x_c\rVert  \le r\}$ | Triangle inequality |
| Norm ball | $\{x : \lVert x - x_c\rVert _p \le r\}$, $p \ge 1$ | Any norm satisfies the triangle inequality |
| Polyhedron | $\{x : Ax \le b,\ Cx = d\}$ | Intersection of halfspaces and hyperplanes |
| PSD cone | $\{X \in \mathbb{S}^n : X \succeq 0\}$ | $v^\top(\theta X + (1-\theta) Y)v \ge 0$ for all $v$ |
| Second-order cone | $\{(x, t) : \lVert x\rVert  \le t\}$ | Epigraph of a norm |

Polyhedra are the feasible sets of [linear programs](/content/posts/linear-programming-and-simplex). The PSD cone is the feasible set of semidefinite programs. The second-order cone appears in robust least squares and in many control problems.

### Operations that preserve convexity of sets

Rather than checking the definition directly, one usually *builds* a convex set from simpler ones using operations that are known to preserve convexity [@boyd2004convex, ch. 2]:

- **Intersection.** If every $C_\alpha$ is convex, so is $\bigcap_\alpha C_\alpha$, even for infinitely many sets. If $x$ and $y$ lie in every $C_\alpha$, so does the segment between them.
- **Affine images and preimages.** If $C$ is convex and $f(x) = Ax + b$, then both $f(C)$ and $f^{-1}(C) = \{x : Ax + b \in C\}$ are convex.
- **Perspective and linear-fractional maps.** The perspective $P(x, t) = x / t$ with $t > 0$ maps convex sets to convex sets.

A useful example is the set $\{x : \|Ax - b\| \le c^\top x + d\}$. It is the preimage of the second-order cone under the affine map $x \mapsto (Ax - b,\ c^\top x + d)$, so it is convex. Intersection also explains why the PSD cone is convex: it is $\bigcap_{v} \{X : v^\top X v \ge 0\}$, an intersection of infinitely many halfspaces in $\mathbb{S}^n$.

> [!NOTE]
> Unions do **not** preserve convexity. The union of two disjoint intervals is not convex. This is why disjunctive constraints such as "$x = 0$ or $x \ge 5$" push a model into [integer programming](/content/posts/integer-programming-branch-and-cut) territory.

## Convex functions

> [!DEFINITION]
> A function $f : \mathbb{R}^n \to \mathbb{R}$ is **convex** if $\operatorname{dom} f$ is a convex set and for all $x, y \in \operatorname{dom} f$ and $\theta \in [0, 1]$,
> $$
> f(\theta x + (1 - \theta) y) \le \theta f(x) + (1 - \theta) f(y).
> $$
> It is **strictly convex** if the inequality is strict whenever $x \neq y$ and $\theta \in (0, 1)$, and **concave** if $-f$ is convex.

In words, the chord between two points of the graph lies above the graph. Two equivalent views are often more convenient:

- **Epigraph.** $f$ is convex if and only if its epigraph $\operatorname{epi} f = \{(x, t) : x \in \operatorname{dom} f,\ f(x) \le t\}$ is a convex set. This links the function and set theories: every statement about convex sets has a function counterpart.
- **Restriction to lines.** $f$ is convex if and only if, for every $x \in \operatorname{dom} f$ and direction $v$, the one-variable function $g(t) = f(x + t v)$ is convex on $\{t : x + tv \in \operatorname{dom} f\}$. Many proofs reduce the $n$-dimensional case to this one-dimensional one.

Repeated application of the definition gives **Jensen's inequality** $f\!\left(\sum_i \theta_i x_i\right) \le \sum_i \theta_i f(x_i)$ for convex combinations, and its probabilistic form $f(\mathbb{E}[X]) \le \mathbb{E}[f(X)]$.

A quantitative strengthening is used throughout the analysis of algorithms (see the [first-order methods post](/content/posts/first-order-methods-gd-to-adam)):

> [!DEFINITION]
> A differentiable $f$ is **$\mu$-strongly convex** for $\mu > 0$ if $f(y) \ge f(x) + \nabla f(x)^\top (y - x) + \frac{\mu}{2}\|y - x\|^2$ for all $x, y$. Equivalently, $f(x) - \frac{\mu}{2}\|x\|^2$ is convex.

### First-order condition

> [!THEOREM]
> Let $f$ be differentiable with convex domain. Then $f$ is convex if and only if
> $$
> f(y) \ge f(x) + \nabla f(x)^\top (y - x) \quad \text{for all } x, y \in \operatorname{dom} f.
> $$

The right-hand side is the first-order Taylor approximation of $f$ at $x$. The theorem says that for a convex function this local, linear model is a **global underestimator**. That is a remarkable fact: information at a single point (the value and gradient at $x$) gives a lower bound on $f$ everywhere.

> [!PROOF]
> By the restriction-to-lines argument it suffices to prove the case $n = 1$.
>
> ($\Rightarrow$) Suppose $f$ is convex and take $x, y$ and $t \in (0, 1]$. Convexity applied to $x + t(y - x) = (1-t)x + t y$ gives $f(x + t(y - x)) \le (1-t) f(x) + t f(y)$. Subtract $f(x)$ and divide by $t$:
> $$
> \frac{f(x + t(y - x)) - f(x)}{t} \le f(y) - f(x).
> $$
> Letting $t \to 0^+$, the left side tends to $f'(x)(y - x)$, which gives $f(y) \ge f(x) + f'(x)(y - x)$.
>
> ($\Leftarrow$) Suppose the inequality holds for all pairs. Fix $x \ne y$, $\theta \in [0,1]$ and set $z = \theta x + (1 - \theta) y$. Applying the inequality at $z$ twice,
> $$
> \begin{aligned}
> f(x) &\ge f(z) + f'(z)(x - z), \\
> f(y) &\ge f(z) + f'(z)(y - z).
> \end{aligned}
> $$
> Multiply the first line by $\theta$, the second by $1 - \theta$ and add. The gradient terms combine to $f'(z)\big(\theta x + (1-\theta) y - z\big) = 0$, leaving $\theta f(x) + (1 - \theta) f(y) \ge f(z)$, which is the definition of convexity.

### Second-order condition

> [!THEOREM]
> Let $f$ be twice differentiable on an open convex domain. Then $f$ is convex if and only if $\nabla^2 f(x) \succeq 0$ for all $x \in \operatorname{dom} f$. If $\nabla^2 f(x) \succ 0$ everywhere, $f$ is strictly convex. (The converse of the strict statement fails: $f(x) = x^4$ is strictly convex but $f''(0) = 0$.)

> [!PROOF]
> Restrict to a line: $g(t) = f(x + tv)$ has $g''(t) = v^\top \nabla^2 f(x + tv)\, v$. So $\nabla^2 f \succeq 0$ everywhere is the same as $g'' \ge 0$ for every line. In one dimension, $g'' \ge 0$ means $g'$ is non-decreasing. Then for $s < t$, the mean value theorem gives $g(t) - g(s) = g'(\xi)(t - s) \ge g'(s)(t - s)$ for some $\xi \in (s, t)$, which is the first-order condition. The reverse direction applies the first-order condition at $s$ and at $t$ and adds the two inequalities, giving $(g'(t) - g'(s))(t - s) \ge 0$, so $g'$ is monotone and $g'' \ge 0$.

The second-order test is usually the fastest way to verify convexity of a smooth function by hand, and it underlies the [Newton and quasi-Newton methods](/content/posts/newton-quasi-newton-lbfgs) covered later in the series.

## Worked example: log-sum-exp is convex

The function

$$
f(x) = \log \sum_{i=1}^n e^{x_i}
$$

appears everywhere: it is the normalizer of the softmax, the log-partition function of a categorical distribution and a smooth approximation of $\max_i x_i$, since $\max_i x_i \le f(x) \le \max_i x_i + \log n$. It is not obvious from the formula that it is convex. The Hessian test settles it.

Write $z_i = e^{x_i}$, $S = \sum_i z_i$ and $p_i = z_i / S$ (the softmax). Differentiating once and twice,

$$
\begin{aligned}
\frac{\partial f}{\partial x_i} &= \frac{z_i}{S} = p_i, \\
\frac{\partial^2 f}{\partial x_i \partial x_j} &= \frac{\delta_{ij} z_i S - z_i z_j}{S^2} = \delta_{ij} p_i - p_i p_j,
\end{aligned}
$$

so $\nabla^2 f(x) = \operatorname{diag}(p) - p p^\top$. For any $v \in \mathbb{R}^n$,

$$
\begin{aligned}
v^\top \nabla^2 f(x)\, v
&= \sum_i p_i v_i^2 - \Big(\sum_i p_i v_i\Big)^2 \\
&= \mathbb{E}_{i \sim p}[v_i^2] - \big(\mathbb{E}_{i \sim p}[v_i]\big)^2 \\
&= \operatorname{Var}_{i \sim p}(v_i) \;\ge\; 0.
\end{aligned}
$$

The quadratic form is a variance, so it is non-negative, and the Hessian is PSD. Note that the Hessian is only *semi*definite: $v = \mathbf{1}$ gives zero variance, matching the fact that $f(x + t\mathbf{1}) = f(x) + t$ is linear along that direction. So log-sum-exp is convex but not strictly convex, and certainly not strongly convex.

This one calculation has a large payoff. Multinomial logistic regression minimizes a sum of log-sum-exp terms composed with affine maps of the weights. By the composition rules below, its negative log-likelihood is convex in the weights (see [regression as maximum likelihood](/content/posts/regression-as-maximum-likelihood)).

## Operations that preserve convexity of functions

As with sets, the practical way to prove convexity is to assemble a function from known convex pieces [@boyd2004convex, ch. 3]:

1. **Non-negative weighted sums.** If $f_1, \dots, f_k$ are convex and $w_i \ge 0$, then $\sum_i w_i f_i$ is convex. This covers "loss plus regularizer" objectives.
2. **Composition with an affine map.** If $f$ is convex, so is $g(x) = f(Ax + b)$. Least squares $\|Ax - b\|^2$ and logistic loss $\log(1 + e^{-y\, w^\top x})$ are examples.
3. **Pointwise maximum and supremum.** If each $f_\alpha$ is convex, $\sup_\alpha f_\alpha(x)$ is convex, because its epigraph is the intersection of the epigraphs. The hinge loss $\max(0, 1 - y\, w^\top x)$, the largest eigenvalue $\lambda_{\max}(X) = \sup_{\|v\| = 1} v^\top X v$, and every norm $\|x\| = \sup_{\|u\|_* \le 1} u^\top x$ follow.
4. **Scalar composition.** $h(g(x))$ is convex if $h$ is convex and non-decreasing and $g$ is convex, or if $h$ is convex and non-increasing and $g$ is concave. For example, $e^{g(x)}$ is convex when $g$ is convex.
5. **Partial minimization.** If $f(x, y)$ is jointly convex in $(x, y)$ and $C$ is convex, then $g(x) = \inf_{y \in C} f(x, y)$ is convex. The distance to a convex set, $\operatorname{dist}(x, C) = \inf_{y \in C} \|x - y\|$, is an example.

Item 3 is also the reason the Lagrange dual function is always concave regardless of the primal problem, the starting point of the [duality post](/content/posts/lagrangian-duality-and-kkt).

> [!WARNING]
> Products and compositions in general do not preserve convexity. $x^2$ and $e^{-x}$ are both convex, but $h(g(x))$ with $h(u) = e^{-u}$ (convex but decreasing) and $g(x) = x^2$ (convex, not concave) gives the Gaussian bump $e^{-x^2}$, which is not convex. The rules in item 4 need *both* the curvature and the monotonicity conditions.

These rules are mechanical enough to automate. **Disciplined convex programming** restricts a modelling language to compositions that follow them, so convexity is verified by construction [@grant2006disciplined]. CVXPY is the most widely used Python implementation of that idea [@diamond2016cvxpy].

## Local minima are global

This is the result that makes convexity matter so much in practice.

> [!THEOREM]
> Let $f$ be convex and $C$ a convex set. If $x^\star \in C$ is a local minimum of $f$ over $C$, then it is a global minimum over $C$. If $f$ is strictly convex, the global minimizer is unique.

> [!PROOF]
> Suppose $x^\star$ is a local minimum: there is $r > 0$ such that $f(x^\star) \le f(z)$ for all $z \in C$ with $\|z - x^\star\| \le r$. Assume for contradiction that some $y \in C$ has $f(y) < f(x^\star)$. Then $y \ne x^\star$. Pick
> $$
> \theta = \min\!\left(1, \frac{r}{\|y - x^\star\|}\right) \in (0, 1], \qquad z = (1 - \theta) x^\star + \theta y.
> $$
> Since $C$ is convex, $z \in C$, and by construction $\|z - x^\star\| = \theta \|y - x^\star\| \le r$. Convexity of $f$ gives
> $$
> f(z) \le (1 - \theta) f(x^\star) + \theta f(y) < (1 - \theta) f(x^\star) + \theta f(x^\star) = f(x^\star),
> $$
> which contradicts local optimality of $x^\star$. For uniqueness, if $x_1 \ne x_2$ were both global minimizers with value $p^\star$, strict convexity would give $f\big(\tfrac12 x_1 + \tfrac12 x_2\big) < p^\star$, which is impossible.

Combined with the first-order condition, this gives a clean optimality test. For differentiable convex $f$, a point $x^\star \in C$ is optimal if and only if

$$
\nabla f(x^\star)^\top (y - x^\star) \ge 0 \quad \text{for all } y \in C.
$$

Geometrically, $-\nabla f(x^\star)$ is a normal vector to $C$ at $x^\star$: no feasible direction decreases $f$ to first order, and by convexity no direction decreases it at all. In the unconstrained case $C = \mathbb{R}^n$, this reduces to $\nabla f(x^\star) = 0$, the familiar stationary-point condition, which for convex $f$ is now *sufficient* and not only necessary. With explicit constraints, the same condition becomes the KKT system.

## Examples and counterexamples

Intuition about convexity is unreliable, so it helps to have a list of checked cases.

| Function | Domain | Convex? | Reason |
| --- | --- | --- | --- |
| $a^\top x + b$ | $\mathbb{R}^n$ | Yes, and concave | Affine |
| $\lVert x\rVert _p$, $p \ge 1$ | $\mathbb{R}^n$ | Yes | Norm (triangle inequality) |
| $x^\top P x$ | $\mathbb{R}^n$ | Iff $P \succeq 0$ | Hessian is $2P$ |
| $-\log x$ | $x > 0$ | Yes | $f''(x) = 1/x^2 > 0$ |
| $x \log x$ | $x > 0$ | Yes | $f''(x) = 1/x > 0$ |
| $-\log \det X$ | $X \succ 0$ | Yes | Restrict to lines; eigenvalue argument |
| $x^2 / y$ | $y > 0$ | Yes, jointly | Perspective of $x^2$ |
| $\sqrt{x}$ | $x \ge 0$ | No, concave | $f''(x) < 0$ |
| $x^3$ | $\mathbb{R}$ | No | $f''(x) = 6x$ changes sign |
| $x_1 x_2$ | $\mathbb{R}^2$ | No | Hessian has eigenvalues $\pm 1$ |
| $\lVert x\rVert _0$ (count of non-zeros) | $\mathbb{R}^n$ | No | $\lVert \tfrac12 e_1 + \tfrac12 e_2\rVert _0 = 2 > 1$ |
| Training loss of a neural network | weights | No, in general | Permutation symmetry of hidden units |

The last row matters for machine learning. Swapping two hidden units of a network gives a different weight vector with exactly the same loss. If the loss were convex, the midpoint of two such equivalent minimizers would have loss no larger than theirs, which is generally false. Deep learning therefore relies on local methods on non-convex objectives, and much of the analysis in the [first-order methods post](/content/posts/first-order-methods-gd-to-adam) only applies locally or under extra assumptions (see also [why deep networks train](/content/posts/why-deep-networks-train)).

> [!NOTE]
> $\sqrt{x}$ and $\log x$ are concave, which is just as useful: maximizing a concave function over a convex set is a convex problem. Also note that **quasiconvex** functions, whose sublevel sets are convex, are a strictly larger class. For example, $\sqrt{|x|}$ is quasiconvex but not convex. They keep some, but not all, of the good properties.

## Checking convexity numerically

A numerical test cannot prove convexity, but it can quickly **refute** it. The snippet below samples random pairs of points and mixing weights, and records the largest Jensen gap $f(\theta x + (1-\theta) y) - [\theta f(x) + (1-\theta) f(y)]$. For a convex function that gap is never positive. It also checks the log-sum-exp Hessian derived above.

```python title="convexity_check.py"
import numpy as np

rng = np.random.default_rng(0)

def lse(x):
    """log-sum-exp, computed stably."""
    m = x.max()
    return m + np.log(np.exp(x - m).sum())

def lse_hessian(x):
    p = np.exp(x - x.max()); p /= p.sum()      # softmax
    return np.diag(p) - np.outer(p, p)

def jensen_gap(f, dim, trials=10_000):
    """Largest f(θx+(1-θ)y) - [θf(x)+(1-θ)f(y)] seen; convex => never > 0."""
    worst = -np.inf
    for _ in range(trials):
        x, y = rng.normal(size=dim) * 3, rng.normal(size=dim) * 3
        t = rng.uniform()
        gap = f(t * x + (1 - t) * y) - (t * f(x) + (1 - t) * f(y))
        worst = max(worst, gap)
    return worst

print("lse      worst Jensen gap:", jensen_gap(lse, 4))
print("x^4-3x^2 worst Jensen gap:", jensen_gap(lambda x: (x**4 - 3 * x**2).sum(), 1))

eig = np.linalg.eigvalsh(lse_hessian(rng.normal(size=4)))
print("lse Hessian eigenvalues:", np.round(eig, 4))
```

Output:

```text
lse      worst Jensen gap: -9.71335528843209e-06
x^4-3x^2 worst Jensen gap: 2.141027447107913
lse Hessian eigenvalues: [0.     0.1136 0.1457 0.3215]
```

Log-sum-exp never violates Jensen's inequality, and its Hessian has one zero eigenvalue (the $\mathbf{1}$ direction) and the rest positive, exactly as derived. The double-well $x^4 - 3x^2$ violates it by more than $2$, as expected for a function with two separate minima at $x = \pm\sqrt{3/2}$. If the sampler had found no violation, that would only be weak evidence; a proof still needs the rules above.

## Convex problems in standard form

> [!DEFINITION]
> A **convex optimization problem** in standard form is
> $$
> \begin{aligned}
> \text{minimize} \quad & f_0(x) \\
> \text{subject to} \quad & f_i(x) \le 0, \quad i = 1, \dots, m, \\
> & a_j^\top x = b_j, \quad j = 1, \dots, p,
> \end{aligned}
> $$
> where $f_0, f_1, \dots, f_m$ are convex functions. The equality constraints must be **affine**.

Each inequality constraint defines a sublevel set $\{x : f_i(x) \le 0\}$, which is convex because $f_i$ is convex. Each equality constraint defines a hyperplane. The feasible set is their intersection, so it is convex, and the local-equals-global theorem applies.

Why must equalities be affine? The set $\{x : h(x) = 0\}$ for a non-affine convex $h$ is usually not convex. The unit circle $\{x : \|x\|^2 = 1\}$ is the standard counterexample. A non-affine equality can sometimes be relaxed to $h(x) \le 0$ when one can show the relaxation is tight at the optimum.

The standard form contains several problem classes with mature solvers [@boyd2004convex; @bental2001lectures]. The first four form a chain, LP $\subset$ QP $\subset$ SOCP $\subset$ SDP, in which each class contains the previous one. Exponential-cone programs sit outside that chain: they cover log-sum-exp and entropy terms that SDPs cannot express, but they do not contain SDPs.

| Class | Objective | Constraints | Typical use |
| --- | --- | --- | --- |
| Linear program (LP) | linear | affine | Planning, flows, [simplex](/content/posts/linear-programming-and-simplex) |
| Quadratic program (QP) | convex quadratic | affine | Portfolio optimization, SVMs, MPC |
| Second-order cone program (SOCP) | linear | second-order cones | Robust LP, norm minimization |
| Semidefinite program (SDP) | linear | $X \succeq 0$ | Relaxations of combinatorial problems, control |
| Exponential-cone programs | linear | exponential cone | Log-sum-exp, entropy, geometric programming |

Problems that are not convex as written can sometimes be **reformulated** into one of these classes. Geometric programs become convex after the change of variables $y = \log x$. Linear-fractional programs become LPs after a scaling trick. The discipline of recognizing these transformations is a large part of the skill of using convex optimization.

::demo{id="duality-explorer"}

The demo above builds the Lagrangian dual of small problems and shows weak and strong duality and the KKT conditions. One thing to look for: a constraint that is not active at the optimum has a zero multiplier. That is complementary slackness, derived in the [next post of the series](/content/posts/lagrangian-duality-and-kkt).

## Pitfalls

- **Convex in each variable is not jointly convex.** $f(x, y) = xy$ is linear, hence convex, in $x$ for fixed $y$ and vice versa, but it is not convex in $(x, y)$. Alternating minimization on such functions can stall at saddle points.
- **Domains matter.** $1/x$ is convex on $x > 0$ and concave on $x < 0$. Always state the domain, and make sure the solver never leaves it. Barrier methods exploit exactly this (see the [interior-point post](/content/posts/interior-point-methods)).
- **Convexity is not the same as easy.** Some convex problems are hard. Minimizing a linear function over the cone of copositive matrices is a convex problem, yet it can encode NP-hard problems, and even testing membership in that cone is hard. Tractability needs convexity *and* a computable description of the functions and sets, such as a self-concordant barrier [@nesterov1994interior].
- **Numerical sampling only refutes.** As in the snippet above, a random test with no violations is not a proof.
- **Strict convexity is not strong convexity.** $e^x$ is strictly convex, but its curvature goes to zero as $x \to -\infty$, so it is not strongly convex on $\mathbb{R}$. Linear convergence rates for gradient descent need strong convexity (or a related condition), not just strictness.

## Key takeaways

- A set is convex if it contains every segment between its points; a function is convex if its epigraph is a convex set.
- For differentiable functions, convexity is equivalent to the tangent plane being a global underestimator. For twice-differentiable functions, it is equivalent to a PSD Hessian everywhere.
- Prove convexity by composition: non-negative sums, affine pre-composition, pointwise maxima and suprema, and the monotone composition rules. Unions and arbitrary products are not safe.
- In a convex problem every local minimum is global, and $\nabla f(x^\star)^\top (y - x^\star) \ge 0$ for all feasible $y$ is necessary and sufficient for optimality.
- Standard form requires convex inequality functions and affine equalities. LP, QP, SOCP and SDP are the workhorse special cases.

## Further reading

- Boyd and Vandenberghe, *Convex Optimization*, chapters 2 to 4 [@boyd2004convex]. The canonical modern text, freely available online with lecture slides.
- Rockafellar, *Convex Analysis* [@rockafellar1970convex], and Hiriart-Urruty and Lemaréchal, *Fundamentals of Convex Analysis* [@hiriarturruty2001fundamentals], for the full analytical theory, including subgradients and conjugate functions.
- Nesterov, *Lectures on Convex Optimization* [@nesterov2018lectures], for complexity theory and lower bounds.
- Ben-Tal and Nemirovski, *Lectures on Modern Convex Optimization* [@bental2001lectures], for conic programming and its engineering applications.
- Bubeck's monograph *Convex Optimization: Algorithms and Complexity* [@bubeck2015convex], a concise and free algorithmic companion.
- The CVXPY paper [@diamond2016cvxpy] and the disciplined convex programming chapter [@grant2006disciplined], to put the composition rules to work.

Next in the series: [Lagrangian Duality and the KKT Conditions, Derived](/content/posts/lagrangian-duality-and-kkt). For how convexity shows up in combinatorial settings through LP relaxations, see the earlier post [Combinatorial Optimization: an Introduction](/content/posts/Combinatorial_Optimization_an_Introduction).
