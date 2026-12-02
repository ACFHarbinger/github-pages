---
title: "Lagrangian Duality and the KKT Conditions, Derived"
date: "2026-12-02"
category: "Mathematical Optimization"
tags: ["Mathematical Optimization", "Convex Optimization", "Linear Programming", "Math"]
excerpt: "From the Lagrangian to the dual function, weak and strong duality, Slater's condition and the Karush-Kuhn-Tucker conditions, with worked QP and LP examples, a dual-ascent NumPy check and the shadow-price reading of multipliers."
status: published
series: optimization-foundations
seriesOrder: 2
bibliography: ["optimization-foundations.bib"]
kind: derivation
difficulty: intermediate
---

## Why look at a second problem

A constrained optimization problem hides a second problem behind it. The **dual problem** uses one variable per constraint, the *Lagrange multiplier*, and its optimal value is a lower bound on the optimal value of the original, **primal** problem. For convex problems that satisfy a mild regularity condition, the bound is tight. This has several practical consequences:

- **Certificates.** A feasible primal point $x$ and a feasible dual point $(\lambda, \nu)$ bracket the optimum. If their objective values are within $\varepsilon$, then $x$ is provably $\varepsilon$-optimal. Every serious solver stops on such a *duality gap*.
- **Optimality conditions.** Requiring the gap to vanish gives the Karush-Kuhn-Tucker (KKT) conditions, a system of equations and inequalities that the optimum must satisfy. [Newton-type](/content/posts/newton-quasi-newton-lbfgs) and [interior-point](/content/posts/interior-point-methods) methods work by solving that system.
- **Sensitivity.** The multipliers measure how much the optimal value changes when a constraint is loosened. In economics they are *shadow prices*. In machine learning they reveal the support vectors of an SVM (see [kernel methods and SVMs](/content/posts/kernel-methods-and-svms)).
- **Decomposition.** The dual sometimes has far fewer variables, or separates into independent pieces, which makes large problems tractable.

This post derives all of this from scratch, following chapter 5 of Boyd and Vandenberghe [@boyd2004convex], with Bertsekas [@bertsekas2016nonlinear] and Nocedal and Wright [@nocedal2006numerical] for the nonlinear-programming view. It assumes the vocabulary of the previous post, [Convex Sets and Functions](/content/posts/convex-sets-and-functions).

## The primal problem and the Lagrangian

Consider the problem in standard form, not necessarily convex for now:

$$
\begin{aligned}
\text{minimize} \quad & f_0(x) \\
\text{subject to} \quad & f_i(x) \le 0, \quad i = 1, \dots, m, \\
& h_j(x) = 0, \quad j = 1, \dots, p,
\end{aligned}
$$

with variable $x \in \mathbb{R}^n$, domain $\mathcal{D} = \bigcap_i \operatorname{dom} f_i \cap \bigcap_j \operatorname{dom} h_j$ and optimal value $p^\star$ (with $p^\star = +\infty$ if the problem is infeasible).

> [!DEFINITION]
> The **Lagrangian** $L : \mathbb{R}^n \times \mathbb{R}^m \times \mathbb{R}^p \to \mathbb{R}$ is
> $$
> L(x, \lambda, \nu) = f_0(x) + \sum_{i=1}^m \lambda_i f_i(x) + \sum_{j=1}^p \nu_j h_j(x).
> $$
> The vectors $\lambda$ and $\nu$ are the **Lagrange multipliers** or **dual variables**. The multipliers $\lambda_i$ of inequality constraints are required to be non-negative.

The Lagrangian replaces hard constraints by linear penalties. A violated inequality $f_i(x) > 0$ is charged $\lambda_i f_i(x) > 0$. A strictly satisfied one, $f_i(x) < 0$, earns a *reward* $\lambda_i f_i(x) < 0$, which is the source of the gap between the two problems and also the reason complementary slackness appears later.

To see why the Lagrangian is the right object, note that maximizing it over the multipliers recovers the constraints exactly:

$$
\sup_{\lambda \ge 0,\ \nu} L(x, \lambda, \nu) =
\begin{cases}
f_0(x) & \text{if } x \text{ is feasible}, \\
+\infty & \text{otherwise}.
\end{cases}
$$

If some $f_i(x) > 0$, sending $\lambda_i \to \infty$ makes the supremum infinite, and similarly for any $h_j(x) \ne 0$. If $x$ is feasible, the best choice is $\lambda_i = 0$ wherever $f_i(x) < 0$, leaving $f_0(x)$. So the primal problem is exactly

$$
p^\star = \inf_x \sup_{\lambda \ge 0,\ \nu} L(x, \lambda, \nu).
$$

The dual problem swaps the order of $\inf$ and $\sup$.

## The dual function is always concave

> [!DEFINITION]
> The **Lagrange dual function** is
> $$
> g(\lambda, \nu) = \inf_{x \in \mathcal{D}} L(x, \lambda, \nu),
> $$
> which may take the value $-\infty$. The **dual problem** is to maximize $g(\lambda, \nu)$ subject to $\lambda \ge 0$. Its optimal value is $d^\star$. A pair $(\lambda, \nu)$ with $\lambda \ge 0$ and $g(\lambda, \nu) > -\infty$ is **dual feasible**.

For each fixed $x$, the map $(\lambda, \nu) \mapsto L(x, \lambda, \nu)$ is *affine* in the multipliers. The dual function is the pointwise infimum of this family of affine functions, indexed by $x$. A pointwise infimum of affine functions is concave, because its hypograph is an intersection of halfspaces [@boyd2004convex, sec. 3.2.3]. Therefore:

> [!THEOREM]
> The dual function $g$ is concave, and the dual problem is a convex optimization problem, **whether or not the primal problem is convex**.

This is a surprisingly strong statement. Even for an integer program or a non-convex QP, the dual is a convex problem. That is why Lagrangian relaxation is a standard tool for bounding hard combinatorial problems (see [integer programming and branch-and-cut](/content/posts/integer-programming-branch-and-cut)). The catch is that for non-convex problems the bound is usually not tight.

## Weak duality

> [!THEOREM]
> For any $\lambda \ge 0$ and any $\nu$, $g(\lambda, \nu) \le p^\star$. Consequently $d^\star \le p^\star$. The difference $p^\star - d^\star \ge 0$ is the **optimal duality gap**.

> [!PROOF]
> Let $\tilde{x}$ be any feasible point, so $f_i(\tilde{x}) \le 0$ and $h_j(\tilde{x}) = 0$. With $\lambda \ge 0$, each term $\lambda_i f_i(\tilde{x})$ is $\le 0$ and each $\nu_j h_j(\tilde{x})$ is $0$. Hence
> $$
> \begin{aligned}
> g(\lambda, \nu) &= \inf_{x \in \mathcal{D}} L(x, \lambda, \nu) \\
> &\le L(\tilde{x}, \lambda, \nu) \\
> &= f_0(\tilde{x}) + \sum_{i} \lambda_i f_i(\tilde{x}) + \sum_{j} \nu_j h_j(\tilde{x}) \\
> &\le f_0(\tilde{x}).
> \end{aligned}
> $$
> Taking the infimum over all feasible $\tilde{x}$ gives $g(\lambda, \nu) \le p^\star$, and then the supremum over dual-feasible pairs gives $d^\star \le p^\star$.

The proof needs nothing: no convexity, no differentiability, no regularity. In min-max language, weak duality is the elementary inequality $\sup_y \inf_x L \le \inf_x \sup_y L$.

## A first worked example

Take the smallest non-trivial QP: project the origin onto a halfplane.

$$
\begin{aligned}
\text{minimize} \quad & x_1^2 + x_2^2 \\
\text{subject to} \quad & 1 - x_1 - x_2 \le 0.
\end{aligned}
$$

By symmetry the answer is $x^\star = (\tfrac12, \tfrac12)$ with $p^\star = \tfrac12$. The Lagrangian is $L(x, \lambda) = x_1^2 + x_2^2 + \lambda(1 - x_1 - x_2)$. For fixed $\lambda$ it is a strictly convex quadratic in $x$, so the infimum is where the gradient vanishes:

$$
\nabla_x L = 2x - \lambda \mathbf{1} = 0 \quad \Longrightarrow \quad x(\lambda) = \tfrac{\lambda}{2}\mathbf{1}.
$$

Substituting back,

$$
\begin{aligned}
g(\lambda) &= 2 \cdot \frac{\lambda^2}{4} + \lambda\left(1 - \lambda\right) \\
&= \lambda - \frac{\lambda^2}{2}.
\end{aligned}
$$

The dual function is a concave parabola, maximized over $\lambda \ge 0$ at $\lambda^\star = 1$ with $d^\star = \tfrac12$. The gap is zero, and $x(\lambda^\star) = (\tfrac12, \tfrac12)$ recovers the primal solution. Every dual-feasible $\lambda$ gives a valid lower bound: $\lambda = 0.5$ certifies $p^\star \ge 0.375$.

## Strong duality and Slater's condition

When $d^\star = p^\star$ we say **strong duality** holds. It does not hold in general, even for some convex problems, so we need a sufficient condition.

> [!THEOREM]
> **(Slater.)** Suppose the primal problem is convex: $f_0, \dots, f_m$ convex and $h_j(x) = a_j^\top x - b_j$ affine. If there is a strictly feasible point $\bar{x}$ in the relative interior of $\mathcal{D}$, meaning
> $$
> f_i(\bar{x}) < 0 \ \ (i = 1, \dots, m), \qquad A\bar{x} = b,
> $$
> then strong duality holds, and if $p^\star > -\infty$ the dual optimum is attained by some $(\lambda^\star, \nu^\star)$. Strict inequality is only needed for the non-affine $f_i$.

The condition is named after Morton Slater's 1950 Cowles Commission paper [@slater1950lagrange]. The proof is a separating-hyperplane argument [@boyd2004convex, sec. 5.3.2]. Here is its shape. Consider the set of achievable (constraint, objective) values

$$
\mathcal{A} = \{(u, v, t) : \exists x \in \mathcal{D},\ f_i(x) \le u_i,\ h_j(x) = v_j,\ f_0(x) \le t\}.
$$

Convexity of the problem makes $\mathcal{A}$ convex. The point $(0, 0, p^\star)$ lies on its boundary, so a hyperplane separates $\mathcal{A}$ from the open ray $\{(0, 0, t) : t < p^\star\}$. The normal of that hyperplane, rescaled, is the optimal multiplier vector. Slater's point rules out a "vertical" separating hyperplane, which is exactly the case where the rescaling would divide by zero.

**When the gap is positive.** Slater's condition cannot be dropped. Boyd and Vandenberghe give the following convex example [@boyd2004convex, ch. 5]:

$$
\begin{aligned}
\text{minimize} \quad & e^{-x} \\
\text{subject to} \quad & x^2 / y \le 0,
\end{aligned}
$$

over the domain $\{(x, y) : y > 0\}$. The constraint forces $x = 0$, so $p^\star = 1$. The dual function is $g(\lambda) = \inf_{x,\ y > 0} \big(e^{-x} + \lambda x^2 / y\big) = 0$ for every $\lambda \ge 0$: take $x \to \infty$ and $y = x^3$. So $d^\star = 0$ and the gap is $1$. Slater fails because $x^2/y < 0$ is impossible.

For **linear programs** strong duality holds whenever either problem is feasible, with no Slater point needed, because the refined condition only asks for strict feasibility of non-affine constraints.

## Deriving the KKT conditions

Now assume the functions are differentiable and that strong duality holds with primal optimum $x^\star$ and dual optimum $(\lambda^\star, \nu^\star)$. The chain of inequalities from the weak-duality proof becomes a chain of equalities:

$$
\begin{aligned}
f_0(x^\star) &= g(\lambda^\star, \nu^\star) \\
&= \inf_{x} \Big( f_0(x) + \sum_i \lambda_i^\star f_i(x) + \sum_j \nu_j^\star h_j(x) \Big) \\
&\le f_0(x^\star) + \sum_i \lambda_i^\star f_i(x^\star) + \sum_j \nu_j^\star h_j(x^\star) \\
&\le f_0(x^\star).
\end{aligned}
$$

The first and last expressions are equal, so both inequalities hold with equality. Each equality has a consequence.

1. **The second inequality is tight.** Since $h_j(x^\star) = 0$, this means $\sum_i \lambda_i^\star f_i(x^\star) = 0$. Every term is a product of a non-negative and a non-positive number, so the sum is zero only if each term is zero:

   $$
   \lambda_i^\star f_i(x^\star) = 0, \quad i = 1, \dots, m.
   $$

   This is **complementary slackness**.
2. **The first inequality is tight.** So $x^\star$ minimizes $L(x, \lambda^\star, \nu^\star)$ over $x$. For a differentiable Lagrangian, the gradient must vanish there:

   $$
   \nabla f_0(x^\star) + \sum_i \lambda_i^\star \nabla f_i(x^\star) + \sum_j \nu_j^\star \nabla h_j(x^\star) = 0.
   $$

   This is **stationarity**.

Adding primal and dual feasibility gives the full system.

> [!THEOREM]
> **(Karush-Kuhn-Tucker conditions.)** A tuple $(x^\star, \lambda^\star, \nu^\star)$ satisfies the KKT conditions if
> $$
> \begin{aligned}
> &f_i(x^\star) \le 0, \quad h_j(x^\star) = 0 && \text{(primal feasibility)} \\
> &\lambda_i^\star \ge 0 && \text{(dual feasibility)} \\
> &\lambda_i^\star f_i(x^\star) = 0 && \text{(complementary slackness)} \\
> &\nabla f_0(x^\star) + \textstyle\sum_i \lambda_i^\star \nabla f_i(x^\star) + \sum_j \nu_j^\star \nabla h_j(x^\star) = 0 && \text{(stationarity)}
> \end{aligned}
> $$
> (a) For any differentiable problem with zero duality gap, primal and dual optima satisfy the KKT conditions. (b) For a **convex** problem, any tuple satisfying the KKT conditions is primal and dual optimal with zero gap.

> [!PROOF]
> Part (a) is the derivation above. For (b), let the problem be convex and $(\tilde{x}, \tilde\lambda, \tilde\nu)$ satisfy KKT. Since $\tilde\lambda \ge 0$ and the $h_j$ are affine, $L(x, \tilde\lambda, \tilde\nu)$ is a convex function of $x$. Stationarity says its gradient is zero at $\tilde{x}$, so by the first-order condition $\tilde{x}$ is a global minimizer of $L(\cdot, \tilde\lambda, \tilde\nu)$. Hence
> $$
> g(\tilde\lambda, \tilde\nu) = L(\tilde{x}, \tilde\lambda, \tilde\nu) = f_0(\tilde{x}) + \sum_i \tilde\lambda_i f_i(\tilde{x}) + \sum_j \tilde\nu_j h_j(\tilde{x}) = f_0(\tilde{x}),
> $$
> using complementary slackness and $h_j(\tilde{x}) = 0$. A feasible primal point and a feasible dual point with equal objective values are both optimal by weak duality.

So for convex problems that satisfy Slater's condition, the KKT conditions are **necessary and sufficient**, and solving a convex problem is the same as solving its KKT system.

**History.** The conditions first appeared in William Karush's 1939 master's thesis at the University of Chicago [@karush1939minima], which was not published at the time, and were rediscovered by Kuhn and Tucker in 1951 [@kuhn1951nonlinear]. Kjeldsen's historical study places the theorem in the context of mathematical research around World War II [@kjeldsen2000contextualized].

## Reading complementary slackness

Complementary slackness says that, at the optimum, each inequality is in one of two states:

- **Inactive** ($f_i(x^\star) < 0$): the constraint has slack, it does not influence the solution, and its multiplier is $\lambda_i^\star = 0$.
- **Active** ($f_i(x^\star) = 0$): the constraint is binding, and $\lambda_i^\star \ge 0$ may be positive.

(Both can be zero at once in degenerate cases.) Stationarity then says that $-\nabla f_0(x^\star)$ is a non-negative combination of the gradients of the active constraints: the descent direction of the objective is "blocked" by the constraints pushing back. In an SVM, the training points with positive multipliers are exactly the **support vectors**, and all other points could be removed without changing the classifier.

## Worked example: a QP with two inequalities

Consider

$$
\begin{aligned}
\text{minimize} \quad & \tfrac12 x^\top P x + q^\top x \\
\text{subject to} \quad & G x \le h,
\end{aligned}
\qquad
P = \begin{bmatrix} 2 & 0.5 \\ 0.5 & 1 \end{bmatrix},\
q = \begin{bmatrix} -1 \\ -1 \end{bmatrix},\
G = \begin{bmatrix} 1 & 1 \\ -1 & 0 \end{bmatrix},\
h = \begin{bmatrix} 0.5 \\ 0 \end{bmatrix}.
$$

The constraints say $x_1 + x_2 \le 0.5$ and $x_1 \ge 0$. Since $P \succ 0$, minimizing the Lagrangian over $x$ is a linear solve: $Px + q + G^\top \lambda = 0$ gives $x(\lambda) = -P^{-1}(q + G^\top \lambda)$. Substituting,

$$
g(\lambda) = -\tfrac12 (q + G^\top\lambda)^\top P^{-1} (q + G^\top \lambda) - h^\top \lambda,
\qquad
\nabla g(\lambda) = G\, x(\lambda) - h.
$$

The gradient of the dual is the **constraint violation** at the Lagrangian minimizer. This suggests *dual ascent*: raise $\lambda_i$ when constraint $i$ is violated, lower it (but not below zero) when it has slack. The code below runs projected gradient ascent on $g$ and then checks every KKT condition.

```python title="dual_ascent_qp.py"
import numpy as np

# minimize 1/2 x^T P x + q^T x   subject to  G x <= h
P = np.array([[2.0, 0.5], [0.5, 1.0]])
q = np.array([-1.0, -1.0])
G = np.array([[1.0, 1.0],     # x1 + x2 <= 0.5
              [-1.0, 0.0]])   # x1 >= 0
h = np.array([0.5, 0.0])
Pinv = np.linalg.inv(P)

def x_of(lam):                 # argmin_x L(x, lam): P x + q + G^T lam = 0
    return -Pinv @ (q + G.T @ lam)

def dual(lam):                 # g(lam) = L(x_of(lam), lam)
    v = q + G.T @ lam
    return -0.5 * v @ Pinv @ v - h @ lam

def primal(x):
    return 0.5 * x @ P @ x + q @ x

lam = np.zeros(2)
step = 1.0 / np.linalg.norm(G @ Pinv @ G.T, 2)   # 1/L for the concave dual
for k in range(2000):
    grad = G @ x_of(lam) - h                       # dg/dlam = G x(lam) - h
    lam = np.maximum(0.0, lam + step * grad)       # projected ascent

x = x_of(lam)
print("lambda* =", np.round(lam, 6))
print("x*      =", np.round(x, 6))
print("p* = %.6f   d* = %.6f   gap = %.1e" % (primal(x), dual(lam), primal(x) - dual(lam)))
print("slacks h - Gx      =", np.round(h - G @ x, 6))
print("lambda_i * slack_i =", np.round(lam * (h - G @ x), 8))
print("stationarity resid =", np.linalg.norm(P @ x + q + G.T @ lam))
```

Output:

```text
lambda* = [0.5625 0.    ]
x*      = [0.125 0.375]
p* = -0.390625   d* = -0.390625   gap = 0.0e+00
slacks h - Gx      = [0.    0.125]
lambda_i * slack_i = [0. 0.]
stationarity resid = 0.0
```

The first constraint is active (zero slack) and carries a positive multiplier. The second has slack $0.125$ and a zero multiplier. These numbers can be checked by hand. With only the first constraint active, the KKT system is $x_1 + x_2 = 0.5$ and $Px + q + \lambda_1 (1, 1)^\top = 0$. Subtracting the two stationarity rows gives $1.5 x_1 - 0.5 x_2 = 0$, so $x_2 = 3x_1$, hence $x^\star = (0.125, 0.375)$ and $\lambda_1^\star = 1 - 0.5 \cdot 0.125 - 0.375 = 0.5625$.

The step size $1/\|G P^{-1} G^\top\|_2$ is the reciprocal of the Lipschitz constant of $\nabla g$, the same rule used for gradient descent on smooth functions in the [first-order methods post](/content/posts/first-order-methods-gd-to-adam).

## Worked example: LP duality

For a linear program in standard form,

$$
\begin{aligned}
\text{minimize} \quad & c^\top x \\
\text{subject to} \quad & Ax = b, \quad x \ge 0,
\end{aligned}
$$

write the non-negativity constraints as $-x \le 0$ with multipliers $s \ge 0$, and the equalities with multipliers $y$. Then

$$
\begin{aligned}
L(x, s, y) &= c^\top x - s^\top x + y^\top (b - Ax) \\
&= b^\top y + (c - A^\top y - s)^\top x.
\end{aligned}
$$

A linear function of $x$ is bounded below only if its coefficient is zero, so

$$
g(s, y) =
\begin{cases}
b^\top y & \text{if } A^\top y + s = c, \\
-\infty & \text{otherwise}.
\end{cases}
$$

Eliminating $s = c - A^\top y \ge 0$, the dual is the LP

$$
\begin{aligned}
\text{maximize} \quad & b^\top y \\
\text{subject to} \quad & A^\top y \le c.
\end{aligned}
$$

The KKT conditions are primal feasibility $Ax = b,\ x \ge 0$, dual feasibility $A^\top y + s = c,\ s \ge 0$, and complementary slackness $x_i s_i = 0$ for every $i$. The [interior-point methods post](/content/posts/interior-point-methods) relaxes exactly this last condition to $x_i s_i = \mu$ and follows the solutions as $\mu \to 0$. The [simplex method](/content/posts/linear-programming-and-simplex) instead keeps complementary slackness exact at every step and works towards dual feasibility.

**A concrete pair.** The two-variable production problem

$$
\max\ 3x_1 + 5x_2 \quad \text{s.t.} \quad x_1 \le 4,\ \ 2x_2 \le 12,\ \ 3x_1 + 2x_2 \le 18,\ \ x \ge 0
$$

has optimum $x^\star = (2, 6)$ with value $36$. Its dual is

$$
\min\ 4y_1 + 12y_2 + 18y_3 \quad \text{s.t.} \quad y_1 + 3y_3 \ge 3,\ \ 2y_2 + 2y_3 \ge 5,\ \ y \ge 0.
$$

The first primal constraint has slack ($x_1 = 2 < 4$), so complementary slackness forces $y_1^\star = 0$. Both primal variables are positive, so both dual constraints are tight: $3y_3 = 3$ and $2y_2 + 2y_3 = 5$, giving $y^\star = (0, 1.5, 1)$ and dual value $12 \cdot 1.5 + 18 \cdot 1 = 36$. The certificate is complete: the two values agree, so both solutions are optimal.

::demo{id="duality-explorer"}

The demo builds the Lagrangian dual of small problems like these and shows weak and strong duality and the KKT conditions. As in the production LP, look for the pattern that a constraint with slack carries a zero multiplier.

## Multipliers as prices

Perturb the constraints of the primal problem:

$$
\begin{aligned}
\text{minimize} \quad & f_0(x) \\
\text{subject to} \quad & f_i(x) \le u_i, \quad h_j(x) = v_j,
\end{aligned}
$$

and call its optimal value $p^\star(u, v)$. Suppose strong duality holds for the unperturbed problem with dual optimum $(\lambda^\star, \nu^\star)$. For any $x$ feasible for the perturbed problem,

$$
\begin{aligned}
p^\star(0, 0) = g(\lambda^\star, \nu^\star)
&\le f_0(x) + \sum_i \lambda_i^\star f_i(x) + \sum_j \nu_j^\star h_j(x) \\
&\le f_0(x) + \lambda^{\star\top} u + \nu^{\star\top} v.
\end{aligned}
$$

Minimizing over such $x$ gives the global sensitivity inequality

$$
p^\star(u, v) \ge p^\star(0, 0) - \lambda^{\star\top} u - \nu^{\star\top} v.
$$

If $p^\star$ is differentiable at the origin, the inequality in both directions of each coordinate forces

$$
\lambda_i^\star = -\frac{\partial p^\star}{\partial u_i}(0, 0), \qquad \nu_j^\star = -\frac{\partial p^\star}{\partial v_j}(0, 0).
$$

So $\lambda_i^\star$ is the **marginal value of relaxing constraint $i$** [@boyd2004convex, sec. 5.6]. A large multiplier marks a constraint that strongly limits the objective; a zero multiplier marks a constraint that could be tightened a little at no cost. In the production LP above, if $f_i$ measures use of a resource against its capacity, the multiplier is the price at which buying one more unit of that resource would break even. There, $y_2^\star = 1.5$ means that, locally, each extra unit of the second resource raises the maximal profit by $1.5$, while the first resource, which is not fully used, is worth $0$ at the margin. This is the *shadow price* interpretation familiar from operations research.

> [!NOTE]
> The derivative interpretation is local. Once a perturbation changes which constraints are active, the multipliers change too. In an LP, $p^\star(u)$ is piecewise linear and the shadow prices are constant only within each piece.

## Pitfalls

- **KKT for non-convex problems is only necessary, and only under a constraint qualification.** For a general smooth problem, a local minimum satisfies KKT if a constraint qualification such as LICQ (linearly independent active-constraint gradients) holds [@nocedal2006numerical, ch. 12]. Without one, a minimum may have no multipliers at all. And a KKT point of a non-convex problem may be a saddle point or a maximum.
- **Strong duality is not automatic.** Check Slater, or the LP case. The $e^{-x}$ example above is convex and still has a gap of $1$.
- **The dual optimum may not be attained** even when $d^\star = p^\star$. Minimizing $x$ subject to $x^2 \le 0$ has $p^\star = d^\star = 0$, but $g(\lambda) = -1/(4\lambda)$ only approaches $0$ as $\lambda \to \infty$.
- **Signs and conventions.** Writing constraints as $f_i(x) \ge 0$, or maximizing instead of minimizing, flips signs of multipliers. Be explicit about the form before reading off a shadow price.
- **Recovering the primal from the dual.** If $L(\cdot, \lambda^\star, \nu^\star)$ has a unique minimizer, it is the primal solution. If not (as in LP, where the Lagrangian is linear in $x$), the minimizer set can include infeasible points, and dual ascent alone may oscillate. Augmented Lagrangian methods address this by adding a quadratic penalty [@bertsekas2016nonlinear].

## Key takeaways

- The Lagrangian turns constraints into linear penalties. Its infimum over $x$, the dual function, is concave for *every* problem.
- Weak duality, $d^\star \le p^\star$, takes three lines and holds universally. Any dual-feasible point is a lower bound.
- For convex problems with a strictly feasible point (Slater), strong duality holds and the dual optimum is attained.
- Zero gap forces the KKT conditions: feasibility, $\lambda \ge 0$, complementary slackness $\lambda_i f_i(x) = 0$, and stationarity of the Lagrangian. For convex problems, KKT is also sufficient.
- Multipliers are sensitivities of the optimal value, the shadow prices of OR. Inactive constraints have zero price.

## Further reading

- Boyd and Vandenberghe, chapter 5 [@boyd2004convex], for geometric interpretations, theorems of alternatives and many more examples.
- Bertsekas, *Nonlinear Programming* [@bertsekas2016nonlinear], and Luenberger and Ye, *Linear and Nonlinear Programming* [@luenberger2021linear], for Lagrange multiplier theory beyond convexity and augmented Lagrangian methods.
- Nocedal and Wright, chapter 12 [@nocedal2006numerical], for constraint qualifications and second-order conditions.
- Rockafellar's survey *Lagrange Multipliers and Optimality* [@rockafellar1993lagrange], for the general theory, including non-smooth problems.
- The original sources: Karush's thesis [@karush1939minima], Kuhn and Tucker [@kuhn1951nonlinear], Slater [@slater1950lagrange], and Kjeldsen's history [@kjeldsen2000contextualized].

Previous in the series: [Convex Sets and Functions](/content/posts/convex-sets-and-functions). Next: [From Gradient Descent to Adam](/content/posts/first-order-methods-gd-to-adam).
