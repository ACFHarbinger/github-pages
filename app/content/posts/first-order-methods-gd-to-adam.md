---
title: "From Gradient Descent to Adam: A Derivation-First Tour of First-Order Methods"
date: "2026-12-02"
category: "Mathematical Optimization"
tags: ["Mathematical Optimization", "Convex Optimization", "Deep Learning", "Machine Learning"]
excerpt: "Gradient descent on smooth and strongly convex functions with its convergence rates, heavy-ball and Nesterov momentum, then AdaGrad, RMSProp, Adam with its bias correction and AdamW's decoupled weight decay, derived step by step and run in NumPy."
status: published
series: optimization-foundations
seriesOrder: 3
bibliography: ["optimization-foundations.bib"]
kind: derivation
difficulty: intermediate
---

## Why first-order methods

A first-order method uses only function values and gradients. It never forms or inverts a Hessian. When the number of parameters $n$ is in the millions or billions, as in deep learning, that is the only affordable option: one gradient costs a small constant multiple of one function evaluation (by backpropagation, see [backpropagation from scratch](/content/posts/backpropagation-from-scratch)), while a Hessian has $n^2$ entries.

The family is large, but most of its members are built from three ideas:

1. **Step along the negative gradient**, with a step size tied to the curvature of the function.
2. **Momentum**: reuse past steps so that consistent directions accelerate and oscillating directions cancel.
3. **Adaptive scaling**: give each coordinate its own step size, estimated from the history of its gradients.

This post derives each idea in order, from gradient descent through heavy-ball and Nesterov momentum to AdaGrad, RMSProp, Adam and AdamW. Convergence statements are taken from Nesterov's lectures [@nesterov2018lectures], Bubeck's monograph [@bubeck2015convex] and, for the stochastic setting, the review by Bottou, Curtis and Nocedal [@bottou2018optimization]. The vocabulary of convexity comes from the first post of the series, [Convex Sets and Functions](/content/posts/convex-sets-and-functions).

## Two assumptions that quantify curvature

Let $f : \mathbb{R}^n \to \mathbb{R}$ be differentiable with minimizer $x^\star$ and minimum value $f^\star$.

> [!DEFINITION]
> $f$ is **$L$-smooth** if its gradient is $L$-Lipschitz: $\|\nabla f(x) - \nabla f(y)\| \le L\|x - y\|$ for all $x, y$. It is **$\mu$-strongly convex** ($\mu > 0$) if $f(y) \ge f(x) + \nabla f(x)^\top(y - x) + \frac{\mu}{2}\|y - x\|^2$ for all $x, y$. The ratio $\kappa = L/\mu \ge 1$ is the **condition number**.

For a twice-differentiable function, these say that the Hessian's eigenvalues lie in $[\mu, L]$ everywhere. For the quadratic $f(x) = \tfrac12 x^\top A x$ with $A \succ 0$, $\mu$ and $L$ are the smallest and largest eigenvalues of $A$.

Smoothness gives a quadratic **upper** bound, the counterpart of the lower bound in the definition of strong convexity:

> [!THEOREM]
> **(Descent lemma.)** If $f$ is $L$-smooth, then for all $x, y$,
> $$
> f(y) \le f(x) + \nabla f(x)^\top (y - x) + \frac{L}{2}\|y - x\|^2.
> $$

> [!PROOF]
> Write $f(y) - f(x)$ as an integral along the segment and subtract the linear term:
> $$
> \begin{aligned}
> f(y) - f(x) - \nabla f(x)^\top (y - x)
> &= \int_0^1 \big(\nabla f(x + t(y - x)) - \nabla f(x)\big)^\top (y - x)\, dt \\
> &\le \int_0^1 \|\nabla f(x + t(y - x)) - \nabla f(x)\|\, \|y - x\|\, dt \\
> &\le \int_0^1 L t \|y - x\|^2\, dt = \frac{L}{2}\|y - x\|^2.
> \end{aligned}
> $$

So at every point, $f$ is sandwiched between two quadratics with curvatures $\mu$ and $L$. Everything below follows from this sandwich.

## Gradient descent

Gradient descent iterates

$$
x_{k+1} = x_k - \alpha \nabla f(x_k).
$$

**Choosing the step.** Plug $y = x - \alpha \nabla f(x)$ into the descent lemma:

$$
\begin{aligned}
f(x - \alpha \nabla f(x)) &\le f(x) - \alpha\|\nabla f(x)\|^2 + \frac{L\alpha^2}{2}\|\nabla f(x)\|^2 \\
&= f(x) - \alpha\Big(1 - \frac{L\alpha}{2}\Big)\|\nabla f(x)\|^2.
\end{aligned}
$$

The guaranteed decrease is largest at $\alpha = 1/L$, which gives

$$
f(x_{k+1}) \le f(x_k) - \frac{1}{2L}\|\nabla f(x_k)\|^2.
$$

Any $\alpha \in (0, 2/L)$ guarantees decrease; beyond $2/L$ the iteration can diverge, which is the "learning rate too large" failure seen in practice.

**Linear convergence under strong convexity.** Minimizing both sides of the strong-convexity inequality over $y$ (the right side is minimized at $y = x - \nabla f(x)/\mu$) gives

$$
f^\star \ge f(x) - \frac{1}{2\mu}\|\nabla f(x)\|^2,
\qquad\text{that is}\qquad
\|\nabla f(x)\|^2 \ge 2\mu\big(f(x) - f^\star\big).
$$

This is the Polyak-Łojasiewicz inequality: when the function value is far from optimal, the gradient cannot be small. Combining it with the per-step decrease,

$$
\begin{aligned}
f(x_{k+1}) - f^\star &\le f(x_k) - f^\star - \frac{1}{2L}\|\nabla f(x_k)\|^2 \\
&\le f(x_k) - f^\star - \frac{\mu}{L}\big(f(x_k) - f^\star\big) \\
&= \Big(1 - \frac{1}{\kappa}\Big)\big(f(x_k) - f^\star\big).
\end{aligned}
$$

Unrolling,

$$
f(x_k) - f^\star \le \Big(1 - \frac{1}{\kappa}\Big)^k \big(f(x_0) - f^\star\big).
$$

To reach accuracy $\varepsilon$, gradient descent needs $O(\kappa \log(1/\varepsilon))$ iterations. The dependence on $\kappa$ is the important part: an ill-conditioned problem with $\kappa = 10^4$ needs about ten thousand times more iterations than a well-conditioned one.

**Without strong convexity.** For a convex $L$-smooth $f$, gradient descent with $\alpha = 1/L$ satisfies $f(x_k) - f^\star = O\big(L\|x_0 - x^\star\|^2 / k\big)$ [@nesterov2018lectures; @bubeck2015convex]. The rate is sublinear: halving the error doubles the work.

**Why ill-conditioning hurts.** On $f(x) = \frac12(\mu x_1^2 + L x_2^2)$ with step $1/L$, the two coordinates evolve independently:

$$
x_{1,k+1} = \Big(1 - \frac{\mu}{L}\Big)x_{1,k}, \qquad x_{2,k+1} = (1 - 1)\,x_{2,k} = 0.
$$

The steep direction is solved in one step. The flat direction shrinks by only $1 - 1/\kappa$ per step. A larger step would speed up the flat direction but make the steep one oscillate and diverge. This is the zig-zag behaviour in a long narrow valley, and both momentum and adaptive methods attack it.

## Heavy-ball momentum

Polyak's **heavy-ball method** [@polyak1964some] adds a fraction of the previous step:

$$
x_{k+1} = x_k - \alpha \nabla f(x_k) + \beta (x_k - x_{k-1}).
$$

The name comes from physics. Discretize the ODE $\ddot{x} + a\dot{x} + \nabla f(x) = 0$ of a ball rolling in the landscape with friction $a$, and you get this update with $\beta$ related to the friction. Along a direction where gradients keep the same sign, steps accumulate; along a direction where they alternate, the momentum term cancels them.

**The rate on quadratics.** For $f(x) = \tfrac12 x^\top A x$, work in the eigenbasis of $A$. For an eigenvalue $\lambda$, the error along that eigenvector obeys the linear recurrence $e_{k+1} = (1 + \beta - \alpha\lambda) e_k - \beta e_{k-1}$, or in matrix form

$$
\begin{bmatrix} e_{k+1} \\ e_k \end{bmatrix}
=
\underbrace{\begin{bmatrix} 1 + \beta - \alpha\lambda & -\beta \\ 1 & 0 \end{bmatrix}}_{T_\lambda}
\begin{bmatrix} e_k \\ e_{k-1} \end{bmatrix}.
$$

The convergence rate is the largest spectral radius of $T_\lambda$ over $\lambda \in [\mu, L]$. When the eigenvalues of $T_\lambda$ are complex, their product equals $\det T_\lambda = \beta$, so both have modulus $\sqrt{\beta}$. Polyak's choice is the smallest $\beta$ for which the eigenvalues are complex (or repeated, at the two endpoints) for every $\lambda \in [\mu, L]$:

$$
\alpha = \frac{4}{(\sqrt{L} + \sqrt{\mu})^2},
\qquad
\beta = \Big(\frac{\sqrt{L} - \sqrt{\mu}}{\sqrt{L} + \sqrt{\mu}}\Big)^2,
\qquad
\sqrt{\beta} = \frac{\sqrt{\kappa} - 1}{\sqrt{\kappa} + 1}.
$$

The error therefore shrinks roughly like $\big(1 - 2/(\sqrt{\kappa} + 1)\big)^k$, so the iteration count scales with $\sqrt{\kappa}$ instead of $\kappa$. For $\kappa = 10^4$, that is a factor of about one hundred. Goh's interactive article gives an excellent visual account of this analysis [@goh2017momentum].

> [!WARNING]
> The $\sqrt{\kappa}$ rate of heavy ball is proved for quadratics. Lessard, Recht and Packard constructed a smooth, strongly convex (non-quadratic) function on which heavy ball with these parameters does not converge [@lessard2016analysis]. Nesterov's method below has guarantees for the whole class.

## Nesterov's accelerated gradient

Nesterov's 1983 method [@nesterov1983method] evaluates the gradient at a *look-ahead* point instead of the current iterate. A common way to write it, equivalent to the momentum form that Sutskever and colleagues used for deep learning [@sutskever2013importance], is

$$
\begin{aligned}
y_k &= x_k + \beta_k (x_k - x_{k-1}), \\
x_{k+1} &= y_k - \frac{1}{L}\nabla f(y_k).
\end{aligned}
$$

The momentum step is taken first, and the gradient correction is computed where the momentum is about to carry the iterate. If momentum overshoots, the gradient at $y_k$ already points back.

The guarantees are what make the method famous [@nesterov2018lectures]:

- **Smooth convex**, with $\beta_k = (k - 1)/(k + 2)$ or an equivalent schedule: $f(x_k) - f^\star = O\big(L\|x_0 - x^\star\|^2 / k^2\big)$, compared with $O(1/k)$ for gradient descent.
- **Smooth and $\mu$-strongly convex**, with constant $\beta = (\sqrt{\kappa} - 1)/(\sqrt{\kappa} + 1)$: $f(x_k) - f^\star = O\big((1 - 1/\sqrt{\kappa})^k\big)$, so $O(\sqrt{\kappa}\log(1/\varepsilon))$ iterations.

Both rates match lower bounds: no method that only combines gradients linearly can do better on the worst function in the class, up to constants [@nesterov2018lectures]. In that sense acceleration is optimal. Why the look-ahead works so well is less obvious than the proof, and intuitive explanations remain an active topic, so treat any one-line intuition with care.

## Experiment: conditioning and momentum

The snippet below runs four methods on $f(x) = \tfrac12 x^\top A x$ with eigenvalues $\mu = 1$ and $L = 100$ ($\kappa = 100$), from $x_0 = (1, 1)$, and counts iterations until $f < 10^{-8}$. Heavy ball and Nesterov use the constant parameters derived above. Adam, explained below, uses its default $\beta_1, \beta_2$ and a step of $0.01$.

```python title="first_order.py"
import numpy as np

# f(x) = 1/2 x^T A x with eigenvalues mu = 1, L = 100 (condition number 100)
A = np.diag([1.0, 100.0])
f = lambda x: 0.5 * x @ A @ x
grad = lambda x: A @ x
mu, L = 1.0, 100.0
x0 = np.array([1.0, 1.0])

def run(step, tol=1e-8, max_iter=20_000):
    x, state = x0.copy(), {}
    for k in range(1, max_iter + 1):
        x = step(x, state, k)
        if f(x) < tol:
            return k
    return None

def gd(x, s, k):
    return x - (1 / L) * grad(x)

def heavy_ball(x, s, k):
    a = 4 / (np.sqrt(L) + np.sqrt(mu)) ** 2
    b = ((np.sqrt(L) - np.sqrt(mu)) / (np.sqrt(L) + np.sqrt(mu))) ** 2
    prev = s.get("prev", x)
    s["prev"] = x
    return x - a * grad(x) + b * (x - prev)

def nesterov(x, s, k):
    b = (np.sqrt(L) - np.sqrt(mu)) / (np.sqrt(L) + np.sqrt(mu))
    prev = s.get("prev", x)
    y = x + b * (x - prev)              # look ahead, then take a gradient step
    s["prev"] = x
    return y - (1 / L) * grad(y)

def adam(x, s, k, lr=0.01, b1=0.9, b2=0.999, eps=1e-8):
    g = grad(x)
    s["m"] = b1 * s.get("m", 0) + (1 - b1) * g
    s["v"] = b2 * s.get("v", 0) + (1 - b2) * g * g
    m_hat = s["m"] / (1 - b1 ** k)      # bias correction
    v_hat = s["v"] / (1 - b2 ** k)
    return x - lr * m_hat / (np.sqrt(v_hat) + eps)

for name, step in [("GD (1/L)", gd), ("heavy ball", heavy_ball),
                   ("Nesterov", nesterov), ("Adam lr=0.01", adam)]:
    print(f"{name:13s} iterations to f < 1e-8: {run(step)}")
```

Output:

```text
GD (1/L)      iterations to f < 1e-8: 882
heavy ball    iterations to f < 1e-8: 81
Nesterov      iterations to f < 1e-8: 108
Adam lr=0.01  iterations to f < 1e-8: 335
```

The gradient-descent count matches the analysis exactly. The flat coordinate decays as $0.99^k$, so $f \approx \tfrac12 \cdot 0.99^{2k}$ drops below $10^{-8}$ when $k > \ln(5 \times 10^7) / (2 \ln(1/0.99)) \approx 882$. Both momentum methods need roughly a tenth of that, consistent with $\sqrt{\kappa} = 10$.

Now rotate the same problem: replace `A` with $R\,\operatorname{diag}(1, 100)\,R^\top$, where $R$ is a rotation by $\pi/5$. The eigenvalues, and hence $\kappa$, are unchanged. Rerunning the same script with that one change gives:

```text
GD (1/L)      iterations to f < 1e-8: 916
heavy ball    iterations to f < 1e-8: 73
Nesterov      iterations to f < 1e-8: 111
Adam lr=0.01  iterations to f < 1e-8: 1172
```

Gradient descent and momentum barely change, because they are **rotation-invariant**: they treat all directions alike. Adam goes from 335 to 1172 iterations. Its per-coordinate scaling helped when the narrow valley was aligned with the axes and hurts when it is not. The next sections explain why.

::demo{id="optimizer-playground"}

The optimizer playground compares SGD, momentum, Nesterov, RMSProp and Adam on 2D test functions. It is a good place to see the zig-zag of plain gradient descent in a narrow valley next to the smoother momentum paths.

## Adaptive methods: one step size per coordinate

Momentum fixes ill-conditioning in a rotation-invariant way, but needs to know $\mu$ and $L$. Adaptive methods take a different route: rescale each coordinate by a running estimate of its gradient magnitude. This is a **diagonal preconditioner**, $x_{k+1} = x_k - \alpha D_k^{-1} g_k$ with $D_k$ diagonal. It helps exactly when the curvature is roughly aligned with the coordinate axes, which is what the rotation experiment showed. In neural networks, different layers and features often have gradients of very different scales, which is where these methods earned their popularity.

In the stochastic setting, $g_k$ is a minibatch gradient, an unbiased but noisy estimate of $\nabla f(x_k)$. All operations on vectors below (squares, square roots, division) are **elementwise**.

### AdaGrad

Duchi, Hazan and Singer [@duchi2011adaptive] proposed accumulating squared gradients:

$$
\begin{aligned}
G_k &= G_{k-1} + g_k \odot g_k, \\
x_{k+1} &= x_k - \frac{\alpha}{\sqrt{G_k} + \epsilon} \odot g_k.
\end{aligned}
$$

A coordinate that has seen large gradients gets a small step; a rarely active coordinate, such as the weight of a rare feature in a sparse linear model, keeps a large step. The paper derives this from online convex optimization and proves regret bounds that can be much better than those of plain online gradient descent when gradients are sparse.

The weakness is that $G_k$ only grows, so the effective step size $\alpha / \sqrt{G_k}$ decays monotonically. In non-convex deep-learning training, it often decays too early.

### RMSProp

RMSProp replaces the sum with an exponential moving average, so old gradients are forgotten. It was never published as a paper. It was presented in Lecture 6 of Hinton's *Neural Networks for Machine Learning* course, where the slides credit the observation to unpublished work by Tijmen Tieleman [@hinton2012rmsprop]. The slides describe keeping a moving average of the squared gradient for each weight, with decay $0.9$, and dividing the gradient by its square root:

$$
\begin{aligned}
v_k &= \rho\, v_{k-1} + (1 - \rho)\, g_k \odot g_k, \\
x_{k+1} &= x_k - \frac{\alpha}{\sqrt{v_k} + \epsilon} \odot g_k.
\end{aligned}
$$

Now $\sqrt{v_k}$ tracks the *recent* root-mean-square gradient size, and the step size does not vanish. Dividing by it makes the update roughly invariant to the scale of each coordinate's gradient.

### Adam

Adam [@kingma2014adam] combines a momentum-like moving average of gradients (the first moment) with RMSProp's moving average of squared gradients (the second moment), and corrects both for their initialization:

$$
\begin{aligned}
m_k &= \beta_1 m_{k-1} + (1 - \beta_1)\, g_k, \\
v_k &= \beta_2 v_{k-1} + (1 - \beta_2)\, g_k \odot g_k, \\
\hat{m}_k &= \frac{m_k}{1 - \beta_1^k}, \qquad \hat{v}_k = \frac{v_k}{1 - \beta_2^k}, \\
x_{k} &= x_{k-1} - \alpha\, \frac{\hat{m}_k}{\sqrt{\hat{v}_k} + \epsilon},
\end{aligned}
$$

with $m_0 = v_0 = 0$. The paper suggests $\alpha = 0.001$, $\beta_1 = 0.9$, $\beta_2 = 0.999$ and $\epsilon = 10^{-8}$ as defaults [@kingma2014adam].

**Deriving the bias correction.** The moving averages start at zero, so early on they are biased towards zero. Unroll the recursion for $v_k$:

$$
v_k = (1 - \beta_2) \sum_{i=1}^{k} \beta_2^{k - i}\, g_i \odot g_i.
$$

Take expectations, and suppose the second moment is stationary, $\mathbb{E}[g_i \odot g_i] = \sigma^2$ for all $i$:

$$
\begin{aligned}
\mathbb{E}[v_k] &= (1 - \beta_2) \sum_{i=1}^{k} \beta_2^{k - i}\, \sigma^2 \\
&= \sigma^2 (1 - \beta_2) \cdot \frac{1 - \beta_2^k}{1 - \beta_2} \\
&= \sigma^2 (1 - \beta_2^k).
\end{aligned}
$$

So $v_k$ underestimates $\sigma^2$ by the known factor $1 - \beta_2^k$, and dividing by it removes the bias. If the second moment drifts slowly rather than being exactly stationary, an extra error term appears, which the paper argues is small because the weights $\beta_2^{k-i}$ put little mass on distant gradients [@kingma2014adam, sec. 3]. The same argument applies to $m_k$ with $\beta_1$.

Why does this matter? With $\beta_2 = 0.999$, $1 - \beta_2^k$ is $0.001$ at $k = 1$ and only reaches about $0.63$ at $k = 1000$. Without correction, $\sqrt{v_k}$ would be too small by a factor $\sqrt{1 - \beta_2^k}$, about $0.03$ at the first step. The first moment is also biased towards zero, by $1 - \beta_1^k$, which partly offsets this. With neither correction, the first step is $(1 - \beta_1)/\sqrt{1 - \beta_2} \approx 3.2$ times the intended one; correcting only $m$ would make it about $32$ times larger. The paper's conclusion is that dropping the correction leads to much larger initial steps, and that the effect is worst when $\beta_2$ is close to $1$, as it must be for sparse gradients [@kingma2014adam, sec. 3]. A five-line check with a constant squared gradient of $4$:

```python title="bias_correction.py"
b2, g2 = 0.999, 4.0          # constant squared gradient g^2 = 4
v = 0.0
for t in range(1, 6):
    v = b2 * v + (1 - b2) * g2
    print(f"t={t}  v_t={v:.5f}  v_t/(1-b2^t)={v / (1 - b2**t):.5f}")
```

```text
t=1  v_t=0.00400  v_t/(1-b2^t)=4.00000
t=2  v_t=0.00800  v_t/(1-b2^t)=4.00000
t=3  v_t=0.01199  v_t/(1-b2^t)=4.00000
t=4  v_t=0.01598  v_t/(1-b2^t)=4.00000
t=5  v_t=0.01996  v_t/(1-b2^t)=4.00000
```

The raw average is a thousand times too small at the first step; the corrected one is exact.

**What Adam's step looks like.** If gradients are consistent, $\hat{m}_k \approx g$ and $\sqrt{\hat{v}_k} \approx |g|$, so each coordinate moves by about $\alpha$ in the direction of $-\operatorname{sign}(g)$, regardless of the gradient's size. The step size $\alpha$ is therefore close to a bound on the per-coordinate step, which makes it easier to tune than SGD's learning rate. When gradients are noisy, $|\hat{m}_k|$ is small relative to $\sqrt{\hat{v}_k}$, and steps shrink automatically, like a signal-to-noise ratio.

> [!WARNING]
> Adam is not guaranteed to converge, even on convex problems. Reddi, Kale and Kumar constructed a simple online convex problem on which Adam converges to a suboptimal point, and traced the problem to the fact that the effective step size $\alpha/\sqrt{\hat{v}_k}$ can increase [@reddi2018convergence]. Their fix, AMSGrad, divides by the running maximum of the second-moment average $v_k$ instead of $v_k$ itself, so that the effective step size never grows. In deep learning practice, Adam with a decaying learning rate usually works well, but this is an empirical observation, not a theorem.

### AdamW: decoupled weight decay

Weight decay shrinks the weights at every step, $x \leftarrow (1 - \alpha\lambda) x$. For plain SGD, this is the same as adding an L2 penalty $\frac{\lambda}{2}\|x\|^2$ to the loss, because its gradient $\lambda x$ is added to $g_k$ and the step becomes $x - \alpha(g_k + \lambda x)$.

Loshchilov and Hutter pointed out that this equivalence **breaks for adaptive methods** [@loshchilov2017decoupled]. With an L2 penalty inside Adam, the penalty gradient $\lambda x$ is added to $g_k$ before the moving averages, and it ends up divided by $\sqrt{\hat{v}_k}$:

$$
x_k = x_{k-1} - \alpha \frac{\widehat{\mathbb{E}}[g + \lambda x]}{\sqrt{\hat{v}_k} + \epsilon}.
$$

Coordinates with a large gradient history, that is a large $\hat{v}$, are therefore regularized *less*. That is rarely what the user intended. AdamW applies the decay directly to the weights, outside the adaptive scaling:

$$
x_k = x_{k-1} - \eta_k\Big(\alpha \frac{\hat{m}_k}{\sqrt{\hat{v}_k} + \epsilon} + \lambda\, x_{k-1}\Big),
$$

where $\eta_k$ is a learning-rate schedule multiplier. The authors report that decoupling makes the best weight-decay value much less dependent on the learning rate, and that it improves Adam's generalization on the image-classification benchmarks they test, narrowing the gap to SGD with momentum [@loshchilov2017decoupled]. AdamW is now widely used for training large models such as transformers (see the [transformer paper notes](/content/posts/transformer-paper-notes)).

## Summary of update rules

| Method | State | Update (elementwise) | Main idea |
| --- | --- | --- | --- |
| GD / SGD | none | $x \mathrel{-}= \alpha g$ | Steepest descent |
| Heavy ball | previous iterate | $x \mathrel{-}= \alpha g$, plus $\beta(x_k - x_{k-1})$ | Momentum, $\sqrt{\kappa}$ on quadratics |
| Nesterov | previous iterate | gradient at look-ahead point | Optimal rates for smooth convex |
| AdaGrad | $G = \sum g^2$ | $x \mathrel{-}= \alpha g / \sqrt{G}$ | Per-coordinate steps, sparse features |
| RMSProp | EMA of $g^2$ | $x \mathrel{-}= \alpha g / \sqrt{v}$ | Forgetful AdaGrad |
| Adam | EMAs of $g$ and $g^2$ | $x \mathrel{-}= \alpha \hat{m} / \sqrt{\hat{v}}$ | Momentum + RMSProp + bias correction |
| AdamW | as Adam | Adam step plus $\lambda x$ outside the scaling | Decoupled weight decay |

## Pitfalls

- **Rates need assumptions.** The $O(1/k)$, $O(1/k^2)$ and linear rates above hold for convex, smooth (and strongly convex) functions with exact gradients. Neural network losses satisfy none of these globally. With stochastic gradients and a constant step size, SGD only converges to a neighbourhood of the optimum whose size scales with the step size and the gradient variance; exact convergence needs decaying steps [@bottou2018optimization].
- **Momentum and noise.** Acceleration also accumulates gradient noise, so in the stochastic setting its theoretical advantage can largely disappear. Momentum is still useful in deep learning, but for reasons that are not fully explained by the convex theory.
- **Adaptive methods are not rotation-invariant.** As the experiment showed, a diagonal preconditioner can help or hurt depending on how the curvature is aligned with the coordinates.
- **$\epsilon$ is not cosmetic.** In Adam it bounds the step when $\hat{v}$ is tiny, and it changes the behaviour of the method when it is not negligible relative to $\sqrt{\hat{v}}$. Treat it as a hyperparameter, not a constant.
- **L2 penalty is not weight decay for Adam.** Use AdamW's decoupled form if weight decay is what you want.
- **Comparisons across optimizers are hyperparameter-sensitive.** A single run with defaults, like the toy experiment above, says little about which optimizer is better in general.

## Key takeaways

- $L$-smoothness and $\mu$-strong convexity sandwich $f$ between two quadratics. With step $1/L$, gradient descent decreases the error by a factor $1 - 1/\kappa$ per step.
- Momentum (heavy ball on quadratics, Nesterov in general) improves the dependence from $\kappa$ to $\sqrt{\kappa}$, which is optimal for first-order methods.
- AdaGrad, RMSProp and Adam are diagonal preconditioners built from gradient statistics. They are not rotation-invariant.
- Adam's bias correction divides by $1 - \beta^k$ because zero-initialized moving averages underestimate their target by exactly that factor under stationarity.
- Adam can fail to converge in theory (AMSGrad fixes the counterexample), and L2 regularization inside Adam is not weight decay (AdamW fixes that).

## Further reading

- Nesterov, *Lectures on Convex Optimization* [@nesterov2018lectures], for the rates, lower bounds and the estimate-sequence proof of acceleration.
- Bubeck, *Convex Optimization: Algorithms and Complexity* [@bubeck2015convex], for compact proofs of every rate quoted here.
- Bottou, Curtis and Nocedal, *Optimization Methods for Large-Scale Machine Learning* [@bottou2018optimization], for the stochastic theory.
- Goh, *Why Momentum Really Works* [@goh2017momentum], an interactive treatment of the heavy-ball analysis.
- Ruder's overview of gradient descent variants [@ruder2016overview], for a broader catalogue of adaptive methods.
- The original papers: Polyak [@polyak1964some], Nesterov [@nesterov1983method], Duchi et al. [@duchi2011adaptive], Kingma and Ba [@kingma2014adam], Reddi et al. [@reddi2018convergence], and Loshchilov and Hutter [@loshchilov2017decoupled].

::demo{id="loss-landscape-3d"}

The loss-landscape view shows classic optimization test surfaces in three dimensions, with optimizer trajectories descending them.

Previous in the series: [Lagrangian Duality and the KKT Conditions](/content/posts/lagrangian-duality-and-kkt). Next: [Newton, Quasi-Newton and L-BFGS from Scratch](/content/posts/newton-quasi-newton-lbfgs), which replaces the diagonal preconditioner with curvature information from the Hessian.
