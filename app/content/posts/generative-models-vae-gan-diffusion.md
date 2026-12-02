---
title: "Generative Models from First Principles: VAEs, GANs and Diffusion"
date: "2026-12-02"
category: "Deep Learning"
tags: ["Deep Learning", "Generative Models", "Machine Learning", "Math"]
excerpt: "Three routes around an intractable likelihood, derived step by step: the ELBO and reparameterisation trick behind VAEs, the GAN minimax game and its Jensen-Shannon optimum, and diffusion models from the DDPM bound to score matching and reverse-time SDEs."
status: published
series: deep-learning-from-first-principles
seriesOrder: 5
bibliography: ["deep-learning.bib"]
kind: derivation
difficulty: advanced
---

## The problem every generative model solves

A generative model learns a distribution $p_\theta(x)$ that approximates an unknown data distribution $p_{\text{data}}(x)$ from samples, so that we can draw new samples and sometimes evaluate likelihoods. The textbook objective is **maximum likelihood**:

$$
\begin{aligned}
\theta^\star
&= \arg\max_\theta\; \mathbb{E}_{x \sim p_{\text{data}}}\big[\log p_\theta(x)\big] \\
&= \arg\min_\theta\; \mathbb{E}_{x \sim p_{\text{data}}}\big[\log p_{\text{data}}(x) - \log p_\theta(x)\big] \\
&= \arg\min_\theta\; \operatorname{KL}\big(p_{\text{data}} \,\Vert\, p_\theta\big).
\end{aligned}
$$

The second line adds a term that does not depend on $\theta$. Maximum likelihood is therefore the same as minimising the forward KL divergence from the data to the model (see [Regression as Maximum Likelihood](/content/posts/regression-as-maximum-likelihood) for the supervised version).

For expressive models of images or audio, $\log p_\theta(x)$ is usually intractable. If $x$ is produced by passing a latent $z$ through a neural network, then $p_\theta(x) = \int p_\theta(x \mid z)\, p(z)\, dz$ is a high-dimensional integral with no closed form. The three families in this post are three ways around that integral:

| Family | What it does with the intractable likelihood |
| --- | --- |
| **VAE** | Maximises a tractable *lower bound* (the ELBO) using a learned approximate posterior. |
| **GAN** | Never writes down a likelihood. It trains a sampler against a classifier, which implicitly minimises a divergence. |
| **Diffusion** | Fixes a simple noising process and learns to reverse it one small step at a time, with a bound made of tractable Gaussian terms. |

**Notation.** $\mathcal{N}(x; m, \Sigma)$ is a Gaussian density, $\operatorname{KL}(q \Vert p) = \mathbb{E}_q[\log q - \log p]$, and $I$ is the identity. $\theta$ denotes generative (decoder) parameters and $\phi$ inference (encoder) parameters.

## Variational autoencoders

### Deriving the ELBO

Introduce any distribution $q_\phi(z \mid x)$ over latents, called the *encoder* or *approximate posterior*. Then, for a single data point $x$:

$$
\begin{aligned}
\log p_\theta(x)
&= \mathbb{E}_{q_\phi(z\mid x)}\big[\log p_\theta(x)\big] \\
&= \mathbb{E}_{q_\phi(z\mid x)}\left[\log \frac{p_\theta(x, z)}{p_\theta(z \mid x)}\right] \\
&= \mathbb{E}_{q_\phi(z\mid x)}\left[\log \frac{p_\theta(x, z)}{q_\phi(z \mid x)}\right] + \mathbb{E}_{q_\phi(z\mid x)}\left[\log \frac{q_\phi(z \mid x)}{p_\theta(z \mid x)}\right] \\
&= \underbrace{\mathbb{E}_{q_\phi(z\mid x)}\big[\log p_\theta(x, z) - \log q_\phi(z \mid x)\big]}_{\mathcal{L}(\theta, \phi; x)\ \text{(ELBO)}} + \operatorname{KL}\big(q_\phi(z\mid x) \,\Vert\, p_\theta(z \mid x)\big).
\end{aligned}
$$

The first line holds because $\log p_\theta(x)$ does not depend on $z$. The second uses Bayes' rule, and the third multiplies and divides by $q_\phi$. Since KL divergence is non-negative, $\mathcal{L} \le \log p_\theta(x)$: the **evidence lower bound**. The gap is exactly the KL from the approximate to the true posterior, so maximising $\mathcal{L}$ over $\phi$ makes $q_\phi$ a better posterior approximation, and maximising over $\theta$ pushes up the likelihood [@kingma2014auto; @kingma2019introduction].

Splitting $\log p_\theta(x, z) = \log p_\theta(x \mid z) + \log p(z)$ gives the form used in practice:

$$
\mathcal{L}(\theta, \phi; x) = \underbrace{\mathbb{E}_{q_\phi(z \mid x)}\big[\log p_\theta(x \mid z)\big]}_{\text{reconstruction}} - \underbrace{\operatorname{KL}\big(q_\phi(z \mid x) \,\Vert\, p(z)\big)}_{\text{regulariser}}.
$$

The model is an autoencoder: encode $x$ to a distribution over $z$, sample, decode, and score the reconstruction. The KL term keeps the encoder's output close to the prior, so that sampling $z \sim p(z)$ and decoding at test time produces realistic data.

### The Gaussian KL in closed form

The standard choice is $p(z) = \mathcal{N}(0, I)$ and $q_\phi(z \mid x) = \mathcal{N}\big(\mu_\phi(x), \operatorname{diag}(\sigma_\phi^2(x))\big)$. For one coordinate with $q = \mathcal{N}(\mu, \sigma^2)$ and $p = \mathcal{N}(0,1)$:

$$
\begin{aligned}
\operatorname{KL}(q \Vert p)
&= \mathbb{E}_q\left[ -\tfrac{1}{2}\log(2\pi\sigma^2) - \frac{(z-\mu)^2}{2\sigma^2} + \tfrac{1}{2}\log(2\pi) + \frac{z^2}{2} \right] \\
&= -\tfrac{1}{2}\log \sigma^2 - \tfrac{1}{2} + \tfrac{1}{2}\big(\mu^2 + \sigma^2\big) \\
&= \tfrac{1}{2}\big(\mu^2 + \sigma^2 - 1 - \log \sigma^2\big),
\end{aligned}
$$

using $\mathbb{E}_q[(z-\mu)^2] = \sigma^2$ and $\mathbb{E}_q[z^2] = \mu^2 + \sigma^2$. Summing over latent dimensions gives the expression in Kingma and Welling's appendix [@kingma2014auto]. No sampling is needed for this term.

### The reparameterisation trick

The reconstruction term $\mathbb{E}_{q_\phi}[\log p_\theta(x \mid z)]$ needs a gradient with respect to $\phi$, the parameters of the distribution being averaged over. Two estimators are available.

> [!DEFINITION]
> **Score-function (REINFORCE) estimator.** $\nabla_\phi \mathbb{E}_{q_\phi}[f(z)] = \mathbb{E}_{q_\phi}\big[f(z)\, \nabla_\phi \log q_\phi(z)\big]$. It works for any $f$, even non-differentiable ones, but often has high variance.
>
> **Reparameterisation (pathwise) estimator.** Write $z = g_\phi(\epsilon)$ with $\epsilon$ drawn from a fixed distribution. For a Gaussian, $z = \mu_\phi + \sigma_\phi \odot \epsilon$ with $\epsilon \sim \mathcal{N}(0, I)$. Then $\nabla_\phi \mathbb{E}_{q_\phi}[f(z)] = \mathbb{E}_{\epsilon}\big[\nabla_\phi f(g_\phi(\epsilon))\big]$, which needs $f$ to be differentiable.

Reparameterisation moves the randomness into an input that does not depend on $\phi$, so ordinary backpropagation (see [Backpropagation from Scratch](/content/posts/backpropagation-from-scratch)) flows through the sample. Kingma and Welling [@kingma2014auto] and Rezende, Mohamed and Wierstra [@rezende2014stochastic] introduced it for this purpose independently. The score-function estimator is the same identity that powers [policy gradients](/content/posts/policy-gradients-reinforce-to-ppo), where the reward is not differentiable.

The script compares the two on $\nabla_\mu \mathbb{E}_{z \sim \mathcal{N}(\mu, 1)}[z^2] = 2\mu$, using 16 samples per estimate:

```python title="reparam.py"
import numpy as np

# Goal: d/dmu E_{z ~ N(mu, s^2)}[f(z)] with f(z) = z^2.  Exact answer: 2*mu.
rng = np.random.default_rng(0)
mu, s, K, reps = 1.5, 1.0, 16, 10_000         # K samples per estimate

eps = rng.standard_normal((reps, K))
z = mu + s * eps                               # reparameterised samples

# Score-function (REINFORCE): f(z) * d/dmu log N(z; mu, s^2) = f(z) (z-mu)/s^2
g_score = np.mean(z**2 * (z - mu) / s**2, axis=1)
# Reparameterisation: d/dmu f(mu + s*eps) = f'(z) * 1 = 2 z
g_reparam = np.mean(2 * z, axis=1)

print(f"exact gradient        : {2 * mu:.3f}")
for name, g in [("score function", g_score), ("reparameterisation", g_reparam)]:
    print(f"{name:>22}: mean {g.mean():.3f}, std of estimate {g.std():.3f}")
```

```text
exact gradient        : 3.000
        score function: mean 3.005, std of estimate 1.793
    reparameterisation: mean 3.000, std of estimate 0.500
```

Both are unbiased, but here the pathwise estimator's standard deviation is about 3.6 times smaller. The value $0.5$ matches the analytic $\operatorname{std}(2z)/\sqrt{K} = 2/4$.

### VAE pitfalls

- **Blurry samples.** A factorised Gaussian decoder $p_\theta(x \mid z)$ scores reconstructions by squared error. When the decoder is uncertain, the best it can do is predict the mean, which averages plausible outputs.
- **Posterior collapse.** A powerful autoregressive decoder can model $x$ while ignoring $z$, driving the KL term to zero so that the latent carries no information. Bowman et al. observed this when training VAEs on text and used KL annealing and word dropout to counter it [@bowman2016generating].
- **The bound is not the likelihood.** Reported ELBOs are lower bounds. Comparing models fairly needs tighter estimates such as importance sampling [@kingma2019introduction].

## Generative adversarial networks

### The game

A GAN has a **generator** $G$ that maps noise $z \sim p(z)$ to a sample $G(z)$, inducing a distribution $p_g$, and a **discriminator** $D(x) \in (0,1)$ that estimates the probability that $x$ is real. They play the minimax game [@goodfellow2014generative]

$$
\min_G \max_D\; V(D, G) = \mathbb{E}_{x \sim p_{\text{data}}}\big[\log D(x)\big] + \mathbb{E}_{z \sim p(z)}\big[\log\big(1 - D(G(z))\big)\big].
$$

For fixed $G$, $V$ is the log-likelihood of a binary classifier that labels real samples 1 and generated samples 0.

### The optimal discriminator and the Jensen-Shannon divergence

> [!THEOREM]
> For a fixed generator, the optimal discriminator is $D^\star(x) = \dfrac{p_{\text{data}}(x)}{p_{\text{data}}(x) + p_g(x)}$, and
> $$
> \max_D V(D, G) = -\log 4 + 2\, \operatorname{JSD}\big(p_{\text{data}} \,\Vert\, p_g\big),
> $$
> so the generator's objective is minimised exactly when $p_g = p_{\text{data}}$ [@goodfellow2014generative].

> [!PROOF]
> Write the second expectation over $p_g$ instead of $p(z)$ (the law of the unconscious statistician):
> $$
> V(D, G) = \int \Big( p_{\text{data}}(x) \log D(x) + p_g(x) \log\big(1 - D(x)\big) \Big)\, dx.
> $$
> The integrand can be maximised pointwise. For constants $a, b > 0$, the function $y \mapsto a \log y + b \log(1-y)$ on $(0,1)$ has derivative $a/y - b/(1-y)$, which is zero at $y = a/(a+b)$. It is a maximum because the function is concave. With $a = p_{\text{data}}(x)$ and $b = p_g(x)$ this gives $D^\star$. Substituting back, with $m = \tfrac{1}{2}(p_{\text{data}} + p_g)$:
> $$
> \begin{aligned}
> V(D^\star, G)
> &= \mathbb{E}_{p_{\text{data}}}\left[\log \frac{p_{\text{data}}}{2m}\right] + \mathbb{E}_{p_g}\left[\log \frac{p_g}{2m}\right] \\
> &= -2\log 2 + \operatorname{KL}\big(p_{\text{data}} \,\Vert\, m\big) + \operatorname{KL}\big(p_g \,\Vert\, m\big) \\
> &= -\log 4 + 2\,\operatorname{JSD}\big(p_{\text{data}} \,\Vert\, p_g\big).
> \end{aligned}
> $$
> The JSD is non-negative and zero only when the two distributions are equal, which gives the minimum value $-\log 4$ with $D^\star \equiv \tfrac{1}{2}$.

The identity is easy to check numerically on two random discrete distributions:

```python title="gan_jsd.py"
import numpy as np

rng = np.random.default_rng(0)
p_data = rng.dirichlet(np.ones(10))            # two distributions on 10 points
p_g = rng.dirichlet(np.ones(10))

def V(D):                                      # GAN value function V(D, G)
    return np.sum(p_data * np.log(D)) + np.sum(p_g * np.log(1 - D))

def kl(p, q):
    return np.sum(p * np.log(p / q))

D_star = p_data / (p_data + p_g)               # claimed optimal discriminator
m = 0.5 * (p_data + p_g)
jsd = 0.5 * kl(p_data, m) + 0.5 * kl(p_g, m)

print(f"V(D*, G)          = {V(D_star):.6f}")
print(f"-log 4 + 2 JSD    = {-np.log(4) + 2 * jsd:.6f}")
# D* beats random perturbations of itself
trials = [V(np.clip(D_star + 0.05 * rng.standard_normal(10), 1e-6, 1 - 1e-6))
          for _ in range(1000)]
print(f"best perturbed V  = {max(trials):.6f}  (never above V(D*))")
```

```text
V(D*, G)          = -0.875866
-log 4 + 2 JSD    = -0.875866
best perturbed V  = -0.880557  (never above V(D*))
```

### From theory to practice

The theorem assumes an optimal discriminator at every step and unlimited capacity. Real training alternates a few gradient steps on each network, and three problems follow.

- **Saturation.** Early in training, $D$ rejects generated samples easily, $\log(1 - D(G(z)))$ flattens, and the generator's gradient vanishes. Goodfellow et al. suggest training $G$ to *maximise* $\log D(G(z))$ instead. This "non-saturating" loss has the same fixed point but much stronger early gradients [@goodfellow2014generative].
- **Disjoint supports.** When $p_{\text{data}}$ and $p_g$ live on low-dimensional manifolds that do not overlap, the JSD equals its maximum $\log 2$ regardless of how close the manifolds are, so it gives no useful signal about the distance between them. Arjovsky, Chintala and Bottou analyse this and propose the Wasserstein (earth-mover) distance, which varies continuously in such cases. They report more stable training and meaningful loss curves with their WGAN [@arjovsky2017wasserstein].
- **Mode collapse.** The generator can concentrate on a few outputs that fool the current discriminator. *Interpretation:* the alternating game need not converge to the minimax solution. Practical GAN training relies on architectural and regularisation choices that remain partly empirical.

GANs produce sharp samples and sample in a single forward pass, but they give no likelihood and no encoder by default.

## Diffusion models

Diffusion models, introduced by Sohl-Dickstein et al. [@sohl2015deep] and made competitive by Ho, Jain and Abbeel [@ho2020denoising], take a third route. They fix a **forward process** that gradually destroys data with Gaussian noise and learn a **reverse process** that undoes it.

### The forward process and its closed form

Choose a variance schedule $\beta_1, \dots, \beta_T \in (0, 1)$ and define the Markov chain

$$
q(x_t \mid x_{t-1}) = \mathcal{N}\big(x_t;\ \sqrt{1 - \beta_t}\, x_{t-1},\ \beta_t I\big).
$$

Let $\alpha_t = 1 - \beta_t$ and $\bar\alpha_t = \prod_{s=1}^{t} \alpha_s$. Unrolling two steps with independent standard normal noises $\epsilon_{t-1}, \epsilon_{t-2}$:

$$
\begin{aligned}
x_t &= \sqrt{\alpha_t}\, x_{t-1} + \sqrt{1-\alpha_t}\, \epsilon_{t-1} \\
&= \sqrt{\alpha_t \alpha_{t-1}}\, x_{t-2} + \sqrt{\alpha_t (1 - \alpha_{t-1})}\, \epsilon_{t-2} + \sqrt{1 - \alpha_t}\, \epsilon_{t-1}.
\end{aligned}
$$

The two noise terms are independent zero-mean Gaussians, so their sum is Gaussian with variance $\alpha_t(1 - \alpha_{t-1}) + (1 - \alpha_t) = 1 - \alpha_t \alpha_{t-1}$. By induction,

$$
q(x_t \mid x_0) = \mathcal{N}\big(x_t;\ \sqrt{\bar\alpha_t}\, x_0,\ (1 - \bar\alpha_t) I\big), \qquad\text{that is,}\qquad x_t = \sqrt{\bar\alpha_t}\, x_0 + \sqrt{1 - \bar\alpha_t}\, \epsilon,\quad \epsilon \sim \mathcal{N}(0, I).
$$

Any noise level can therefore be sampled in one step, which makes training cheap. With $\bar\alpha_T \approx 0$, $x_T$ is close to pure noise $\mathcal{N}(0, I)$, whatever the data.

### The reverse process and the bound

The generative model runs the chain backwards: $p(x_T) = \mathcal{N}(0, I)$ and $p_\theta(x_{t-1} \mid x_t) = \mathcal{N}\big(x_{t-1};\ \mu_\theta(x_t, t),\ \sigma_t^2 I\big)$. Viewing $x_{1:T}$ as latents, the same argument as for the VAE gives an ELBO. After rearranging, it decomposes into a sum of KL terms [@sohl2015deep; @ho2020denoising]:

$$
-\log p_\theta(x_0) \le \mathbb{E}_q\Big[ \underbrace{\operatorname{KL}\big(q(x_T \mid x_0) \Vert p(x_T)\big)}_{L_T} + \sum_{t=2}^{T} \underbrace{\operatorname{KL}\big(q(x_{t-1} \mid x_t, x_0) \,\Vert\, p_\theta(x_{t-1} \mid x_t)\big)}_{L_{t-1}} - \underbrace{\log p_\theta(x_0 \mid x_1)}_{L_0} \Big].
$$

The key is the **forward posterior** $q(x_{t-1} \mid x_t, x_0)$, which is tractable once we condition on $x_0$. By Bayes' rule it is proportional to $q(x_t \mid x_{t-1})\, q(x_{t-1} \mid x_0)$, a product of two Gaussians in $x_{t-1}$. Completing the square gives

$$
\begin{aligned}
q(x_{t-1} \mid x_t, x_0) &= \mathcal{N}\big(x_{t-1};\ \tilde\mu_t(x_t, x_0),\ \tilde\beta_t I\big), \\
\tilde\mu_t(x_t, x_0) &= \frac{\sqrt{\bar\alpha_{t-1}}\, \beta_t}{1 - \bar\alpha_t}\, x_0 + \frac{\sqrt{\alpha_t}\,(1 - \bar\alpha_{t-1})}{1 - \bar\alpha_t}\, x_t, \\
\tilde\beta_t &= \frac{1 - \bar\alpha_{t-1}}{1 - \bar\alpha_t}\, \beta_t.
\end{aligned}
$$

Each $L_{t-1}$ is a KL between two Gaussians with fixed variances, which reduces to a squared distance between means: $L_{t-1} = \frac{1}{2\sigma_t^2} \lVert \tilde\mu_t(x_t, x_0) - \mu_\theta(x_t, t) \rVert^2 + \text{const}$.

### The noise-prediction parameterisation

Substitute $x_0 = \big(x_t - \sqrt{1 - \bar\alpha_t}\, \epsilon\big)/\sqrt{\bar\alpha_t}$ into $\tilde\mu_t$. Using $\beta_t = 1 - \alpha_t$ and $\bar\alpha_t = \alpha_t \bar\alpha_{t-1}$, the $x_t$ coefficients combine to $1/\sqrt{\alpha_t}$:

$$
\begin{aligned}
\tilde\mu_t
&= \frac{\beta_t}{\sqrt{\alpha_t}\,(1 - \bar\alpha_t)}\big(x_t - \sqrt{1-\bar\alpha_t}\,\epsilon\big) + \frac{\sqrt{\alpha_t}\,(1 - \bar\alpha_{t-1})}{1 - \bar\alpha_t}\, x_t \\
&= \frac{\beta_t + \alpha_t - \bar\alpha_t}{\sqrt{\alpha_t}\,(1 - \bar\alpha_t)}\, x_t - \frac{\beta_t}{\sqrt{\alpha_t}\sqrt{1 - \bar\alpha_t}}\, \epsilon \\
&= \frac{1}{\sqrt{\alpha_t}}\left( x_t - \frac{\beta_t}{\sqrt{1 - \bar\alpha_t}}\, \epsilon \right),
\end{aligned}
$$

since $\beta_t + \alpha_t - \bar\alpha_t = 1 - \bar\alpha_t$. Ho et al. therefore parameterise the model mean the same way, with a network $\epsilon_\theta(x_t, t)$ that predicts the noise:

$$
\mu_\theta(x_t, t) = \frac{1}{\sqrt{\alpha_t}}\left( x_t - \frac{\beta_t}{\sqrt{1 - \bar\alpha_t}}\, \epsilon_\theta(x_t, t) \right).
$$

The KL term then becomes a weighted squared error between $\epsilon$ and $\epsilon_\theta$. Ho et al. report that dropping the weights gives better samples, leading to the **simplified objective** [@ho2020denoising]

$$
L_{\text{simple}}(\theta) = \mathbb{E}_{t \sim \mathcal{U}\{1..T\},\ x_0,\ \epsilon \sim \mathcal{N}(0,I)}\Big[ \big\lVert \epsilon - \epsilon_\theta\big(\sqrt{\bar\alpha_t}\, x_0 + \sqrt{1-\bar\alpha_t}\, \epsilon,\ t\big) \big\rVert^2 \Big].
$$

Training is regression: noise a clean example to a random level and predict the noise. Sampling (their Algorithm 2) starts from $x_T \sim \mathcal{N}(0, I)$ and applies $x_{t-1} = \mu_\theta(x_t, t) + \sigma_t z$ for $t = T, \dots, 1$, with $z \sim \mathcal{N}(0,I)$ and no noise added at the last step. With $T = 1000$ and a linear schedule from $\beta_1 = 10^{-4}$ to $\beta_T = 0.02$, Ho et al. report an Inception score of 9.46 and an FID of 3.17 on unconditional CIFAR-10 [@ho2020denoising].

## Score matching and the SDE view

### Scores and denoising

The **score** of a density is $\nabla_x \log p(x)$. It does not depend on the normalising constant, which makes it attractive for unnormalised models. Hyvärinen showed that the score can be fitted without knowing the true score, using an integration-by-parts identity [@hyvarinen2005estimation]. Vincent showed that matching the score of a Gaussian-*noised* data distribution is equivalent to training a denoising autoencoder [@vincent2011connection]. For $\tilde x = x + \sigma \epsilon$, the conditional score is $\nabla_{\tilde x} \log q(\tilde x \mid x) = -(\tilde x - x)/\sigma^2 = -\epsilon/\sigma$, so regressing onto it is a denoising objective.

The diffusion forward process is a noising of exactly this kind, with $x_t = \sqrt{\bar\alpha_t}\,x_0 + \sqrt{1-\bar\alpha_t}\,\epsilon$. The same calculation gives $\nabla_{x_t} \log q(x_t \mid x_0) = -\epsilon/\sqrt{1 - \bar\alpha_t}$. The optimal noise predictor and the score of the noised marginal are therefore the same object, up to scale:

$$
\epsilon^\star(x_t, t) = -\sqrt{1 - \bar\alpha_t}\; \nabla_{x_t} \log q_t(x_t).
$$

Ho et al. describe this connection explicitly [@ho2020denoising]. Song and Ermon reached the same place from the score side. They trained a single network to estimate scores at many noise levels and sampled with annealed Langevin dynamics, reporting an Inception score of 8.87 on CIFAR-10 [@song2019generative].

### Checking the sampler with an exact score

For a 1D mixture of Gaussians, every noised marginal $q_t$ is again a mixture with known parameters, so the exact optimal noise predictor $\epsilon^\star$ can be computed in closed form. Plugging it into Ho et al.'s sampler with no learning involved should reproduce the data distribution. This is a useful check that the reverse-process algebra above is right.

```python title="ddpm_toy.py"
import numpy as np

# Data: 1D mixture of two Gaussians.  Because q(x_t | x_0) is Gaussian, the
# noised marginal q(x_t) is again a mixture with known parameters, so the
# exact noise predictor eps*(x_t, t) = -sqrt(1 - abar_t) * score is available.
w, mu, sd = np.array([0.3, 0.7]), np.array([-2.0, 1.5]), np.array([0.3, 0.5])

T = 1000
betas = np.linspace(1e-4, 0.02, T)             # schedule from Ho et al. (2020)
alphas = 1.0 - betas
abar = np.cumprod(alphas)

def eps_star(x, t):
    m, v = np.sqrt(abar[t]) * mu, abar[t] * sd**2 + (1 - abar[t])
    logp = np.log(w) - 0.5 * np.log(2 * np.pi * v) - 0.5 * (x[:, None] - m)**2 / v
    r = np.exp(logp - logp.max(1, keepdims=True))
    r /= r.sum(1, keepdims=True)               # posterior over components
    score = np.sum(r * (m - x[:, None]) / v, axis=1)
    return -np.sqrt(1 - abar[t]) * score

rng = np.random.default_rng(0)
x = rng.standard_normal(20_000)                # x_T ~ N(0, 1)
for t in range(T - 1, -1, -1):                 # ancestral sampling (Algorithm 2)
    z = rng.standard_normal(x.size) if t > 0 else 0.0
    x = (x - betas[t] / np.sqrt(1 - abar[t]) * eps_star(x, t)) / np.sqrt(alphas[t])
    x = x + np.sqrt(betas[t]) * z              # sigma_t^2 = beta_t

print(f"abar_T = {abar[-1]:.1e}  (x_T is essentially pure noise)")
print(f"fraction of samples near the left mode : {np.mean(x < 0):.3f} (target 0.300)")
print(f"sample mean / std                      : {x.mean():+.3f} / {x.std():.3f}")
true_mean = w @ mu
true_std = np.sqrt(w @ (sd**2 + mu**2) - true_mean**2)
print(f"true   mean / std                      : {true_mean:+.3f} / {true_std:.3f}")
```

```text
abar_T = 4.0e-05  (x_T is essentially pure noise)
fraction of samples near the left mode : 0.296 (target 0.300)
sample mean / std                      : +0.466 / 1.658
true   mean / std                      : +0.450 / 1.666
```

Starting from pure noise, the 1,000 reverse steps recover both modes with the right weights (0.296 versus 0.300) and the right overall moments, up to Monte Carlo error. In a real model, the closed-form `eps_star` is replaced by a trained network. All the difficulty of diffusion modelling is in learning that function well for high-dimensional data.

### Stochastic differential equations

Song et al. take the limit $T \to \infty$ [@song2021score]. The forward chain becomes an Itô SDE,

$$
dx = f(x, t)\, dt + g(t)\, dw,
$$

where $w$ is a standard Wiener process. The DDPM chain corresponds to the *variance-preserving* choice $f(x, t) = -\tfrac{1}{2}\beta(t)\, x$ and $g(t) = \sqrt{\beta(t)}$. A classical result of Anderson [@anderson1982reverse] states that the time reversal of such a diffusion is again a diffusion:

$$
dx = \big[ f(x, t) - g(t)^2\, \nabla_x \log p_t(x) \big]\, dt + g(t)\, d\bar w,
$$

which runs from $t = T$ back to $t = 0$ with a reverse-time Wiener process $\bar w$. The only unknown is the score $\nabla_x \log p_t$, which is exactly what denoising score matching estimates. Song et al. also derive a deterministic **probability-flow ODE** with the same marginals,

$$
\frac{dx}{dt} = f(x, t) - \tfrac{1}{2} g(t)^2\, \nabla_x \log p_t(x),
$$

which allows exact likelihood computation and the use of off-the-shelf ODE solvers. They report an Inception score of 9.89, an FID of 2.20 and 2.99 bits/dim on CIFAR-10 [@song2021score]. In the discrete setting, DDIM [@song2021denoising] constructs non-Markovian forward processes with the same training objective whose reverse process can skip steps. Song, Meng and Ermon report samples 10 to 50 times faster in wall-clock time than DDPM.

## Comparing the three families

| | VAE | GAN | Diffusion |
| --- | --- | --- | --- |
| Training signal | ELBO (lower bound on likelihood) | Adversarial game | Denoising regression (weighted ELBO) |
| Likelihood | Lower bound | None | Bound, or exact via the ODE |
| Sampling cost | One decoder pass | One generator pass | Many network evaluations (fewer with DDIM or ODE solvers) |
| Typical failure | Blurry samples, posterior collapse | Instability, mode collapse | Slow sampling |
| Latent encoder | Yes | Not by default | Deterministic encoding via the probability-flow ODE |

*Interpretation:* the families are less separate than the table suggests. A diffusion model is a hierarchical VAE with a fixed encoder, and the score-based view connects it to energy-based models and Langevin sampling. Luo's tutorial works through these connections in detail [@luo2022understanding].

## Pitfalls

- **Forward versus reverse KL.** Maximum likelihood minimises $\operatorname{KL}(p_{\text{data}} \Vert p_\theta)$, which heavily penalises missing modes. The original GAN game targets the symmetric JSD. The variational posterior in a VAE minimises $\operatorname{KL}(q \Vert p)$, which tends to under-cover. Knowing which divergence is being minimised predicts failure modes.
- **Confusing the ELBO gap with model error.** A loose bound can come from a poor encoder even when the decoder is good.
- **Reparameterising discrete latents.** The pathwise trick needs a differentiable sampling path. Discrete latents need score-function estimators or continuous relaxations.
- **Off-by-one in diffusion indices.** Implementations differ on whether $t$ runs from 0 or 1 and whether $\bar\alpha_0 = 1$. In the toy above, array index `t` corresponds to step $t+1$ in the paper's notation. Mixing conventions silently degrades samples.
- **Reading metrics across papers.** FID and Inception score depend on implementation details and sample counts. Compare numbers only when they were computed the same way.

## Key takeaways

- Maximum likelihood equals minimising $\operatorname{KL}(p_{\text{data}} \Vert p_\theta)$. Latent-variable likelihoods are intractable, and each family is a way around that.
- $\log p_\theta(x) = \text{ELBO} + \operatorname{KL}(q_\phi(z\mid x) \Vert p_\theta(z \mid x))$. The Gaussian KL has the closed form $\tfrac{1}{2}(\mu^2 + \sigma^2 - 1 - \log\sigma^2)$, and reparameterisation gives low-variance pathwise gradients.
- The optimal GAN discriminator is $p_{\text{data}}/(p_{\text{data}} + p_g)$, against which the generator minimises $-\log 4 + 2\,\operatorname{JSD}$. In practice, non-saturating losses and alternative distances (Wasserstein) are needed for stability.
- Diffusion has $x_t = \sqrt{\bar\alpha_t}\,x_0 + \sqrt{1-\bar\alpha_t}\,\epsilon$ in closed form, tractable Gaussian posteriors, and a training loss that reduces to predicting the noise.
- Noise prediction equals the scaled score, $\epsilon^\star = -\sqrt{1-\bar\alpha_t}\,\nabla \log q_t$. That links DDPM to denoising score matching and to reverse-time SDEs and the probability-flow ODE.

## Further reading

- Kingma and Welling [@kingma2014auto; @kingma2019introduction] and Rezende, Mohamed and Wierstra [@rezende2014stochastic] for VAEs and the reparameterisation trick.
- Goodfellow et al. [@goodfellow2014generative] and Arjovsky, Chintala and Bottou [@arjovsky2017wasserstein] for GANs and their training difficulties.
- Sohl-Dickstein et al. [@sohl2015deep], Ho, Jain and Abbeel [@ho2020denoising], and Song, Meng and Ermon [@song2021denoising] for discrete-time diffusion.
- Hyvärinen [@hyvarinen2005estimation], Vincent [@vincent2011connection], Song and Ermon [@song2019generative], and Song et al. [@song2021score] for score matching and the SDE framework.
- Luo [@luo2022understanding] for a unified derivation, and Prince [@prince2023understanding], Chapters 15 to 18, for a textbook treatment of GANs, normalising flows, VAEs and diffusion.
- In this series: [Generalization, Regularization and Double Descent](/content/posts/generalization-and-double-descent) precedes this post, and [Backpropagation from Scratch](/content/posts/backpropagation-from-scratch) covers the gradients reparameterisation relies on. Related: [CLIP paper notes](/content/posts/clip-paper-notes) on the text-image embeddings used to condition many diffusion models, and [Protecting Against Generative Image Misuse](/content/posts/protecting-against-generative-image-misuse) on the safety side of image generators.
