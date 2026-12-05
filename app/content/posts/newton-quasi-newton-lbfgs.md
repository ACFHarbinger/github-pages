---
title: "Newton, Quasi-Newton and L-BFGS from Scratch"
date: "2026-12-02"
category: "Mathematical Optimization"
tags: ["Mathematical Optimization", "Convex Optimization", "Machine Learning", "Math"]
excerpt: "The Newton step from a quadratic model, damping with Armijo and Wolfe line searches, the secant equation and a full derivation of the BFGS update, and the L-BFGS two-loop recursion, implemented in NumPy and tested on the Rosenbrock function."
status: published
series: optimization-foundations
seriesOrder: 4
bibliography: ["optimization-foundations.bib"]
kind: tutorial
difficulty: advanced
---

## Beyond the gradient

The [previous post](/content/posts/first-order-methods-gd-to-adam) showed that gradient descent needs $O(\kappa \log(1/\varepsilon))$ iterations on a problem with condition number $\kappa$, and that adaptive methods such as Adam only fix ill-conditioning that happens to be aligned with the coordinate axes. The root cause is that a gradient step uses one step size for all directions, while the right step depends on the curvature along each direction.

Second-order methods use the curvature directly. Newton's method rescales the gradient by the inverse Hessian, which makes it invariant to any linear change of variables and gives quadratic convergence near a solution. Quasi-Newton methods, BFGS in particular, build an approximation of the inverse Hessian from gradient differences alone, and keep most of Newton's speed at the cost of a gradient method. L-BFGS stores that approximation implicitly with a handful of vectors, which makes it practical in millions of dimensions. It is a standard tool in scientific libraries; SciPy, for example, ships its bound-constrained variant L-BFGS-B [@virtanen2020scipy].

This tutorial builds the three methods from scratch. It follows Nocedal and Wright's *Numerical Optimization* [@nocedal2006numerical], chapters 2, 3, 6 and 7, and Dennis and Schnabel [@dennis1996numerical]. Throughout, $f : \mathbb{R}^n \to \mathbb{R}$ is twice continuously differentiable, $g_k = \nabla f(x_k)$, and $\nabla^2 f(x_k)$ is the Hessian.

## The Newton step

Approximate $f$ near $x_k$ by its second-order Taylor model

$$
m_k(p) = f(x_k) + g_k^\top p + \frac12 p^\top \nabla^2 f(x_k)\, p.
$$

If $\nabla^2 f(x_k) \succ 0$, the model is a strictly convex quadratic, and its minimizer is where its gradient $g_k + \nabla^2 f(x_k) p$ vanishes:

$$
p_k^{\mathrm{N}} = -\nabla^2 f(x_k)^{-1} g_k.
$$

This is the **Newton direction**. Pure Newton's method sets $x_{k+1} = x_k + p_k^{\mathrm{N}}$. In practice one never forms the inverse; one solves the linear system $\nabla^2 f(x_k)\, p = -g_k$, typically by a Cholesky factorization, which also tests positive definiteness.

Three properties explain why Newton's method is the reference point for everything else.

**It is a descent direction when the Hessian is PD.** $g_k^\top p_k^{\mathrm{N}} = -g_k^\top \nabla^2 f(x_k)^{-1} g_k < 0$ whenever $g_k \ne 0$.

**It is affine-invariant.** Change variables $x = Ay$ with $A$ invertible and define $\tilde{f}(y) = f(Ay)$. Then $\nabla \tilde{f}(y) = A^\top \nabla f(x)$ and $\nabla^2 \tilde{f}(y) = A^\top \nabla^2 f(x) A$, so the Newton step in $y$ is

$$
\begin{aligned}
\tilde{p} &= -\big(A^\top \nabla^2 f(x) A\big)^{-1} A^\top \nabla f(x) \\
&= -A^{-1} \nabla^2 f(x)^{-1} A^{-\top} A^\top \nabla f(x) \\
&= A^{-1} p^{\mathrm{N}}.
\end{aligned}
$$

The step in $y$ maps exactly to the step in $x$. Scaling, rotating or shearing the problem does not change the iterates, so the condition number, which ruined gradient descent, does not appear in Newton's local behaviour. On a strictly convex quadratic, Newton's method converges in **one** step from any starting point.

**It converges quadratically near a solution.**

> [!THEOREM]
> Suppose $\nabla^2 f$ is Lipschitz continuous near a point $x^\star$ with $\nabla f(x^\star) = 0$ and $\nabla^2 f(x^\star) \succ 0$. Then for $x_0$ close enough to $x^\star$, pure Newton iterates converge to $x^\star$ and
> $$
> \|x_{k+1} - x^\star\| \le C \|x_k - x^\star\|^2
> $$
> for a constant $C$ depending on the Lipschitz constant and on $\|\nabla^2 f(x^\star)^{-1}\|$ [@nocedal2006numerical, ch. 3].

> [!PROOF]
> Write $H_k = \nabla^2 f(x_k)$. Since $\nabla f(x^\star) = 0$,
> $$
> \begin{aligned}
> x_{k+1} - x^\star &= x_k - x^\star - H_k^{-1}\big(\nabla f(x_k) - \nabla f(x^\star)\big) \\
> &= H_k^{-1}\Big(H_k (x_k - x^\star) - \int_0^1 \nabla^2 f\big(x^\star + t(x_k - x^\star)\big)(x_k - x^\star)\, dt\Big).
> \end{aligned}
> $$
> If the Hessian is $M$-Lipschitz, the integrand differs from $H_k (x_k - x^\star)$ by at most $M (1 - t)\|x_k - x^\star\|^2$. Integrating gives a bound $\frac{M}{2}\|x_k - x^\star\|^2$ for the bracket. Near $x^\star$, $\|H_k^{-1}\| \le 2\|\nabla^2 f(x^\star)^{-1}\|$ by continuity, so $C = M\|\nabla^2 f(x^\star)^{-1}\|$ works.

Quadratic convergence means the number of correct digits roughly doubles every iteration once the method is in the "quadratic region". In practice, Newton's method typically needs only a handful of iterations there.

## When pure Newton fails

The theorem is local. Far from a solution, pure Newton steps have three problems:

1. **The Hessian may be indefinite.** Then the model $m_k$ has no minimizer, and $p^{\mathrm{N}}$ may point uphill or towards a saddle point. Newton's method solves $\nabla f(x) = 0$ and is just as happy to converge to a maximum.
2. **The step may be too long.** The quadratic model is only trusted near $x_k$. A full step can overshoot into a region where $f$ is larger.
3. **Cost.** Forming the Hessian costs $O(n^2)$ memory and solving with it $O(n^3)$ time, which rules out large problems.

Problems 1 and 2 are fixed by **globalization**: line searches or trust regions. Problem 3 is the motivation for quasi-Newton methods.

### Fixing the direction

If a Cholesky factorization of $\nabla^2 f(x_k)$ fails, the Hessian is not positive definite, and we need another descent direction. Common choices are to add a multiple of the identity, $\nabla^2 f(x_k) + \tau I$ with $\tau$ increased until the factorization succeeds, or to use a modified Cholesky factorization [@nocedal2006numerical, ch. 3]. The simplest fallback, used in the code below, is to take the steepest-descent direction $-g_k$ for that iteration.

### Fixing the length: Armijo and Wolfe conditions

Given a descent direction $p_k$ (so $g_k^\top p_k < 0$), a **line search** picks $t_k > 0$ and sets $x_{k+1} = x_k + t_k p_k$. Two conditions make the choice reliable. Let $\phi(t) = f(x_k + t p_k)$, so $\phi'(0) = g_k^\top p_k < 0$.

> [!DEFINITION]
> With constants $0 < c_1 < c_2 < 1$, a step $t$ satisfies the **Armijo (sufficient decrease) condition** [@armijo1966minimization] if
> $$
> f(x_k + t p_k) \le f(x_k) + c_1\, t\, g_k^\top p_k,
> $$
> and the **curvature condition** if
> $$
> \nabla f(x_k + t p_k)^\top p_k \ge c_2\, g_k^\top p_k.
> $$
> Together they are the **Wolfe conditions** [@wolfe1969convergence].

The Armijo condition asks for a decrease proportional to what the linear model predicts, which rules out steps that are too long. On its own it allows arbitrarily short steps, which is why it is combined with **backtracking**: start at $t = 1$ (the natural Newton step) and multiply by $\rho \in (0, 1)$ until the condition holds. The curvature condition rules out steps that are too short: it requires the slope $\phi'(t)$ to have increased enough from $\phi'(0)$, so the step has moved past the region of steepest descent. Typical constants are $c_1 = 10^{-4}$, and $c_2 = 0.9$ for Newton and quasi-Newton methods.

For a strongly convex function with Lipschitz Hessian, damped Newton with backtracking has two phases [@boyd2004convex, sec. 9.5]. In the first, damped phase, each iteration decreases $f$ by at least a fixed amount. In the second, quadratic phase, the full step $t = 1$ is always accepted and convergence is quadratic.

## Damped Newton in NumPy

The test function is the Rosenbrock function, $f(x) = \sum_{i=1}^{n-1} \big[100(x_{i+1} - x_i^2)^2 + (1 - x_i)^2\big]$, whose minimum $f = 0$ at $x = \mathbf{1}$ sits at the bottom of a long curved valley. That valley makes gradient descent painfully slow. The standard starting point in two dimensions is $(-1.2, 1)$.

```python title="newton.py"
import numpy as np

def rosen(x):
    return np.sum(100 * (x[1:] - x[:-1] ** 2) ** 2 + (1 - x[:-1]) ** 2)

def rosen_grad(x):
    g = np.zeros_like(x)
    d = x[1:] - x[:-1] ** 2
    g[:-1] += -400 * x[:-1] * d - 2 * (1 - x[:-1])
    g[1:] += 200 * d
    return g

def rosen_hess(x):
    n = len(x); H = np.zeros((n, n))
    for i in range(n - 1):
        H[i, i] += 1200 * x[i] ** 2 - 400 * x[i + 1] + 2
        H[i + 1, i + 1] += 200
        H[i, i + 1] = H[i + 1, i] = -400 * x[i]
    return H

def backtrack(f, x, fx, g, p, c1=1e-4, rho=0.5):
    """Armijo backtracking: shrink t until sufficient decrease holds."""
    t = 1.0
    while f(x + t * p) > fx + c1 * t * g @ p:
        t *= rho
    return t

def damped_newton(x, tol=1e-10, max_iter=200):
    for k in range(max_iter):
        g = rosen_grad(x)
        if np.linalg.norm(g) < tol:
            return x, k
        H = rosen_hess(x)
        try:                                   # Newton direction if H is PD ...
            np.linalg.cholesky(H)
            p = -np.linalg.solve(H, g)
        except np.linalg.LinAlgError:          # ... otherwise fall back to -g
            p = -g
        x = x + backtrack(rosen, x, rosen(x), g, p) * p
    return x, max_iter

x, k = damped_newton(np.array([-1.2, 1.0]))
print(f"damped Newton: {k} iterations, x = {x}, f = {rosen(x):.2e}")
```

Output:

```text
damped Newton: 22 iterations, x = [1. 1.], f = 0.00e+00
```

Twenty-two iterations to reach the exact minimum, through a valley where gradient descent typically needs thousands of steps. The price is the Hessian: here it is $2 \times 2$, but for $n = 10^6$ it would have $10^{12}$ entries.

## The secant equation

Quasi-Newton methods replace $\nabla^2 f(x_k)$ by a matrix $B_k$, or its inverse by $H_k$, that is updated cheaply from one iteration to the next. The information available after a step is the pair

$$
s_k = x_{k+1} - x_k, \qquad y_k = g_{k+1} - g_k.
$$

By Taylor's theorem applied to the gradient,

$$
y_k = \int_0^1 \nabla^2 f(x_k + t s_k)\, dt\; s_k \approx \nabla^2 f(x_{k+1})\, s_k.
$$

So the true Hessian, averaged along the step, maps $s_k$ to $y_k$. It is natural to require the same of the new approximation:

> [!DEFINITION]
> The **secant equation** is $B_{k+1} s_k = y_k$, or equivalently, for the inverse approximation, $H_{k+1} y_k = s_k$.

The secant equation gives $n$ conditions on a symmetric matrix with $n(n+1)/2$ free entries, so it does not determine the update. It can only hold for a positive-definite $B_{k+1}$ if the **curvature condition** $s_k^\top y_k > 0$ holds, since $s_k^\top B_{k+1} s_k = s_k^\top y_k$. For strongly convex $f$ that is automatic. For general $f$, the Wolfe curvature condition guarantees it:

$$
\begin{aligned}
y_k^\top s_k &= t_k \big(\nabla f(x_k + t_k p_k) - g_k\big)^\top p_k \\
&\ge t_k (c_2 - 1)\, g_k^\top p_k > 0,
\end{aligned}
$$

because $c_2 < 1$ and $g_k^\top p_k < 0$. This is why quasi-Newton methods need a Wolfe line search, not just Armijo backtracking.

## Deriving the BFGS update

Among all symmetric matrices that satisfy the secant equation, choose the one closest to the current approximation:

$$
\begin{aligned}
H_{k+1} = \arg\min_{H} \quad & \|H - H_k\|_W \\
\text{subject to} \quad & H = H^\top, \quad H y_k = s_k,
\end{aligned}
$$

where $\|A\|_W = \|W^{1/2} A W^{1/2}\|_F$ is a weighted Frobenius norm and $W$ is any matrix with $W s_k = y_k$, for example the averaged Hessian above. Solving this problem, which is a Lagrangian calculation of the kind covered in the [duality post](/content/posts/lagrangian-duality-and-kkt), gives the unique solution [@nocedal2006numerical, ch. 6]

$$
H_{k+1} = \big(I - \rho_k s_k y_k^\top\big) H_k \big(I - \rho_k y_k s_k^\top\big) + \rho_k s_k s_k^\top,
\qquad \rho_k = \frac{1}{y_k^\top s_k}.
$$

This is the **BFGS** update, discovered independently in 1970 by Broyden [@broyden1970convergence], Fletcher [@fletcher1970new], Goldfarb [@goldfarb1970family] and Shanno [@shanno1970conditioning]. Two properties can be verified directly.

**It satisfies the secant equation.** Using $\rho_k s_k^\top y_k = 1$,

$$
\begin{aligned}
H_{k+1} y_k &= \big(I - \rho_k s_k y_k^\top\big) H_k \big(y_k - \rho_k y_k (s_k^\top y_k)\big) + \rho_k s_k (s_k^\top y_k) \\
&= \big(I - \rho_k s_k y_k^\top\big) H_k \cdot 0 + s_k \\
&= s_k.
\end{aligned}
$$

**It preserves positive definiteness** when $y_k^\top s_k > 0$. For any $z \ne 0$, let $w = z - \rho_k y_k (s_k^\top z)$. Then

$$
z^\top H_{k+1} z = w^\top H_k w + \rho_k (s_k^\top z)^2 \ge 0.
$$

Both terms are non-negative because $H_k \succ 0$ and $\rho_k > 0$. If both were zero, we would have $s_k^\top z = 0$, hence $w = z$, and then $z^\top H_k z = 0$, contradicting $H_k \succ 0$. So $H_{k+1} \succ 0$, and the next direction $p_{k+1} = -H_{k+1} g_{k+1}$ is a descent direction.

Applying the Sherman-Morrison-Woodbury formula gives the equivalent update of the Hessian approximation $B_k = H_k^{-1}$:

$$
B_{k+1} = B_k - \frac{B_k s_k s_k^\top B_k}{s_k^\top B_k s_k} + \frac{y_k y_k^\top}{y_k^\top s_k}.
$$

It is a **rank-two** correction: subtract the old curvature along $s_k$ and add the measured one. Updating $H_k$ costs $O(n^2)$ per iteration, compared with $O(n^3)$ for a Newton solve, and no second derivatives are needed. With a Wolfe line search, BFGS converges **superlinearly** on smooth, strongly convex problems: $\|x_{k+1} - x^\star\| / \|x_k - x^\star\| \to 0$ [@nocedal2006numerical, ch. 6; @dennis1996numerical]. The key fact behind this is the Dennis-Moré condition: the approximation need not converge to the true Hessian, it only needs to act like it along the search directions.

## L-BFGS: the two-loop recursion

BFGS still stores a dense $n \times n$ matrix. Nocedal's observation [@nocedal1980updating] was that $H_k$ is fully determined by an initial matrix $H_k^0$ and the pairs $(s_i, y_i)$. Keep only the most recent $m$ pairs and recompute the product $H_k g_k$ on the fly. Liu and Nocedal studied the numerical behaviour of this limited-memory method on large test problems and compared it with other limited-memory and partitioned quasi-Newton methods of the time [@liu1989limited].

Write $V_i = I - \rho_i y_i s_i^\top$. Unrolling the BFGS update $m$ times gives

$$
\begin{aligned}
H_k = {} & \big(V_{k-1}^\top \cdots V_{k-m}^\top\big) H_k^0 \big(V_{k-m} \cdots V_{k-1}\big) \\
& + \rho_{k-m} \big(V_{k-1}^\top \cdots V_{k-m+1}^\top\big) s_{k-m} s_{k-m}^\top \big(V_{k-m+1} \cdots V_{k-1}\big) \\
& + \cdots + \rho_{k-1} s_{k-1} s_{k-1}^\top.
\end{aligned}
$$

Multiplying this expression by a vector $q$ from the right can be organized into two loops. The first loop, from the newest pair to the oldest, applies the right-hand factors $V_i$ and records the scalars $\alpha_i = \rho_i s_i^\top q$. Then $H_k^0$ is applied. The second loop, from oldest to newest, applies the left-hand factors $V_i^\top$ and adds back the $s_i$ terms with coefficients $\alpha_i - \beta_i$, where $\beta_i = \rho_i y_i^\top r$:

> [!NOTE]
> **Two-loop recursion** [@nocedal2006numerical, ch. 7]. Input $g_k$ and the pairs $(s_i, y_i)$ for $i = k - m, \dots, k-1$.
>
> 1. $q \leftarrow g_k$. For $i = k-1, \dots, k-m$: $\alpha_i \leftarrow \rho_i s_i^\top q$, then $q \leftarrow q - \alpha_i y_i$.
> 2. $r \leftarrow H_k^0 q$.
> 3. For $i = k-m, \dots, k-1$: $\beta_i \leftarrow \rho_i y_i^\top r$, then $r \leftarrow r + (\alpha_i - \beta_i) s_i$.
> 4. Return $r = H_k g_k$.

The cost is about $4mn$ multiplications and $2mn$ numbers of storage, linear in $n$. The initial matrix is usually a scaled identity,

$$
H_k^0 = \gamma_k I, \qquad \gamma_k = \frac{s_{k-1}^\top y_{k-1}}{y_{k-1}^\top y_{k-1}},
$$

which estimates the inverse curvature along the most recent step and makes the first trial step $t = 1$ well scaled. This scaling is the main reason L-BFGS rarely needs step-size tuning.

The implementation below continues `newton.py` (it reuses `numpy`, `rosen` and `rosen_grad`). It adds a simple bisection line search for the weak Wolfe conditions, the two-loop recursion, and the outer loop. It only stores a pair when $s^\top y > 0$ comfortably, which is a common safeguard.

```python title="lbfgs.py"
from collections import deque

def two_loop(g, S, Y):
    """Return H_k g using the stored pairs (s_i, y_i), oldest first."""
    q = g.copy()
    alphas = []
    for s, y in reversed(list(zip(S, Y))):            # newest -> oldest
        rho = 1.0 / (y @ s)
        a = rho * (s @ q)
        q -= a * y
        alphas.append((rho, a))
    if S:                                             # initial H0 = gamma * I
        s, y = S[-1], Y[-1]
        q *= (s @ y) / (y @ y)
    for (s, y), (rho, a) in zip(zip(S, Y), reversed(alphas)):  # oldest -> newest
        b = rho * (y @ q)
        q += (a - b) * s
    return q

def wolfe(f, grad, x, fx, g, p, c1=1e-4, c2=0.9, max_iter=60):
    """Weak Wolfe line search by bracketing and bisection."""
    lo, hi, t = 0.0, np.inf, 1.0
    for _ in range(max_iter):
        if f(x + t * p) > fx + c1 * t * (g @ p):      # sufficient decrease fails
            hi = t
        elif grad(x + t * p) @ p < c2 * (g @ p):      # curvature condition fails
            lo = t
        else:
            return t
        t = 2 * lo if hi == np.inf else 0.5 * (lo + hi)
    return t

def lbfgs(f, grad, x, m=10, tol=1e-8, max_iter=2000):
    S, Y = deque(maxlen=m), deque(maxlen=m)
    g = grad(x)
    for k in range(max_iter):
        if np.linalg.norm(g) < tol:
            return x, k
        p = -two_loop(g, S, Y)
        t = wolfe(f, grad, x, f(x), g, p)
        x_new = x + t * p
        g_new = grad(x_new)
        s, y = x_new - x, g_new - g
        if s @ y > 1e-10 * (y @ y):                   # keep only curvature pairs
            S.append(s); Y.append(y)
        x, g = x_new, g_new
    return x, max_iter

for n in (2, 10, 100):
    x0 = np.tile([-1.2, 1.0], n // 2)
    x, k = lbfgs(rosen, rosen_grad, x0)
    print(f"L-BFGS n={n:5d}: {k:4d} iterations, f = {rosen(x):.2e}, "
          f"max|x-1| = {np.abs(x - 1).max():.1e}")
```

Output (after the line printed by `newton.py`):

```text
L-BFGS n=    2:   37 iterations, f = 2.24e-20, max|x-1| = 5.6e-11
L-BFGS n=   10:   78 iterations, f = 1.30e-20, max|x-1| = 4.4e-11
L-BFGS n=  100:  533 iterations, f = 7.93e-20, max|x-1| = 1.3e-10
```

A few observations about these numbers.

- In two dimensions, L-BFGS needs 37 iterations against Newton's 22, without ever computing a second derivative.
- Before writing the post, the same code was also run with plain Armijo backtracking in place of the Wolfe search. In two dimensions it took **673** iterations instead of 37. Without the curvature condition, short steps produce pairs with tiny $s^\top y$, the scaling $\gamma_k$ becomes poor and progress stalls. This is the practical face of the derivation above.
- The growth with $n$ comes from this particular function and starting point, and should not be read as a general scaling law for L-BFGS. In the chained Rosenbrock function each coordinate is coupled to its neighbours, so the problem gets harder as $n$ grows. We have not analysed the iteration counts beyond that.

To check the two-loop recursion itself, compare it with an explicit dense BFGS matrix built from the same pairs. That test was run while writing this post, and the two agreed to all printed digits.

::demo{id="loss-landscape-3d"}

The 3D loss-landscape demo shows classic optimization test surfaces with optimizer trajectories descending them. Curved, narrow valleys like Rosenbrock's are where curvature information pays off most.

## Practical notes

- **Memory size.** Nocedal and Wright note that small values of $m$, roughly between 3 and 20, usually give satisfactory results [@nocedal2006numerical, ch. 7]. Larger $m$ costs more per iteration and rarely helps much.
- **Bound constraints.** L-BFGS-B extends the method to simple bounds $l \le x \le u$ with a projected-gradient and subspace-minimization scheme [@byrd1995limited]. It is what `scipy.optimize.minimize(method="L-BFGS-B")` runs.
- **Check the gradient.** Quasi-Newton methods are sensitive to wrong gradients, because $y_k$ is built from them. A finite-difference check on a few random directions is cheap insurance.
- **Stopping criteria.** Use a relative gradient norm and a relative change in $f$, and cap the number of line-search trials.
- **Noise.** With minibatch gradients, $y_k$ mixes curvature with noise, and the curvature pairs can be badly wrong. Classical L-BFGS is therefore rarely used for stochastic deep-learning training; stochastic quasi-Newton methods are an active research area [@bottou2018optimization].
- **Newton is still alive.** When Hessians are cheap or structured, Newton steps are the core of [interior-point methods](/content/posts/interior-point-methods), of iteratively reweighted least squares for logistic regression, and of many sequential quadratic programming solvers. Inexact Newton methods solve the Newton system approximately with conjugate gradients using only Hessian-vector products [@nocedal2006numerical, ch. 7].

## Pitfalls

- **Newton converges to any stationary point.** Without the positive-definiteness check, it happily finds saddle points and maxima.
- **Armijo alone is not enough for quasi-Newton.** Use a line search that enforces the curvature condition, or skip updates whose $s^\top y$ is not safely positive.
- **Quadratic convergence is local.** Far from the solution, damped Newton may take many short steps. Its global behaviour depends on the globalization, not on the Newton direction.
- **Do not invert matrices.** Solve linear systems with a factorization; never call `inv` on a Hessian in production code.
- **Scaling still matters for the line search and stopping tests**, even though the Newton direction is affine-invariant. A gradient-norm test, for example, is not invariant.

## Key takeaways

- The Newton step minimizes the local quadratic model. It is affine-invariant and converges quadratically near a non-degenerate minimizer.
- Globalization fixes the far-from-solution behaviour: a positive-definite modification for the direction and an Armijo or Wolfe line search for the length.
- The secant equation $H_{k+1} y_k = s_k$ captures curvature from gradient differences. The Wolfe curvature condition guarantees $s_k^\top y_k > 0$, which BFGS needs to stay positive definite.
- BFGS is the symmetric rank-two update closest to the previous approximation in a weighted norm. It converges superlinearly with $O(n^2)$ cost per step.
- L-BFGS keeps $m$ pairs and applies the inverse-Hessian approximation by the two-loop recursion in $O(mn)$ time. With $H^0 = \gamma I$ scaling and a Wolfe line search, it is a robust default for smooth deterministic problems.

## Further reading

- Nocedal and Wright, *Numerical Optimization*, chapters 3, 6 and 7 [@nocedal2006numerical], the standard reference for everything in this post.
- Dennis and Schnabel, *Numerical Methods for Unconstrained Optimization and Nonlinear Equations* [@dennis1996numerical], for the theory of secant methods and superlinear convergence.
- Boyd and Vandenberghe, chapter 9 [@boyd2004convex], for the convergence analysis of damped Newton and self-concordance.
- The four 1970 BFGS papers [@broyden1970convergence; @fletcher1970new; @goldfarb1970family; @shanno1970conditioning], Nocedal's limited-storage paper [@nocedal1980updating] and Liu and Nocedal [@liu1989limited].
- Byrd, Lu, Nocedal and Zhu on L-BFGS-B [@byrd1995limited], and the SciPy paper [@virtanen2020scipy] for a production implementation.

Previous in the series: [From Gradient Descent to Adam](/content/posts/first-order-methods-gd-to-adam). Next: [Interior-Point Methods: Barriers and the Central Path](/content/posts/interior-point-methods), where Newton steps on a barrier-augmented KKT system solve linear programs in polynomial time.
