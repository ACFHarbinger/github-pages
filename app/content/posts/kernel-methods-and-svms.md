---
title: "Kernel Methods and Support Vector Machines through Duality"
date: "2026-12-02"
category: "Machine Learning"
tags: ["Machine Learning", "Kernel Methods", "Convex Optimization", "Math"]
excerpt: "The support vector machine derived end to end: the max-margin primal, its Lagrangian dual through the KKT conditions, the kernel trick, Mercer's condition and RKHSs, the soft margin, and Platt's SMO algorithm with a NumPy implementation."
status: published
series: machine-learning-toolkit
seriesOrder: 3
bibliography: ["machine-learning.bib"]
kind: derivation
difficulty: advanced
---

## Three ideas in one algorithm

The support vector machine (SVM) is a good case study in how optimization theory shapes a learning algorithm. It combines three ideas that are each useful on their own:

1. **Margins.** Among all hyperplanes that separate two classes, prefer the one that is farthest from the closest points. This turns classification into a convex quadratic program.
2. **Duality.** The Lagrangian dual of that program depends on the data only through inner products $\mathbf{x}_i^\top \mathbf{x}_j$, and its solution is sparse: only a few training points, the support vectors, matter.
3. **Kernels.** Because only inner products appear, they can be replaced by a kernel function $k(\mathbf{x}, \mathbf{x}')$ that computes an inner product in a much larger, possibly infinite-dimensional feature space, without ever constructing that space.

Boser, Guyon and Vapnik combined the optimal-margin classifier with kernels in 1992 [@boser1992training]; Cortes and Vapnik added the soft margin for non-separable data in 1995 [@cortes1995support]. This post derives the whole construction, assuming the Lagrangian duality and KKT material from [Lagrangian Duality and KKT](/content/posts/lagrangian-duality-and-kkt), and ends with Platt's sequential minimal optimization (SMO) algorithm [@platt1998smo] and a from-scratch implementation.

## Setup: hyperplanes and margins

We have training pairs $(\mathbf{x}_i, y_i)$, $i = 1, \dots, n$, with $\mathbf{x}_i \in \mathbb{R}^d$ and labels $y_i \in \{-1, +1\}$. A linear classifier predicts $\operatorname{sign}(f(\mathbf{x}))$ with $f(\mathbf{x}) = \mathbf{w}^\top \mathbf{x} + b$. The point $\mathbf{x}_i$ is classified correctly when $y_i f(\mathbf{x}_i) > 0$.

> [!DEFINITION]
> The **functional margin** of $(\mathbf{x}_i, y_i)$ is $y_i (\mathbf{w}^\top \mathbf{x}_i + b)$. Its **geometric margin** is $y_i (\mathbf{w}^\top \mathbf{x}_i + b) / \lVert \mathbf{w} \rVert$, the signed Euclidean distance from $\mathbf{x}_i$ to the hyperplane $\{\mathbf{x} : \mathbf{w}^\top \mathbf{x} + b = 0\}$. The margin of a classifier on a data set is the minimum geometric margin over the points.

The geometric margin is invariant to rescaling $(\mathbf{w}, b) \mapsto (c\mathbf{w}, cb)$ for $c > 0$, while the functional margin is not. We can use that freedom to fix the smallest functional margin to $1$.

## The hard-margin primal

Assume for now that the classes are linearly separable. Maximizing the margin means

$$
\max_{\mathbf{w}, b} \; \min_{i} \frac{y_i(\mathbf{w}^\top \mathbf{x}_i + b)}{\lVert \mathbf{w} \rVert} .
$$

Normalize so that $\min_i y_i(\mathbf{w}^\top \mathbf{x}_i + b) = 1$. The margin becomes $1/\lVert \mathbf{w} \rVert$, and maximizing it is the same as minimizing $\tfrac{1}{2}\lVert \mathbf{w} \rVert^2$:

$$
\begin{aligned}
\min_{\mathbf{w} \in \mathbb{R}^d,\, b \in \mathbb{R}} \quad & \tfrac{1}{2} \lVert \mathbf{w} \rVert^2 \\
\text{subject to} \quad & y_i (\mathbf{w}^\top \mathbf{x}_i + b) \ge 1, \qquad i = 1, \dots, n .
\end{aligned}
$$

This is a convex quadratic program: a strictly convex objective in $\mathbf{w}$ and $n$ affine inequality constraints. The two hyperplanes $\mathbf{w}^\top\mathbf{x} + b = \pm 1$ bound a "slab" of width $2/\lVert \mathbf{w} \rVert$ that contains no training points.

## The dual through the KKT conditions

### Building the Lagrangian

Attach a multiplier $\alpha_i \ge 0$ to each constraint, written in the form $1 - y_i(\mathbf{w}^\top \mathbf{x}_i + b) \le 0$:

$$
\mathcal{L}(\mathbf{w}, b, \boldsymbol{\alpha}) = \tfrac{1}{2} \lVert \mathbf{w} \rVert^2 - \sum_{i=1}^{n} \alpha_i \big[ y_i (\mathbf{w}^\top \mathbf{x}_i + b) - 1 \big] .
$$

The dual function is $g(\boldsymbol{\alpha}) = \inf_{\mathbf{w}, b} \mathcal{L}(\mathbf{w}, b, \boldsymbol{\alpha})$. The Lagrangian is a convex quadratic in $\mathbf{w}$ and linear in $b$, so we minimize by setting derivatives to zero:

$$
\begin{aligned}
\nabla_{\mathbf{w}} \mathcal{L} &= \mathbf{w} - \sum_{i=1}^{n} \alpha_i y_i \mathbf{x}_i = \mathbf{0}
&&\Longrightarrow \quad \mathbf{w} = \sum_{i=1}^{n} \alpha_i y_i \mathbf{x}_i , \\
\frac{\partial \mathcal{L}}{\partial b} &= -\sum_{i=1}^{n} \alpha_i y_i = 0
&&\Longrightarrow \quad \sum_{i=1}^{n} \alpha_i y_i = 0 .
\end{aligned}
$$

If $\sum_i \alpha_i y_i \ne 0$, the Lagrangian is unbounded below in $b$ and $g(\boldsymbol{\alpha}) = -\infty$; that is where the equality constraint of the dual comes from.

### Substituting back

Insert $\mathbf{w} = \sum_j \alpha_j y_j \mathbf{x}_j$ and $\sum_i \alpha_i y_i = 0$ into $\mathcal{L}$:

$$
\begin{aligned}
g(\boldsymbol{\alpha})
&= \tfrac{1}{2} \sum_{i,j} \alpha_i \alpha_j y_i y_j \mathbf{x}_i^\top \mathbf{x}_j
 - \sum_{i,j} \alpha_i \alpha_j y_i y_j \mathbf{x}_i^\top \mathbf{x}_j
 - b \sum_{i} \alpha_i y_i + \sum_{i} \alpha_i \\
&= \sum_{i=1}^{n} \alpha_i - \tfrac{1}{2} \sum_{i=1}^{n} \sum_{j=1}^{n} \alpha_i \alpha_j y_i y_j \, \mathbf{x}_i^\top \mathbf{x}_j .
\end{aligned}
$$

The **dual problem** maximizes this over the feasible multipliers:

$$
\begin{aligned}
\max_{\boldsymbol{\alpha} \in \mathbb{R}^n} \quad & \sum_{i=1}^{n} \alpha_i - \tfrac{1}{2} \sum_{i,j} \alpha_i \alpha_j y_i y_j \, \mathbf{x}_i^\top \mathbf{x}_j \\
\text{subject to} \quad & \alpha_i \ge 0, \quad \sum_{i=1}^{n} \alpha_i y_i = 0 .
\end{aligned}
$$

In matrix form the quadratic term is $\tfrac{1}{2}\boldsymbol{\alpha}^\top Q \boldsymbol{\alpha}$ with $Q_{ij} = y_i y_j \mathbf{x}_i^\top \mathbf{x}_j$, and $Q = \operatorname{diag}(\mathbf{y})\, X X^\top \operatorname{diag}(\mathbf{y})$ is positive semidefinite, so the dual is a concave maximization: another convex QP.

### Strong duality and the KKT conditions

Weak duality says every dual value is a lower bound on every primal value. For problems whose inequality constraints are all affine, the refined Slater condition reduces to plain feasibility [@boyd2004convex, Sec. 5.2.3], so whenever the data are separable the optimal primal and dual values are equal and the KKT conditions characterize the solution:

$$
\begin{aligned}
&\text{stationarity:} && \mathbf{w} = \textstyle\sum_i \alpha_i y_i \mathbf{x}_i, \quad \textstyle\sum_i \alpha_i y_i = 0, \\
&\text{primal feasibility:} && y_i (\mathbf{w}^\top \mathbf{x}_i + b) \ge 1, \\
&\text{dual feasibility:} && \alpha_i \ge 0, \\
&\text{complementary slackness:} && \alpha_i \big[ y_i (\mathbf{w}^\top \mathbf{x}_i + b) - 1 \big] = 0 .
\end{aligned}
$$

Complementary slackness is where the name comes from. Any point strictly outside the slab, $y_i f(\mathbf{x}_i) > 1$, must have $\alpha_i = 0$ and does not appear in $\mathbf{w}$. Only points exactly on the margin can have $\alpha_i > 0$; these are the **support vectors**. Moving or deleting any other training point, as long as it stays outside the slab, leaves the classifier unchanged. The offset follows from any support vector $s$: $y_s(\mathbf{w}^\top \mathbf{x}_s + b) = 1$ gives $b = y_s - \mathbf{w}^\top \mathbf{x}_s$ (in practice, average over all of them for numerical stability). The decision function is

$$
f(\mathbf{x}) = \sum_{i \in \mathcal{S}} \alpha_i y_i \, \mathbf{x}_i^\top \mathbf{x} + b, \qquad \mathcal{S} = \{ i : \alpha_i > 0 \} .
$$

## The soft margin

Real data are rarely separable, and even when they are, a single outlier can force a tiny margin. Cortes and Vapnik relax each constraint with a slack variable $\xi_i \ge 0$ and pay $C\xi_i$ for it [@cortes1995support]:

$$
\begin{aligned}
\min_{\mathbf{w}, b, \boldsymbol{\xi}} \quad & \tfrac{1}{2} \lVert \mathbf{w} \rVert^2 + C \sum_{i=1}^{n} \xi_i \\
\text{subject to} \quad & y_i (\mathbf{w}^\top \mathbf{x}_i + b) \ge 1 - \xi_i, \quad \xi_i \ge 0 .
\end{aligned}
$$

At the optimum $\xi_i = \max\big(0, 1 - y_i f(\mathbf{x}_i)\big)$, so the soft-margin SVM is equivalent to the unconstrained problem

$$
\min_{\mathbf{w}, b} \; \tfrac{1}{2} \lVert \mathbf{w} \rVert^2 + C \sum_{i=1}^{n} \max\big(0,\, 1 - y_i f(\mathbf{x}_i)\big),
$$

a **hinge loss** plus a ridge penalty. Logistic regression with a ridge penalty has the same structure with the logistic loss $\log(1 + e^{-y f})$ in place of the hinge; see [Regression as Maximum Likelihood](/content/posts/regression-as-maximum-likelihood). The hinge is exactly zero for points beyond the margin, which is what makes the SVM solution sparse; the logistic loss is never exactly zero, so every point keeps some influence.

For the dual, add multipliers $\mu_i \ge 0$ for $\xi_i \ge 0$. The new stationarity condition with respect to $\xi_i$ is

$$
\frac{\partial \mathcal{L}}{\partial \xi_i} = C - \alpha_i - \mu_i = 0 \quad \Longrightarrow \quad \alpha_i = C - \mu_i \le C .
$$

The $\xi_i$ terms cancel when substituted back, and the dual is identical to the hard-margin dual except for a **box constraint** $0 \le \alpha_i \le C$. Complementary slackness now sorts the training points into three groups:

| Multiplier | Position | Meaning |
| --- | --- | --- |
| $\alpha_i = 0$ | $y_i f(\mathbf{x}_i) \ge 1$ | outside or on the margin, no influence |
| $0 < \alpha_i < C$ | $y_i f(\mathbf{x}_i) = 1$ | exactly on the margin ("free" support vector) |
| $\alpha_i = C$ | $y_i f(\mathbf{x}_i) \le 1$ | inside the margin or misclassified (bounded support vector) |

The parameter $C$ trades margin width against violations. Large $C$ approaches the hard margin; small $C$ tolerates more violations for a wider, smoother boundary.

## The kernel trick

Look again at the dual objective and the decision function. The data enter **only through inner products** $\mathbf{x}_i^\top \mathbf{x}_j$ and $\mathbf{x}_i^\top \mathbf{x}$. Suppose we first map inputs through a feature map $\boldsymbol{\phi} : \mathcal{X} \to \mathcal{H}$ into an inner-product space and run the linear SVM there. Everything still works if we can compute

$$
k(\mathbf{x}, \mathbf{x}') = \langle \boldsymbol{\phi}(\mathbf{x}), \boldsymbol{\phi}(\mathbf{x}') \rangle_{\mathcal{H}}
$$

directly, without ever forming $\boldsymbol{\phi}$. The kernel SVM solves

$$
\max_{0 \le \alpha_i \le C,\; \sum_i \alpha_i y_i = 0} \; \sum_{i} \alpha_i - \tfrac{1}{2} \sum_{i,j} \alpha_i \alpha_j y_i y_j K_{ij},
\qquad
f(\mathbf{x}) = \sum_{i \in \mathcal{S}} \alpha_i y_i \, k(\mathbf{x}_i, \mathbf{x}) + b,
$$

with the **Gram matrix** $K_{ij} = k(\mathbf{x}_i, \mathbf{x}_j)$.

> [!EXAMPLE]
> In $\mathbb{R}^2$, take $k(\mathbf{x}, \mathbf{z}) = (\mathbf{x}^\top \mathbf{z})^2$. Expanding,
> $$(x_1 z_1 + x_2 z_2)^2 = x_1^2 z_1^2 + 2 x_1 x_2 z_1 z_2 + x_2^2 z_2^2 = \boldsymbol{\phi}(\mathbf{x})^\top \boldsymbol{\phi}(\mathbf{z}), \qquad \boldsymbol{\phi}(\mathbf{x}) = (x_1^2,\; \sqrt{2}\, x_1 x_2,\; x_2^2) .$$
> For $\mathbf{x} = (1, 2)$ and $\mathbf{z} = (3, -1)$: $\mathbf{x}^\top\mathbf{z} = 1$, so $k = 1$; and $\boldsymbol{\phi}(\mathbf{x})^\top \boldsymbol{\phi}(\mathbf{z}) = 1 \cdot 9 + (2\sqrt{2})(-3\sqrt{2}) + 4 \cdot 1 = 9 - 12 + 4 = 1$. A linear separator in the 3-dimensional feature space is a conic section in the input plane.

The polynomial kernel $(\mathbf{x}^\top\mathbf{z} + c)^p$ corresponds to all monomials up to degree $p$, a feature space of dimension $\binom{d + p}{p}$, yet costs $O(d)$ to evaluate. The **Gaussian (RBF) kernel** $k(\mathbf{x}, \mathbf{z}) = \exp(-\gamma \lVert \mathbf{x} - \mathbf{z} \rVert^2)$ corresponds to an infinite-dimensional feature space, and every Gram matrix it produces on distinct points is strictly positive definite.

## Which functions are kernels?

Not every similarity function is an inner product in some space. The condition is positive semidefiniteness.

> [!DEFINITION]
> A symmetric function $k : \mathcal{X} \times \mathcal{X} \to \mathbb{R}$ is a **positive semidefinite kernel** if for every $n$ and every $\mathbf{x}_1, \dots, \mathbf{x}_n \in \mathcal{X}$ the Gram matrix $K_{ij} = k(\mathbf{x}_i, \mathbf{x}_j)$ is positive semidefinite, that is, $\sum_{i,j} c_i c_j k(\mathbf{x}_i, \mathbf{x}_j) \ge 0$ for all $\mathbf{c} \in \mathbb{R}^n$.

Two classical theorems say this condition is exactly right.

> [!THEOREM]
> (Moore-Aronszajn.) Every positive semidefinite kernel $k$ on a set $\mathcal{X}$ is the reproducing kernel of a unique Hilbert space $\mathcal{H}_k$ of functions on $\mathcal{X}$: the functions $k(\mathbf{x}, \cdot)$ belong to $\mathcal{H}_k$, and $f(\mathbf{x}) = \langle f, k(\mathbf{x}, \cdot) \rangle_{\mathcal{H}_k}$ for every $f \in \mathcal{H}_k$ [@aronszajn1950reproducing]. In particular $k(\mathbf{x}, \mathbf{x}') = \langle k(\mathbf{x}, \cdot), k(\mathbf{x}', \cdot) \rangle_{\mathcal{H}_k}$, so $\boldsymbol{\phi}(\mathbf{x}) = k(\mathbf{x}, \cdot)$ is a valid feature map.

> [!THEOREM]
> (Mercer.) Let $\mathcal{X}$ be a compact metric space with a finite Borel measure of full support, and let $k$ be continuous, symmetric and satisfy **Mercer's condition** $\iint k(\mathbf{x}, \mathbf{x}') g(\mathbf{x}) g(\mathbf{x}') \, d\mathbf{x} \, d\mathbf{x}' \ge 0$ for all square-integrable $g$. Then $k(\mathbf{x}, \mathbf{x}') = \sum_{j=1}^{\infty} \lambda_j e_j(\mathbf{x}) e_j(\mathbf{x}')$ with $\lambda_j \ge 0$ and orthonormal eigenfunctions $e_j$, the series converging absolutely and uniformly. (Mercer proved the result for kernels on a closed interval [@mercer1909functions]; this is the standard modern form.)

Mercer's expansion gives an explicit feature map $\boldsymbol{\phi}(\mathbf{x}) = (\sqrt{\lambda_j}\, e_j(\mathbf{x}))_{j \ge 1}$; the Moore-Aronszajn construction gives one without any compactness or measure. The space $\mathcal{H}_k$ is the **reproducing kernel Hilbert space** (RKHS) of $k$, and $\lVert f \rVert_{\mathcal{H}_k}$ measures the complexity of a function. For the RBF kernel, small RKHS norm means smooth.

In practice one rarely checks Mercer's condition directly. Instead, kernels are built from known ones using closure rules: if $k_1, k_2$ are kernels, so are $a k_1$ for $a \ge 0$, $k_1 + k_2$, $k_1 k_2$, $f(\mathbf{x}) k_1(\mathbf{x}, \mathbf{x}') f(\mathbf{x}')$ for any function $f$, and $\exp(k_1)$ [@shawetaylor2004kernel]. A quick empirical check is to compute the smallest eigenvalue of a Gram matrix on random points:

```python title="kernel_psd_check.py"
import numpy as np

rng = np.random.default_rng(0)
X = rng.normal(size=(50, 3))
G = X @ X.T                                   # pairwise inner products
sq = np.diag(G)[:, None] + np.diag(G)[None, :] - 2 * G

kernels = {
    "linear":         G,
    "poly (x.z+1)^3": (G + 1.0) ** 3,
    "rbf gamma=0.5":  np.exp(-0.5 * sq),
    "tanh(x.z - 1)":  np.tanh(G - 1.0),       # the "sigmoid kernel"
}
for name, K in kernels.items():
    print(f"{name:15s} min eigenvalue of Gram matrix: {np.linalg.eigvalsh(K).min():+.3e}")
```

```text
linear          min eigenvalue of Gram matrix: -1.769e-14
poly (x.z+1)^3  min eigenvalue of Gram matrix: -3.401e-13
rbf gamma=0.5   min eigenvalue of Gram matrix: +7.346e-04
tanh(x.z - 1)   min eigenvalue of Gram matrix: -2.168e+01
```

The linear and cubic kernels have rank-deficient Gram matrices here (50 points in a feature space of dimension 3 or 20), so their smallest eigenvalues are zero up to rounding. The RBF Gram matrix is strictly positive definite. The popular "sigmoid kernel" $\tanh(a\,\mathbf{x}^\top\mathbf{z} + c)$ is **not** positive semidefinite for these parameters: its Gram matrix has a large negative eigenvalue, the dual QP stops being concave, and the convexity guarantees of this post no longer apply. A random check like this can prove that a function is *not* a kernel; it can never prove that it is one.

## The representer theorem

Why does the solution always take the form $\sum_i \alpha_i y_i k(\mathbf{x}_i, \cdot)$, a combination of kernels centred at the training points? The SVM is one instance of a general principle.

> [!THEOREM]
> (Representer theorem.) Let $\mathcal{H}_k$ be an RKHS, $L$ any loss, and $\Omega : [0, \infty) \to \mathbb{R}$ strictly increasing. Every minimizer of
> $$\sum_{i=1}^{n} L\big(y_i, f(\mathbf{x}_i)\big) + \Omega\big(\lVert f \rVert_{\mathcal{H}_k}\big)$$
> over $f \in \mathcal{H}_k$ has the form $f^\star = \sum_{i=1}^{n} \beta_i \, k(\mathbf{x}_i, \cdot)$ [@scholkopf2001representer].

> [!PROOF]
> Decompose any $f \in \mathcal{H}_k$ as $f = f_\parallel + f_\perp$, where $f_\parallel \in \operatorname{span}\{k(\mathbf{x}_i, \cdot)\}$ and $f_\perp$ is orthogonal to that span. By the reproducing property, $f_\perp(\mathbf{x}_i) = \langle f_\perp, k(\mathbf{x}_i, \cdot) \rangle = 0$, so $f(\mathbf{x}_i) = f_\parallel(\mathbf{x}_i)$ and the loss term does not depend on $f_\perp$. By Pythagoras, $\lVert f \rVert^2 = \lVert f_\parallel \rVert^2 + \lVert f_\perp \rVert^2$, so if $f_\perp \ne 0$ then replacing $f$ by $f_\parallel$ strictly decreases $\Omega$. Hence every minimizer has $f_\perp = 0$.

The theorem turns an optimization over an infinite-dimensional function space into one over $n$ coefficients. With the loss $\tfrac{1}{2}(y - f)^2$ and $\Omega(t) = \tfrac{\lambda}{2} t^2$ it gives **kernel ridge regression**: substituting $f = \sum_i \beta_i k(\mathbf{x}_i, \cdot)$ turns the objective into $\tfrac{1}{2}\lVert \mathbf{y} - K\boldsymbol{\beta} \rVert^2 + \tfrac{\lambda}{2} \boldsymbol{\beta}^\top K \boldsymbol{\beta}$, which is minimized by $\boldsymbol{\beta} = (K + \lambda I)^{-1} \mathbf{y}$, the kernelized version of the ridge estimator from the [regression post](/content/posts/regression-as-maximum-likelihood). Kernel PCA, in the [PCA post](/content/posts/pca-svd-geometry), is the same idea applied to variance maximization.

## Solving the dual: sequential minimal optimization

The dual is a QP with $n$ variables and a dense $n \times n$ matrix. A generic QP solver needs the whole Gram matrix in memory, $O(n^2)$, and roughly cubic time, which was impractical for the data sets of the 1990s. Platt's **sequential minimal optimization** (SMO) takes decomposition to its limit [@platt1998smo]. The equality constraint $\sum_i \alpha_i y_i = 0$ means a single multiplier cannot move on its own, so SMO updates the smallest possible working set, **two multipliers**, and does so in closed form.

### The two-variable subproblem

Fix every multiplier except $\alpha_1$ and $\alpha_2$. To keep $\sum_i \alpha_i y_i = 0$, they must move along the line $\Delta\alpha_1 = -y_1 y_2 \, \Delta\alpha_2$. Write the dual objective as $D(\boldsymbol{\alpha})$, the current errors as $E_i = f(\mathbf{x}_i) - y_i$, and $s = y_1 y_2$. Along the direction $\mathbf{e} = (-s, 1, 0, \dots, 0)$, using $\partial D / \partial \alpha_i = 1 - y_i\big(f(\mathbf{x}_i) - b\big)$:

$$
\begin{aligned}
\mathbf{e}^\top \nabla D
&= -s\big[1 - y_1 (f_1 - b)\big] + \big[1 - y_2 (f_2 - b)\big]
= 1 - s + y_2 (f_1 - f_2) \\
&= 1 - s + y_2 \big(E_1 - E_2 + y_1 - y_2\big)
= y_2 (E_1 - E_2), \\
\mathbf{e}^\top \nabla^2 D \, \mathbf{e}
&= -\big(K_{11} + K_{22} - 2K_{12}\big) =: -\eta .
\end{aligned}
$$

Here we used $s\,y_1 = y_2$ and $y_2(y_1 - y_2) = s - 1$. Since $\eta = \lVert \boldsymbol{\phi}(\mathbf{x}_1) - \boldsymbol{\phi}(\mathbf{x}_2) \rVert^2 \ge 0$, the one-dimensional objective is a concave parabola, maximized at

$$
\alpha_2^{\text{new}} = \alpha_2 + \frac{y_2 (E_1 - E_2)}{\eta}, \qquad
\alpha_1^{\text{new}} = \alpha_1 + s\,(\alpha_2 - \alpha_2^{\text{new}, \text{clipped}}) .
$$

Before updating $\alpha_1$, the new $\alpha_2$ is clipped to the interval $[L, H]$ where both multipliers stay inside the box $[0, C]$: if $y_1 \ne y_2$, $L = \max(0, \alpha_2 - \alpha_1)$ and $H = \min(C, C + \alpha_2 - \alpha_1)$; otherwise $L = \max(0, \alpha_1 + \alpha_2 - C)$ and $H = \min(C, \alpha_1 + \alpha_2)$. The offset $b$ is then recomputed so that the KKT conditions hold for whichever of the two multipliers is strictly inside $(0, C)$.

### Choosing the pair

Each step is cheap; the art lies in choosing which pair to update. Platt's heuristics pick a first multiplier that violates the KKT conditions and a second that maximizes $|E_1 - E_2|$. Keerthi and colleagues showed that maintaining two threshold estimates instead of a single $b$ gives cleaner stopping criteria and faster convergence [@keerthi2001improvements], and Fan, Chen and Lin's working-set selection using second-order information [@fan2005working] is the rule implemented in LIBSVM [@chang2011libsvm].

### A from-scratch implementation

The version below is the "simplified SMO" often used for teaching: it loops over KKT violators and picks the partner at random rather than with Platt's heuristics. That is slower and lacks the convergence guarantees of the full algorithm, but the update is exactly the one derived above. It trains on XOR-like data, which no linear classifier can separate, with a linear kernel and an RBF kernel.

```python title="simplified_smo.py"
import numpy as np

def rbf(A, B, gamma=1.0):
    sq = (A**2).sum(1)[:, None] + (B**2).sum(1)[None, :] - 2 * A @ B.T
    return np.exp(-gamma * sq)

def smo(K, y, C=1.0, tol=1e-3, max_passes=20, seed=0):
    """Simplified SMO: optimise two multipliers at a time, in closed form."""
    rng = np.random.default_rng(seed)
    n = len(y); a = np.zeros(n); b = 0.0; passes = 0
    while passes < max_passes:
        changed = 0
        for i in range(n):
            Ei = (a * y) @ K[:, i] + b - y[i]
            if (y[i] * Ei < -tol and a[i] < C) or (y[i] * Ei > tol and a[i] > 0):
                j = rng.choice([k for k in range(n) if k != i])
                Ej = (a * y) @ K[:, j] + b - y[j]
                ai, aj = a[i], a[j]
                if y[i] != y[j]: L, H = max(0, aj - ai), min(C, C + aj - ai)
                else:            L, H = max(0, ai + aj - C), min(C, ai + aj)
                eta = 2 * K[i, j] - K[i, i] - K[j, j]     # second derivative (< 0)
                if L == H or eta >= 0: continue
                a[j] = np.clip(aj - y[j] * (Ei - Ej) / eta, L, H)
                if abs(a[j] - aj) < 1e-5: continue
                a[i] = ai + y[i] * y[j] * (aj - a[j])     # keeps sum a*y fixed
                b1 = b - Ei - y[i]*(a[i]-ai)*K[i, i] - y[j]*(a[j]-aj)*K[i, j]
                b2 = b - Ej - y[i]*(a[i]-ai)*K[i, j] - y[j]*(a[j]-aj)*K[j, j]
                b = b1 if 0 < a[i] < C else b2 if 0 < a[j] < C else (b1 + b2) / 2
                changed += 1
        passes = passes + 1 if changed == 0 else 0
    return a, b

# XOR-like data: not linearly separable
rng = np.random.default_rng(1)
X = rng.uniform(-1, 1, size=(120, 2))
y = np.where(X[:, 0] * X[:, 1] > 0, 1.0, -1.0)

for name, K in [("linear", X @ X.T), ("rbf", rbf(X, X, gamma=2.0))]:
    a, b = smo(K, y, C=10.0)
    f = (a * y) @ K + b
    quad = (a * y) @ K @ (a * y)                       # = ||w||^2 in feature space
    dual = a.sum() - 0.5 * quad
    primal = 0.5 * quad + 10.0 * np.maximum(0, 1 - y * f).sum()
    print(f"{name:6s} acc {np.mean(np.sign(f) == y):.3f}  #SV {np.sum(a > 1e-6):3d}  "
          f"primal {primal:8.3f}  dual {dual:8.3f}")
```

Output (NumPy 2.3):

```text
linear acc 0.583  #SV 118  primal 1156.808  dual 1156.286
rbf    acc 0.967  #SV  25  primal  139.650  dual  139.619
```

The code uses $\eta$ with the opposite sign from the derivation (it stores the second derivative of the dual, which is negative), so `aj - y[j] * (Ei - Ej) / eta` is the same step. Three observations:

- With a linear kernel, training accuracy is barely above chance and 118 of the 120 points are support vectors: almost every point is inside the margin or misclassified, which is the signature of a model that cannot fit the data.
- With an RBF kernel, the same algorithm separates the XOR pattern with 25 support vectors. Only those 25 points are needed at prediction time.
- The primal objective (computed from the hinge losses) and the dual objective agree to within about $0.05\%$ for the linear kernel and $0.02\%$ for the RBF kernel. Strong duality says the gap is zero at the optimum; the small remainder reflects the stopping tolerance.

::demo{id="duality-explorer"}

In the duality explorer, build the Lagrangian dual of a small constrained problem; a single linear inequality constraint has the same structure as one SVM margin constraint. Check that every value of the dual function lies below the primal optimum (weak duality), and that at the optimal multiplier the two meet and the KKT conditions, complementary slackness included, hold (strong duality).

## Pitfalls

- **Scale the features.** The RBF kernel depends on Euclidean distances, so a feature measured in large units dominates all others. Standardize first, using statistics from the training split only.
- **Tune $C$ and $\gamma$ together.** They interact: a large $\gamma$ (narrow kernels) can memorize the training set, and a large $C$ removes the penalty for doing so. Search both on a logarithmic grid with cross-validation.
- **Mind the $O(n^2)$ kernel matrix.** The full Gram matrix has $n^2$ entries; solvers such as LIBSVM cache only the rows they need, but training time still grows faster than linearly in $n$ and becomes the bottleneck for very large data sets. For large data sets, use a linear SVM on good features, or approximate the kernel with explicit random features. Rahimi and Recht's random Fourier features map $\mathbf{x}$ to $\sqrt{2/D}\,\cos(\boldsymbol{\omega}_m^\top \mathbf{x} + b_m)$, $m = 1, \dots, D$, with $\boldsymbol{\omega}_m$ drawn from the Fourier transform of a shift-invariant kernel and $b_m$ uniform on $[0, 2\pi]$, so that inner products of the features approximate the kernel [@rahimi2007random].
- **SVM scores are not probabilities.** The decision value $f(\mathbf{x})$ is a distance-like score. If probabilities are needed, calibrate the scores on held-out data, for example by fitting a one-dimensional logistic regression to them.
- **Indefinite "kernels" break the theory.** As the check above shows, some popular similarity functions are not positive semidefinite. The QP is then non-convex, and solvers may return different answers from different starting points.
- **Multiclass needs a reduction.** The SVM is binary. Multiclass problems are handled by one-vs-rest or one-vs-one schemes; LIBSVM uses one-vs-one [@chang2011libsvm].

## Key takeaways

- The hard-margin SVM minimizes $\tfrac{1}{2}\lVert \mathbf{w} \rVert^2$ subject to $y_i f(\mathbf{x}_i) \ge 1$, which maximizes the geometric margin $1/\lVert \mathbf{w} \rVert$.
- The Lagrangian dual is a concave QP in $\boldsymbol{\alpha}$ with $\sum_i \alpha_i y_i = 0$ and $0 \le \alpha_i \le C$; stationarity gives $\mathbf{w} = \sum_i \alpha_i y_i \mathbf{x}_i$.
- Complementary slackness makes the solution sparse: only support vectors have $\alpha_i > 0$.
- The soft-margin SVM is hinge loss plus a ridge penalty; its dual differs from the hard-margin dual only by the box constraint.
- The dual needs only inner products, so any positive semidefinite kernel can replace them; Mercer and Moore-Aronszajn guarantee a feature space exists, and the representer theorem explains the form of the solution.
- SMO solves the dual two multipliers at a time in closed form; LIBSVM's second-order working-set selection is the modern standard.

## Further reading

- Burges, "A tutorial on support vector machines for pattern recognition", a classic and careful introduction [@burges1998tutorial].
- Bishop, *Pattern Recognition and Machine Learning*, chapters 6 and 7, on kernel methods and sparse kernel machines [@bishop2006prml].
- Shawe-Taylor and Cristianini, *Kernel Methods for Pattern Analysis*, for kernel design and the wider family of kernel algorithms [@shawetaylor2004kernel].
- Vapnik, *The Nature of Statistical Learning Theory*, for the learning-theoretic motivation of large margins [@vapnik2000nature].
- Boyd and Vandenberghe, *Convex Optimization*, chapter 5, for duality in general [@boyd2004convex]. On this site: [Lagrangian Duality and KKT](/content/posts/lagrangian-duality-and-kkt), [Convex Sets and Functions](/content/posts/convex-sets-and-functions) and [Interior-Point Methods](/content/posts/interior-point-methods), which solve QPs like this one in a different way.
- Previous in this series: [PCA and SVD](/content/posts/pca-svd-geometry). Terms are collected in the [ML, RL and OR glossary](/content/posts/ml-rl-or-glossary).
