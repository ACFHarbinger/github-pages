---
title: "Adversarial Training and Certified Robustness"
date: "2026-12-02"
category: "Robustness"
tags: ["Adversarial ML", "Robustness", "Deep Learning", "Mathematical Optimization"]
excerpt: "From the min-max formulation of adversarial training to TRADES and the robustness-accuracy trade-off, then to guarantees: interval bound propagation, a full derivation of the randomized-smoothing certificate, and how AutoAttack and RobustBench keep empirical claims honest."
status: published
series: adversarial-ml-and-generative-ai
seriesOrder: 2
bibliography: ["adversarial-ml.bib"]
kind: explainer
difficulty: advanced
---

## Two kinds of robustness claim

The [previous post](/content/posts/adversarial-examples-fgsm-pgd) derived FGSM and PGD and ended on an uncomfortable point: robust accuracy measured with an attack is only an **upper bound** on true robust accuracy. A defence can look strong just because the attack failed. This post covers the two ways the field has responded.

1. **Empirical defences**, above all *adversarial training*, make models genuinely harder to attack, and are judged by the strongest attacks available. Their claims are upper bounds that are only as good as the evaluation.
2. **Certified defences** prove that no perturbation in the threat model changes the prediction. Their claims are *lower bounds* on robust accuracy that hold against every attack, including ones not yet invented.

The useful mental picture is an interval. For a fixed model and threat model, certified accuracy $\le$ true robust accuracy $\le$ accuracy under the best known attack. Empirical work pushes the upper end down with better attacks. Certification pushes the lower end up with tighter proofs. Where the two meet, we know the truth.

Notation follows the previous post. $f_\theta$ is a classifier with logits in $\mathbb{R}^K$, $\mathcal{L}$ is cross-entropy, and $\mathcal{S}(x)$ is the perturbation set, usually $\{x' : \lVert x' - x \rVert_p \le \epsilon\}$ intersected with the valid input domain. Background on saddle-point problems is in [Lagrangian Duality and KKT](/content/posts/lagrangian-duality-and-kkt), and on stochastic gradient methods in [First-Order Methods: GD to Adam](/content/posts/first-order-methods-gd-to-adam).

## Adversarial training as robust optimisation

Madry et al. framed robust learning as a saddle-point problem [@madry2017towards]:

$$
\min_\theta \ \rho(\theta), \qquad \rho(\theta) = \mathbb{E}_{(x,y)\sim\mathcal{D}} \Big[ \max_{\delta \in \mathcal{S}(x) - x} \mathcal{L}(\theta, x + \delta, y) \Big].
$$

The inner maximisation is the attack problem. The outer minimisation trains the model to make even the worst case good. Ordinary training is the special case $\epsilon = 0$.

> [!DEFINITION]
> **Robust risk.** $\rho(\theta)$ above, the expected worst-case loss over the threat model. The corresponding 0-1 version, the fraction of points where some allowed perturbation causes an error, is the **robust error**, and one minus it is **robust accuracy**.

To minimise $\rho$ with SGD we need $\nabla_\theta$ of a maximum. Danskin's theorem gives it.

> [!THEOREM]
> **Danskin (informal).** Let $\phi(\theta) = \max_{\delta \in \Delta} \mathcal{L}(\theta, \delta)$ with $\Delta$ compact and $\mathcal{L}$ continuously differentiable in $\theta$. If the maximiser $\delta^\star(\theta)$ is unique, then $\phi$ is differentiable and $\nabla_\theta \phi(\theta) = \nabla_\theta \mathcal{L}(\theta, \delta^\star(\theta))$.

In words: to differentiate the worst-case loss, find the worst case, then differentiate the ordinary loss there, *treating the worst case as a constant*. No gradient flows through the attack. This is what justifies the standard algorithm:

$$
\begin{aligned}
&\text{for each minibatch } \{(x_i, y_i)\}_{i=1}^{B}: \\
&\qquad \tilde x_i \leftarrow \operatorname{PGD}_{\epsilon,\alpha,T}(\theta, x_i, y_i), \\
&\qquad \theta \leftarrow \theta - \eta \, \frac{1}{B} \sum_{i=1}^{B} \nabla_\theta \mathcal{L}(\theta, \tilde x_i, y_i).
\end{aligned}
$$

The theorem's assumptions fail for real networks: ReLUs are not continuously differentiable, the maximiser is rarely unique, and PGD returns only an approximate maximiser. Madry et al. nevertheless report that, in practice, the loss reached by PGD is consistently low after adversarial training, which suggests the inner problem is solved well enough for training to work [@madry2017towards]. They also report that robustness requires *capacity*: larger networks gain more from adversarial training. Intuitively, the robust decision boundary is more complicated than the standard one.

### The cost problem and two shortcuts

PGD with $T$ steps makes each training step about $T+1$ times as expensive as a standard step. Two lines of work reduce this cost. *Free* adversarial training reuses the backward pass. It replays each minibatch several times, using the input gradient from each parameter update to also update the perturbation [@shafahi2019free]. *Fast* adversarial training goes back to single-step FGSM, but starts from a random point in the ball [@wong2020fast]. Wong et al. also document a failure they call **catastrophic overfitting**: during single-step training, robustness against PGD can suddenly collapse to near zero even while robustness against FGSM stays high. The model has learned to mask its gradients against the specific one-step attack. They detect it by running a cheap PGD attack on a single training minibatch at the end of each epoch, and stop early if robust accuracy suddenly drops [@wong2020fast].

A related but slower phenomenon affects multi-step training too. Rice et al. report **robust overfitting**: after the first learning-rate decay, robust *test* accuracy often starts to decline while robust training accuracy keeps improving. Early stopping on a robust validation set recovers most of the gap [@rice2020overfitting]. For adversarial training, the checkpoint you pick matters as much as the method.

## The robustness-accuracy trade-off

Adversarially trained models usually have lower clean accuracy than standard models of the same size. Tsipras et al. show that this can be unavoidable rather than an artefact of training [@tsipras2018robustness]. Their construction, paraphrased:

> [!EXAMPLE]
> Let $y \in \{-1, +1\}$ be uniform. Feature $x_1$ equals $y$ with probability $p > 1/2$ and $-y$ otherwise. It is *robust* (an $\epsilon < 1$ perturbation cannot flip its sign) but only moderately predictive. Features $x_2, \dots, x_{d+1}$ are i.i.d. $\mathcal{N}(\eta y, 1)$ with small $\eta$. Each is weakly correlated with $y$, but averaged together they predict $y$ almost perfectly when $d$ is large.

A standard classifier averages the weak features and gets near-perfect accuracy. But an $\ell_\infty$ adversary with $\epsilon \ge 2\eta$ can shift every weak feature from mean $\eta y$ to $-\eta y$, which flips the sign of their correlation with $y$. The paper proves that in this model any classifier with standard accuracy at least $1 - \delta$ has robust accuracy at most $\frac{p}{1-p}\delta$ against such an adversary [@tsipras2018robustness]. A robust classifier must rely on $x_1$ alone and accept accuracy $p$. The trade-off is a property of the *data distribution*: the most predictive features are not robust. This matches the "non-robust features" view of Ilyas et al. [@ilyas2019adversarial].

### TRADES: making the trade-off explicit

Zhang et al. decompose the robust error of a binary classifier into two parts [@zhang2019theoretically]. Write $\mathcal{R}_{\text{rob}}$ for the probability that some allowed perturbation of $x$ is misclassified, $\mathcal{R}_{\text{nat}}$ for the ordinary error, and $\mathcal{R}_{\text{bdy}}$ for the probability that $x$ is correctly classified but lies within $\epsilon$ of the decision boundary. Then

$$
\mathcal{R}_{\text{rob}}(f) = \mathcal{R}_{\text{nat}}(f) + \mathcal{R}_{\text{bdy}}(f).
$$

The first term asks for accuracy. The second asks for points to be far from the boundary. Using classification-calibrated surrogate losses, they derive a differentiable upper bound and turn it into the **TRADES** objective:

$$
\min_\theta \ \mathbb{E}_{(x,y)} \Big[ \mathcal{L}\big(f_\theta(x), y\big) + \beta \max_{x' \in \mathcal{S}(x)} \operatorname{KL}\!\big( p_\theta(\cdot \mid x) \,\Vert\, p_\theta(\cdot \mid x') \big) \Big].
$$

Here $p_\theta(\cdot \mid x)$ is the softmax output. The first term is ordinary cross-entropy on *clean* inputs. The second is a smoothness regulariser that penalises any change in the predicted distribution within the ball, with no reference to the label. The inner maximum is again solved with PGD, now ascending the KL term. The coefficient $\beta$ is a dial: $\beta = 0$ is standard training, and larger $\beta$ trades clean accuracy for robustness. Compared with Madry-style training, TRADES separates the two goals, and its decomposition gives a principled reason for doing so. The methodology was the basis of the first-place entry in the NeurIPS 2018 Adversarial Vision Challenge, as reported by [@zhang2019theoretically].

## Certified robustness

> [!DEFINITION]
> **Certificate.** A procedure that, given $f$, $x$ and $\epsilon$, either returns "certified", meaning $\hat y(x') = \hat y(x)$ for **every** $x' \in \mathcal{S}(x)$, or abstains. It is *sound* if it never certifies a point that has an adversarial example. It is *complete* if it certifies every point that has none. **Certified accuracy** is the fraction of test points that are both correct and certified.

Exact verification of ReLU networks is possible with mixed-integer programming or SMT solvers, but the problem is NP-hard in general and those methods scale poorly. Practical certified training instead uses *sound but incomplete* relaxations that are cheap enough to put inside a training loop. One option is linear-programming relaxations of the ReLU network [@wong2018provable]. This post covers the simplest relaxation and the most scalable probabilistic one.

### Interval bound propagation

Interval bound propagation (IBP) pushes an axis-aligned box through the network layer by layer [@gowal2018effectiveness]. It is convenient to represent a box by its centre $\mu$ and radius vector $r \ge 0$, so that the box is $\{z : |z - \mu| \le r\}$ coordinate-wise. The input box for an $\ell_\infty$ ball is $\mu_0 = x$, $r_0 = \epsilon \mathbf{1}$.

**Affine layer** $z \mapsto Wz + b$. For any $z$ in the box, write $z = \mu + u$ with $|u| \le r$. Then

$$
\begin{aligned}
Wz + b &= (W\mu + b) + Wu, \\
\big|(Wu)_j\big| &= \Big| \sum_k W_{jk} u_k \Big| \le \sum_k |W_{jk}|\, r_k = \big(|W| r\big)_j ,
\end{aligned}
$$

so the output lies in the box with $\mu' = W\mu + b$ and $r' = |W| r$, where $|W|$ is the element-wise absolute value. The bound is tight per coordinate, but it ignores correlations between coordinates, which is where looseness enters.

**Monotone activation** $\sigma$ such as ReLU. Since $\sigma$ is non-decreasing, the image of $[l, u]$ is exactly $[\sigma(l), \sigma(u)]$, so lower and upper bounds pass straight through.

Composing these gives bounds $\underline{z}_K \le z_K \le \overline{z}_K$ on the logits. The prediction $c$ is certified if the worst-case margin is positive: $\underline{z}_{K,c} - \max_{j \ne c} \overline{z}_{K,j} > 0$. Gowal et al. tighten this by folding the final "logit $c$ minus logit $j$" difference into the last affine layer before bounding, which avoids treating the two logits as independent. The cost of IBP is about two forward passes.

```python
import numpy as np

rng = np.random.default_rng(0)
# A small random ReLU network R^4 -> R^3 (3 class logits).
W1, b1 = rng.normal(size=(16, 4)), rng.normal(size=16)
W2, b2 = rng.normal(size=(3, 16)), rng.normal(size=3)

def net(x):
    return W2 @ np.maximum(W1 @ x + b1, 0) + b2

def ibp(x, eps):
    """Propagate the box [x-eps, x+eps] as (centre, radius)."""
    mu, r = x, np.full_like(x, eps)
    mu, r = W1 @ mu + b1, np.abs(W1) @ r            # affine layer
    lo, hi = np.maximum(mu - r, 0), np.maximum(mu + r, 0)   # ReLU is monotone
    mu, r = (hi + lo) / 2, (hi - lo) / 2
    mu, r = W2 @ mu + b2, np.abs(W2) @ r            # affine layer
    return mu - r, mu + r

x = rng.normal(size=4)
logits = net(x); c = int(np.argmax(logits))
print("logits:", np.round(logits, 2), "predicted class", c)
for eps in [0.001, 0.01, 0.05, 0.1]:
    lo, hi = ibp(x, eps)
    worst_margin = lo[c] - max(hi[j] for j in range(3) if j != c)
    # Empirical check: sample many points in the box and record the smallest margin.
    Z = x + rng.uniform(-eps, eps, size=(20000, 4))
    out = np.array([net(z) for z in Z])
    emp = (out[:, c] - np.delete(out, c, axis=1).max(1)).min()
    print(f"eps={eps:<5}  IBP lower bound on margin={worst_margin:7.3f}"
          f"  sampled min margin={emp:7.3f}  certified={worst_margin > 0}")
```

```text
logits: [ 0.07 -4.08  2.19] predicted class 2
eps=0.001  IBP lower bound on margin=  2.081  sampled min margin=  2.113  certified=True
eps=0.01   IBP lower bound on margin=  1.693  sampled min margin=  2.020  certified=True
eps=0.05   IBP lower bound on margin= -0.012  sampled min margin=  1.603  certified=False
eps=0.1    IBP lower bound on margin= -1.915  sampled min margin=  1.113  certified=False
```

The output shows both faces of a sound relaxation. Whenever IBP says "certified" it is right, since the sampled margins are never below its bound. But at $\epsilon = 0.05$ and $0.1$ it fails to certify a point that random sampling suggests is safe, because the box loses all correlation information and its radius grows with every layer. On an untrained random network the looseness compounds quickly. Gowal et al.'s observation is that **training through the bound** fixes much of this. If the loss is a mixture of the clean loss and the cross-entropy of the worst-case logits $\underline{z}_{K,y}$ and $\overline{z}_{K,j}$, and $\epsilon$ is ramped up slowly during training, the network adapts so that IBP becomes tight for it [@gowal2018effectiveness]. They report state-of-the-art verified accuracy on MNIST, CIFAR-10 and SVHN at the time.

### Randomized smoothing

Bound propagation must reason about every layer, so it scales with depth. Randomized smoothing reasons only about inputs and outputs, so it works with any architecture. Given a *base classifier* $f : \mathbb{R}^d \to \{1, \dots, K\}$, define the **smoothed classifier**

$$
g(x) = \arg\max_{c} \ \mathbb{P}_{\varepsilon \sim \mathcal{N}(0, \sigma^2 I)} \big[ f(x + \varepsilon) = c \big].
$$

The idea was introduced with a looser bound by Lecuyer et al. [@lecuyer2019certified]. Cohen, Rosenfeld and Kolter proved the tight $\ell_2$ certificate [@cohen2019certified].

> [!THEOREM]
> **Certificate (Cohen et al.).** Suppose $c_A \in \{1, \dots, K\}$ and $\underline{p_A}, \overline{p_B} \in [0,1]$ satisfy
> $\mathbb{P}[f(x+\varepsilon) = c_A] \ge \underline{p_A} \ge \overline{p_B} \ge \max_{c \ne c_A} \mathbb{P}[f(x+\varepsilon) = c]$. Then $g(x + \delta) = c_A$ for all $\lVert \delta \rVert_2 < R$, where
> $$
> R = \frac{\sigma}{2}\Big( \Phi^{-1}(\underline{p_A}) - \Phi^{-1}(\overline{p_B}) \Big),
> $$
> and $\Phi^{-1}$ is the inverse standard normal CDF.

With two classes, or with the simplifying bound $\overline{p_B} = 1 - \underline{p_A}$, the identity $\Phi^{-1}(1 - p) = -\Phi^{-1}(p)$ reduces this to $R = \sigma \Phi^{-1}(\underline{p_A})$, which requires $\underline{p_A} > 1/2$.

> [!PROOF]
> We prove the two-class form $R = \sigma \Phi^{-1}(p_A)$. Fix $\delta$ and compare the two Gaussians $X = x + \varepsilon$ and $Y = x + \delta + \varepsilon$. We need $\mathbb{P}[f(Y) = c_A] > 1/2$ for *every* base classifier $f$ consistent with $\mathbb{P}[f(X) = c_A] \ge p_A$.
>
> **Step 1, the worst case is a half-space.** Over all sets $A$ with $\mathbb{P}[X \in A] \ge p_A$, the one that minimises $\mathbb{P}[Y \in A]$ is a likelihood-ratio set $\{z : \mu_Y(z)/\mu_X(z) \le t\}$ by the Neyman-Pearson lemma. For two isotropic Gaussians with means $x$ and $x + \delta$, the log-likelihood ratio is $\big(\delta^\top (z - x) - \tfrac12\lVert\delta\rVert_2^2\big)/\sigma^2$, which is affine in $z$. So the worst-case set is a half-space $A^\star = \{z : \delta^\top (z - x) \le \beta\}$ whose normal points along $\delta$.
>
> **Step 2, compute both probabilities.** Project onto the unit vector $\delta / \lVert \delta \rVert_2$. Under $X$ the projection of $z - x$ is $\mathcal{N}(0, \sigma^2)$, and under $Y$ it is $\mathcal{N}(\lVert\delta\rVert_2, \sigma^2)$. Choose the threshold so that $\mathbb{P}[X \in A^\star] = p_A$ exactly:
> $$
> \begin{aligned} \mathbb{P}[X \in A^\star] &= \Phi\!\Big(\frac{\beta}{\sigma \lVert\delta\rVert_2}\Big) = p_A \ \Rightarrow\ \frac{\beta}{\lVert\delta\rVert_2} = \sigma \Phi^{-1}(p_A), \\ \mathbb{P}[Y \in A^\star] &= \Phi\!\Big(\frac{\beta/\lVert\delta\rVert_2 - \lVert\delta\rVert_2}{\sigma}\Big) = \Phi\!\Big(\Phi^{-1}(p_A) - \frac{\lVert\delta\rVert_2}{\sigma}\Big). \end{aligned}
> $$
>
> **Step 3, solve for the radius.** $\mathbb{P}[Y \in A^\star] > 1/2$ iff $\Phi^{-1}(p_A) - \lVert\delta\rVert_2/\sigma > 0$, that is $\lVert\delta\rVert_2 < \sigma\Phi^{-1}(p_A)$. Because $A^\star$ is the worst case, every other consistent $f$ does at least as well, so $g(x + \delta) = c_A$ for all such $\delta$. The general $K$-class statement follows the same way, comparing a worst-case set for $c_A$ with a best-case set for the runner-up. Cohen et al. also show that the bound is tight: a linear base classifier attains it [@cohen2019certified].

Three features of this result are worth absorbing. The radius depends on $f$ only through $p_A$, so the base classifier can be any network. The radius grows with $\sigma$, but a larger $\sigma$ also makes $f(x + \varepsilon)$ less accurate and lowers $p_A$, so $\sigma$ trades accuracy for radius. And the guarantee covers the **smoothed** classifier $g$, not the base network $f$.

#### Certifying in practice

$p_A$ cannot be computed exactly, so it is estimated by Monte Carlo with a one-sided confidence bound. The CERTIFY procedure of Cohen et al. uses a small sample to guess $c_A$ and a separate large sample of $n$ noisy copies to lower-bound $p_A$ with a Clopper-Pearson interval at level $1 - \alpha$. It abstains if the bound is at most $1/2$. The certificate then holds with probability at least $1 - \alpha$ over the sampling. The snippet uses a linear base classifier, so the exact answer, the distance to the decision boundary, is known:

```python
import math
import numpy as np
from statistics import NormalDist

def binom_sf(k, n, p):
    """P[Bin(n, p) >= k], summed in log space to avoid overflow."""
    logs = [math.lgamma(n + 1) - math.lgamma(i + 1) - math.lgamma(n - i + 1)
            + i * math.log(p) + (n - i) * math.log1p(-p) for i in range(k, n + 1)]
    m = max(logs)
    return math.exp(m) * sum(math.exp(v - m) for v in logs)

def clopper_pearson_lower(k, n, alpha):
    """One-sided (1-alpha) lower confidence bound on p from k successes in n trials."""
    if k == 0:
        return 0.0
    lo, hi = 1e-12, 1 - 1e-12
    for _ in range(50):                     # bisection: find p with P[Bin(n,p) >= k] = alpha
        mid = (lo + hi) / 2
        if binom_sf(k, n, mid) < alpha:
            lo = mid
        else:
            hi = mid
    return lo

# Base classifier on R^2: a fixed linear rule, so the exact answer is known.
w, b = np.array([1.0, 0.5]), -0.2
base = lambda Z: (Z @ w + b > 0).astype(int)

def certify(x, sigma, n0=100, n=10_000, alpha=0.001, rng=np.random.default_rng(0)):
    counts0 = np.bincount(base(x + sigma * rng.normal(size=(n0, 2))), minlength=2)
    cA = int(np.argmax(counts0))                    # guess the top class from a small sample
    k = int((base(x + sigma * rng.normal(size=(n, 2))) == cA).sum())
    pA = clopper_pearson_lower(k, n, alpha)        # fresh sample for the bound
    if pA <= 0.5:
        return None, 0.0                            # abstain
    return cA, sigma * NormalDist().inv_cdf(pA)     # radius R = sigma * Phi^{-1}(pA)

x = np.array([0.6, 0.0])
exact = (x @ w + b) / np.linalg.norm(w)             # true l2 distance to the boundary
for sigma in [0.1, 0.25, 0.5, 1.0]:
    c, R = certify(x, sigma)
    print(f"sigma={sigma:<4}  class={c}  certified radius={R:.3f}  (distance to boundary {exact:.3f})")
```

```text
sigma=0.1   class=1  certified radius=0.306  (distance to boundary 0.358)
sigma=0.25  class=1  certified radius=0.340  (distance to boundary 0.358)
sigma=0.5   class=1  certified radius=0.341  (distance to boundary 0.358)
sigma=1.0   class=1  certified radius=0.293  (distance to boundary 0.358)
```

For a linear base classifier the smoothed classifier is the same linear rule, and the exact $p_A$ is $\Phi(0.358/\sigma)$, so with infinite samples every row would certify the full $0.358$. Each certified radius falls short of that only because of finite sampling. At $\sigma = 0.1$ the exact $p_A = \Phi(3.58) \approx 0.9998$, and 9,998 of the 10,000 samples landed on the correct side. The radius is limited by the confidence bound, not by the geometry: the bound is $\underline{p_A} \approx 0.9989$, so $R = 0.1\,\Phi^{-1}(0.9989) \approx 0.306$. Even if every sample were correct, the Clopper-Pearson bound $\underline{p_A} = \alpha^{1/n}$ would cap the radius at $\sigma\Phi^{-1}(0.001^{1/10000}) \approx 0.32$. At $\sigma = 1$ the true $p_A \approx 0.64$ is close enough to $1/2$ that its estimate is noisy relative to its distance from $1/2$. The best $\sigma$ balances the two effects. On real data, a larger $\sigma$ also lowers base-classifier accuracy, so the base network is trained with Gaussian noise augmentation at the same $\sigma$.

As reported by [@cohen2019certified], smoothing gave an ImageNet classifier with 49% certified top-1 accuracy under $\ell_2$ perturbations of norm less than $0.5$. The authors note that no other certified defence had been shown feasible on ImageNet at the time. The limitations are real. The certificate is for $\ell_2$, and converting it to $\ell_\infty$ via $\lVert\delta\rVert_2 \le \sqrt{d}\lVert\delta\rVert_\infty$ loses a factor of $\sqrt{d}$. Prediction needs many forward passes per input. And the guarantee is probabilistic over the sampling, with failure probability $\alpha$.

## Keeping empirical claims honest: AutoAttack and RobustBench

Most deployed robust models are adversarially trained, not certified, so their quality rests on the evaluation. Croce and Hein identify the recurring failures as poorly tuned attack hyperparameters (especially step size) and gradient masking [@croce2020reliable]. Their **AutoAttack** ensemble combines two new PGD variants with two existing complementary attacks:

- **APGD-CE**: PGD with an automatic step-size schedule driven by progress checks, and momentum, so no step size has to be tuned.
- **APGD-T with the DLR loss**: a targeted variant using the *difference of logits ratio*, a margin loss that, unlike cross-entropy, is invariant to shifting and rescaling the logits.
- **FAB-T**: a targeted minimum-norm attack.
- **Square**: a score-based black-box attack that uses no gradients, which guards against gradient masking.

A point counts as robust only if it survives all four. Applied to over 50 published defences, AutoAttack gave lower robust accuracy than the original papers reported in all but one case, often by more than 10%, as reported by [@croce2020reliable].

**RobustBench** standardises the comparison [@croce2020robustbench]. It evaluates submitted models with AutoAttack on fixed $\ell_\infty$, $\ell_2$ and common-corruption tracks. It restricts the allowed models, for example by excluding randomised or test-time-adaptive defences that AutoAttack might under-evaluate, and it welcomes external adaptive evaluations. As reported in the paper, its leaderboard held evaluations of 120+ models, with 80+ available through a common library. A leaderboard number is still an upper bound. AutoAttack is a strong default, not a substitute for an adaptive attack designed for a new defence mechanism [@carlini2019evaluating].

## Pitfalls

- **Certified and empirical numbers are different quantities.** Comparing a certified accuracy with an AutoAttack accuracy is comparing a lower bound with an upper bound.
- **Threat models do not transfer.** A certificate for $\ell_2$ at radius $0.5$ says nothing about $\ell_\infty$ at $8/255$, rotations or corruptions.
- **Smoothing certifies $g$, not $f$.** Deploying the base network and quoting the smoothed certificate is wrong.
- **Watch for catastrophic and robust overfitting.** Monitor PGD accuracy during adversarial training (Wong et al. use a single training minibatch) and select checkpoints on robust validation accuracy [@wong2020fast; @rice2020overfitting].
- **Robust accuracy must be zero at large $\epsilon$.** If it plateaus above zero once $\epsilon$ is big enough to change the true class, the evaluation is broken [@carlini2019evaluating].

## Key takeaways

- Adversarial training minimises the **robust risk**, a min-max objective. Danskin's theorem justifies training on PGD examples without backpropagating through the attack [@madry2017towards].
- Single-step training is cheap but fragile (catastrophic overfitting), and multi-step training suffers **robust overfitting**. Early stopping on robust validation accuracy is part of the method.
- A robustness-accuracy trade-off can be intrinsic to the data distribution [@tsipras2018robustness]. TRADES makes it explicit as clean loss plus $\beta$ times a worst-case KL smoothness term [@zhang2019theoretically].
- **IBP** propagates centre and radius ($\mu' = W\mu + b$, $r' = |W|r$). It is sound and cheap, it is loose on arbitrary networks, and it becomes tight when the network is trained through it [@gowal2018effectiveness].
- **Randomized smoothing** certifies an $\ell_2$ radius $R = \sigma\Phi^{-1}(\underline{p_A})$ in the two-class case. The radius comes from a Neyman-Pearson argument that is tight for linear classifiers [@cohen2019certified].
- Empirical robustness claims should be checked with AutoAttack and an adaptive attack, and compared on RobustBench-style protocols [@croce2020reliable; @croce2020robustbench].

## Further reading

- Madry et al. [@madry2017towards] for the robust-optimisation view, and Wong et al. [@wong2020fast] and Rice et al. [@rice2020overfitting] for the practical training details.
- Tsipras et al. [@tsipras2018robustness] and Zhang et al. [@zhang2019theoretically] on the trade-off.
- Wong and Kolter [@wong2018provable] for convex-relaxation certificates, Gowal et al. [@gowal2018effectiveness] for IBP, and Cohen et al. [@cohen2019certified] for randomized smoothing.
- Croce and Hein [@croce2020reliable] and RobustBench [@croce2020robustbench] for evaluation.
- Previous in this series: [Adversarial Examples 101](/content/posts/adversarial-examples-fgsm-pgd). Next: [Threat Models for Generative AI](/content/posts/threat-models-for-generative-ai). For why large networks are trainable at all, see [Why Deep Networks Train](/content/posts/why-deep-networks-train).

::demo{id="adversarial-fgsm-pgd"}

The demo above perturbs inputs to a tiny classifier and walks through how robustness evaluation works. Where it reports accuracy under attack, read it as an upper bound on robust accuracy, the end of the interval that this post's evaluation tools exist to tighten.
