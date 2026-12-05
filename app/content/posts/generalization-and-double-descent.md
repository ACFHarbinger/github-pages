---
title: "Generalization, Regularization and Double Descent"
date: "2026-12-02"
category: "Deep Learning"
tags: ["Deep Learning", "Machine Learning", "Statistics"]
excerpt: "The bias-variance decomposition derived step by step, what L2 and dropout actually penalise, how gradient descent regularises implicitly, why networks can memorise random labels, and the double-descent curve beyond the interpolation threshold."
status: published
series: deep-learning-from-first-principles
seriesOrder: 4
bibliography: ["deep-learning.bib"]
kind: explainer
difficulty: intermediate
---

## The puzzle

A model is trained to make the **training** loss small, but what matters is how well it does on new data. The difference between the two is the *generalisation gap*. The classical account comes from statistics: a model that is too simple cannot fit the signal (high bias); a model that is too flexible fits the noise (high variance); the best model sits at the bottom of a U-shaped test-error curve [@geman1992neural; @hastie2009elements]. Regularisation (penalties, early stopping, smaller models) moves you toward that sweet spot.

Modern deep networks seem to break this account. They often have far more parameters than training examples, are trained until they fit the training set almost perfectly, and still generalise well. Zhang et al. sharpened the puzzle: the same networks that generalise on real labels can also fit *completely random* labels [@zhang2017understanding]. Belkin et al. then proposed a way to reconcile the two pictures, the **double-descent** curve, in which test error rises toward the point where the model can just interpolate the data and then falls again as capacity keeps growing [@belkin2019reconciling].

This post builds up the pieces in order: the bias-variance decomposition with a full derivation, what explicit regularisers do, implicit regularisation by the optimiser, the memorisation experiments, and double descent, with small NumPy experiments that reproduce each effect.

## Setup and notation

Data are pairs $(x, y)$ drawn i.i.d. from a distribution $\mathcal{D}$, with

$$
y = f(x) + \varepsilon, \qquad \mathbb{E}[\varepsilon \mid x] = 0, \qquad \operatorname{Var}(\varepsilon \mid x) = \sigma^2.
$$

A learning algorithm takes a training set $S = \{(x_i, y_i)\}_{i=1}^{n}$ and returns a predictor $\hat f_S$. The **test risk** (expected squared error) at a fixed input $x$ is $\mathbb{E}_{S, \varepsilon}\big[(y - \hat f_S(x))^2\big]$, where the expectation is over both the random training set and the fresh noise in the test label. Write $\bar f(x) = \mathbb{E}_S[\hat f_S(x)]$ for the *average prediction* over training sets.

## The bias-variance decomposition

> [!THEOREM]
> For squared loss, at every input $x$,
> $$
> \mathbb{E}_{S,\varepsilon}\big[(y - \hat f_S(x))^2\big] = \underbrace{\sigma^2}_{\text{noise}} + \underbrace{\big(f(x) - \bar f(x)\big)^2}_{\text{bias}^2} + \underbrace{\mathbb{E}_S\big[(\hat f_S(x) - \bar f(x))^2\big]}_{\text{variance}}.
> $$

> [!PROOF]
> Fix $x$ and drop it from the notation. Write $\hat f = \hat f_S(x)$. Insert $f$ and split:
> $$
> \begin{aligned}
> \mathbb{E}\big[(y - \hat f)^2\big]
> &= \mathbb{E}\big[(\varepsilon + f - \hat f)^2\big] \\
> &= \mathbb{E}[\varepsilon^2] + 2\,\mathbb{E}\big[\varepsilon (f - \hat f)\big] + \mathbb{E}\big[(f - \hat f)^2\big] \\
> &= \sigma^2 + 0 + \mathbb{E}\big[(f - \hat f)^2\big].
> \end{aligned}
> $$
> The cross term vanishes because the test noise $\varepsilon$ is independent of the training set $S$ (and hence of $\hat f$) and has mean zero. Now insert $\bar f$ into the remaining term:
> $$
> \begin{aligned}
> \mathbb{E}_S\big[(f - \hat f)^2\big]
> &= \mathbb{E}_S\big[(f - \bar f + \bar f - \hat f)^2\big] \\
> &= (f - \bar f)^2 + 2 (f - \bar f)\, \mathbb{E}_S\big[\bar f - \hat f\big] + \mathbb{E}_S\big[(\bar f - \hat f)^2\big] \\
> &= (f - \bar f)^2 + 0 + \mathbb{E}_S\big[(\hat f - \bar f)^2\big],
> \end{aligned}
> $$
> since $f - \bar f$ is a constant once $x$ is fixed and $\mathbb{E}_S[\hat f] = \bar f$ by definition. Averaging over $x \sim \mathcal{D}$ gives the same decomposition for the overall test risk.

The noise term is irreducible. Bias measures how far the *average* model is from the truth, which is a property of the model class. Variance measures how much the model changes when the training set changes. Geman, Bienenstock and Doursat brought this decomposition to neural networks and stressed the trade-off: flexible estimators reduce bias but pay in variance [@geman1992neural].

### Checking it by simulation

The script below fits polynomials of increasing degree to 20 noisy samples of $\sin(2\pi x)$, draws 2,000 independent training sets, and estimates each term by Monte Carlo. The last two columns check that the three terms add up to the directly measured test error.

```python title="bias_variance.py"
import numpy as np

rng = np.random.default_rng(0)
f = lambda x: np.sin(2 * np.pi * x)          # true regression function
sigma, n, trials = 0.3, 20, 2000             # noise std, train size, datasets
x_test = np.linspace(0, 1, 200)

print(f"{'degree':>6} | {'bias^2':>7} {'variance':>8} {'noise':>6} | "
      f"{'sum':>6} {'MC test MSE':>11}")
for degree in (0, 1, 3, 5, 7):
    preds, mse = np.empty((trials, x_test.size)), 0.0
    for t in range(trials):                  # fresh training set each trial
        x = rng.uniform(0, 1, n)
        y = f(x) + sigma * rng.standard_normal(n)
        coef = np.polyfit(x, y, degree)
        preds[t] = np.polyval(coef, x_test)
        y_test = f(x_test) + sigma * rng.standard_normal(x_test.size)
        mse += np.mean((y_test - preds[t]) ** 2) / trials
    mean_pred = preds.mean(0)
    bias2 = np.mean((mean_pred - f(x_test)) ** 2)
    var = np.mean(preds.var(0))
    print(f"{degree:>6} | {bias2:7.4f} {var:8.4f} {sigma**2:6.3f} | "
          f"{bias2 + var + sigma**2:6.3f} {mse:11.3f}")
```

```text
degree |  bias^2 variance  noise |    sum MC test MSE
     0 |  0.4975   0.0274  0.090 |  0.615       0.615
     1 |  0.2004   0.0348  0.090 |  0.325       0.325
     3 |  0.0050   0.0341  0.090 |  0.129       0.129
     5 |  0.0003   0.9381  0.090 |  1.028       1.029
     7 |  0.0176  68.4820  0.090 | 68.590      68.583
```

This is the textbook U. Bias falls steadily as the degree grows, variance explodes once the model has enough freedom to chase noise (mostly through wild extrapolation near the edges of $[0, 1]$, where samples are sparse), and degree 3 is the sweet spot for this sample size.

## Explicit regularisation

### L2 penalties and weight decay

Ridge regression adds $\lambda \lVert w \rVert_2^2$ to the least-squares objective. With design matrix $X \in \mathbb{R}^{n \times p}$ and thin SVD $X = U \operatorname{diag}(s) V^\top$, the minimiser is

$$
\begin{aligned}
\hat w_\lambda
&= (X^\top X + \lambda I)^{-1} X^\top y \\
&= V \operatorname{diag}\!\left( \frac{s_i}{s_i^2 + \lambda} \right) U^\top y.
\end{aligned}
$$

Each singular direction is shrunk by a factor $s_i^2/(s_i^2 + \lambda)$ relative to plain least squares. Directions with large singular values (well determined by the data) are barely touched. Directions with small $s_i$, where the unregularised solution would divide by a tiny number and amplify noise, are suppressed. The same penalty is the negative log of a Gaussian prior on $w$, so ridge is the MAP estimate under that prior (see [Regression as Maximum Likelihood](/content/posts/regression-as-maximum-likelihood)).

In neural networks the penalty appears as **weight decay**: the update $w \leftarrow (1 - \eta\lambda) w - \eta \nabla \mathcal{L}(w)$ shrinks weights toward zero at every step. Krogh and Hertz analysed it for linear networks and showed it suppresses irrelevant weight components [@krogh1991simple]. For plain SGD, weight decay and an L2 term in the loss are the same thing up to rescaling by the learning rate. Loshchilov and Hutter point out that this equivalence fails for adaptive methods such as Adam, because the L2 gradient gets divided by the per-parameter adaptive scale. They propose *decoupling* the decay from the gradient step (AdamW) and report that this substantially improves Adam's generalisation on image classification [@loshchilov2019decoupled]. For the optimiser details, see [First-Order Methods: from Gradient Descent to Adam](/content/posts/first-order-methods-gd-to-adam).

### Dropout, and why it is an adaptive L2 penalty

Dropout randomly zeroes units during training [@srivastava2014dropout]. In the common "inverted" form, each input $j$ is multiplied by $m_j / q$ with $m_j \sim \operatorname{Bernoulli}(q)$, where $q$ is the keep probability. The scaling makes $\mathbb{E}[m_j/q] = 1$, so the network needs no rescaling at test time.

For linear regression, the expected dropout loss can be computed in closed form. For one example, with $\tilde m_j = m_j/q$, so that $\mathbb{E}[\tilde m_j] = 1$ and $\operatorname{Var}(\tilde m_j) = (1-q)/q$,

$$
\begin{aligned}
\mathbb{E}_m\Big[\big(y - \textstyle\sum_j x_j \tilde m_j w_j\big)^2\Big]
&= \Big(y - \mathbb{E}_m\big[\textstyle\sum_j x_j \tilde m_j w_j\big]\Big)^2 + \operatorname{Var}_m\Big(\textstyle\sum_j x_j \tilde m_j w_j\Big) \\
&= (y - x^\top w)^2 + \sum_j x_j^2 w_j^2 \operatorname{Var}(\tilde m_j) \\
&= (y - x^\top w)^2 + \frac{1-q}{q} \sum_j x_j^2 w_j^2,
\end{aligned}
$$

using $\mathbb{E}[Z^2] = (\mathbb{E}Z)^2 + \operatorname{Var}(Z)$ and the independence of the masks. Summing over the training set,

$$
\mathbb{E}_m\big[\mathcal{L}_{\text{dropout}}(w)\big] = \lVert y - X w \rVert_2^2 + \frac{1-q}{q} \sum_{j} \big(X^\top X\big)_{jj}\, w_j^2.
$$

In expectation, dropout on a linear model is ridge regression in which each weight's penalty is scaled by the energy of its feature. Srivastava et al. derive the same result in their parameterisation [@srivastava2014dropout]. In deep networks the equivalence is only approximate, since the masks interact through the nonlinearities. Srivastava et al. also give the intuition that dropout trains an exponential number of "thinned" sub-networks with shared weights and averages them at test time.

## Implicit regularisation

Many training procedures regularise without any explicit penalty. Neyshabur, Tomioka and Srebro argued from experiments that some form of capacity control other than network size must be at work in deep learning, and suggested that the optimiser itself supplies it as an implicit bias [@neyshabur2015search].

The cleanest example is linear. With more unknowns than equations ($p > n$), the system $Xw = y$ has infinitely many solutions. Gradient descent on $\tfrac{1}{2}\lVert Xw - y\rVert^2$ started from $w_0 = 0$ produces iterates $w_{t+1} = w_t - \eta X^\top (X w_t - y)$. Every update lies in the row space of $X$, so $w_t$ never leaves it. The only interpolating solution inside the row space is the **minimum-norm** solution $w^\star = X^{+} y$, where $X^{+}$ is the pseudo-inverse. Gradient descent therefore picks the smallest-norm interpolant without ever being told to.

```python title="implicit.py"
import numpy as np

rng = np.random.default_rng(1)
n, p = 30, 200                                   # fewer equations than unknowns
X, y = rng.standard_normal((n, p)), rng.standard_normal(n)

w_star = np.linalg.pinv(X) @ y                   # minimum-norm interpolant
w_other = w_star + (np.eye(p) - np.linalg.pinv(X) @ X) @ rng.standard_normal(p)

w = np.zeros(p)                                  # gradient descent from zero
lr = 1.0 / np.linalg.norm(X, 2) ** 2
for _ in range(5000):
    w -= lr * X.T @ (X @ w - y)

for name, v in [("GD from 0", w), ("min-norm", w_star), ("other interp.", w_other)]:
    print(f"{name:>13}: train MSE {np.mean((X @ v - y) ** 2):.1e}, "
          f"||w|| = {np.linalg.norm(v):.3f}")
print(f"||w_GD - w_min-norm|| = {np.linalg.norm(w - w_star):.1e}")
```

```text
    GD from 0: train MSE 1.5e-33, ||w|| = 0.449
     min-norm: train MSE 7.5e-30, ||w|| = 0.449
other interp.: train MSE 3.1e-28, ||w|| = 12.655
||w_GD - w_min-norm|| = 1.2e-15
```

All three vectors fit the training data exactly, but gradient descent lands on the minimum-norm one to machine precision. For classification the analogous result is due to Soudry et al.: gradient descent on unregularised logistic regression over linearly separable data converges *in direction* to the hard-margin SVM solution. The convergence is only logarithmic, which helps explain why continuing to train after the training error reaches zero can still change the model [@soudry2018implicit]. (For the max-margin view, see [Kernel Methods and SVMs](/content/posts/kernel-methods-and-svms).) Characterising the implicit bias of SGD in deep nonlinear networks is still largely open.

## Memorisation: rethinking generalisation

Zhang et al. ran a simple experiment with large consequences [@zhang2017understanding]. They trained standard image-classification networks on CIFAR-10 and ImageNet with the labels replaced by random ones, so there was nothing to learn. The networks still reached zero training error, and according to the paper, training on random labels took only a small constant factor longer than on true labels. The result was qualitatively the same with explicit regularisation switched on, and even when the images were replaced by random noise. They complement this with a construction: a two-layer ReLU network with $2n + d$ weights can represent any labelling of $n$ points in $d$ dimensions.

The consequence is that any explanation of generalisation based only on the *hypothesis class* (parameter counts, VC dimension, Rademacher complexity of the whole class) cannot explain why these networks generalise on real data, because the same class can fit noise. Whatever separates the good solution from the memorising one has to come from the interaction of data, architecture and optimiser. That points back to implicit regularisation.

> [!NOTE]
> Zhang et al. do not claim that regularisation is useless. Their finding is that explicit regularisation is neither necessary nor sufficient to explain the generalisation they observe: it can improve test accuracy, but models trained without it still generalise well [@zhang2017understanding].

## Double descent

### The curve

Belkin et al. proposed a unified **double-descent** risk curve [@belkin2019reconciling]. As capacity increases:

1. In the **under-parameterised regime** the classical U-shape appears.
2. Near the **interpolation threshold**, where the model first becomes able to fit the training data exactly, test error peaks.
3. In the **over-parameterised regime** beyond it, test error *falls again*, often below the classical minimum.

They report this pattern for random Fourier feature models, fully connected networks and decision-tree ensembles. Nakkiran et al. found double descent in modern deep networks (CNNs, ResNets and Transformers) as a function of model width, and also as a function of the number of training **epochs** [@nakkiran2020deep]. They define the *effective model complexity* of a training procedure as the largest number of samples on which it reaches approximately zero training error, and conjecture that the peak occurs when this number is close to the training-set size. One consequence they report is *sample-wise non-monotonicity*: in some regimes, more training data makes test performance worse. They also note that all forms of double descent appear most strongly when the training labels contain noise.

### A minimal reproduction

The script below uses a random-features model: a frozen random ReLU layer maps 20-dimensional inputs to $p$ features, and only a linear read-out is fitted, either with minimum-norm least squares (the limit of gradient descent from zero, as shown above) or with ridge. The target is a noisy linear function and $n = 100$. Each entry is the median over 20 independent draws.

```python title="double_descent.py"
import numpy as np

rng = np.random.default_rng(0)
d, n, n_test, sigma = 20, 100, 1000, 0.5
beta = rng.standard_normal(d) / np.sqrt(d)            # true linear teacher
lams = (0.0, 1e-2, 1e-1, 1.0, 10.0)                   # 0.0 = minimum-norm fit

def sample(m):
    X = rng.standard_normal((m, d))
    return X, X @ beta + sigma * rng.standard_normal(m)

def test_errors(F, y, F_test, y_test):
    """Test MSE for each ridge penalty, all from one thin SVD of F."""
    U, s, Vt = np.linalg.svd(F, full_matrices=False)
    s = np.where(s > 1e-10 * s[0], s, 0.0)            # drop null directions
    Uy, out = U.T @ y, []
    for lam in lams:                                  # w = V diag(s/(s^2+lam)) U^T y
        shrink = np.divide(s, s**2 + lam, out=np.zeros_like(s), where=s > 0)
        w = Vt.T @ (shrink * Uy)
        out.append(np.mean((F_test @ w - y_test) ** 2))
    return out

print(f"{'features p':>10} | {'min-norm test MSE':>17} | {'best ridge test MSE':>19}")
for p in (10, 50, 80, 95, 100, 105, 120, 200, 400, 1600):
    errs = []
    for _ in range(20):                               # 20 independent draws
        X, y = sample(n); Xt, yt = sample(n_test)
        W = rng.standard_normal((d, p)) / np.sqrt(d)  # random first layer, frozen
        errs.append(test_errors(np.maximum(X @ W, 0), y, np.maximum(Xt @ W, 0), yt))
    med = np.median(errs, axis=0)                     # median over draws
    print(f"{p:>10} | {med[0]:17.3f} | {med[1:].min():19.3f}")
```

```text
features p | min-norm test MSE | best ridge test MSE
        10 |             0.892 |               0.851
        50 |             0.682 |               0.499
        80 |             1.479 |               0.419
        95 |             7.595 |               0.422
       100 |            82.849 |               0.415
       105 |             6.234 |               0.410
       120 |             1.882 |               0.411
       200 |             0.773 |               0.391
       400 |             0.563 |               0.414
      1600 |             0.463 |               0.424
```

The minimum-norm column shows the full double-descent shape: a dip around $p = 50$, a sharp peak at $p = n = 100$, then a second descent, ending at $p = 1600$ below the first minimum. The ridge column picks the best penalty from a small grid *using test error*, which is an oracle and not a legitimate model-selection procedure. It serves only to show what optimal tuning can achieve, and it removes the peak.

### Why the peak happens

The SVD formula explains it. The minimum-norm solution is $\hat w = V \operatorname{diag}(1/s_i)\, U^\top y$ over the non-zero singular values. The noise in $y$ is amplified by $1/s_i$ along each direction. For a random $n \times p$ feature matrix, the smallest non-zero singular value is bounded away from zero when $p$ is far from $n$, but tends toward zero as $p \to n$. A square random matrix is nearly singular. At the threshold, the model has exactly enough freedom to fit every training point, including the noise, and only one way to do it, through enormous coefficients. Past the threshold there are many interpolants, and the minimum-norm one spreads the fit across many directions with small coefficients, which is a form of averaging.

For isotropic linear features, Hastie et al. give the exact asymptotic risk of the minimum-norm estimator as $n, p \to \infty$ with $p/n \to \gamma$, signal strength $\lVert \beta \rVert_2^2 = r^2$, and noise variance $\sigma^2$ [@hastie2022surprises]:

$$
R(\gamma) \to
\begin{cases}
\sigma^2 \dfrac{\gamma}{1 - \gamma}, & \gamma < 1, \\[2ex]
r^2 \left(1 - \dfrac{1}{\gamma}\right) + \sigma^2 \dfrac{1}{\gamma - 1}, & \gamma > 1.
\end{cases}
$$

Both branches diverge as $\gamma \to 1$, which is the interpolation peak. For $\gamma > 1$ the variance term $\sigma^2/(\gamma-1)$ decays, while a bias term $r^2(1 - 1/\gamma)$ appears because the estimator cannot recover the component of $\beta$ outside the row space. Belkin, Hsu and Xu give similarly precise analyses of the risk curve for least-squares/least-norm predictors in two simple data models [@belkin2020two].

### Regularisation and the peak

Nakkiran et al. prove that for certain isotropic linear regression models, optimally tuned $\ell_2$ regularisation gives test risk that is *monotone* in both sample size and model size, and demonstrate empirically that it can mitigate double descent in more general models, including neural networks [@nakkiran2021optimal]. The ridge column above is a small instance of this. *Interpretation:* the peak is best seen as a symptom of under-regularised interpolation near a critical ratio, not a law that bigger models must pass through.

## Pitfalls

- **Treating the bias-variance decomposition as a law about parameter counts.** The decomposition is an identity for squared loss. The trade-off it suggests (more capacity means more variance) is an empirical regularity that double descent shows can fail.
- **Confusing L2 and weight decay under Adam.** They are different algorithms [@loshchilov2019decoupled]. Check which one your framework's `weight_decay` argument implements.
- **Forgetting dropout's train/test switch.** With inverted dropout, no rescaling is needed at evaluation. Leaving dropout active during evaluation gives noisy, biased predictions.
- **Tuning on the test set.** The oracle ridge column above is fine for a demonstration but would be data leakage in a real study. Use a validation split or cross-validation.
- **Reading too much into one curve.** In Nakkiran et al., the peaks are most prominent with label noise [@nakkiran2020deep]. With clean data and good regularisation, many practical models show only a mild bump or none.
- **Over-claiming theory.** Exact double-descent formulas exist for linear and random-features models. For deep networks, explanations of generalisation remain partial and are an open research area.

## Key takeaways

- For squared loss, expected test error is exactly noise plus squared bias plus variance. The proof needs only two "add and subtract" steps and the independence of test noise.
- Ridge shrinks each singular direction by $s_i^2/(s_i^2 + \lambda)$. Dropout on a linear model is, in expectation, ridge with per-feature penalty $\tfrac{1-q}{q}(X^\top X)_{jj}$.
- Gradient descent from zero on under-determined least squares converges to the minimum-norm interpolant. On separable logistic regression it converges in direction to the max-margin solution.
- Networks that generalise can also fit random labels [@zhang2017understanding], so explanations based only on the hypothesis class are insufficient.
- Test error can peak at the interpolation threshold and fall again as capacity grows. The peak comes from noise amplified by near-zero singular values, and optimally tuned regularisation can remove it.

## Further reading

- Hastie, Tibshirani and Friedman [@hastie2009elements], Chapter 7, for the classical theory of model assessment and the bias-variance trade-off.
- Geman, Bienenstock and Doursat [@geman1992neural] for the original neural-network treatment.
- Srivastava et al. [@srivastava2014dropout], Krogh and Hertz [@krogh1991simple], and Loshchilov and Hutter [@loshchilov2019decoupled] for explicit regularisers.
- Neyshabur, Tomioka and Srebro [@neyshabur2015search] and Soudry et al. [@soudry2018implicit] for implicit regularisation.
- Zhang et al. [@zhang2017understanding] for the memorisation experiments.
- Belkin et al. [@belkin2019reconciling; @belkin2020two], Hastie et al. [@hastie2022surprises], and Nakkiran et al. [@nakkiran2020deep; @nakkiran2021optimal] for double descent.
- Prince [@prince2023understanding], Chapters 8 and 9, for a textbook treatment that includes double descent.
- In this series: [Why Deep Networks Train](/content/posts/why-deep-networks-train) covers the optimisation side, and [Generative Models from First Principles](/content/posts/generative-models-vae-gan-diffusion) is next. Related: [PCA and the Geometry of the SVD](/content/posts/pca-svd-geometry) for the singular-value view used above, and [Kernel Methods and SVMs](/content/posts/kernel-methods-and-svms) for minimum-norm interpolation in feature space.
