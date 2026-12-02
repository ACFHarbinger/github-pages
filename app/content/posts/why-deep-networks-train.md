---
title: "Initialization, Normalization and Residual Connections: Why Deep Networks Train"
date: "2026-12-02"
category: "Deep Learning"
tags: ["Deep Learning", "Machine Learning", "Mathematical Optimization", "Transformers"]
excerpt: "Why gradients vanish or explode with depth, and how three ideas fix it: variance-preserving initialization (Glorot, He), normalization layers (BatchNorm, LayerNorm), and residual connections, including the pre-norm versus post-norm question."
status: published
series: deep-learning-from-first-principles
seriesOrder: 3
bibliography: ["deep-learning.bib"]
kind: explainer
difficulty: intermediate
---

## The problem: depth multiplies

A network with $L$ layers computes a composition $f = f_L \circ \cdots \circ f_1$. By the chain rule (see [Backpropagation from Scratch](/content/posts/backpropagation-from-scratch)), the gradient of the loss with respect to an early activation is a **product** of $L$ Jacobians. Products of many factors are unstable. If each factor shrinks a vector by 10%, after 50 layers the signal is $0.9^{50} \approx 0.005$ of its original size. If each factor grows it by 10%, the signal is about $117$ times larger. Neither extreme is useful. In the first case the early layers receive almost no learning signal. In the second, a single gradient step can push parameters far outside the region where the local linear approximation holds.

This is the **vanishing and exploding gradient problem**. Bengio, Simard and Frasconi analysed it for recurrent networks, where the same Jacobian is applied once per time step [@bengio1994learning], and Pascanu, Mikolov and Bengio later gave a geometric treatment along with the gradient-clipping remedy [@pascanu2013difficulty]. Feedforward networks have the same issue with depth in place of time. Glorot and Bengio showed experimentally that with the initialisations common in the late 2000s, activations and gradients in deep sigmoid and tanh networks either saturated or shrank layer by layer [@glorot2010understanding].

Modern deep networks train reliably because three ideas, introduced between 2010 and 2016, each keep the signal at a usable scale:

1. **Initialisation** chooses weight variances so that activations and gradients keep roughly constant variance through the layers at the start of training.
2. **Normalisation layers** (BatchNorm, LayerNorm) re-standardise activations explicitly, so the scale stays controlled throughout training.
3. **Residual connections** add an identity path, so the end-to-end Jacobian is "identity plus something" rather than a pure product.

This post derives each from the variance-propagation argument and then looks at how they interact, ending with the Transformer's pre-norm versus post-norm question.

## Notation

Consider a fully connected layer with $n_{\text{in}}$ inputs and $n_{\text{out}}$ outputs:

$$
z = W x + b, \qquad h = \phi(z),
$$

where $W \in \mathbb{R}^{n_{\text{out}} \times n_{\text{in}}}$, $x \in \mathbb{R}^{n_{\text{in}}}$ is the previous layer's activation and $\phi$ is an elementwise nonlinearity. Write $x^{(\ell)}$ for the input to layer $\ell$ and $z^{(\ell)}$ for its pre-activation. During backpropagation, $\delta^{(\ell)} = \partial \mathcal{L} / \partial z^{(\ell)}$ is the gradient with respect to the pre-activation.

We follow Glorot and Bengio [@glorot2010understanding] and He et al. [@he2015delving] in making simplifying assumptions *at initialisation only*: weights are i.i.d. with mean zero and variance $\sigma_w^2$, independent of the inputs; biases are zero; and the coordinates of $x$ are i.i.d. These assumptions are approximations, but they predict the right scaling.

## Deriving variance-preserving initialisation

### The forward pass

Take one coordinate of the pre-activation, $z_i = \sum_{j=1}^{n_{\text{in}}} W_{ij} x_j$. Since $W_{ij}$ has mean zero and is independent of $x_j$, every term has mean zero and the terms are uncorrelated. Therefore

$$
\begin{aligned}
\operatorname{Var}(z_i)
&= \sum_{j=1}^{n_{\text{in}}} \operatorname{Var}(W_{ij} x_j) \\
&= \sum_{j=1}^{n_{\text{in}}} \Big( \mathbb{E}[W_{ij}^2]\, \mathbb{E}[x_j^2] - \big(\mathbb{E}[W_{ij}]\,\mathbb{E}[x_j]\big)^2 \Big) \\
&= n_{\text{in}}\, \sigma_w^2\, \mathbb{E}[x_j^2].
\end{aligned}
$$

Note the **second moment** $\mathbb{E}[x_j^2]$, not the variance. That distinction matters for ReLU, whose outputs are not zero-mean.

**Tanh (or any odd activation that is linear near zero).** If $z$ is small, $\tanh(z) \approx z$, so $\mathbb{E}[x^2] \approx \operatorname{Var}(z^{(\ell-1)})$. Keeping the variance constant from layer to layer then requires

$$
n_{\text{in}}\, \sigma_w^2 = 1 \quad\Longrightarrow\quad \sigma_w^2 = \frac{1}{n_{\text{in}}}.
$$

**ReLU.** If $z$ is symmetric around zero, then $\phi(z) = \max(z, 0)$ zeroes out exactly half of the distribution and keeps the other half unchanged:

$$
\mathbb{E}\big[\max(z,0)^2\big] = \int_0^\infty z^2 p(z)\, dz = \tfrac{1}{2} \mathbb{E}[z^2] = \tfrac{1}{2}\operatorname{Var}(z).
$$

Substituting into the forward recursion gives $\operatorname{Var}(z^{(\ell)}) = \tfrac{1}{2} n_{\text{in}} \sigma_w^2 \operatorname{Var}(z^{(\ell-1)})$, so preserving the variance needs

$$
\sigma_w^2 = \frac{2}{n_{\text{in}}}.
$$

This is **He (or Kaiming) initialisation** [@he2015delving]. The factor of 2 compensates exactly for the half of the signal that ReLU discards.

### The backward pass

Backpropagation through the same layer computes $\partial \mathcal{L}/\partial x = W^\top \delta$, with each coordinate of $\delta$ scaled by $\phi'(z)$. The same argument applied to the transposed matrix gives

$$
\operatorname{Var}\!\left(\frac{\partial \mathcal{L}}{\partial x_j}\right) = n_{\text{out}}\, \sigma_w^2\, \mathbb{E}\big[\phi'(z)^2\big]\, \operatorname{Var}\!\left(\frac{\partial \mathcal{L}}{\partial h_i}\right).
$$

For ReLU, $\phi'(z)^2$ is 1 with probability one half and 0 otherwise, so the gradient variance is preserved when $\sigma_w^2 = 2 / n_{\text{out}}$. For tanh near zero the condition is $\sigma_w^2 = 1/n_{\text{out}}$.

The forward condition depends on $n_{\text{in}}$ and the backward condition on $n_{\text{out}}$. Unless the layer is square, both cannot hold at once. Glorot and Bengio proposed the compromise [@glorot2010understanding]

$$
\sigma_w^2 = \frac{2}{n_{\text{in}} + n_{\text{out}}},
$$

which is the harmonic mean of the two conditions. It is usually implemented as a uniform distribution $U[-a, a]$ with $a = \sqrt{6/(n_{\text{in}} + n_{\text{out}})}$, since a uniform variable on $[-a,a]$ has variance $a^2/3$. He et al. note that for ReLU nets, using either the forward or the backward condition alone is enough in practice, because the product over layers of the ratio $n_{\text{in}}/n_{\text{out}}$ telescopes to the ratio of the first and last widths, which is a constant rather than something exponential in depth [@he2015delving].

> [!DEFINITION]
> **Variance-preserving initialisation.** For a layer with fan-in $n_{\text{in}}$ and fan-out $n_{\text{out}}$, draw weights with mean zero and variance
> - $\sigma_w^2 = 1/n_{\text{in}}$ ("LeCun"/Xavier forward) or $2/(n_{\text{in}}+n_{\text{out}})$ (Glorot) for tanh-like activations;
> - $\sigma_w^2 = 2/n_{\text{in}}$ (He, fan-in mode) or $2/n_{\text{out}}$ (He, fan-out mode) for ReLU.

### An experiment: 50 layers, five initialisations

The script below pushes a batch through a 50-layer, width-256 MLP, then backpropagates a random upstream gradient and reports the root-mean-square gradient that reaches the input.

```python title="init_depth.py"
import numpy as np

def forward_backward(depth, width, init, act, rng):
    """Push a batch through a deep MLP, then backprop a random upstream gradient."""
    x = rng.standard_normal((512, width))
    Ws, pre = [], []
    for _ in range(depth):
        if init == "small":   std = 0.01
        elif init == "xavier": std = np.sqrt(1.0 / width)   # Var = 1/n_in (tanh)
        elif init == "he":     std = np.sqrt(2.0 / width)   # Var = 2/n_in (ReLU)
        W = rng.standard_normal((width, width)) * std
        z = x @ W
        Ws.append(W); pre.append(z)
        x = np.tanh(z) if act == "tanh" else np.maximum(z, 0.0)
    out_std = x.std()
    g = rng.standard_normal(x.shape)                         # dL/d(output)
    for W, z in zip(reversed(Ws), reversed(pre)):
        g = g * ((1 - np.tanh(z) ** 2) if act == "tanh" else (z > 0))
        g = g @ W.T                                           # dL/d(layer input)
    return out_std, np.sqrt((g ** 2).mean())

rng = np.random.default_rng(0)
print(f"{'act':>4} {'init':>6} | {'std(h_50)':>10} {'rms grad at input':>18}")
for act, init in [("tanh", "small"), ("tanh", "xavier"), ("relu", "xavier"),
                  ("relu", "he"), ("relu", "small")]:
    s, g = forward_backward(50, 256, init, act, rng)
    print(f"{act:>4} {init:>6} | {s:10.3e} {g:18.3e}")
```

Output:

```text
 act   init |  std(h_50)  rms grad at input
tanh  small |  1.506e-40          1.555e-40
tanh xavier |  9.999e-02          1.202e-01
relu xavier |  1.404e-08          2.394e-08
relu     he |  7.411e-01          8.397e-01
relu  small |  6.061e-48          5.263e-48
```

The table shows the derivation in numbers. A fixed small standard deviation of $0.01$ gives a per-layer gain of $\sqrt{256} \times 0.01 = 0.16$, and after 50 layers the signal is around $10^{-40}$: numerically dead. Using the tanh rule ($1/n_{\text{in}}$) for a ReLU network loses a factor $\sqrt{2}$ per layer, about $2^{-25} \approx 3 \times 10^{-8}$ over 50 layers, which matches the $10^{-8}$ in the table. Only He initialisation keeps a ReLU network at order one in both directions. Tanh with $1/n_{\text{in}}$ decays slowly, to $0.1$. This is because $\tanh$ is contractive away from zero, so the linear approximation behind the rule is slightly optimistic.

### Beyond variance: the whole spectrum

Variance arguments track the *average* squared singular value of each layer's Jacobian. Saxe, McClelland and Ganguli studied deep *linear* networks and showed that the full distribution of singular values matters. Random Gaussian matrices with the right variance still have a spread of singular values, and the spread compounds with depth. Orthogonal initialisation, where every singular value equals one, gives depth-independent learning dynamics in their linear analysis [@saxe2014exact]. The general goal, keeping the end-to-end input-output Jacobian close to an isometry, is sometimes called *dynamical isometry*. Exact isometry is only achievable for some nonlinearities. Whether it is necessary for good performance in practical architectures remains an active research question.

## Normalisation layers

Initialisation fixes the scale at step zero. Once training starts, the weights change and nothing stops the activation scale from drifting. Normalisation layers re-standardise activations at every forward pass.

### Batch normalisation

> [!DEFINITION]
> **Batch normalisation** [@ioffe2015batch]. For a mini-batch $\{z_1, \dots, z_B\}$ of a single feature,
> $$
> \mu_{\mathcal{B}} = \frac{1}{B}\sum_{b=1}^{B} z_b, \qquad \sigma_{\mathcal{B}}^2 = \frac{1}{B}\sum_{b=1}^{B} (z_b - \mu_{\mathcal{B}})^2, \qquad \mathrm{BN}(z_b) = \gamma\, \frac{z_b - \mu_{\mathcal{B}}}{\sqrt{\sigma_{\mathcal{B}}^2 + \epsilon}} + \beta,
> $$
> with learnable scale $\gamma$ and shift $\beta$ per feature. At test time, $\mu_{\mathcal{B}}$ and $\sigma_{\mathcal{B}}^2$ are replaced by running averages collected during training.

The $\gamma, \beta$ pair lets the network undo the normalisation if that helps, so BN does not reduce expressiveness. An important consequence of normalising is **scale invariance**: if $W$ feeds into a BN layer, then $\mathrm{BN}((cW)x) = \mathrm{BN}(Wx)$ for any $c > 0$. The layer's output no longer depends on the weight norm, only on its direction. That is why BN networks tolerate poor initial scales and larger learning rates.

Ioffe and Szegedy motivated BN by **internal covariate shift**, the change in each layer's input distribution as earlier layers update. They report that, applied to a state-of-the-art image classifier, BN reached the same accuracy with 14 times fewer training steps [@ioffe2015batch]. The *explanation* was later questioned. Santurkar et al. present experiments in which distributional stability of layer inputs has little to do with BN's benefit. They argue instead that BN makes the loss landscape significantly smoother, so gradients are more predictive and larger steps are safe [@santurkar2018how]. The smoothness explanation has been influential, but there is still no complete theory of why normalisation helps.

### Layer normalisation

> [!DEFINITION]
> **Layer normalisation** [@ba2016layer]. For a single example's activation vector $z \in \mathbb{R}^{d}$,
> $$
> \mu = \frac{1}{d}\sum_{i=1}^{d} z_i, \qquad \sigma^2 = \frac{1}{d}\sum_{i=1}^{d} (z_i - \mu)^2, \qquad \mathrm{LN}(z)_i = \gamma_i\, \frac{z_i - \mu}{\sqrt{\sigma^2 + \epsilon}} + \beta_i.
> $$

The only difference from BN is the axis: BN normalises each feature across the batch, LN normalises each example across its features. That small change has large practical consequences, shown in the next snippet.

```python title="norms.py"
import numpy as np

def batch_norm(x, eps=1e-5):           # statistics over the batch axis (0)
    return (x - x.mean(0)) / np.sqrt(x.var(0) + eps)

def layer_norm(x, eps=1e-5):           # statistics over the feature axis (1)
    mu, var = x.mean(1, keepdims=True), x.var(1, keepdims=True)
    return (x - mu) / np.sqrt(var + eps)

rng = np.random.default_rng(0)
x = rng.normal(loc=3.0, scale=5.0, size=(64, 8))      # batch 64, 8 features
b, l = batch_norm(x), layer_norm(x)
print(f"BN: column 0 mean {b[:, 0].mean():+.2f}, std {b[:, 0].std():.2f}")
print(f"LN: row 0    mean {l[0].mean():+.2f}, std {l[0].std():.2f}")

# BN couples examples: the same input row gets a different output in a
# different mini-batch. LN does not.
row = x[:1]
for B in (2, 8, 64):
    batch = np.vstack([row, rng.normal(3.0, 5.0, size=(B - 1, 8))])
    print(f"B={B:2d}  BN(row)[0] = {batch_norm(batch)[0, 0]:+.3f}   "
          f"LN(row)[0] = {layer_norm(batch)[0, 0]:+.3f}")
```

```text
BN: column 0 mean +0.00, std 1.00
LN: row 0    mean -0.00, std 1.00
B= 2  BN(row)[0] = +1.000   LN(row)[0] = -0.407
B= 8  BN(row)[0] = +0.129   LN(row)[0] = -0.407
B=64  BN(row)[0] = +0.205   LN(row)[0] = -0.407
```

The BN output for the same input depends on which other examples share its mini-batch. With $B = 2$ it is always $\pm 1$, because two numbers standardised by their own mean and standard deviation can only become $-1$ and $+1$. The LN output is the same in every case. This explains the division of labour in practice: BN is standard in convolutional networks trained with large batches, while LN is standard in recurrent networks and Transformers, where batch statistics are awkward (variable sequence lengths, small per-device batches, autoregressive inference with batch size one).

## Residual connections

### The degradation problem

With good initialisation and BN, very deep plain networks *could* be trained, in the sense that the loss went down. He et al. observed a different problem: adding more layers to a plain network eventually made **training** error worse, not just test error [@he2016deep]. This cannot be overfitting. It is an optimisation failure, because a deeper network could in principle copy the shallower one and set the extra layers to the identity. Plain stacks of nonlinear layers are evidently bad at learning the identity.

### The residual reformulation

A residual block computes

$$
x^{(\ell+1)} = x^{(\ell)} + F\big(x^{(\ell)}; \theta_\ell\big),
$$

where $F$ is a small sub-network (two or three layers) called the *residual branch* [@he2016deep]. If the best thing a block can do is nothing, it only needs to drive $F$ to zero, which is easy (for example by shrinking the last weight matrix). He et al. report ImageNet results with residual networks of up to 152 layers, and an ensemble achieving 3.57% top-5 error on the ImageNet test set [@he2016deep].

### Why gradients survive: the derivation

Differentiate one block:

$$
\frac{\partial x^{(\ell+1)}}{\partial x^{(\ell)}} = I + \frac{\partial F}{\partial x^{(\ell)}}.
$$

Chain $L - \ell$ blocks together and expand the product:

$$
\begin{aligned}
\frac{\partial \mathcal{L}}{\partial x^{(\ell)}}
&= \frac{\partial \mathcal{L}}{\partial x^{(L)}} \prod_{k=L-1}^{\ell} \left( I + \frac{\partial F_k}{\partial x^{(k)}} \right) \\
&= \frac{\partial \mathcal{L}}{\partial x^{(L)}} \left( I + \sum_{k} \frac{\partial F_k}{\partial x^{(k)}} + \sum_{k > j} \frac{\partial F_k}{\partial x^{(k)}} \frac{\partial F_j}{\partial x^{(j)}} + \cdots \right).
\end{aligned}
$$

The leading term is $\partial \mathcal{L}/\partial x^{(L)}$ itself, delivered unchanged to every layer. However small the branch Jacobians are, the gradient cannot vanish through that term. He et al. made this argument explicit in the follow-up paper and showed that keeping the skip path a *pure* identity (no activation or scaling after the addition) is what makes it hold. Their "pre-activation" unit moves BN and ReLU inside the branch, and they report a 1001-layer ResNet reaching 4.62% error on CIFAR-10 [@he2016identity].

The expansion has $2^{L-\ell}$ terms, one per subset of blocks: each term is a *path* through the network that passes through some branches and skips the others. Veit, Wilber and Belongie took this view literally. They found that deleting individual blocks from a trained ResNet hurts much less than deleting layers from a plain network, and that in a 110-layer ResNet most of the gradient comes from paths only 10 to 34 layers deep [@veit2016residual]. *Interpretation:* a residual network behaves less like one very deep function and more like an implicit ensemble of many shallower ones.

### The forward pass needs care too

The identity path solves the gradient problem but creates a forward one. If the branch output is uncorrelated with its input and has the same variance (as variance-preserving initialisation would arrange), then

$$
\operatorname{Var}\big(x^{(\ell+1)}\big) = \operatorname{Var}\big(x^{(\ell)}\big) + \operatorname{Var}\big(F(x^{(\ell)})\big) = 2 \operatorname{Var}\big(x^{(\ell)}\big),
$$

and the activation scale doubles with every block. There are three common fixes:

- **Normalise after the addition** (post-norm): $x^{(\ell+1)} = \mathrm{LN}\big(x^{(\ell)} + F(x^{(\ell)})\big)$. This resets the variance to 1 every block. It is the original Transformer's layout [@vaswani2017attention].
- **Normalise the branch input** (pre-norm): $x^{(\ell+1)} = x^{(\ell)} + F\big(\mathrm{LN}(x^{(\ell)})\big)$. The branch now always sees unit-variance input and adds a fixed amount of variance, so $\operatorname{Var}(x^{(\ell)})$ grows *linearly*, $1 + \ell$, instead of exponentially.
- **Shrink the branch at initialisation.** Goyal et al. initialise the final BN scale $\gamma$ in each residual block to zero, so every block starts as the identity [@goyal2017accurate]. Many later schemes scale branches by a depth-dependent factor for the same reason.

The script below compares the forward scale and the input-to-output gradient ratio for 64 blocks of $F(x) = W_2\, \mathrm{ReLU}(W_1 x)$, with He-initialised $W_1$ and $\sigma_w^2 = 1/n$ for $W_2$.

```python title="residual.py"
import numpy as np

def ln(x):                       # LayerNorm without gain/bias, per row
    mu, sd = x.mean(1, keepdims=True), x.std(1, keepdims=True) + 1e-5
    y = (x - mu) / sd
    return y, (y, sd)

def ln_back(dy, cache):
    y, sd = cache
    return (dy - dy.mean(1, keepdims=True) - y * (dy * y).mean(1, keepdims=True)) / sd

def run(arch, depth=64, width=256, seed=0):
    rng = np.random.default_rng(seed)
    x = rng.standard_normal((256, width)); tape = []
    for _ in range(depth):
        W1 = rng.standard_normal((width, width)) * np.sqrt(2 / width)
        W2 = rng.standard_normal((width, width)) * np.sqrt(1 / width)
        u, c = ln(x) if arch == "pre-LN" else (x, None)      # branch input
        z = u @ W1; f = np.maximum(z, 0) @ W2                  # branch output
        if arch == "plain":    s = f
        else:                  s = x + f                       # residual add
        y, c2 = ln(s) if arch == "post-LN" else (s, None)
        tape.append((W1, W2, z, c, c2)); x = y
    fwd = x.std()
    g = rng.standard_normal(x.shape) / np.sqrt(x.size); g0 = np.linalg.norm(g)
    for W1, W2, z, c, c2 in reversed(tape):
        if c2 is not None: g = ln_back(g, c2)                  # through post-LN
        gf = ((g @ W2.T) * (z > 0)) @ W1.T                     # through branch
        if c is not None: gf = ln_back(gf, c)                  # through pre-LN
        g = gf if arch == "plain" else g + gf                  # identity path
    return fwd, np.linalg.norm(g) / g0

print(f"{'architecture':>13} | {'std(x_L)':>9} | ||dL/dx_0|| / ||dL/dx_L||")
for arch in ["plain", "residual", "post-LN", "pre-LN"]:
    fwd, ratio = run(arch)
    print(f"{arch:>13} | {fwd:9.2e} | {ratio:.2e}")
```

```text
 architecture |  std(x_L) | ||dL/dx_0|| / ||dL/dx_L||
        plain |  5.29e-01 | 7.82e-01
     residual |  2.60e+09 | 3.56e+09
      post-LN |  1.00e+00 | 1.29e+00
       pre-LN |  8.20e+00 | 8.45e+00
```

Three points stand out. First, the **plain** network is fine *at initialisation*, because the initialisation was chosen correctly. Residual connections are not needed to fix the step-zero scale; their benefit (the degradation result above) shows up during optimisation. Second, the **unnormalised residual** stack explodes as predicted: variance doubles per block, so the standard deviation grows like $2^{32} \approx 4 \times 10^{9}$ over 64 blocks. Third, **pre-LN** grows only linearly, giving a standard deviation of about $\sqrt{65} \approx 8.1$, and post-LN pins the forward scale at exactly 1.

> [!WARNING]
> This toy checks the *scale* of signals at initialisation in an MLP. It does not reproduce the training-dynamics results discussed next, which involve attention layers, a final output projection and the Adam optimiser. Treat it as an illustration of the variance algebra only.

## Pre-norm versus post-norm in Transformers

The original Transformer uses post-norm and needs a learning-rate **warmup**: the learning rate rises linearly over the first few thousand steps before decaying [@vaswani2017attention]. Xiong et al. analysed why. Using mean-field arguments, they prove that at initialisation the expected gradients of the parameters near the output layer of a Post-LN Transformer are large, so a large learning rate early in training is unstable, and warmup avoids this. For Pre-LN Transformers, their theory says the gradients are well behaved at initialisation, and their experiments report that Pre-LN models trained *without* warmup reach results comparable to baselines with less training time and tuning [@xiong2020layer].

The trade-off is not one-sided. Pre-norm's residual stream grows with depth (as the table shows), so each later block's contribution is relatively smaller. Pre-norm models also usually add a final LayerNorm before the output head, as in Xiong et al.'s Pre-LN design [@xiong2020layer]. Pre-norm has nonetheless become a common default in later large Transformer models. Whether post-norm, when trained stably, gives better final quality is still debated, and several hybrid schemes have been proposed. These notes do not take a side on that question.

## Try it

::demo{id="nn-architecture-3d"}

Step through the Transformer block in the explorer and find where the LayerNorm sits relative to the residual addition. Then compare it with the MLP block, and track how the tensor shape stays fixed along the residual stream: that fixed width is what makes $x + F(x)$ well defined.

## Pitfalls

- **Matching initialisation to activation.** The He factor of 2 is for ReLU. For GELU, SiLU or leaky ReLU the right gain differs slightly. Frameworks expose a `gain` argument for this reason. A mismatch costs a constant factor per layer, which compounds with depth.
- **Forgetting the fan mode.** Convolution fan-in is $k_h k_w C_{\text{in}}$, not $C_{\text{in}}$. Getting this wrong is a silent bug that only depth reveals.
- **BN train/eval mismatch.** Forgetting to switch BN to evaluation mode (running statistics) at test time gives batch-dependent predictions. Running a fully connected BN layer in training mode on a batch of one is degenerate: a single example normalised by its own mean is zero, and some frameworks raise an error instead.
- **BN with tiny batches.** As the `norms.py` output shows, statistics from very small batches are noisy, and with $B=2$ they are degenerate. Use LN or GroupNorm, or synchronise statistics across devices.
- **Weight decay on normalised weights.** Because BN makes a layer scale-invariant in $W$, shrinking $W$ does not change the function the layer computes. L2 decay on such weights therefore acts mainly by changing the norm of $W$, and with it the effective step size of later gradient updates, rather than by restricting the function. For weight decay as a regulariser more generally, see [Generalization, Regularization and Double Descent](/content/posts/generalization-and-double-descent).
- **Residual with a non-identity skip.** Putting a ReLU or scaling on the skip path breaks the "identity plus" Jacobian. He et al. report that such variants trained worse in their ablations [@he2016identity].
- **Gradient clipping is a patch, not a cure.** Clipping [@pascanu2013difficulty] bounds exploding updates but does nothing for vanishing gradients.

## Key takeaways

- Gradients through $L$ layers are products of $L$ Jacobians. Unless each factor has scale close to 1, the product vanishes or explodes exponentially with depth.
- Variance propagation gives $\operatorname{Var}(z) = n_{\text{in}} \sigma_w^2 \mathbb{E}[x^2]$, which leads to $\sigma_w^2 = 1/n_{\text{in}}$ for tanh-like units and $\sigma_w^2 = 2/n_{\text{in}}$ (He) for ReLU. Glorot's $2/(n_{\text{in}}+n_{\text{out}})$ balances the forward and backward conditions.
- Normalisation re-standardises activations throughout training. BN normalises across the batch and LN across features. BN makes layers scale-invariant, and its benefit is more convincingly explained by a smoother loss landscape than by internal covariate shift.
- Residual blocks have Jacobian $I + \partial F/\partial x$, so an undiminished copy of the output gradient reaches every layer. Unnormalised, they double the activation variance per block. Pre-norm makes the growth linear; post-norm resets it.
- Post-LN Transformers need warmup because gradients near the output are large at initialisation. Pre-LN Transformers can train without it [@xiong2020layer].

## Further reading

- Glorot and Bengio [@glorot2010understanding] and He et al. [@he2015delving] for the original variance analyses.
- Saxe, McClelland and Ganguli [@saxe2014exact] for exact learning dynamics in deep linear networks and orthogonal initialisation.
- Ioffe and Szegedy [@ioffe2015batch], Ba, Kiros and Hinton [@ba2016layer], and Santurkar et al. [@santurkar2018how] for normalisation.
- He et al. [@he2016deep; @he2016identity] and Veit, Wilber and Belongie [@veit2016residual] for residual networks.
- Xiong et al. [@xiong2020layer] for normalisation placement in Transformers.
- Prince [@prince2023understanding], Chapters 7 and 11, for a textbook treatment of initialisation and residual networks.
- In this series: [Backpropagation from Scratch](/content/posts/backpropagation-from-scratch) for the chain rule this post builds on, and [The Transformer, Line by Line](/content/posts/transformer-paper-notes) for where LayerNorm and residuals sit in that architecture. For the optimiser side (momentum, Adam, warmup), see [First-Order Methods: from Gradient Descent to Adam](/content/posts/first-order-methods-gd-to-adam). For the CNN where residuals were introduced, see [ResNet paper notes](/content/posts/resnet-paper-notes). Next in the series: [Generalization, Regularization and Double Descent](/content/posts/generalization-and-double-descent).
