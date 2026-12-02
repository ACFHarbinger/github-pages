---
title: "NeRF: Neural Radiance Fields, Paper Notes"
date: "2026-12-02"
category: "3D Computer Vision"
tags: ["Deep Learning", "3D Vision", "Neural Rendering", "Paper Notes"]
excerpt: "Paper notes on NeRF: the volume rendering integral and its quadrature derived step by step, positional encoding, hierarchical sampling, and how Mip-NeRF and Instant-NGP addressed aliasing and training speed."
status: published
series: computer-vision-3d
seriesOrder: 3
bibliography: ["computer-vision-3d.bib"]
kind: paper-notes
difficulty: advanced
---

## The problem: novel view synthesis

Given a few dozen photographs of a scene with known camera poses, render the scene from a viewpoint nobody photographed. Classical pipelines reconstruct explicit geometry first (see [structure from motion and multi-view stereo](/content/posts/structure-from-motion-and-mvs)), then texture it. They struggle with thin structures, reflections and semi-transparent materials. Learned methods before 2020 typically predicted discretized voxel grids with convolutional networks, which caps resolution by memory.

*NeRF: Representing Scenes as Neural Radiance Fields for View Synthesis* by Mildenhall et al. [@mildenhall2020nerf] proposed something much simpler. Represent the scene as a continuous function, parameterized by a plain multilayer perceptron, that returns a density and a colour for any 3D point and viewing direction. Render pixels with classical volume rendering, which is differentiable, and fit the MLP to the photographs by gradient descent. No 3D supervision is needed, only images and their poses. These notes derive the rendering equations carefully, then cover the two ingredients the paper shows are essential (positional encoding and hierarchical sampling), the reported results, the limitations, and two influential follow-ups: Mip-NeRF [@barron2021mipnerf] and Instant-NGP [@muller2022instant].

Prerequisites: the pinhole camera and ray back-projection from the [camera models post](/content/posts/camera-models-and-epipolar-geometry), and basic familiarity with MLPs and [backpropagation](/content/posts/backpropagation-from-scratch).

## Method: the radiance field

### Representation

A neural radiance field is a function

$$
F_\Theta : (\mathbf{x}, \mathbf{d}) \mapsto (\mathbf{c}, \sigma),
$$

where $\mathbf{x} \in \mathbb{R}^3$ is a position, $\mathbf{d}$ is a unit viewing direction, $\mathbf{c} \in [0, 1]^3$ is the emitted RGB colour and $\sigma \ge 0$ is the volume density. To keep geometry consistent across views, the paper makes $\sigma$ depend only on $\mathbf{x}$ and lets $\mathbf{c}$ depend on both.

The architecture reported in the paper [@mildenhall2020nerf]: the encoded position passes through 8 fully connected ReLU layers of width 256, with a skip connection that concatenates the input to the fifth layer's activation. An extra layer outputs $\sigma$ (rectified with a ReLU so it is non-negative) and a 256-dimensional feature vector. That feature is concatenated with the encoded viewing direction and passed through one more ReLU layer of width 128, and a final sigmoid layer outputs the colour. One MLP represents one scene.

### Rays

For a pixel, back-project a ray $\mathbf{r}(t) = \mathbf{o} + t\mathbf{d}$ from the camera centre $\mathbf{o}$ through the pixel, with $t$ restricted to near and far bounds $[t_n, t_f]$. The intrinsics and extrinsics needed for this come from the dataset: ground truth for synthetic scenes, and COLMAP structure-from-motion estimates for real ones [@mildenhall2020nerf; @schonberger2016structure].

## Derivation: the volume rendering integral

### Density as a termination rate

> [!DEFINITION]
> The **volume density** $\sigma(\mathbf{x})$ is the differential probability, per unit length, that a ray terminates at an infinitesimal particle at $\mathbf{x}$. The **transmittance** $T(t)$ is the probability that the ray travels from $t_n$ to $t$ without terminating.

This is the emission–absorption model of classical volume rendering [@kajiya1984ray; @max1995optical]. Write $\sigma(t)$ for $\sigma(\mathbf{r}(t))$. Surviving to $t + dt$ means surviving to $t$ and then not terminating in the next $dt$:

$$
\begin{aligned}
T(t + dt) &= T(t)\,\big(1 - \sigma(t)\,dt\big), \\
\frac{dT}{dt} &= -\sigma(t)\,T(t), \qquad T(t_n) = 1, \\
T(t) &= \exp\!\left(-\int_{t_n}^{t} \sigma(s)\,ds\right).
\end{aligned}
$$

The probability that the ray terminates in $[t, t + dt]$ is then $T(t)\,\sigma(t)\,dt$. If a ray that terminates at $t$ returns the colour $\mathbf{c}(\mathbf{r}(t), \mathbf{d})$ emitted there, the expected colour of the pixel is

$$
C(\mathbf{r}) = \int_{t_n}^{t_f} T(t)\,\sigma(\mathbf{r}(t))\,\mathbf{c}(\mathbf{r}(t), \mathbf{d})\,dt .
$$

This is equation (1) of the paper. The weights $T(t)\sigma(t)$ integrate to $1 - T(t_f)$, the probability of terminating anywhere in the interval. Any remaining probability is the background.

### From the integral to a sum

The network can only be queried at finitely many points, so the integral must be approximated. Choose samples $t_1 < t_2 < \dots < t_N$ in $[t_n, t_f]$ and let $\delta_i = t_{i+1} - t_i$. Assume $\sigma$ and $\mathbf{c}$ are constant, equal to $\sigma_i$ and $\mathbf{c}_i$, on each interval $[t_i, t_{i+1})$. Then the contribution of interval $i$ is

$$
\begin{aligned}
\int_{t_i}^{t_{i+1}} T(t)\,\sigma_i\,\mathbf{c}_i\,dt
&= \mathbf{c}_i \, T(t_i) \int_{0}^{\delta_i} \sigma_i \, e^{-\sigma_i s}\,ds \\
&= \mathbf{c}_i \, T(t_i) \left(1 - e^{-\sigma_i \delta_i}\right),
\end{aligned}
$$

where the first line uses $T(t_i + s) = T(t_i)\,e^{-\sigma_i s}$, which holds because the density is constant on the interval. The transmittance at the start of interval $i$ is a product of the per-interval survival probabilities:

$$
T_i := T(t_i) = \exp\!\left(-\sum_{j=1}^{i-1} \sigma_j \delta_j\right) = \prod_{j=1}^{i-1} \left(1 - \alpha_j\right), \qquad \alpha_j := 1 - e^{-\sigma_j \delta_j}.
$$

Summing over intervals gives the estimator used in NeRF, equation (3) of the paper, which follows Max's review [@max1995optical]:

$$
\hat{C}(\mathbf{r}) = \sum_{i=1}^{N} T_i \, \alpha_i \, \mathbf{c}_i = \sum_{i=1}^{N} w_i \, \mathbf{c}_i, \qquad w_i := T_i\,\alpha_i .
$$

Read in terms of $\alpha_i$, this is front-to-back alpha compositing with the "over" operator of Porter and Duff [@porter1984compositing]. The same formula is the image-formation model of [3D Gaussian Splatting](/content/posts/3d-gaussian-splatting), which is why the two methods can be compared so directly.

> [!THEOREM]
> The weights telescope: $\sum_{i=1}^{N} w_i = 1 - T_{N+1}$, where $T_{N+1} = \prod_{j=1}^{N}(1 - \alpha_j)$. In particular $0 \le \sum_i w_i \le 1$.

> [!PROOF]
> From the product form, $T_{i+1} = T_i (1 - \alpha_i)$, so $w_i = T_i \alpha_i = T_i - T_{i+1}$. Summing, $\sum_{i=1}^{N} (T_i - T_{i+1}) = T_1 - T_{N+1} = 1 - T_{N+1}$, since $T_1 = 1$.

So the weights form a sub-probability distribution over the samples. Hierarchical sampling exploits this, and it is also why a rendered depth or opacity map can be read off the same weights: depth is $\sum_i w_i t_i$ and opacity is $\sum_i w_i$.

### Stratified sampling

With fixed sample positions the MLP would only ever be queried at the same discrete depths, which limits resolution. NeRF instead partitions $[t_n, t_f]$ into $N$ equal bins and draws one sample uniformly inside each:

$$
t_i \sim \mathcal{U}\!\left[t_n + \tfrac{i - 1}{N}(t_f - t_n),\; t_n + \tfrac{i}{N}(t_f - t_n)\right].
$$

Over the course of optimization the network is evaluated at continuous positions, so the representation is continuous even though each estimate uses $N$ samples [@mildenhall2020nerf].

### The loss

Everything above is differentiable in $\sigma_i$ and $\mathbf{c}_i$, hence in $\Theta$. The training loss is the squared error between rendered and observed pixel colours over a batch of rays $\mathcal{R}$, applied to both a coarse and a fine rendering (explained below):

$$
\mathcal{L} = \sum_{\mathbf{r} \in \mathcal{R}} \left( \big\lVert \hat{C}_c(\mathbf{r}) - C(\mathbf{r}) \big\rVert_2^2 + \big\lVert \hat{C}_f(\mathbf{r}) - C(\mathbf{r}) \big\rVert_2^2 \right).
$$

## Positional encoding

Feeding raw $(x, y, z, \theta, \phi)$ to the MLP produces blurry renderings. The paper connects this to the observation of Rahaman et al. that deep ReLU networks are biased towards low-frequency functions [@rahaman2019spectral], and maps each input coordinate $p$ (normalized to $[-1, 1]$) through

$$
\gamma(p) = \big(\sin(2^0 \pi p), \cos(2^0 \pi p), \dots, \sin(2^{L-1} \pi p), \cos(2^{L-1} \pi p)\big),
$$

with $L = 10$ for position and $L = 4$ for direction [@mildenhall2020nerf]. Applied to each of the three components, that is $3 \times 2 \times 10 = 60$ inputs for $\mathbf{x}$ and $3 \times 2 \times 4 = 24$ for $\mathbf{d}$. The name echoes the [Transformer's positional encoding](/content/posts/transformer-paper-notes), but the purpose differs: here it lifts continuous coordinates into a space where high-frequency functions are easy to represent. Tancik et al. later explained the effect through the neural tangent kernel: a Fourier feature mapping turns the network's effective kernel into a stationary kernel with tunable bandwidth [@tancik2020fourier].

The paper's ablation on its realistic synthetic dataset quantifies the effect. Removing positional encoding lowers PSNR from 31.01 dB to 28.77 dB; using $L = 5$ gives 30.59 dB and $L = 15$ gives 30.81 dB, both below the chosen $L = 10$ [@mildenhall2020nerf].

## Hierarchical sampling

Most samples along a ray land in empty space or behind the first surface, where they contribute almost nothing. NeRF trains two networks. The **coarse** network is evaluated at $N_c$ stratified samples; its weights $w_i$, normalized to $\hat{w}_i = w_i / \sum_j w_j$, define a piecewise-constant probability density along the ray. Then $N_f$ additional samples are drawn from that density by inverse transform sampling, and the **fine** network is evaluated at all $N_c + N_f$ samples [@mildenhall2020nerf]. The paper describes this as similar in goal to importance sampling, but the samples are used as a non-uniform discretization of the whole integral rather than as independent Monte Carlo estimates.

The defaults are $N_c = 64$ and $N_f = 128$. In the ablation, replacing the hierarchy by a single network with 256 samples drops PSNR from 31.01 dB to 30.06 dB, even though that network sees more samples per ray than the coarse network does [@mildenhall2020nerf].

### Worked example: quadrature and resampling on one ray

The snippet below renders a single ray through a thin, semi-transparent shell whose density integrates to exactly 1, so the analytic opacity is $1 - e^{-1}$. The shell is red on its near half and blue on its far half; the analytic colour is $(1 - e^{-1/2},\, 0,\, e^{-1/2} - e^{-1})$, by the same integral restricted to each half. It checks the telescoping identity, shows how the quadrature converges as $N$ grows, and implements NeRF's inverse-transform resampling.

```python title="nerf_ray.py"
import numpy as np

rng = np.random.default_rng(0)
t_near, t_far = 2.0, 6.0
mu, s = 4.0, 0.05                                  # a thin semi-transparent shell at t = 4
def sigma(t):                                      # density, integrates to 1.0 along the ray
    return np.exp(-0.5 * ((t - mu) / s) ** 2) / (s * np.sqrt(2 * np.pi))
def color(t):                                      # red before the shell, blue after
    return np.where(t[:, None] < mu, [1.0, 0.0, 0.0], [0.0, 0.0, 1.0])

def stratified(n):                                 # one uniform sample per bin (NeRF eq. 2)
    edges = np.linspace(t_near, t_far, n + 1)
    return edges[:-1] + rng.uniform(size=n) * np.diff(edges)

def render(t):
    delta = np.diff(np.r_[t, t_far])               # last interval ends at the far bound
    alpha = 1.0 - np.exp(-sigma(t) * delta)
    T = np.cumprod(np.r_[1.0, 1.0 - alpha[:-1]])   # transmittance before sample i
    w = T * alpha
    return w, w @ color(t), T[-1] * (1 - alpha[-1])

print(f"analytic: opacity {1 - np.exp(-1):.4f}, "
      f"rgb [{1 - np.exp(-0.5):.3f} 0. {np.exp(-0.5) - np.exp(-1):.3f}]")
for n in [16, 64, 256]:
    w, c, T_end = render(stratified(n))
    print(f"N={n:3d}: opacity sum(w)={w.sum():.4f}  1-T_end={1 - T_end:.4f}  "
          f"rgb={np.round(c, 3)}")

def sample_pdf(t, w, n_fine):                      # inverse transform sampling (NeRF sec. 5.2)
    edges = np.r_[t, t_far]                        # bin i spans [t_i, t_{i+1})
    pdf = (w + 1e-5) / (w + 1e-5).sum()
    cdf = np.r_[0.0, np.cumsum(pdf)]
    u = rng.uniform(size=n_fine)
    i = np.clip(np.searchsorted(cdf, u, side="right") - 1, 0, len(w) - 1)
    frac = (u - cdf[i]) / pdf[i]
    return edges[i] + frac * (edges[i + 1] - edges[i])

t_c = stratified(64)
w_c, _, _ = render(t_c)
t_f = sample_pdf(t_c, w_c, 128)
near = lambda t: np.mean(np.abs(t - mu) < 3 * s)
print(f"fraction within 3 std of the shell: coarse {near(t_c):.3f}, fine {near(t_f):.3f}")
```

```text
analytic: opacity 0.6321, rgb [0.393 0. 0.239]
N= 16: opacity sum(w)=0.5131  1-T_end=0.5131  rgb=[0.478 0.    0.035]
N= 64: opacity sum(w)=0.6906  1-T_end=0.6906  rgb=[0.237 0.    0.453]
N=256: opacity sum(w)=0.6320  1-T_end=0.6320  rgb=[0.385 0.    0.247]
fraction within 3 std of the shell: coarse 0.062, fine 0.992
```

Three observations. The identity $\sum_i w_i = 1 - T_{N+1}$ holds to every printed digit. The shell is about 0.3 units thick (three standard deviations either side), so with 16 samples (bins 0.25 wide) only one or two samples land in it and the estimate is poor; with 64 samples (bins about 0.06 wide) it is still noisy and here overshoots. With 256 samples both opacity and colour are close to the analytic values. And after one round of resampling, 99% of the 128 fine samples fall within three standard deviations of the shell, compared with 6% of the coarse samples. A small constant is added to the weights before normalizing, a common safeguard so that no bin has zero probability; that detail is this snippet's choice, not a claim about the paper. The scene and numbers here are synthetic.

## Training and reported results

The paper samples a batch of 4,096 rays per iteration, uses Adam with a learning rate decaying exponentially from $5 \times 10^{-4}$ to $5 \times 10^{-5}$, and reports that a single scene typically takes 100–300k iterations, about 1–2 days on one NVIDIA V100 GPU [@mildenhall2020nerf]. Rendering is also slow: between 150 and 200 million network queries per image, about 30 seconds per frame on a V100.

The quantitative comparison (PSNR in dB, higher is better; LPIPS lower is better), as reported by [@mildenhall2020nerf]:

| Dataset | PSNR | SSIM | LPIPS |
| --- | --- | --- | --- |
| Diffuse Synthetic 360 | 40.15 | 0.991 | 0.023 |
| Realistic Synthetic 360 | 31.01 | 0.947 | 0.081 |
| Real Forward-Facing | 26.50 | 0.811 | 0.250 |

On all three datasets these numbers are above the prior methods the paper compares against (SRN, Neural Volumes and LLFF) in PSNR. The realistic synthetic dataset, eight path-traced objects rendered at 800 × 800 pixels with 100 training views each, became the standard "Blender" benchmark for later work.

## Limitations

The paper's conclusion names two directions: making optimization and rendering more efficient, and interpretability, since it is unclear how to reason about the quality and failure modes of a scene stored in network weights [@mildenhall2020nerf]. Follow-up papers identified further limitations in their own abstracts:

- **Aliasing.** One ray per pixel produces blurred or aliased renderings when training or test images observe content at different resolutions [@barron2021mipnerf].
- **Unbounded scenes.** When the camera can point in any direction and content can be at any distance, NeRF-like models produce blurry renderings and are slow to train [@barron2022mipnerf360].
- **Uncontrolled photos.** NeRF assumes static scenes under fixed lighting and cannot model variable illumination or transient occluders in internet photo collections [@martinbrualla2021nerfw].
- **Speed.** Training and rendering costs motivated grid- and hash-based representations, discussed next.

## Follow-up: Mip-NeRF and integrated positional encoding

Mip-NeRF replaces each ray with a cone and each sample point with a conical frustum, approximated by a multivariate Gaussian with mean $\boldsymbol{\mu}$ and covariance $\Sigma$ [@barron2021mipnerf]. Instead of encoding a point, it encodes the *expected* positional encoding over the Gaussian, the **integrated positional encoding** (IPE). The key one-dimensional identity is the expectation of a sinusoid under a Gaussian. With $x \sim \mathcal{N}(\mu, \sigma^2)$, the characteristic function gives

$$
\begin{aligned}
\mathbb{E}\left[e^{\,i x}\right] &= e^{\,i\mu - \sigma^2/2}, \\
\mathbb{E}[\sin x] &= \operatorname{Im} \mathbb{E}\left[e^{\,i x}\right] = \sin(\mu)\, e^{-\sigma^2/2}, \\
\mathbb{E}[\cos x] &= \operatorname{Re} \mathbb{E}\left[e^{\,i x}\right] = \cos(\mu)\, e^{-\sigma^2/2}.
\end{aligned}
$$

Each encoding frequency $2^\ell$ scales the variance by $4^\ell$, so the paper's IPE multiplies the sines and cosines of the lifted mean by $\exp\!\big(-\tfrac{1}{2}\operatorname{diag}(\Sigma_\gamma)\big)$ with $\operatorname{diag}(\Sigma_\gamma) = [\operatorname{diag}(\Sigma), 4\operatorname{diag}(\Sigma), \dots, 4^{L-1}\operatorname{diag}(\Sigma)]$. The effect is a built-in low-pass filter. Frequencies whose period is smaller than the frustum are damped towards zero, so distant or small pixels see a smoothed scene instead of an aliased one.

Mip-NeRF also uses a single MLP for both coarse and fine passes. The abstract reports that it is 7% faster than NeRF and half the size, reduces average error by 17% on NeRF's dataset and by 60% on a multiscale variant the authors introduce, and matches a brute-force supersampled NeRF on that multiscale data while being 22 times faster [@barron2021mipnerf]. Mip-NeRF 360 extends it to unbounded scenes with a non-linear scene parameterization, online distillation and a distortion-based regularizer [@barron2022mipnerf360].

## Follow-up: Instant-NGP and multiresolution hash encoding

Instant-NGP keeps the volume renderer but moves most of the representation's capacity from the MLP into a trainable input encoding [@muller2022instant]. It defines $L$ grids whose resolutions grow geometrically between $N_{\min}$ and $N_{\max}$:

$$
N_l = \left\lfloor N_{\min} \, b^{\,l} \right\rfloor, \qquad b = \exp\!\left(\frac{\ln N_{\max} - \ln N_{\min}}{L - 1}\right).
$$

Each level stores up to $T$ feature vectors of dimension $F$. Coarse levels index their grid directly. At fine levels, where the grid has more vertices than $T$, a vertex with integer coordinates $\mathbf{x}$ is mapped to a table slot by a spatial hash,

$$
h(\mathbf{x}) = \left( \bigoplus_{i=1}^{d} x_i \, \pi_i \right) \bmod T, \qquad \pi_1 = 1, \; \pi_2 = 2\,654\,435\,761, \; \pi_3 = 805\,459\,861,
$$

where $\oplus$ is bitwise XOR. A query point's features are trilinearly interpolated from its voxel's corners at every level, concatenated, and passed to a small MLP. The paper's typical values are $L = 16$, $F = 2$, $N_{\min} = 16$, $T$ between $2^{14}$ and $2^{24}$, and $N_{\max}$ between 512 and 524,288 [@muller2022instant]. Hash collisions are not resolved explicitly. The abstract states that the multiresolution structure lets the network disambiguate them, and the paper argues that when two points collide, the gradients of the more important one dominate the averaged update. With fully fused CUDA kernels, the abstract reports training high-quality neural graphics primitives "in a matter of seconds" and rendering "in tens of milliseconds" at 1920 × 1080 [@muller2022instant].

Other routes to speed dropped the MLP entirely. Plenoxels store density and spherical-harmonic colour coefficients in a sparse voxel grid and report optimization two orders of magnitude faster than NeRF with no loss in visual quality [@fridovichkeil2022plenoxels]. TensoRF factorizes the feature grid into low-rank tensor components [@chen2022tensorf]. 3D Gaussian Splatting abandons ray marching altogether, as covered in the [next post](/content/posts/3d-gaussian-splatting).

## Interpretation and intuition

The following is interpretation rather than a claim from the papers.

- **NeRF is inverse rendering with a very flexible prior.** The physics (emission–absorption volume rendering) is fixed and simple; all the scene complexity goes into the MLP. Multi-view consistency comes from the requirement that one 3D function explains every photograph.
- **Density without surfaces.** NeRF never decides where a surface is. Opaque surfaces emerge as thin regions of very high density, and semi-transparent effects come for free, which also makes the geometry hard to extract cleanly.
- **Encodings carry the capacity.** The history from positional encoding to IPE to hash grids is a progression in how much of the representation lives in the input encoding rather than the network weights.

## Pitfalls

- **Bounds and coordinates.** Positional encoding assumes inputs in $[-1, 1]$. Scenes must be centred and scaled, and $t_n, t_f$ chosen to bracket the content.
- **Pose errors.** NeRF trusts the given poses. Small calibration errors show up as blur or ghosting, which is why the quality of the [SfM stage](/content/posts/structure-from-motion-and-mvs) matters.
- **Too few views.** With 25 instead of 100 training images, the ablation reports PSNR falling from 31.01 dB to 27.78 dB on the synthetic scenes [@mildenhall2020nerf]. With very sparse views the optimization can fit the training images with wrong geometry.
- **Floaters.** Optimization can get stuck with spurious blobs of density, "floaters", close to the input cameras. The 3DGS paper notes that its own optimization suffers from this "similar to other volumetric representations" [@kerbl20233d].
- **Comparing PSNR across papers.** Datasets, resolutions and train/test splits differ. Quote numbers from the paper that produced them.

## Key takeaways

- NeRF represents a scene as an MLP $(\mathbf{x}, \mathbf{d}) \mapsto (\mathbf{c}, \sigma)$ and fits it to posed images through differentiable volume rendering.
- The rendering integral follows from treating density as a termination rate; with piecewise-constant density it becomes alpha compositing, $\hat{C} = \sum_i T_i \alpha_i \mathbf{c}_i$ with $\alpha_i = 1 - e^{-\sigma_i \delta_i}$.
- The compositing weights telescope to $1 - T_{N+1}$, so they form a distribution that can drive importance resampling.
- Positional encoding counters the spectral bias of MLPs; hierarchical sampling concentrates samples where the weights are large. The paper's ablations show both matter.
- Mip-NeRF filters the encoding over a cone's footprint to remove aliasing; Instant-NGP moves capacity into a multiresolution hash grid to train in seconds.

## Further reading

- Mildenhall et al. [@mildenhall2020nerf]: the original paper; its appendix details the architecture.
- Max [@max1995optical] and Kajiya and Von Herzen [@kajiya1984ray]: the volume rendering models NeRF builds on.
- Tancik et al. [@tancik2020fourier] and Rahaman et al. [@rahaman2019spectral]: why Fourier features help MLPs.
- Barron et al. on Mip-NeRF [@barron2021mipnerf] and Mip-NeRF 360 [@barron2022mipnerf360]; Müller et al. on Instant-NGP [@muller2022instant].
- In this series: [3D Gaussian Splatting](/content/posts/3d-gaussian-splatting) for the rasterization-based successor, and the [generative models overview](/content/posts/generative-models-vae-gan-diffusion) for how learned priors are combined with scene representations elsewhere.
