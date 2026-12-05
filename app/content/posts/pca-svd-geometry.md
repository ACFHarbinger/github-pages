---
title: "PCA and SVD: The Geometry of Dimensionality Reduction"
date: "2026-12-02"
category: "Machine Learning"
tags: ["Machine Learning", "Dimensionality Reduction", "Statistics", "Math"]
excerpt: "Principal component analysis derived twice, as maximum variance and as minimum reconstruction error, then connected to the SVD, the Eckart-Young theorem, choosing the number of components, whitening, and how t-SNE and UMAP differ."
status: published
series: machine-learning-toolkit
seriesOrder: 2
bibliography: ["machine-learning.bib"]
kind: derivation
difficulty: intermediate
---

## Two questions with one answer

Suppose you have $n$ measurements of $d$ correlated variables and want to describe them with $k \ll d$ numbers each. There are two natural ways to ask for the "best" such description.

- **Pearson's question (1901):** which $k$-dimensional plane passes closest to the data points, in the sense of minimal squared perpendicular distance [@pearson1901lines]?
- **Hotelling's question (1933):** which $k$ uncorrelated linear combinations of the variables capture the most variance [@hotelling1933analysis]?

Both questions have the same answer: the span of the top $k$ eigenvectors of the sample covariance matrix. That answer is **principal component analysis** (PCA), and computing it in a numerically sound way leads straight to the singular value decomposition (SVD). This post derives PCA from both directions, proves the Eckart-Young theorem that makes the SVD the optimal low-rank approximation, discusses how to choose $k$ and how to whiten data, and closes by contrasting PCA with nonlinear embedding methods such as t-SNE and UMAP.

PCA is everywhere: as a preprocessing step that removes redundant directions before regression, as a compression scheme, as a denoiser, and as a first look at any new data set. Its limitations are just as important as its strengths, and the derivations make both visible.

## Setup and notation

Stack the observations as rows of $X \in \mathbb{R}^{n \times d}$. Let $\bar{\mathbf{x}} = \tfrac{1}{n}\sum_i \mathbf{x}_i$ be the sample mean and $X_c = X - \mathbf{1}\bar{\mathbf{x}}^\top$ the **centred** data matrix, whose rows are $\mathbf{x}_i - \bar{\mathbf{x}}$. The sample covariance matrix is

$$
S = \frac{1}{n - 1} X_c^\top X_c \in \mathbb{R}^{d \times d} .
$$

$S$ is symmetric and positive semidefinite, so it has an eigendecomposition $S = V \Lambda V^\top$ with orthonormal eigenvectors $\mathbf{v}_1, \dots, \mathbf{v}_d$ (the columns of $V$) and eigenvalues $\lambda_1 \ge \lambda_2 \ge \dots \ge \lambda_d \ge 0$. A matrix $W \in \mathbb{R}^{d \times k}$ has **orthonormal columns** if $W^\top W = I_k$; then $WW^\top$ is the orthogonal projector onto its column span.

## Derivation 1: maximum variance

Project every centred point onto a unit vector $\mathbf{w}$. The projections $z_i = \mathbf{w}^\top(\mathbf{x}_i - \bar{\mathbf{x}})$ have mean zero and sample variance

$$
\frac{1}{n - 1} \sum_{i=1}^{n} z_i^2 = \frac{1}{n - 1} \lVert X_c \mathbf{w} \rVert^2 = \mathbf{w}^\top S \mathbf{w} .
$$

### The first component

We want to maximize $\mathbf{w}^\top S \mathbf{w}$ subject to $\mathbf{w}^\top \mathbf{w} = 1$ (without the constraint the objective is unbounded). Introduce a Lagrange multiplier $\lambda$ for the constraint and differentiate (the method is reviewed in [Lagrangian Duality and KKT](/content/posts/lagrangian-duality-and-kkt)):

$$
\begin{aligned}
\mathcal{L}(\mathbf{w}, \lambda) &= \mathbf{w}^\top S \mathbf{w} - \lambda (\mathbf{w}^\top \mathbf{w} - 1), \\
\nabla_{\mathbf{w}} \mathcal{L} &= 2 S \mathbf{w} - 2 \lambda \mathbf{w} = \mathbf{0}
\quad \Longrightarrow \quad S \mathbf{w} = \lambda \mathbf{w} .
\end{aligned}
$$

Every stationary point is an eigenvector of $S$, and at an eigenvector the objective equals $\mathbf{w}^\top S \mathbf{w} = \lambda \mathbf{w}^\top \mathbf{w} = \lambda$. The maximum is therefore the largest eigenvalue $\lambda_1$, attained at $\mathbf{w} = \mathbf{v}_1$. The first **principal direction** is the top eigenvector of the covariance matrix, and the variance it captures is the top eigenvalue.

### The first $k$ components together

The second component maximizes variance among unit vectors orthogonal to $\mathbf{v}_1$, and so on. Rather than doing this greedily, we can ask for the best $k$-dimensional subspace at once.

> [!THEOREM]
> (Ky Fan's maximum principle.) For symmetric $S$ with eigenvalues $\lambda_1 \ge \dots \ge \lambda_d$,
> $$\max_{W \in \mathbb{R}^{d \times k},\; W^\top W = I_k} \operatorname{tr}(W^\top S W) = \sum_{j=1}^{k} \lambda_j ,$$
> and the maximum is attained by $W = V_k = [\mathbf{v}_1, \dots, \mathbf{v}_k]$.

> [!PROOF]
> Let $Q = V^\top W$, which also has orthonormal columns. Then $\operatorname{tr}(W^\top S W) = \operatorname{tr}(Q^\top \Lambda Q) = \sum_{j=1}^{d} \lambda_j h_j$ with $h_j = \sum_{l=1}^{k} Q_{jl}^2$, the squared norm of row $j$ of $Q$. Because $Q$'s columns are orthonormal, they can be completed to an orthogonal $d \times d$ matrix, whose rows have unit norm; hence $0 \le h_j \le 1$. Also $\sum_j h_j = \lVert Q \rVert_F^2 = k$. Maximizing the linear function $\sum_j \lambda_j h_j$ over this set puts all the weight on the $k$ largest $\lambda_j$, giving $\sum_{j \le k} \lambda_j$, and $W = V_k$ achieves it.

The total variance captured by the best $k$-dimensional projection is the sum of the top $k$ eigenvalues, and the **explained variance ratio** is $\sum_{j \le k} \lambda_j / \sum_{j \le d} \lambda_j$. Note that the optimal subspace is unique only when $\lambda_k > \lambda_{k+1}$; with tied eigenvalues any basis of the tied eigenspace works, which is one reason individual components can be unstable.

## Derivation 2: minimum reconstruction error

Pearson's version asks for the subspace that is closest to the data. For centred data and $W$ with orthonormal columns, the best approximation of $\mathbf{x}$ inside the subspace is its orthogonal projection $WW^\top \mathbf{x}$, and the squared error is

$$
\begin{aligned}
\lVert \mathbf{x} - WW^\top \mathbf{x} \rVert^2
&= \mathbf{x}^\top \mathbf{x} - 2\, \mathbf{x}^\top W W^\top \mathbf{x} + \mathbf{x}^\top W (W^\top W) W^\top \mathbf{x} \\
&= \lVert \mathbf{x} \rVert^2 - \lVert W^\top \mathbf{x} \rVert^2 .
\end{aligned}
$$

Summing over the centred data points,

$$
\begin{aligned}
\sum_{i=1}^{n} \lVert \mathbf{x}_i - \bar{\mathbf{x}} - WW^\top (\mathbf{x}_i - \bar{\mathbf{x}}) \rVert^2
&= \lVert X_c \rVert_F^2 - \sum_{i=1}^{n} \operatorname{tr}\!\big( W^\top (\mathbf{x}_i - \bar{\mathbf{x}})(\mathbf{x}_i - \bar{\mathbf{x}})^\top W \big) \\
&= \lVert X_c \rVert_F^2 - (n - 1) \operatorname{tr}(W^\top S W) .
\end{aligned}
$$

The first term does not depend on $W$, so **minimizing reconstruction error is the same problem as maximizing projected variance**. Pearson's closest plane and Hotelling's maximum-variance components coincide. (Allowing the plane to pass through an arbitrary offset $\mathbf{b}$ rather than the mean does not help: for a fixed $W$, minimizing $\sum_i \lVert (I - WW^\top)(\mathbf{x}_i - \mathbf{b}) \rVert^2$ over $\mathbf{b}$ gives $(I - WW^\top)(\bar{\mathbf{x}} - \mathbf{b}) = \mathbf{0}$, so $\mathbf{b} = \bar{\mathbf{x}}$ is optimal and any other optimum differs from it only by a shift within the plane. This is why centring comes first.)

Pythagoras gives the intuition: each point's squared distance from the mean splits into the part inside the subspace and the part perpendicular to it. The total is fixed, so making one large makes the other small.

## The SVD connection

Every real matrix has a **singular value decomposition**. For the centred data,

$$
X_c = U \Sigma V^\top = \sum_{j=1}^{r} \sigma_j \mathbf{u}_j \mathbf{v}_j^\top,
$$

where $r = \operatorname{rank}(X_c)$, $U \in \mathbb{R}^{n \times r}$ and $V \in \mathbb{R}^{d \times r}$ have orthonormal columns, and $\sigma_1 \ge \dots \ge \sigma_r > 0$ are the singular values. Substituting into the covariance,

$$
\begin{aligned}
S = \frac{1}{n - 1} X_c^\top X_c
&= \frac{1}{n - 1} V \Sigma U^\top U \Sigma V^\top
= V \left( \frac{\Sigma^2}{n - 1} \right) V^\top .
\end{aligned}
$$

This is an eigendecomposition of $S$. So the **right singular vectors of $X_c$ are the principal directions**, the eigenvalues are $\lambda_j = \sigma_j^2 / (n - 1)$, and the coordinates of the data in the principal basis (the **scores**) are $X_c V = U\Sigma$: the left singular vectors scaled by the singular values.

In practice PCA is computed from the SVD of $X_c$, not from an eigendecomposition of $S$. Forming $X_c^\top X_c$ squares the condition number and loses small eigenvalues to rounding, for exactly the reason given for the normal equations in [Linear and Logistic Regression as Maximum Likelihood](/content/posts/regression-as-maximum-likelihood). When only the top $k$ components of a large matrix are needed, randomized algorithms find them with a small number of passes over the data at a cost on the order of $ndk$ operations [@halko2011finding].

## The Eckart-Young theorem

The reconstruction view says PCA finds the best rank-$k$ approximation of $X_c$ among those of the form $X_c W W^\top$. The Eckart-Young theorem says the restriction is unnecessary: no rank-$k$ matrix at all does better than the truncated SVD [@eckart1936approximation]. Mirsky later extended the result to every unitarily invariant norm, including the spectral norm [@mirsky1960symmetric].

> [!THEOREM]
> (Eckart-Young-Mirsky.) Let $A = \sum_{j=1}^{r} \sigma_j \mathbf{u}_j \mathbf{v}_j^\top$ and $A_k = \sum_{j=1}^{k} \sigma_j \mathbf{u}_j \mathbf{v}_j^\top$ for $k < r$. For every matrix $B$ with $\operatorname{rank}(B) \le k$,
> $$\lVert A - B \rVert_F^2 \ge \lVert A - A_k \rVert_F^2 = \sum_{j > k} \sigma_j^2, \qquad \lVert A - B \rVert_2 \ge \lVert A - A_k \rVert_2 = \sigma_{k+1} .$$

> [!PROOF]
> We use Weyl's inequality for singular values, $\sigma_{i + j - 1}(Y + Z) \le \sigma_i(Y) + \sigma_j(Z)$. Apply it with $Y = A - B$, $Z = B$ and $j = k + 1$. Since $\operatorname{rank}(B) \le k$, $\sigma_{k+1}(B) = 0$, so
> $$\sigma_{i + k}(A) \le \sigma_i(A - B) \quad \text{for every } i \ge 1 .$$
> For the spectral norm take $i = 1$: $\lVert A - B \rVert_2 = \sigma_1(A - B) \ge \sigma_{k+1}(A)$. For the Frobenius norm, square and sum over $i$: $\lVert A - B \rVert_F^2 = \sum_i \sigma_i(A - B)^2 \ge \sum_{i} \sigma_{i+k}(A)^2 = \sum_{j > k} \sigma_j(A)^2$. Both bounds are attained by $B = A_k$, because $A - A_k = \sum_{j > k} \sigma_j \mathbf{u}_j \mathbf{v}_j^\top$.

Two consequences matter in practice. First, the reconstruction error of $k$-component PCA is the sum of the discarded squared singular values, $\sum_{j > k} \sigma_j^2 = (n - 1)\sum_{j > k} \lambda_j$. Second, the optimal subspaces are **nested**: the best rank-$(k + 1)$ approximation contains the best rank-$k$ one, so adding a component never requires recomputing the others.

## A worked example

The snippet below builds 500 points in $\mathbb{R}^5$ with two strong directions and three weak ones (standard deviations $5, 2, 0.5, 0.3, 0.1$ along a random orthonormal basis, plus an offset), computes PCA both ways, checks Eckart-Young numerically, and whitens the top two components.

```python title="pca_svd.py"
import numpy as np
np.set_printoptions(suppress=True)

rng = np.random.default_rng(42)
n, d = 500, 5
# Correlated Gaussian data: 2 strong directions, 3 weak ones
A = rng.normal(size=(d, d))
Q, _ = np.linalg.qr(A)                       # random orthonormal basis
scales = np.array([5.0, 2.0, 0.5, 0.3, 0.1])
X = (rng.normal(size=(n, d)) * scales) @ Q.T + np.array([1, -2, 0, 3, 0.5])

Xc = X - X.mean(axis=0)                      # 1. centre the data

# Route A: eigendecomposition of the sample covariance
S = Xc.T @ Xc / (n - 1)
evals, evecs = np.linalg.eigh(S)             # ascending order
evals, evecs = evals[::-1], evecs[:, ::-1]

# Route B: thin SVD of the centred data matrix
U, s, Vt = np.linalg.svd(Xc, full_matrices=False)
print("eigenvalues      :", np.round(evals, 4))
print("s^2 / (n-1)      :", np.round(s**2 / (n - 1), 4))
print("|cos(v1, pc1)|   :", round(abs(evecs[:, 0] @ Vt[0]), 6))
print("explained ratio  :", np.round(np.cumsum(evals) / evals.sum(), 4))

# Eckart-Young: the rank-k truncation error equals the discarded energy
for k in (1, 2, 3):
    Xk = U[:, :k] * s[:k] @ Vt[:k]
    err = np.linalg.norm(Xc - Xk, "fro") ** 2
    print(f"k={k}: ||Xc - Xk||_F^2 = {err:10.3f}   sum s_j^2 (j>k) = {np.sum(s[k:]**2):10.3f}")

# PCA whitening: project, then divide by the standard deviations
k = 2
Z = Xc @ Vt[:k].T / np.sqrt(evals[:k])
print("cov of whitened Z:\n", np.round(np.cov(Z, rowvar=False), 6) + 0.0)
```

Output (NumPy 2.3):

```text
eigenvalues      : [25.1068  4.1836  0.2408  0.0965  0.0098]
s^2 / (n-1)      : [25.1068  4.1836  0.2408  0.0965  0.0098]
|cos(v1, pc1)|   : 1.0
explained ratio  : [0.8471 0.9883 0.9964 0.9997 1.    ]
k=1: ||Xc - Xk||_F^2 =   2260.807   sum s_j^2 (j>k) =   2260.807
k=2: ||Xc - Xk||_F^2 =    173.212   sum s_j^2 (j>k) =    173.212
k=3: ||Xc - Xk||_F^2 =     53.035   sum s_j^2 (j>k) =     53.035
cov of whitened Z:
 [[1. 0.]
 [0. 1.]]
```

The two routes give identical spectra, close to the generating variances $25, 4, 0.25, 0.09, 0.01$. The first principal direction from the eigendecomposition and from the SVD agree up to sign (the absolute cosine is $1$; eigenvectors are only defined up to sign, so never compare them without `abs`). Two components explain $98.8\%$ of the variance, and the truncation error matches the discarded squared singular values exactly, as Eckart-Young predicts.

::demo{id="pca-explorer"}

In the PCA explorer, project a small data set onto its principal components and inspect how much variance each one explains. Then ask the question the explained variance cannot answer: is the direction with the most variance also the one that matters for the task you care about?

## Choosing the number of components

There is no universally correct $k$; it depends on what the components are for. The common rules, from heuristic to principled:

1. **Explained-variance threshold.** Keep the smallest $k$ whose cumulative ratio exceeds a target such as 90% or 95%. Simple and widely used, but the threshold is arbitrary and the rule is meaningless when most variance is noise.
2. **Scree plot.** Plot $\lambda_j$ against $j$ and cut at the "elbow" where the curve flattens into a noise floor [@cattell1966scree]. Useful, but the elbow is often ambiguous.
3. **Downstream validation.** If PCA feeds a predictor, choose $k$ by cross-validating the whole pipeline, fitting PCA inside each training fold.
4. **Likelihood.** Probabilistic PCA [@tipping1999ppca] turns PCA into a latent-variable model, $\mathbf{x} = W\mathbf{z} + \boldsymbol{\mu} + \boldsymbol{\epsilon}$ with $\mathbf{z} \sim \mathcal{N}(\mathbf{0}, I_k)$ and isotropic noise $\boldsymbol{\epsilon} \sim \mathcal{N}(\mathbf{0}, \nu^2 I_d)$. Its maximum likelihood solution spans the principal subspace, and $k$ can be chosen by held-out likelihood or Bayesian model selection [@bishop2006prml, Sec. 12.2].
5. **Singular-value thresholding.** If the data are a low-rank signal plus white noise of level $\nu$, Gavish and Donoho derive the asymptotically optimal hard threshold for an $n \times n$ matrix: keep singular values above $(4/\sqrt{3})\sqrt{n}\,\nu \approx 2.309\sqrt{n}\,\nu$, or above $2.858$ times the median singular value when $\nu$ is unknown [@gavish2014optimal]. The paper gives different constants for non-square matrices.

The last rule shows why variance-explained thresholds can mislead. Here is a rank-3 signal buried in noise:

```python title="choose_k.py"
import numpy as np

rng = np.random.default_rng(7)
n, r, sigma = 400, 3, 1.0
# Rank-3 signal with singular values 120, 80, 50, plus white noise of level sigma
L = np.linalg.qr(rng.normal(size=(n, r)))[0]
R = np.linalg.qr(rng.normal(size=(n, r)))[0]
signal = L @ np.diag([120.0, 80.0, 50.0]) @ R.T
Y = signal + sigma * rng.normal(size=(n, n))

s = np.linalg.svd(Y, compute_uv=False)
tau_known = 4 / np.sqrt(3) * np.sqrt(n) * sigma     # sigma known
tau_unknown = 2.858 * np.median(s)                    # sigma estimated from data
print("top singular values:", np.round(s[:6], 1))
print(f"threshold (sigma known)  : {tau_known:.1f} -> keep k = {np.sum(s > tau_known)}")
print(f"threshold (sigma unknown): {tau_unknown:.1f} -> keep k = {np.sum(s > tau_unknown)}")
print("variance explained by k=3:", round(np.sum(s[:3]**2) / np.sum(s**2), 3))
```

```text
top singular values: [124.5  86.   57.   39.4  39.   38.6]
threshold (sigma known)  : 46.2 -> keep k = 3
threshold (sigma unknown): 46.8 -> keep k = 3
variance explained by k=3: 0.143
```

Both thresholds recover the true rank, yet those three components explain only $14.3\%$ of the total variance, because 397 noise directions each contribute a little. A 90% rule would keep hundreds of components, almost all of them noise. Note also that the noisy singular values ($124.5, 86, 57$) are inflated relative to the true ones ($120, 80, 50$): noise biases the spectrum upward, which is why shrinkage of the retained singular values can improve on plain truncation.

## Whitening

**Whitening** (or sphering) transforms the data so that its covariance becomes the identity. With $S = V\Lambda V^\top$ there are two classical choices:

$$
\begin{aligned}
\text{PCA whitening:} \quad \mathbf{z} &= \Lambda^{-1/2} V^\top (\mathbf{x} - \bar{\mathbf{x}}), \\
\text{ZCA whitening:} \quad \mathbf{z} &= V \Lambda^{-1/2} V^\top (\mathbf{x} - \bar{\mathbf{x}}) = S^{-1/2} (\mathbf{x} - \bar{\mathbf{x}}) .
\end{aligned}
$$

Both give $\operatorname{Cov}(\mathbf{z}) = \Lambda^{-1/2} V^\top S V \Lambda^{-1/2} = I$ (for ZCA, an extra rotation by $V$ preserves this). In fact, if $\mathbf{z}$ is white then so is $Q\mathbf{z}$ for any orthogonal $Q$, so there are infinitely many whitening transforms. Kessy, Lewin and Strimmer break this rotational freedom by asking how the whitened variables relate to the originals, and recommend ZCA-cor whitening when the sphered variables should be maximally similar to the original ones and PCA-cor whitening when they should maximally compress them (the "-cor" variants whiten the standardized variables) [@kessy2018whitening]. PCA whitening truncated to $k$ components is what the worked example above computes.

> [!WARNING]
> Whitening divides by $\sqrt{\lambda_j}$. Directions with tiny eigenvalues, which are usually noise, get amplified to unit variance. Add a small $\epsilon$, using $(\Lambda + \epsilon I)^{-1/2}$, or truncate to the top $k$ components first.

## Pitfalls

- **Forgetting to centre.** The SVD of an uncentred matrix finds the best subspace through the origin; the first "component" then mostly points at the mean.
- **Mixing units.** PCA on the covariance matrix is dominated by whichever variable has the largest numeric range. If the variables are in different units, standardize them (equivalently, run PCA on the correlation matrix). The choice changes the answer, so it should be deliberate.
- **Variance is not relevance.** PCA is unsupervised. A low-variance direction can carry all the information about a label, and discarding it before classification can destroy accuracy. Ridge regression, by contrast, shrinks low-variance directions softly rather than deleting them; see the SVD view in the [regression post](/content/posts/regression-as-maximum-likelihood).
- **Outliers.** Squared error makes PCA sensitive to a few extreme points, which can capture a whole component. Robust variants exist [@jolliffe2016pca]; at minimum, look at the scores for outliers.
- **Leakage.** Fitting PCA on the full data set before a train/test split leaks test-set information into the features. Fit it on the training data only.
- **Over-interpreting components.** Components are linear combinations of all variables, are defined only up to sign, and rotate freely when eigenvalues are close. Reading a meaning into each one requires care.

## Beyond linear projections: kernel PCA, t-SNE and UMAP

PCA can only find flat subspaces. When the data lie near a curved manifold, three families of methods are common.

**Kernel PCA** replaces inner products with a kernel function and performs PCA in the implied feature space by eigendecomposing the centred $n \times n$ Gram matrix [@scholkopf1998kpca]. It is still an eigenproblem with a global, deterministic solution; the kernel trick it relies on is developed in [Kernel Methods and SVMs](/content/posts/kernel-methods-and-svms).

**t-SNE** converts distances into neighbour probabilities and finds a low-dimensional map whose neighbour probabilities match [@vandermaaten2008tsne]. In the input space, $p_{j \mid i} \propto \exp(-\lVert \mathbf{x}_i - \mathbf{x}_j \rVert^2 / 2\beta_i^2)$, with each bandwidth $\beta_i$ set so that the neighbour distribution has a user-chosen **perplexity**; these are symmetrized into $p_{ij}$. In the map, similarities use a heavy-tailed Student-t kernel, $q_{ij} \propto (1 + \lVert \mathbf{y}_i - \mathbf{y}_j \rVert^2)^{-1}$, and the map minimizes $\operatorname{KL}(P \,\Vert\, Q) = \sum_{i \ne j} p_{ij} \log (p_{ij}/q_{ij})$ by gradient descent. The heavy tail lets moderately distant points sit far apart in the map, which the authors introduce to counter the "crowding problem" of earlier stochastic neighbour embedding.

**UMAP** builds a weighted $k$-nearest-neighbour graph (a fuzzy topological representation, in the paper's terminology) and optimizes a low-dimensional layout so that a similar graph is reproduced, minimizing a cross-entropy between the two [@mcinnes2018umap]. As reported by its authors, UMAP is competitive with t-SNE for visualization quality, arguably preserves more of the global structure, and runs faster.

| Method | Linear | Objective | Solution | Distances between far-apart points |
| --- | --- | --- | --- | --- |
| PCA | yes | max variance / min squared reconstruction | global, deterministic (up to sign) | preserved as well as any linear projection can |
| Kernel PCA | in feature space | PCA of the centred kernel matrix | global, deterministic | depend on the kernel |
| t-SNE | no | $\operatorname{KL}(P \Vert Q)$ of neighbour probabilities | local optimum, depends on initialization and perplexity | not meaningful |
| UMAP | no | cross-entropy between fuzzy neighbour graphs | local optimum, stochastic | partly preserved, not reliable |

The practical consequence is that **t-SNE and UMAP plots are for seeing neighbourhoods, not for measuring distances**. Wattenberg, Viégas and Johnson illustrate, with interactive examples, that t-SNE cluster sizes mean nothing, that distances between clusters might not mean anything, that random noise does not always look random, and that a single perplexity value can mislead [@wattenberg2016tsne]. A sound workflow uses PCA first (to denoise and to get a linear baseline), then a nonlinear map for visualization, and checks any conclusion against a quantity computed in the original space. The [embedding-space flythrough](/lab/embedding-space-3d) and the post on [word embeddings](/content/posts/word-embeddings-word2vec-glove) show the same caution applied to learned embeddings.

::demo{id="analysis-sandbox"}

The analysis sandbox runs locally in the browser and includes a projection view. Load a CSV with a handful of numeric columns and project it. Then load a copy of the file in which one column has been multiplied by 1000: if the projection changes dramatically, the analysis was measuring units, not structure.

## Key takeaways

- PCA has two equivalent derivations: the maximum-variance subspace (Hotelling) and the minimum squared-reconstruction-error subspace (Pearson). Both give the top eigenvectors of the sample covariance.
- The right singular vectors of the centred data matrix are the principal directions and $\lambda_j = \sigma_j^2/(n-1)$; compute PCA with the SVD, not by forming the covariance.
- Eckart-Young-Mirsky: truncated SVD is the best rank-$k$ approximation in Frobenius and spectral norm, with error $\sum_{j>k}\sigma_j^2$ and $\sigma_{k+1}$ respectively.
- Choosing $k$ depends on the purpose; variance thresholds can badly overestimate the signal rank in noisy data, where singular-value thresholding or cross-validation is more reliable.
- Whitening is not unique; dividing by small eigenvalues amplifies noise.
- t-SNE and UMAP are nonlinear, stochastic and local: good for viewing neighbourhoods, unreliable for global distances and cluster sizes.

## Further reading

- Jolliffe and Cadima, "Principal component analysis: a review and recent developments", for variants (robust, sparse, functional PCA) and practical guidance [@jolliffe2016pca].
- Bishop, *Pattern Recognition and Machine Learning*, chapter 12, for probabilistic and kernel PCA [@bishop2006prml].
- Halko, Martinsson and Tropp, for randomized SVD at scale [@halko2011finding].
- The [ML, RL and OR glossary](/content/posts/ml-rl-or-glossary) defines the terms used here. Previous in this series: [Regression as Maximum Likelihood](/content/posts/regression-as-maximum-likelihood). Next: [Kernel Methods and SVMs](/content/posts/kernel-methods-and-svms).
