---
title: "Linear and Logistic Regression as Maximum Likelihood"
date: "2026-12-02"
category: "Machine Learning"
tags: ["Machine Learning", "Statistics", "Convex Optimization", "Math"]
excerpt: "Least squares, ridge and logistic regression all fall out of one recipe: write down a likelihood, take the negative log, and minimize. A step-by-step derivation with the convexity proofs, the pitfalls and a NumPy implementation."
status: published
series: machine-learning-toolkit
seriesOrder: 1
bibliography: ["machine-learning.bib"]
kind: derivation
difficulty: intro
---

## Why derive regression from a likelihood?

Linear regression is often introduced as "draw the line that minimizes squared vertical distances", and logistic regression as "linear regression squashed through a sigmoid". Both descriptions are correct, but they leave the important questions unanswered. Why squared distances rather than absolute ones? Why the cross-entropy loss for classification and not squared error on probabilities? Where does the regularization constant in ridge regression come from, and what does it mean?

Maximum likelihood answers all three with one recipe:

1. Write down a probabilistic model of how the targets are generated from the inputs.
2. Write the probability of the observed data as a function of the parameters (the **likelihood**).
3. Choose the parameters that make the data most probable, which in practice means minimizing the **negative log-likelihood** (NLL).

The loss function is then no longer an arbitrary choice. It is a consequence of the noise model, and changing the noise model changes the loss in a predictable way. Adding a prior over the parameters and maximizing the posterior instead (MAP estimation) turns the same recipe into regularized regression. This post works through the derivations for linear regression, ridge regression and logistic regression, proves that the resulting problems are convex, and implements them in NumPy. The treatment follows chapters 3 and 4 of Bishop [@bishop2006prml] and chapters 3 and 4 of Hastie, Tibshirani and Friedman [@hastie2009esl], both of which are freely available online.

## Notation

We observe $n$ pairs $(\mathbf{x}_i, y_i)$ with $\mathbf{x}_i \in \mathbb{R}^d$. We stack the inputs as the rows of a **design matrix** $X \in \mathbb{R}^{n \times d}$ and the targets into a vector $\mathbf{y} \in \mathbb{R}^n$. To keep formulas short, we assume a constant feature $x_{i1} = 1$ has been appended so that the intercept is just another weight. The parameters are a weight vector $\mathbf{w} \in \mathbb{R}^d$. Vectors are bold, $\lVert \cdot \rVert$ is the Euclidean norm, and $\mathcal{N}(\mu, \sigma^2)$ is the Gaussian distribution with mean $\mu$ and variance $\sigma^2$.

> [!DEFINITION]
> Given a parametric model $p(\mathbf{y} \mid X, \boldsymbol{\theta})$, the **likelihood** is the function $L(\boldsymbol{\theta}) = p(\mathbf{y} \mid X, \boldsymbol{\theta})$ of the parameters with the data held fixed. A **maximum likelihood estimate** (MLE) is any $\hat{\boldsymbol{\theta}} \in \arg\max_{\boldsymbol{\theta}} L(\boldsymbol{\theta})$, equivalently any minimizer of the negative log-likelihood $-\log L(\boldsymbol{\theta})$.

We work with the log because the likelihood of independent observations is a product, and the log turns that product into a sum without moving the maximizer (the log is strictly increasing).

## Linear regression under Gaussian noise

### The model

Assume each target is a linear function of its input plus independent Gaussian noise:

$$
y_i = \mathbf{w}^\top \mathbf{x}_i + \varepsilon_i, \qquad \varepsilon_i \overset{\text{iid}}{\sim} \mathcal{N}(0, \sigma^2).
$$

Equivalently, $p(y_i \mid \mathbf{x}_i, \mathbf{w}, \sigma^2) = \mathcal{N}(y_i \mid \mathbf{w}^\top \mathbf{x}_i, \sigma^2)$. The model is "linear" in the parameters, not necessarily in the raw inputs: $\mathbf{x}_i$ may already contain polynomial or other nonlinear features of some underlying measurement.

### From likelihood to least squares

By independence, the likelihood is a product of Gaussian densities, and the log-likelihood is a sum:

$$
\begin{aligned}
\log p(\mathbf{y} \mid X, \mathbf{w}, \sigma^2)
&= \sum_{i=1}^{n} \log \left[ \frac{1}{\sqrt{2\pi\sigma^2}} \exp\!\left( -\frac{(y_i - \mathbf{w}^\top \mathbf{x}_i)^2}{2\sigma^2} \right) \right] \\
&= -\frac{n}{2} \log (2\pi\sigma^2) - \frac{1}{2\sigma^2} \sum_{i=1}^{n} (y_i - \mathbf{w}^\top \mathbf{x}_i)^2 \\
&= -\frac{n}{2} \log (2\pi\sigma^2) - \frac{1}{2\sigma^2} \lVert \mathbf{y} - X\mathbf{w} \rVert^2 .
\end{aligned}
$$

For any fixed $\sigma^2 > 0$, the first term does not depend on $\mathbf{w}$ and the second is a negative constant times the **residual sum of squares** $\operatorname{RSS}(\mathbf{w}) = \lVert \mathbf{y} - X\mathbf{w} \rVert^2$. Maximizing the likelihood over $\mathbf{w}$ is therefore exactly minimizing the sum of squared residuals. Squared error is not a design decision; it is what Gaussian noise implies.

### The normal equations

Expand the objective $f(\mathbf{w}) = \tfrac{1}{2} \lVert \mathbf{y} - X\mathbf{w} \rVert^2$ and differentiate:

$$
\begin{aligned}
f(\mathbf{w}) &= \tfrac{1}{2} (\mathbf{y} - X\mathbf{w})^\top (\mathbf{y} - X\mathbf{w})
= \tfrac{1}{2} \mathbf{y}^\top \mathbf{y} - \mathbf{w}^\top X^\top \mathbf{y} + \tfrac{1}{2} \mathbf{w}^\top X^\top X \mathbf{w}, \\
\nabla f(\mathbf{w}) &= -X^\top \mathbf{y} + X^\top X \mathbf{w} = -X^\top (\mathbf{y} - X\mathbf{w}), \\
\nabla^2 f(\mathbf{w}) &= X^\top X .
\end{aligned}
$$

Setting the gradient to zero gives the **normal equations**

$$
X^\top X \, \hat{\mathbf{w}} = X^\top \mathbf{y}, \qquad \hat{\mathbf{w}} = (X^\top X)^{-1} X^\top \mathbf{y} \quad \text{when } \operatorname{rank}(X) = d .
$$

The name is geometric. The condition $X^\top(\mathbf{y} - X\hat{\mathbf{w}}) = \mathbf{0}$ says that the residual vector is orthogonal ("normal") to every column of $X$. The fitted values $\hat{\mathbf{y}} = X\hat{\mathbf{w}} = H\mathbf{y}$, with $H = X(X^\top X)^{-1}X^\top$, are the orthogonal projection of $\mathbf{y}$ onto the column space of $X$. The matrix $H$ (the "hat matrix") is symmetric and idempotent, $H^2 = H$, as every orthogonal projector is.

### The noise variance

The MLE recipe also estimates $\sigma^2$. Differentiate the log-likelihood with respect to $\sigma^2$ at $\mathbf{w} = \hat{\mathbf{w}}$:

$$
\begin{aligned}
\frac{\partial}{\partial \sigma^2} \left[ -\frac{n}{2}\log(2\pi\sigma^2) - \frac{\operatorname{RSS}(\hat{\mathbf{w}})}{2\sigma^2} \right]
&= -\frac{n}{2\sigma^2} + \frac{\operatorname{RSS}(\hat{\mathbf{w}})}{2\sigma^4} = 0 \\
\Longrightarrow \quad \hat{\sigma}^2_{\text{MLE}} &= \frac{1}{n} \operatorname{RSS}(\hat{\mathbf{w}}) .
\end{aligned}
$$

This estimator is biased downward: because $\hat{\mathbf{w}}$ was fitted to the same data, the residuals are smaller on average than the true noise. The unbiased estimator divides by $n - d$ instead of $n$ [@hastie2009esl]. The difference vanishes as $n \gg d$ but matters when the number of features is a sizeable fraction of the sample size, which is one early glimpse of the overfitting story told in [Generalization and Double Descent](/content/posts/generalization-and-double-descent).

> [!NOTE]
> Other noise models give other losses through the same recipe. Laplace noise, $p(\varepsilon) \propto \exp(-|\varepsilon|/b)$, turns the NLL into a sum of absolute residuals, which gives least absolute deviations regression: it is more robust to outliers but has no closed-form solution. Choosing a loss is choosing a noise model, whether or not the choice is made explicitly.

## Ridge regression as MAP estimation

Maximum likelihood trusts the data completely. When features are strongly correlated, or when $d$ is close to $n$, $X^\top X$ is ill-conditioned or singular and the MLE has enormous variance. Hoerl and Kennard introduced ridge regression precisely to stabilize estimates in such "nonorthogonal problems" [@hoerl1970ridge]. The Bayesian reading gives it a clean interpretation.

### Adding a Gaussian prior

Place an isotropic Gaussian prior on the weights, $p(\mathbf{w}) = \mathcal{N}(\mathbf{w} \mid \mathbf{0}, \tau^2 I)$. By Bayes' rule the posterior is proportional to likelihood times prior, so the **maximum a posteriori** (MAP) estimate minimizes the negative log-posterior:

$$
\begin{aligned}
-\log p(\mathbf{w} \mid X, \mathbf{y})
&= -\log p(\mathbf{y} \mid X, \mathbf{w}) - \log p(\mathbf{w}) + \text{const} \\
&= \frac{1}{2\sigma^2} \lVert \mathbf{y} - X\mathbf{w} \rVert^2 + \frac{1}{2\tau^2} \lVert \mathbf{w} \rVert^2 + \text{const} \\
&\propto \tfrac{1}{2} \lVert \mathbf{y} - X\mathbf{w} \rVert^2 + \tfrac{\lambda}{2} \lVert \mathbf{w} \rVert^2, \qquad \lambda = \frac{\sigma^2}{\tau^2} .
\end{aligned}
$$

The last line multiplies through by $\sigma^2$, which does not move the minimizer. The regularization strength now has a meaning: it is the ratio of noise variance to prior variance. A vague prior (large $\tau^2$) or clean data (small $\sigma^2$) gives a small $\lambda$ and an estimate close to least squares. Setting the gradient $-X^\top(\mathbf{y} - X\mathbf{w}) + \lambda \mathbf{w}$ to zero gives

$$
\hat{\mathbf{w}}_{\text{ridge}} = (X^\top X + \lambda I)^{-1} X^\top \mathbf{y} .
$$

For every $\lambda > 0$ the matrix $X^\top X + \lambda I$ is positive definite (its eigenvalues are those of $X^\top X$ shifted up by $\lambda$), so the solution exists and is unique even when $d > n$.

### What ridge does to each direction

The singular value decomposition $X = U D V^\top$ (with $D = \operatorname{diag}(d_1, \dots, d_r)$) shows exactly what the penalty does. Substituting it into both estimators [@hastie2009esl, Sec. 3.4.1]:

$$
\begin{aligned}
X \hat{\mathbf{w}}_{\text{LS}} &= U U^\top \mathbf{y} = \sum_{j=1}^{r} \mathbf{u}_j \, \mathbf{u}_j^\top \mathbf{y}, \\
X \hat{\mathbf{w}}_{\text{ridge}} &= U D (D^2 + \lambda I)^{-1} D U^\top \mathbf{y} = \sum_{j=1}^{r} \mathbf{u}_j \, \frac{d_j^2}{d_j^2 + \lambda} \, \mathbf{u}_j^\top \mathbf{y} .
\end{aligned}
$$

Least squares keeps the component of $\mathbf{y}$ along every left singular vector. Ridge multiplies the component along $\mathbf{u}_j$ by the shrinkage factor $d_j^2 / (d_j^2 + \lambda) \in (0, 1)$. Directions with large singular values (high variance in the inputs) are barely touched; directions with small singular values, which are exactly the ones the data says little about, are shrunk hard. These are the principal directions of the next post, [PCA and SVD](/content/posts/pca-svd-geometry), and ridge can be read as a soft version of keeping only the top principal components.

> [!TIP]
> Replacing the Gaussian prior with a Laplace prior $p(w_j) \propto \exp(-|w_j|/b)$ turns the penalty into $\lambda \lVert \mathbf{w} \rVert_1$ and the MAP estimate into the lasso [@tibshirani1996lasso]. The $\ell_1$ penalty sets some coefficients exactly to zero, so it also performs variable selection. Note that the lasso is the posterior *mode*; the posterior mean under a Laplace prior is not sparse.

## Logistic regression

### The model

Now let the target be a class label $t_i \in \{0, 1\}$. A Gaussian noise model makes no sense for a binary variable; the natural model is a Bernoulli distribution whose success probability depends on $\mathbf{x}_i$. Logistic regression [@cox1958regression] models the **log-odds** as linear:

$$
\log \frac{p(t_i = 1 \mid \mathbf{x}_i)}{1 - p(t_i = 1 \mid \mathbf{x}_i)} = \mathbf{w}^\top \mathbf{x}_i
\quad \Longleftrightarrow \quad
p(t_i = 1 \mid \mathbf{x}_i) = \sigma(\mathbf{w}^\top \mathbf{x}_i),
$$

where $\sigma(z) = 1/(1 + e^{-z})$ is the logistic sigmoid. Write $z_i = \mathbf{w}^\top \mathbf{x}_i$ and $p_i = \sigma(z_i)$.

### The negative log-likelihood is cross-entropy

The Bernoulli probability of one label can be written compactly as $p_i^{t_i} (1 - p_i)^{1 - t_i}$. Taking the negative log of the product over the data set gives

$$
E(\mathbf{w}) = -\sum_{i=1}^{n} \Big[ t_i \log p_i + (1 - t_i) \log (1 - p_i) \Big],
$$

the **binary cross-entropy**. Again the loss is derived, not chosen. Two identities make it easy to manipulate. First, $1 - \sigma(z) = \sigma(-z)$, so $\log(1 - p_i) = -\log(1 + e^{z_i})$ and $\log p_i = z_i - \log(1 + e^{z_i})$. Substituting,

$$
\begin{aligned}
E(\mathbf{w}) &= -\sum_{i=1}^{n} \Big[ t_i \big( z_i - \log(1 + e^{z_i}) \big) - (1 - t_i) \log(1 + e^{z_i}) \Big] \\
&= \sum_{i=1}^{n} \Big[ \log(1 + e^{z_i}) - t_i z_i \Big] .
\end{aligned}
$$

This form is the one to implement: $\log(1 + e^{z})$ is available as a numerically stable primitive (`np.logaddexp(0, z)`), whereas computing $\sigma(z)$ first and then $\log \sigma(z)$ underflows to $\log 0$ for large negative $z$.

### The gradient

Second, the sigmoid satisfies $\sigma'(z) = \sigma(z)\big(1 - \sigma(z)\big)$. Differentiate one term of the simplified loss with respect to $\mathbf{w}$, using $\partial z_i / \partial \mathbf{w} = \mathbf{x}_i$:

$$
\begin{aligned}
\frac{\partial}{\partial \mathbf{w}} \Big[ \log(1 + e^{z_i}) - t_i z_i \Big]
&= \left( \frac{e^{z_i}}{1 + e^{z_i}} - t_i \right) \mathbf{x}_i
= (\sigma(z_i) - t_i) \, \mathbf{x}_i
= (p_i - t_i) \, \mathbf{x}_i , \\
\nabla E(\mathbf{w}) &= \sum_{i=1}^{n} (p_i - t_i) \, \mathbf{x}_i = X^\top (\mathbf{p} - \mathbf{t}) .
\end{aligned}
$$

Compare with linear regression, where $\nabla f = X^\top (X\mathbf{w} - \mathbf{y})$. Both gradients are "inputs times (prediction minus target)". This is not a coincidence: both models are generalized linear models with their **canonical link** function (identity for the Gaussian, logit for the Bernoulli), and every such model has a gradient of this form [@nelder1972glm; @bishop2006prml, Sec. 4.3.6]. Unlike linear regression, setting this gradient to zero has no closed-form solution because $\mathbf{p}$ depends nonlinearly on $\mathbf{w}$, so we need an iterative method.

### The Hessian and Newton's method

Differentiating once more,

$$
\nabla^2 E(\mathbf{w}) = \sum_{i=1}^{n} p_i (1 - p_i) \, \mathbf{x}_i \mathbf{x}_i^\top = X^\top S X, \qquad S = \operatorname{diag}\big(p_1(1 - p_1), \dots, p_n(1 - p_n)\big) .
$$

Newton's method, $\mathbf{w} \leftarrow \mathbf{w} - (X^\top S X)^{-1} X^\top (\mathbf{p} - \mathbf{t})$, can be rearranged into a sequence of weighted least-squares problems,

$$
\mathbf{w}^{\text{new}} = (X^\top S X)^{-1} X^\top S \, \mathbf{z}, \qquad \mathbf{z} = X\mathbf{w} - S^{-1}(\mathbf{p} - \mathbf{t}),
$$

which is why the method is called **iteratively reweighted least squares** (IRLS) [@bishop2006prml, Sec. 4.3.3]. It converges in a handful of iterations on small problems. For large $d$, where forming and factorizing a $d \times d$ Hessian is expensive, first-order or quasi-Newton methods are used instead; see [Newton, quasi-Newton and L-BFGS](/content/posts/newton-quasi-newton-lbfgs) and [First-Order Methods](/content/posts/first-order-methods-gd-to-adam).

> [!NOTE]
> With labels $y_i \in \{-1, +1\}$ instead of $\{0, 1\}$, the same NLL becomes $\sum_i \log\big(1 + \exp(-y_i \mathbf{w}^\top \mathbf{x}_i)\big)$, the **logistic loss** as a function of the margin $y_i \mathbf{w}^\top \mathbf{x}_i$. Written this way it sits next to the hinge loss of support vector machines, which is the subject of [Kernel Methods and SVMs](/content/posts/kernel-methods-and-svms).

## Convexity: why these problems are easy

Both negative log-likelihoods are convex, which is what makes linear and logistic regression reliable workhorses: there are no spurious local minima, and any stationary point is a global minimizer. (Background on convex functions is in [Convex Sets and Functions](/content/posts/convex-sets-and-functions).)

> [!THEOREM]
> Let $f(\mathbf{w}) = \tfrac{1}{2}\lVert \mathbf{y} - X\mathbf{w} \rVert^2$ and $E(\mathbf{w})$ be the logistic NLL above. Then (i) $f$ and $E$ are convex; (ii) both are strictly convex if and only if $X$ has full column rank; (iii) for $\lambda > 0$, $f + \tfrac{\lambda}{2}\lVert \mathbf{w} \rVert^2$ and $E + \tfrac{\lambda}{2}\lVert \mathbf{w} \rVert^2$ are strongly convex and have a unique minimizer.

> [!PROOF]
> A twice-differentiable function is convex if its Hessian is positive semidefinite everywhere, and strictly convex if the Hessian is positive definite everywhere [@boyd2004convex, Sec. 3.1.4]. For any $\mathbf{v} \in \mathbb{R}^d$, $\mathbf{v}^\top X^\top X \mathbf{v} = \lVert X\mathbf{v} \rVert^2 \ge 0$ and $\mathbf{v}^\top X^\top S X \mathbf{v} = \sum_i p_i(1 - p_i)(\mathbf{x}_i^\top \mathbf{v})^2 \ge 0$, which proves (i). Since $0 < p_i < 1$ for every finite $\mathbf{w}$, both quadratic forms are strictly positive for every $\mathbf{v} \neq \mathbf{0}$ when $X$ has full column rank, so both functions are strictly convex. Conversely, if $X\mathbf{v} = \mathbf{0}$ for some $\mathbf{v} \neq \mathbf{0}$, then $f$ and $E$, which depend on $\mathbf{w}$ only through $X\mathbf{w}$, are constant along every line $\mathbf{w} + s\mathbf{v}$, so neither is strictly convex. This proves (ii). For (iii), adding $\tfrac{\lambda}{2}\lVert \mathbf{w} \rVert^2$ adds $\lambda I$ to the Hessian, so its smallest eigenvalue is at least $\lambda > 0$; a strongly convex continuous function has a unique minimizer.

Notice what the theorem does **not** say about the unregularized logistic NLL: strict convexity guarantees *at most one* minimizer, not that one exists. That gap is the most common way logistic regression fails in practice.

## A NumPy implementation

The snippet below fits all three models on synthetic data with known true weights $(1.5, -2, 0.5)$, a zero intercept and noise standard deviation $0.3$. It solves least squares in two ways, ridge with $\lambda = 10$ (leaving the intercept unpenalized), and logistic regression by plain gradient descent on the mean NLL.

```python title="regression_mle.py"
import numpy as np

rng = np.random.default_rng(0)
n, d = 200, 3
X = rng.normal(size=(n, d))
w_true = np.array([1.5, -2.0, 0.5])
y = X @ w_true + 0.3 * rng.normal(size=n)          # Gaussian noise, sigma = 0.3

Xb = np.hstack([np.ones((n, 1)), X])               # prepend a bias column
w_ne = np.linalg.solve(Xb.T @ Xb, Xb.T @ y)        # normal equations
w_ls, *_ = np.linalg.lstsq(Xb, y, rcond=None)      # SVD-based least squares
sigma2_mle = np.mean((y - Xb @ w_ls) ** 2)         # MLE of the noise variance

lam = 10.0                                         # ridge = MAP with Gaussian prior
I = np.eye(d + 1); I[0, 0] = 0.0                   # do not shrink the bias
w_ridge = np.linalg.solve(Xb.T @ Xb + lam * I, Xb.T @ y)

print("normal eq.:", np.round(w_ne, 3))
print("lstsq     :", np.round(w_ls, 3))
print("sigma^2   :", round(sigma2_mle, 4))
print("ridge     :", np.round(w_ridge, 3))

# ---- logistic regression: gradient descent on the mean NLL ----
def sigmoid(z):
    return 1.0 / (1.0 + np.exp(-z))

t = (rng.random(n) < sigmoid(X @ w_true)).astype(float)   # labels in {0, 1}

def nll_and_grad(w, lam=1e-3):
    z = Xb @ w
    nll = np.mean(np.logaddexp(0.0, z) - t * z)    # stable form of the NLL
    grad = Xb.T @ (sigmoid(z) - t) / n
    return nll + 0.5 * lam * w @ w, grad + lam * w

w = np.zeros(d + 1)
for it in range(501):
    loss, g = nll_and_grad(w)
    w -= 1.0 * g                                    # step size 1.0
    if it in (0, 10, 100, 500):
        print(f"iter {it:4d}  loss {loss:.4f}  |grad| {np.linalg.norm(g):.2e}")
acc = np.mean((sigmoid(Xb @ w) > 0.5) == t)
print("logistic w:", np.round(w, 3), " train acc:", acc)
```

Running it with NumPy 2.3 prints:

```text
normal eq.: [-0.011  1.473 -2.029  0.516]
lstsq     : [-0.011  1.473 -2.029  0.516]
sigma^2   : 0.09
ridge     : [-0.02   1.403 -1.934  0.486]
iter    0  loss 0.6931  |grad| 3.25e-01
iter   10  loss 0.4403  |grad| 6.19e-02
iter  100  loss 0.4133  |grad| 7.37e-04
iter  500  loss 0.4133  |grad| 7.39e-11
logistic w: [ 0.038  1.51  -1.916  0.51 ]  train acc: 0.825
```

A few things to read off the output. The two least-squares routes agree to three decimals and recover the true weights up to sampling noise. The variance estimate is $0.09 = 0.3^2$. Ridge pulls every non-intercept weight towards zero by a few percent. The logistic loss starts at $\log 2 \approx 0.6931$ (all predictions equal to $1/2$ at $\mathbf{w} = \mathbf{0}$) and the gradient norm falls geometrically, as expected for gradient descent on a strongly convex function. The fitted weights are close to the ones that generated the labels; the training accuracy is only $0.825$ because labels were sampled from the model's probabilities, so some are "wrong" by construction.

::demo{id="analysis-sandbox"}

The analysis sandbox runs entirely in your browser; nothing is uploaded. Load a small CSV or JSON file, look at the correlation table, and fit a regression of one column on another. Then add a single extreme row to the file, load it again and refit: watching one point drag the line is the quickest way to feel what a squared loss (a Gaussian noise assumption) does with outliers.

## Pitfalls

### Separable data: when the logistic MLE does not exist

If a hyperplane separates the two classes perfectly, then scaling $\mathbf{w}$ by any factor $c > 1$ pushes every $p_i$ closer to its label and strictly lowers the NLL. The infimum is $0$ but it is never attained: the MLE does not exist. Albert and Anderson characterized this precisely: the MLE is finite and unique only when the data are "overlapping"; under complete or quasi-complete separation it does not exist [@albert1984existence]. Gradient descent does not crash in this case; the norm of $\mathbf{w}$ just keeps growing. On separable data, the direction of the gradient-descent iterates converges to the maximum-margin separator while the norm grows like $\log t$ [@soudry2018implicit]. A one-dimensional experiment shows both behaviors:

```python title="separable.py"
import numpy as np

x = np.array([-2.0, -1.0, -0.5, 0.5, 1.0, 2.0])     # 1-D, perfectly separable at 0
t = (x > 0).astype(float)

def fit(lam, steps):
    w = 0.0
    for _ in range(steps):
        p = 1.0 / (1.0 + np.exp(-w * x))
        w -= 1.0 * (np.mean((p - t) * x) + lam * w)
    return w

for steps in (100, 1_000, 10_000, 100_000):
    print(f"steps {steps:>6}:  w (lam=0) = {fit(0.0, steps):7.3f}   "
          f"w (lam=0.01) = {fit(0.01, steps):6.3f}")
```

```text
steps    100:  w (lam=0) =   4.948   w (lam=0.01) =  3.443
steps   1000:  w (lam=0) =   8.977   w (lam=0.01) =  3.502
steps  10000:  w (lam=0) =  13.470   w (lam=0.01) =  3.502
steps 100000:  w (lam=0) =  18.059   w (lam=0.01) =  3.502
```

Without a penalty the weight gains roughly the same amount for every tenfold increase in steps, which is logarithmic growth; with a small ridge penalty it converges. In practice: always regularize logistic regression (most libraries do so by default), and treat huge coefficients or standard errors as a symptom of separation rather than as a strong effect.

### Solving the normal equations directly

Forming $X^\top X$ squares the condition number: $\kappa(X^\top X) = \kappa(X)^2$ in the 2-norm. With nearly collinear features this can destroy most of the significant digits before the solve even starts. Production code solves least squares with a QR factorization or the SVD of $X$ itself, which is what `np.linalg.lstsq` does, and uses `np.linalg.solve` on $X^\top X$ only when the problem is known to be well conditioned. Never form an explicit inverse.

### Penalizing the intercept and unscaled features

The ridge penalty $\lambda \lVert \mathbf{w} \rVert^2$ treats all coordinates alike. Penalizing the intercept makes the fit depend on where the origin of $\mathbf{y}$ is, so the intercept is normally excluded (or the data are centered). The penalty also depends on feature units: measuring a feature in millimetres instead of metres multiplies its coefficient by $10^{-3}$ and makes it essentially unpenalized. Standardize features before fitting a penalized model, and fit the scaling on the training split only.

### Remember that the likelihood is a model

All the guarantees above are conditional on the model. If the noise variance depends on $\mathbf{x}$ (heteroscedasticity), least squares is still unbiased but no longer the MLE, and its usual standard errors are wrong. Heavy-tailed noise or a few gross outliers can dominate a squared loss. A well-calibrated logistic model also requires the log-odds to be roughly linear in the chosen features. Residual plots and held-out log-likelihood are the cheap checks; the noise model is a hypothesis to test, not a fact.

### MAP is not the full posterior

Ridge and lasso return a single point. The Gaussian-prior model has a Gaussian posterior with a closed-form covariance, $\big(\sigma^{-2} X^\top X + \tau^{-2} I\big)^{-1}$, that quantifies uncertainty in $\mathbf{w}$ [@bishop2006prml, Sec. 3.3]. Using the MAP estimate as if it were exact discards that information, which matters for small data sets and for decisions that depend on uncertainty.

## Key takeaways

- Least squares is the maximum likelihood estimator under independent Gaussian noise; the squared loss follows from the noise model.
- The normal equations $X^\top X \hat{\mathbf{w}} = X^\top \mathbf{y}$ say the residual is orthogonal to the column space of $X$; solve them with QR or SVD, not an explicit inverse.
- Ridge regression is MAP estimation with a Gaussian prior, with $\lambda = \sigma^2/\tau^2$; in the SVD basis it shrinks low-variance directions most.
- Logistic regression is maximum likelihood for a Bernoulli model with a linear log-odds; its NLL is the cross-entropy, its gradient is $X^\top(\mathbf{p} - \mathbf{t})$ and its Hessian is $X^\top S X$.
- Both NLLs are convex, so any stationary point is global; a ridge penalty makes them strongly convex with a unique solution.
- On linearly separable data the unregularized logistic MLE does not exist and gradient descent drifts to infinity along the max-margin direction; regularize.

## Further reading

- Bishop, *Pattern Recognition and Machine Learning*, chapters 3 and 4, for the Bayesian treatment, the evidence approximation for choosing $\lambda$, and IRLS [@bishop2006prml].
- Hastie, Tibshirani and Friedman, *The Elements of Statistical Learning*, chapter 3, for subset selection, ridge, lasso and the SVD view of shrinkage [@hastie2009esl].
- Murphy, *Probabilistic Machine Learning: An Introduction*, chapters 10 and 11, for a modern treatment with code [@murphy2022pml].
- Goodfellow, Bengio and Courville, *Deep Learning*, section 5.5, for maximum likelihood as the default training principle of neural networks [@goodfellow2016deep]. The same cross-entropy reappears in [Backpropagation from Scratch](/content/posts/backpropagation-from-scratch).
- Next in this series: [PCA and SVD: The Geometry of Dimensionality Reduction](/content/posts/pca-svd-geometry). For vocabulary, see the [ML, RL and OR glossary](/content/posts/ml-rl-or-glossary).
