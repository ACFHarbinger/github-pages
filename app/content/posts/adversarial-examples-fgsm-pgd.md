---
title: "Adversarial Examples 101: FGSM and PGD, Derived"
date: "2026-12-02"
category: "Adversarial ML"
tags: ["Adversarial ML", "Robustness", "Deep Learning", "Mathematical Optimization"]
excerpt: "Where adversarial examples come from, why a linear model in high dimension is already fragile, and how FGSM and PGD fall out of a first-order Taylor expansion and projected gradient ascent. Includes threat models and the evaluation mistakes that make defences look stronger than they are."
status: published
series: adversarial-ml-and-generative-ai
seriesOrder: 1
bibliography: ["adversarial-ml.bib"]
kind: derivation
difficulty: intro
---

## Why this is worth deriving

A classifier that is right 99% of the time on a test set can still be wrong on almost every test point once someone is allowed to nudge each input a little. Szegedy et al. reported this in 2013: an image the network classifies correctly can be pushed to a wrong label by a perturbation too small for a person to notice, found by maximising the network's prediction error [@szegedy2013intriguing]. They also found that the same perturbation often fools a *different* network trained on a different subset of the data. Those perturbed inputs are now called **adversarial examples**.

This post builds the two workhorse attacks, the **Fast Gradient Sign Method (FGSM)** [@goodfellow2014explaining] and **Projected Gradient Descent (PGD)** [@madry2017towards], from first principles. Each is a short derivation: FGSM is the exact maximiser of a linearised loss over an $\ell_\infty$ ball, and PGD is projected gradient ascent on the true loss over the same ball. Understanding the derivations matters for defence more than for attack. An attack is the measuring instrument of robustness evaluation. If you do not know what it optimises, you cannot tell when it has silently failed, which is the most common way robustness claims go wrong [@athalye2018obfuscated; @carlini2019evaluating].

Everything here runs on synthetic data with a few dozen lines of NumPy. The follow-up post, [Adversarial Training and Certified Robustness](/content/posts/adversarial-training-and-certified-robustness), turns the attacks into defences and certificates. Background on gradients is in [Backpropagation from Scratch](/content/posts/backpropagation-from-scratch), and on projected and first-order methods in [First-Order Methods: GD to Adam](/content/posts/first-order-methods-gd-to-adam).

## Notation and the threat model

Let $f_\theta : \mathbb{R}^d \to \mathbb{R}^K$ be a classifier with parameters $\theta$ that maps an input $x$ to $K$ logits, and let $\mathcal{L}(\theta, x, y)$ be its loss on the labelled example $(x, y)$, usually cross-entropy. The predicted label is $\hat y(x) = \arg\max_k f_\theta(x)_k$. Inputs live in a valid domain, for images typically $[0,1]^d$.

> [!DEFINITION]
> **Threat model.** A precise statement of what the adversary knows and may do. For evasion attacks at test time it fixes (i) the *perturbation set* $\mathcal{S}(x)$ of inputs the adversary may submit in place of $x$, (ii) the adversary's *knowledge* (white-box: architecture and weights; black-box: query access only), and (iii) the *goal* (untargeted: any wrong label; targeted: a specific label $t$).

The most studied perturbation sets are $\ell_p$ balls intersected with the valid domain:

$$
\mathcal{S}_p(x) = \{\, x' \in [0,1]^d : \lVert x' - x \rVert_p \le \epsilon \,\}, \qquad p \in \{0, 1, 2, \infty\}.
$$

The $\ell_\infty$ ball bounds every coordinate change by $\epsilon$ (for 8-bit images, values such as $\epsilon = 8/255$ are common). The $\ell_2$ ball bounds the total energy of the change, and $\ell_1$ or $\ell_0$ budgets favour sparse changes to few pixels. None of these is a model of human perception. They are tractable, reproducible proxies, and a model robust in one norm need not be robust in another [@carlini2019evaluating].

> [!DEFINITION]
> **Adversarial example.** Given a correctly classified $(x, y)$ and a perturbation set $\mathcal{S}(x)$, any $x' \in \mathcal{S}(x)$ with $\hat y(x') \ne y$ (untargeted) or $\hat y(x') = t$ (targeted).

Finding an untargeted adversarial example is the constrained maximisation problem

$$
\max_{x' \in \mathcal{S}(x)} \; \mathcal{L}(\theta, x', y).
$$

Everything below is a way to solve, or approximately solve, this problem.

## The linearity hypothesis

Before Goodfellow et al., a natural guess was that adversarial examples exploit the extreme nonlinearity of deep networks: tiny pockets of misclassification hidden among the training points. Goodfellow, Shlens and Szegedy argued the opposite: the cause is that networks behave *too linearly* [@goodfellow2014explaining].

Consider a linear score $s(x) = w^\top x$ and a perturbed input $\tilde x = x + \eta$ with $\lVert \eta \rVert_\infty \le \epsilon$. The score changes by

$$
\begin{aligned}
s(\tilde x) - s(x) &= w^\top \eta \\
&\le \sum_{i=1}^{d} |w_i|\,|\eta_i| \\
&\le \epsilon \sum_{i=1}^{d} |w_i| = \epsilon \lVert w \rVert_1 ,
\end{aligned}
$$

with equality when $\eta = \epsilon \operatorname{sign}(w)$. If the weights have average magnitude $m$, then $\epsilon \lVert w \rVert_1 = \epsilon m d$. The per-coordinate change stays at $\epsilon$, but the change in score grows **linearly with dimension**. Many changes, each too small to notice, add up in the same direction to a large change in the output.

The experiment below holds $\lVert w \rVert_2 \approx 1$ fixed, so that a typical clean score $w^\top x$ stays of order one, and increases $d$:

```python
import numpy as np

rng = np.random.default_rng(0)
eps = 0.01  # per-coordinate budget (l_inf)

for d in [10, 100, 1_000, 10_000, 100_000]:
    w = rng.normal(size=d) / np.sqrt(d)   # keeps ||w||_2 ~ 1 for every d
    x = rng.normal(size=d)
    eta = eps * np.sign(w)                # the FGSM direction for a linear score
    print(f"d={d:>7}  w.x={w @ x:+.3f}  shift w.eta={w @ eta:6.3f}"
          f"  (eps*||w||_1={eps * np.abs(w).sum():6.3f})")
```

```text
d=     10  w.x=-1.205  shift w.eta= 0.019  (eps*||w||_1= 0.019)
d=    100  w.x=+0.714  shift w.eta= 0.081  (eps*||w||_1= 0.081)
d=   1000  w.x=+1.740  shift w.eta= 0.245  (eps*||w||_1= 0.245)
d=  10000  w.x=-0.134  shift w.eta= 0.798  (eps*||w||_1= 0.798)
d= 100000  w.x=+0.580  shift w.eta= 2.527  (eps*||w||_1= 2.527)
```

With $\lVert w \rVert_2 = 1$ and Gaussian-like weights, $\lVert w \rVert_1 \approx \sqrt{2d/\pi}$, so the worst-case shift grows like $\epsilon\sqrt{d}$ while the clean score does not grow at all. At $d = 10^5$, about the size of a small colour image, a perturbation of $0.01$ per coordinate moves the score by more than its typical clean magnitude.

Deep networks are not linear, but ReLU networks are piecewise linear, and architectures such as LSTMs and maxout networks were deliberately designed to behave linearly so that they are easy to optimise. Goodfellow et al. argue that this design choice is what makes them fragile, and the hypothesis also explains why adversarial examples *transfer*: different models trained on the same task learn similar linear directions [@goodfellow2014explaining]. A later line of work offers a complementary reading. Ilyas et al. argue that adversarial perturbations exploit *non-robust features*, which are genuinely predictive on the data distribution but brittle and incomprehensible to humans [@ilyas2019adversarial]. Whether linearity or non-robust features is the better explanation is still debated, and the two are not mutually exclusive.

## Deriving FGSM

Take the first-order Taylor expansion of the loss around the clean input. Write $g = \nabla_x \mathcal{L}(\theta, x, y)$ for the input gradient, which backpropagation computes at the cost of one backward pass. For $\delta = x' - x$,

$$
\mathcal{L}(\theta, x + \delta, y) \approx \mathcal{L}(\theta, x, y) + g^\top \delta .
$$

Maximising the linearised loss over the $\ell_\infty$ ball is a linear program over a box, and it separates by coordinate:

$$
\begin{aligned}
\max_{\lVert \delta \rVert_\infty \le \epsilon} g^\top \delta
&= \sum_{i=1}^{d} \max_{|\delta_i| \le \epsilon} g_i \delta_i \\
&= \sum_{i=1}^{d} \epsilon\,|g_i| = \epsilon \lVert g \rVert_1, \\
\delta^\star_i &= \epsilon \operatorname{sign}(g_i).
\end{aligned}
$$

This is the **Fast Gradient Sign Method**:

$$
x_{\text{FGSM}} = x + \epsilon \operatorname{sign}\!\big(\nabla_x \mathcal{L}(\theta, x, y)\big),
$$

followed in practice by clipping to the valid domain $[0,1]^d$. It costs one forward and one backward pass. The derivation shows exactly when FGSM is optimal: when the loss really is linear in $x$ over the whole ball. For a targeted attack toward label $t$, one *descends* the loss of the target label instead: $x - \epsilon \operatorname{sign}(\nabla_x \mathcal{L}(\theta, x, t))$.

### Other norms: the dual-norm view

The same calculation works for any $\ell_p$ ball and gives a clean general answer. By Hölder's inequality, with $q$ the dual exponent ($1/p + 1/q = 1$),

$$
\max_{\lVert \delta \rVert_p \le \epsilon} g^\top \delta = \epsilon \lVert g \rVert_q .
$$

> [!EXAMPLE]
> - $p = \infty$, $q = 1$: $\delta^\star = \epsilon \operatorname{sign}(g)$, which is FGSM.
> - $p = 2$, $q = 2$: $\delta^\star = \epsilon\, g / \lVert g \rVert_2$, the *fast gradient method* in the $\ell_2$ norm.
> - $p = 1$, $q = \infty$: put the whole budget on the single coordinate with the largest $|g_i|$, with sign $\operatorname{sign}(g_i)$.

The dual norm reappears in duality theory as the support function of the unit ball; see [Lagrangian Duality and KKT](/content/posts/lagrangian-duality-and-kkt). One practical consequence: $\ell_\infty$ attacks change every pixel a little, $\ell_1$ attacks change few pixels a lot, and $\ell_2$ attacks sit between the two.

## From one step to many: PGD

FGSM takes one step of size $\epsilon$ in the direction that is best *at the starting point*. If the loss curves within the ball, a better point can lie elsewhere. The obvious fix is to take several smaller steps, re-linearising each time. Kurakin et al. did this as the *basic iterative method*, clipping after every step [@kurakin2016adversarial]. Madry et al. framed it as **projected gradient descent** on the negative loss, which is projected gradient ascent on the loss, with a random start inside the ball [@madry2017towards].

> [!DEFINITION]
> **Projection.** For a closed convex set $C$, $\Pi_C(z) = \arg\min_{u \in C} \lVert u - z \rVert_2$ is the closest point of $C$ to $z$.

With step size $\alpha$ and the feasible set $C = \mathcal{S}_\infty(x)$, the $\ell_\infty$ PGD iteration is

$$
\begin{aligned}
x^{0} &= x + u, \quad u \sim \operatorname{Uniform}([-\epsilon, \epsilon]^d), \\
x^{t+1} &= \Pi_{C}\!\Big(x^{t} + \alpha \operatorname{sign}\!\big(\nabla_x \mathcal{L}(\theta, x^{t}, y)\big)\Big).
\end{aligned}
$$

The projection is cheap because $C$ is a box. Both the $\ell_\infty$ ball and $[0,1]^d$ are products of intervals, so their intersection is the product of the intersected intervals and the Euclidean projection acts coordinate by coordinate:

$$
\big[\Pi_C(z)\big]_i = \min\!\Big(\max\big(z_i,\ \max(x_i - \epsilon, 0)\big),\ \min(x_i + \epsilon, 1)\Big).
$$

In code, this is two calls to `clip`. For the $\ell_2$ ball the step uses the normalised gradient $g / \lVert g \rVert_2$ and the projection rescales: $\Pi(z) = x + (z - x)\min\big(1, \epsilon / \lVert z - x \rVert_2\big)$. Strictly, projecting onto the intersection of the $\ell_2$ ball and the box has no closed form, and implementations usually apply the two projections one after the other as an approximation.

Why use the sign of the gradient, not the gradient itself? Under the $\ell_\infty$ geometry the steepest ascent direction, the maximiser of $g^\top v$ over $\lVert v \rVert_\infty \le 1$, is $\operatorname{sign}(g)$. This is the FGSM calculation again, so each PGD step is a small FGSM step. In optimisation language PGD is *normalised steepest ascent* under the $\ell_\infty$ norm, with a projection. Madry et al. report that, from many random restarts, PGD finds loss maxima whose values are remarkably concentrated, and they suggest PGD as a near-universal "first-order adversary" [@madry2017towards]. That is an empirical observation, not a theorem. The inner problem is nonconcave, and PGD can stall in a poor local maximum.

### A worked example: where PGD beats FGSM

First, a sanity check that falls straight out of the derivation. For logistic regression the loss $\log(1 + e^{-y(w^\top x + b)})$ is monotone in the score, and the score is linear in $x$. The input gradient is always a positive multiple of $-y\,w$, so its sign never changes inside the ball, and FGSM *is* the exact $\ell_\infty$ maximiser. PGD cannot do better. In a quick run on synthetic Gaussian data, both attacks gave identical accuracies at every $\epsilon$.

The gap appears when the decision boundary curves. The snippet below trains a one-hidden-layer tanh network on synthetic data labelled by whether $\lVert x \rVert^2$ exceeds $d$ (a sphere in 10 dimensions). It then compares one FGSM step with 20 PGD steps of size $\epsilon/4$. To keep the comparison deterministic, PGD here starts at $x$ instead of a random point. Accuracy is measured on the training points, which is enough for this illustration:

```python
import numpy as np

rng = np.random.default_rng(3)
n, d, h = 2000, 10, 64
# Synthetic data with a curved decision rule: y = sign(||x||^2 - d), in d dimensions.
X = rng.normal(size=(n, d))
y = np.sign((X**2).sum(1) - d)

W1, b1 = rng.normal(size=(d, h)) / np.sqrt(d), np.zeros(h)
w2, b2 = rng.normal(size=h) / np.sqrt(h), 0.0

def forward(X):
    H = np.tanh(X @ W1 + b1)
    return H, H @ w2 + b2

for _ in range(4000):                                   # full-batch GD on logistic loss
    H, f = forward(X)
    g = -y / (1 + np.exp(y * f)) / n                     # dloss/df
    gH = np.outer(g, w2) * (1 - H**2)
    w2 -= 0.5 * H.T @ g;  b2 -= 0.5 * g.sum()
    W1 -= 0.5 * X.T @ gH; b1 -= 0.5 * gH.sum(0)

def grad_x(X, y):
    H, f = forward(X)
    g = -y / (1 + np.exp(y * f))
    return (np.outer(g, w2) * (1 - H**2)) @ W1.T

def pgd(X, y, eps, alpha, steps):
    Xa = X.copy()
    for _ in range(steps):
        Xa = np.clip(Xa + alpha * np.sign(grad_x(Xa, y)), X - eps, X + eps)
    return Xa

acc = lambda Xe: np.mean(np.sign(forward(Xe)[1]) == y)
print(f"clean accuracy: {acc(X):.3f}")
for eps in [0.1, 0.2, 0.3, 0.5]:
    fg = pgd(X, y, eps, eps, 1)                          # one full step = FGSM
    pg = pgd(X, y, eps, eps / 4, 20)                     # 20 small projected steps
    print(f"eps={eps:.1f}  FGSM acc={acc(fg):.3f}  PGD-20 acc={acc(pg):.3f}")
```

```text
clean accuracy: 1.000
eps=0.1  FGSM acc=0.799  PGD-20 acc=0.790
eps=0.2  FGSM acc=0.441  PGD-20 acc=0.409
eps=0.3  FGSM acc=0.245  PGD-20 acc=0.181
eps=0.5  FGSM acc=0.095  PGD-20 acc=0.017
```

At small $\epsilon$ the loss is nearly linear over the ball and the two attacks agree. As $\epsilon$ grows, the curvature of the learned boundary matters and the iterative attack finds errors the single step misses: at $\epsilon = 0.5$, robust accuracy under PGD is about a sixth of the FGSM figure. The general lesson is that **a one-step attack gives an upper bound on robust accuracy, and often a loose one**. Reporting FGSM accuracy as "robust accuracy" overstates robustness.

::demo{id="adversarial-fgsm-pgd"}

The demo perturbs inputs to a tiny classifier and shows how robustness evaluation works. As you try it, connect what you see to the derivations above: the single gradient-sign step of FGSM, the small projected steps of PGD, and the role of the perturbation budget $\epsilon$.

## Minimum-norm attacks: Carlini and Wagner

FGSM and PGD answer the question "what is the worst loss within budget $\epsilon$?" A complementary question is "what is the *smallest* perturbation that changes the label?" For a linear binary classifier $s(x) = w^\top x + b$ the answer is closed-form: the closest point on the hyperplane is $x - \frac{s(x)}{\lVert w \rVert_2^2} w$. DeepFool iterates this formula on a linearisation of a deep network [@moosavi2016deepfool].

Carlini and Wagner (C&W) formulate the targeted minimum-norm problem as an unconstrained optimisation [@carlini2017towards]. With logits $Z(x)$ and target $t$,

$$
\begin{aligned}
\min_{\delta}\ & \lVert \delta \rVert_p + c \cdot h(x + \delta), \\
h(x') &= \max\Big( \max_{j \ne t} Z(x')_j - Z(x')_t,\ -\kappa \Big),
\end{aligned}
$$

where $h(x') \le 0$ exactly when $x'$ is classified as $t$ with margin at least $\kappa$. They handle the box constraint by a change of variables, $x + \delta = \tfrac12(\tanh(v) + 1)$, which keeps every coordinate in $[0,1]$, and they choose $c$ by binary search. The paper's purpose was evaluation. It showed that defensive distillation, which had been reported to cut attack success from 95% to 0.5%, did not significantly increase robustness: their attacks succeeded on both distilled and undistilled networks with 100% probability, as reported by [@carlini2017towards]. Margin-based objectives like $h$ are now standard inside PGD too, because cross-entropy saturates once the model is very confident.

## Evaluation pitfalls: how attacks fail silently

Every number in robustness research is an *upper bound* on true robust accuracy, because it is the accuracy against one particular attack. A weak attack gives a loose bound that looks like strong robustness. Athalye, Carlini and Wagner named the most common failure **obfuscated gradients**: defences that do not remove adversarial examples but make gradients useless for finding them [@athalye2018obfuscated]. They describe three kinds:

1. **Shattered gradients**: a non-differentiable or numerically unstable step, such as input quantisation or a non-differentiable preprocessing step, gives gradients that are missing or wrong.
2. **Stochastic gradients**: randomised transformations at test time make a single-sample gradient a noisy estimate.
3. **Exploding or vanishing gradients**: the defence unrolls a long computation, for example iterative purification, so the gradients through it are useless.

Each has a matching countermeasure. *BPDA* (Backward Pass Differentiable Approximation) runs the true function on the forward pass but substitutes a differentiable approximation, often the identity, on the backward pass. *EOT* (Expectation over Transformation) averages gradients over the defence's randomness. *Reparameterisation* replaces an unrolled loop with an equivalent differentiable form. In a case study of non-certified white-box defences at ICLR 2018, they found that 7 of 9 relied on obfuscated gradients, and that their attacks circumvented 6 completely and 1 partially within each paper's own threat model, as reported by [@athalye2018obfuscated].

> [!WARNING]
> Warning signs that an evaluation is broken, adapted from the checklist of Carlini et al. [@carlini2019evaluating]:
> - Iterative attacks do no better than single-step attacks.
> - Black-box or transfer attacks succeed more often than white-box attacks.
> - Robust accuracy does not reach 0% as $\epsilon$ grows large enough to change the true class.
> - Increasing attack iterations or random restarts still changes the result.
> - The attack was not adapted to the defence. An *adaptive* attack is designed with full knowledge of the defence mechanism.

Two further habits make evaluations more trustworthy. The first is to include a **gradient-free attack**, because it does not depend on the gradients that masking corrupts. Even simple random-direction search can be effective, as reported by Guo et al. [@guo2019simple]. The second is to use a **parameter-free ensemble** such as AutoAttack. Croce and Hein applied it to over 50 published models, and in all except one case found lower robust accuracy than the papers reported, often by more than 10% [@croce2020reliable]. The follow-up post on [adversarial training and certified robustness](/content/posts/adversarial-training-and-certified-robustness) covers AutoAttack and the RobustBench leaderboard in more detail.

### Smaller pitfalls that matter

- **Clip to the valid domain.** An attack that leaves $[0,1]^d$ is not a valid image. Accuracy against it is meaningless.
- **Know the step size.** PGD with $\alpha \ge \epsilon$ simply bounces between corners of the box. Choose the step size $\alpha$ and the number of steps $T$ so that $T\alpha$ comfortably exceeds $\epsilon$, which lets the iterates traverse the ball, and check that the result is stable when $T$ is increased.
- **Compare on equal budgets.** Report attack iterations, restarts and $\epsilon$ together. "Robust at $\epsilon = 8/255$" is meaningless without the attack.
- **Run attacks in evaluation mode.** Batch normalisation in training mode or dropout left on changes the function being attacked.
- **Report the number of examples and the uncertainty.** Robust accuracy on 1,000 test points has a 95% confidence interval of up to about $\pm 3$ percentage points.

## Intuition, in one paragraph

High-dimensional inputs give the adversary many small knobs. For a model that is locally close to linear, the knobs add up: the worst-case output change scales with the dual norm of the gradient, $\epsilon \lVert g \rVert_1$ for $\ell_\infty$ attacks, which grows with dimension. FGSM turns all the knobs at once in the gradient's sign direction. PGD repeats that move in small steps and stays inside the budget by projection, so it can follow a curved loss surface. Minimum-norm attacks such as C&W ask the dual question, how far it is to the decision boundary. All of them are optimisers, and like every optimiser they can fail. That makes robustness evaluation an optimisation problem with an adversary who wants you to believe it has converged.

## Key takeaways

- An adversarial example is defined by a **threat model**: a perturbation set (usually an $\ell_p$ ball intersected with the valid domain), the attacker's knowledge and the attacker's goal. Robustness claims are meaningless without one.
- **Linearity in high dimension** explains much of the phenomenon. A perturbation of size $\epsilon$ per coordinate can shift a linear score by $\epsilon \lVert w \rVert_1$, which grows with $d$ [@goodfellow2014explaining].
- **FGSM** is the exact maximiser of the first-order Taylor approximation over an $\ell_\infty$ ball. In general, the optimal linear step over an $\ell_p$ ball attains $\epsilon \lVert g \rVert_q$ with $q$ dual to $p$.
- **PGD** is projected steepest ascent with a cheap coordinate-wise projection, and it beats FGSM whenever the loss curves within the ball [@madry2017towards].
- Reported robust accuracy is an **upper bound**. Gradient masking, weak attacks and non-adaptive evaluation inflate it [@athalye2018obfuscated; @carlini2019evaluating; @croce2020reliable].

## Further reading

- Szegedy et al., *Intriguing properties of neural networks* [@szegedy2013intriguing], the paper that started the field.
- Goodfellow et al., *Explaining and Harnessing Adversarial Examples* [@goodfellow2014explaining], for the linearity hypothesis and FGSM.
- Madry et al., *Towards Deep Learning Models Resistant to Adversarial Attacks* [@madry2017towards], for PGD and the robust-optimisation view.
- Carlini and Wagner [@carlini2017towards] for minimum-norm attacks, and Carlini et al., *On Evaluating Adversarial Robustness* [@carlini2019evaluating], for the evaluation checklist.
- Ilyas et al. [@ilyas2019adversarial] for the "non-robust features" perspective.
- Next in this series: [Adversarial Training and Certified Robustness](/content/posts/adversarial-training-and-certified-robustness). For the generative-AI side, see [Threat Models for Generative AI](/content/posts/threat-models-for-generative-ai).
