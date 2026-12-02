---
title: "3D Gaussian Splatting Explained"
date: "2026-12-02"
category: "3D Computer Vision"
tags: ["3D Vision", "Neural Rendering", "Computer Vision", "Deep Learning"]
excerpt: "How 3D Gaussian Splatting renders radiance fields in real time: anisotropic Gaussian primitives, the EWA covariance projection derived step by step, spherical-harmonics colour, tile-based alpha blending and adaptive density control."
status: published
series: computer-vision-3d
seriesOrder: 4
bibliography: ["computer-vision-3d.bib"]
kind: explainer
difficulty: advanced
---

## Why replace the ray marcher

[NeRF](/content/posts/nerf-paper-notes) showed that a scene can be fitted from posed photographs by differentiable volume rendering [@mildenhall2020nerf]. Its weakness is cost. Every pixel needs a ray, every ray needs dozens to hundreds of samples, and every sample is a query of a neural network. Grid- and hash-based variants such as Plenoxels [@fridovichkeil2022plenoxels] and Instant-NGP [@muller2022instant] cut training time from the day or more that NeRF needed to minutes. They still march rays through mostly empty space, though, and none of them rendered unbounded real-world scenes at real-time rates at high resolution.

*3D Gaussian Splatting for Real-Time Radiance Field Rendering* by Kerbl, Kopanas, Leimkühler and Drettakis [@kerbl20233d] changes the rendering primitive instead of the network. The scene becomes an explicit, unstructured set of millions of anisotropic 3D Gaussians, each with a position, a covariance, an opacity and a view-dependent colour. Instead of marching rays, the renderer *projects* each Gaussian onto the screen as a 2D elliptical "splat", sorts the splats by depth and alpha-blends them, which is what GPUs do well. The image formation model is the same as NeRF's quadrature, so the whole pipeline remains differentiable and can be fitted to photographs by gradient descent.

This post explains each ingredient precisely: the primitive and how its covariance is kept valid during optimization, the projection of a 3D covariance to the screen (EWA splatting [@zwicker2001ewa; @zwicker2002ewa]), spherical-harmonics colour, the tile-based rasterizer, and the adaptive density control that grows and prunes the set of Gaussians. It then summarizes the reported results, the limitations the authors list, and two follow-ups. Prerequisites are the [pinhole camera model](/content/posts/camera-models-and-epipolar-geometry) and the [volume rendering quadrature from the NeRF notes](/content/posts/nerf-paper-notes).

## The primitive

> [!DEFINITION]
> A **3D Gaussian primitive** is a tuple $(\mu, \Sigma, o, \mathbf{k})$ with mean $\mu \in \mathbb{R}^3$, symmetric positive semi-definite covariance $\Sigma \in \mathbb{R}^{3 \times 3}$, opacity $o \in [0, 1)$ and spherical-harmonics coefficients $\mathbf{k}$ for the colour. Its unnormalized footprint in space is
> $$
> G(x) = \exp\!\left(-\tfrac{1}{2}(x - \mu)^\top \Sigma^{-1} (x - \mu)\right).
> $$

Note that $G$ is not normalized to integrate to one: its peak value is $1$, and the opacity $o$ scales it during blending [@kerbl20233d]. The level sets of $G$ are ellipsoids whose axes are the eigenvectors of $\Sigma$ and whose radii are proportional to the square roots of its eigenvalues. A single Gaussian can therefore be a round blob, a flat disk lying on a surface, or a thin needle along an edge. The paper's ablation, which replaces the full covariance with a single radius per Gaussian, reports that anisotropy substantially improves how well Gaussians align with surfaces and therefore rendering quality at the same number of points [@kerbl20233d].

Why Gaussians? Three properties make them a good fit:

1. They are **differentiable** everywhere with respect to every parameter, so gradients flow from pixel errors to positions and shapes.
2. They are **closed under affine maps** and under marginalization, so the projection to the screen of a 3D Gaussian is, to first order, a 2D Gaussian with a covariance given in closed form. This is the basis of EWA splatting.
3. They have **compact effective support**. Almost all of the mass lies within three standard deviations, so each splat touches only a bounded screen region and can be culled cheaply.

### Keeping the covariance valid

Gradient descent on the nine entries of $\Sigma$ would quickly produce matrices that are not positive semi-definite, which have no meaning as covariances. The paper instead factors the covariance like an ellipsoid [@kerbl20233d]:

$$
\Sigma = R S S^\top R^\top,
$$

where $S = \operatorname{diag}(s_1, s_2, s_3)$ holds the axis scales and $R$ is a rotation. The optimizer stores a 3-vector $s$ and a quaternion $q$, normalizes $q$ to unit length to obtain $R$, and passes scales through an exponential activation so they stay positive.

> [!THEOREM]
> For any rotation $R$ and diagonal $S$, the matrix $\Sigma = R S S^\top R^\top$ is symmetric positive semi-definite, with eigenvalues $s_1^2, s_2^2, s_3^2$ and eigenvectors the columns of $R$.

> [!PROOF]
> Symmetry: $\Sigma^\top = (R S S^\top R^\top)^\top = R S S^\top R^\top$. For any $v$, let $u = S^\top R^\top v$. Then $v^\top \Sigma v = u^\top u = \lVert u \rVert^2 \ge 0$. Finally $\Sigma R = R S S^\top R^\top R = R S^2$ because $R^\top R = I$, so column $r_i$ of $R$ satisfies $\Sigma r_i = s_i^2 r_i$.

Every covariance arises this way (the spectral theorem gives $\Sigma = Q \Lambda Q^\top$ with orthogonal $Q$, and flipping one column turns $Q$ into a rotation), so nothing is lost in expressiveness. Opacity goes through a sigmoid for the same reason [@kerbl20233d].

Counting parameters gives a feel for the memory footprint: 3 for the position, 3 for the scales, 4 for the quaternion, 1 for the opacity, and $3 \times 16 = 48$ for degree-3 spherical harmonics, so 59 floats per Gaussian. The paper reports 1 to 5 million Gaussians for the scenes it tests [@kerbl20233d].

## Projecting a 3D Gaussian to the screen

This is the mathematical heart of the method, and it predates it by two decades. Westover's footprint splatting [@westover1990footprint] projected reconstruction kernels to the image plane. Zwicker et al. derived the elliptical weighted average (EWA) formulation for volumes and surfaces [@zwicker2001ewa; @zwicker2002ewa], which 3D Gaussian Splatting uses directly.

### Step 1: affine maps of Gaussians

If $x \sim \mathcal{N}(\mu, \Sigma)$ and $y = A x + b$, then $y \sim \mathcal{N}(A\mu + b, A \Sigma A^\top)$. The covariance part follows from bilinearity:

$$
\begin{aligned}
\operatorname{Cov}(y) &= \mathbb{E}\big[(A x + b - A\mu - b)(A x + b - A\mu - b)^\top\big] \\
&= A\, \mathbb{E}\big[(x - \mu)(x - \mu)^\top\big] A^\top \\
&= A \Sigma A^\top .
\end{aligned}
$$

The world-to-camera transform $x_c = W x + t$ is affine, so a Gaussian in world coordinates becomes a Gaussian in camera coordinates with mean $W\mu + t$ and covariance $W \Sigma W^\top$.

### Step 2: linearize the perspective projection

The pinhole projection with focal lengths $f_x, f_y$ and principal point $(c_x, c_y)$ maps camera coordinates $x_c = (X, Y, Z)$ to pixels

$$
\pi(x_c) = \begin{pmatrix} f_x X / Z + c_x \\ f_y Y / Z + c_y \end{pmatrix}.
$$

This is not affine, because of the division by $Z$. EWA replaces it by its first-order Taylor expansion around the Gaussian's centre $t_c = W\mu + t = (t_X, t_Y, t_Z)$:

$$
\pi(x_c) \approx \pi(t_c) + J\,(x_c - t_c), \qquad
J = \frac{\partial \pi}{\partial x_c}\Big|_{t_c} =
\begin{pmatrix}
f_x / t_Z & 0 & -f_x t_X / t_Z^2 \\
0 & f_y / t_Z & -f_y t_Y / t_Z^2
\end{pmatrix}.
$$

The entries come from differentiating $f_x X / Z$: the derivative with respect to $X$ is $f_x / Z$, with respect to $Y$ is $0$, and with respect to $Z$ is $-f_x X / Z^2$, all evaluated at $t_c$. Similarly for the second row.

### Step 3: compose

Under the linearization, the screen-space position is an affine function of the world point, so Step 1 applies to the composition:

$$
\begin{aligned}
\mu' &= \pi(W\mu + t), \\
\Sigma' &= J\, W \Sigma W^\top J^\top \in \mathbb{R}^{2 \times 2}.
\end{aligned}
$$

This is equation (5) of the paper, which writes the $3 \times 3$ version and then drops the third row and column [@kerbl20233d]. Using the $2 \times 3$ Jacobian directly gives the same $2 \times 2$ block. Dropping the depth row is not an arbitrary truncation. Integrating a 3D Gaussian along the viewing direction yields a 2D Gaussian whose covariance is the corresponding $2 \times 2$ block, which is how Zwicker et al. derive it for volume rendering [@zwicker2001ewa].

At a pixel $p$, the effective opacity of splat $i$ is then

$$
\alpha_i(p) = o_i \exp\!\left(-\tfrac{1}{2}(p - \mu_i')^\top \Sigma_i'^{-1} (p - \mu_i')\right).
$$

> [!WARNING]
> The linearization is exact only at the centre. A Gaussian that is large relative to its depth, or far off the optical axis with a wide field of view, is distorted by the true projection in ways the affine model misses. The worked example below measures the size of this error. Gaussians very close to the near plane are the worst case; the paper rejects them with a guard band because their projected covariance is unstable [@kerbl20233d].

## Colour from spherical harmonics

Appearance depends on the viewing direction because of specular highlights and other non-Lambertian effects. NeRF feeds the direction into its MLP. 3D Gaussian Splatting stores, per Gaussian and per colour channel, coefficients of a **real spherical harmonics** expansion, following the practice of Plenoxels and Instant-NGP [@fridovichkeil2022plenoxels; @muller2022instant; @kerbl20233d]:

$$
c(\mathbf{d}) = \sum_{\ell = 0}^{L} \sum_{m = -\ell}^{\ell} k_{\ell}^{m}\, Y_{\ell}^{m}(\mathbf{d}),
$$

where $\mathbf{d}$ is the unit direction from the camera centre to the Gaussian's mean and $Y_\ell^m$ are the real SH basis functions. Degree $L$ uses $(L+1)^2$ coefficients per channel. The paper uses four bands ($L = 3$, so 16 coefficients per channel) [@kerbl20233d]. The degree-0 term is the constant $Y_0^0 = 1/(2\sqrt{\pi})$, so $k_0^0$ encodes the diffuse colour; higher bands add increasingly sharp angular variation.

Spherical harmonics are the standard low-frequency basis on the sphere in graphics. They are used, for example, for irradiance environment maps [@ramamoorthi2001efficient]. Two consequences follow. First, very sharp reflections cannot be represented by a single degree-3 Gaussian; the optimizer compensates with more Gaussians. Second, a direction seen by no training camera has an unconstrained SH value. The paper reports that when angular coverage is incomplete, the optimizer can produce wrong diffuse colours, and it counters this by optimizing only the degree-0 band first and then enabling one more band every 1,000 iterations [@kerbl20233d].

## Image formation: sorted alpha blending

Once projected, the Gaussians overlapping a pixel are sorted front to back and composited with the standard "over" operator [@porter1984compositing]:

$$
C(p) = \sum_{i = 1}^{N} c_i\, \alpha_i(p) \prod_{j = 1}^{i - 1} \big(1 - \alpha_j(p)\big).
$$

This is the same expression as NeRF's quadrature, $\hat{C} = \sum_i T_i (1 - e^{-\sigma_i \delta_i}) c_i$ with $T_i = \prod_{j < i} e^{-\sigma_j \delta_j}$, once one identifies $\alpha_i = 1 - e^{-\sigma_i \delta_i}$ (derived in the [NeRF notes](/content/posts/nerf-paper-notes), together with the classical optical models it builds on). The difference is where the $\alpha_i$ come from. NeRF samples a continuous density along the ray; splatting evaluates a list of discrete, sorted primitives. The paper stresses that the two share an equivalent image formation model, which is why a point-based renderer can be trained with the same photometric losses [@kerbl20233d].

## The tile-based rasterizer

The rasterizer is what turns the representation into real-time rendering. As described in the paper [@kerbl20233d]:

1. **Tiles and culling.** The screen is split into $16 \times 16$ pixel tiles. Gaussians whose 99% confidence ellipse misses the view frustum are culled, and a guard band rejects those near the near plane or far outside the frustum.
2. **Duplication and keys.** Each Gaussian is instantiated once per tile it overlaps. Each instance gets a key combining the tile id and the view-space depth.
3. **One global sort.** All instances are sorted with a single GPU radix sort. After sorting, each tile's splats form a contiguous, depth-ordered range.
4. **Per-tile blending.** One thread block per tile loads splats into shared memory in batches, and each thread composites its pixel front to back. A pixel stops once its accumulated opacity saturates; a tile stops when all its pixels have.

The sort is per tile, not per pixel, so the blending order is only approximately correct where splats interpenetrate. The authors note that this approximation becomes negligible as splats approach pixel size and that they saw no visible artifacts in converged scenes [@kerbl20233d]. For numerical stability the appendix specifies that splats with $\alpha < 1/255$ are skipped, $\alpha$ is clamped to at most $0.99$, and blending stops before the accumulated opacity exceeds $0.9999$.

The backward pass does not store per-pixel lists. It re-traverses the same tile ranges back to front and reconstructs the intermediate accumulated opacities from the single value stored at the end of the forward pass, dividing out one splat's contribution at a time (in terms of transmittance, $T_i = T_{i+1} / (1 - \alpha_i)$). This keeps memory constant per pixel and, unlike earlier differentiable point renderers, puts no cap on how many splats receive gradients [@kerbl20233d].

## Worked example: projection and blending in NumPy

The snippet below builds a valid covariance from a quaternion and log-scales, projects it with the EWA Jacobian, checks the result against a Monte Carlo projection of 200,000 samples through the exact pinhole model, and then composites five splats at a single pixel with the paper's thresholds.

```python
import numpy as np
rng = np.random.default_rng(0)

def quat_to_rot(q):
    w, x, y, z = q / np.linalg.norm(q)
    return np.array([[1-2*(y*y+z*z), 2*(x*y-w*z),   2*(x*z+w*y)],
                     [2*(x*y+w*z),   1-2*(x*x+z*z), 2*(y*z-w*x)],
                     [2*(x*z-w*y),   2*(y*z+w*x),   1-2*(x*x+y*y)]])

# One Gaussian: unconstrained parameters -> valid covariance
q = np.array([0.9, 0.2, -0.3, 0.1])           # raw quaternion
log_s = np.log([0.30, 0.05, 0.10])            # log-scales
R, S = quat_to_rot(q), np.diag(np.exp(log_s))
Sigma = R @ S @ S.T @ R.T
print("eigenvalues of Sigma:", np.round(np.linalg.eigvalsh(Sigma), 5))

# Camera: world -> camera is x_c = W x + t ; pinhole with focal f (pixels)
W, t, f = np.eye(3), np.array([0.0, 0.0, 4.0]), 800.0
mu = np.array([0.5, -0.2, 0.0])
tc = W @ mu + t                               # mean in camera frame
J = np.array([[f/tc[2], 0, -f*tc[0]/tc[2]**2],
              [0, f/tc[2], -f*tc[1]/tc[2]**2]])  # Jacobian of projection at tc
Sigma2d = J @ W @ Sigma @ W.T @ J.T           # EWA: 2x2 screen covariance

# Monte Carlo check: project samples exactly, measure their covariance
X = rng.multivariate_normal(mu, Sigma, size=200_000) @ W.T + t
uv = f * X[:, :2] / X[:, 2:3]
print("EWA  2D cov:\n", np.round(Sigma2d, 1))
print("MC   2D cov:\n", np.round(np.cov(uv.T), 1))

# Front-to-back alpha blending of sorted splats at one pixel
alphas = np.array([0.3, 0.5, 0.9, 0.7, 0.8])
colors = np.array([[1,0,0],[0,1,0],[0,0,1],[1,1,0],[0,1,1]], float)
T, C = 1.0, np.zeros(3)
for i, (a, c) in enumerate(zip(alphas, colors)):
    if a < 1/255: continue                    # skip negligible splats
    if 1 - T * (1 - a) > 0.9999: break        # saturation: stop early
    C += T * a * c; T *= 1 - a
    print(f"after splat {i}: T = {T:.4f}")
print("pixel colour:", np.round(C, 4), " residual transmittance:", round(T, 4))
```

Output:

```text
eigenvalues of Sigma: [0.0025 0.01   0.09  ]
EWA  2D cov:
 [[1995.9  308.3]
 [ 308.3  180.4]]
MC   2D cov:
 [[2039.4  313.9]
 [ 313.9  182.2]]
after splat 0: T = 0.7000
after splat 1: T = 0.3500
after splat 2: T = 0.0350
after splat 3: T = 0.0105
after splat 4: T = 0.0021
pixel colour: [0.3245 0.3829 0.3234]  residual transmittance: 0.0021
```

Three things to read off. The eigenvalues are exactly the squared scales $0.05^2, 0.1^2, 0.3^2$, as the theorem promised. The EWA covariance is within about 2% of the true projected covariance for a Gaussian 30 cm long at 4 m depth; the gap grows for larger or closer Gaussians. And the transmittance $T$ falls quickly: after the third splat only 3.5% of the light remains, which is why early termination saves so much work in dense scenes.

## Optimization and adaptive density control

### Initialization and loss

Training starts from the sparse point cloud that [structure from motion](/content/posts/structure-from-motion-and-mvs) produces while calibrating the cameras. Each point becomes an isotropic Gaussian whose radius is the mean distance to its three nearest neighbours [@kerbl20233d]. Training images are rendered, compared with the photographs, and all parameters are updated with a stochastic gradient method. The loss is

$$
\mathcal{L} = (1 - \lambda)\, \mathcal{L}_1 + \lambda\, \mathcal{L}_{\text{D-SSIM}}, \qquad \lambda = 0.2,
$$

a mix of a per-pixel $L_1$ term and a structural dissimilarity term [@kerbl20233d]. The position learning rate follows an exponential decay schedule, similar to Plenoxels.

### Densify, split, prune

Gradient descent can move and reshape Gaussians but cannot create them. The paper interleaves optimization with density control [@kerbl20233d]:

- Every 100 iterations after a warm-up, Gaussians whose **average view-space positional gradient** exceeds $\tau_{\text{pos}} = 0.0002$ are densified. A large positional gradient signals that the optimizer is pulling a Gaussian somewhere because that region is poorly explained.
- **Clone** small Gaussians in under-reconstructed regions: copy them and move the copy along the gradient direction. This increases total volume and count.
- **Split** large Gaussians in over-reconstructed regions: replace one with two whose scales are divided by $\phi = 1.6$, with positions sampled from the original Gaussian used as a PDF. This keeps volume roughly fixed while increasing count.
- **Prune** Gaussians whose opacity drops below a threshold $\epsilon_\alpha$, as well as those that become very large in world space or on screen.
- **Reset opacity** to near zero every 3,000 iterations. The paper introduces this to curb the growth in Gaussian count caused by floaters near the input cameras: optimization raises opacity again where it is needed, and Gaussians that stay below $\epsilon_\alpha$ are pruned.

> [!NOTE]
> Interpretation, not a claim from the paper: density control acts like a hand-designed birth-death process for a particle system. Positional-gradient magnitude serves as a cheap proxy for local reconstruction error. A consequence worth keeping in mind is that $\tau_{\text{pos}}$ indirectly sets the final number of primitives, and therefore memory.

::demo{id="point-cloud-3d"}

The point-cloud demo shows the kind of sparse SfM point cloud from which Gaussians are initialized. Rotate it and note how unevenly the points cover surfaces: textured regions are dense while flat walls are almost empty. Density control has to fill in those gaps.

## Reported results

The paper evaluates on Mip-NeRF 360 scenes [@barron2022mipnerf360], Tanks and Temples [@knapitsch2017tanks] and Deep Blending, with timings on an A6000 GPU. On the Mip-NeRF 360 dataset, as reported by [@kerbl20233d] (Table 1):

| Method | PSNR | SSIM | LPIPS | Train | FPS |
| --- | --- | --- | --- | --- | --- |
| Plenoxels | 23.08 | 0.626 | 0.463 | 25m49s | 6.79 |
| Instant-NGP (big) | 25.59 | 0.699 | 0.331 | 7m30s | 9.43 |
| Mip-NeRF 360 | 27.69 | 0.792 | 0.237 | 48h | 0.06 |
| 3DGS, 7K iterations | 25.60 | 0.770 | 0.279 | 6m25s | 160 |
| 3DGS, 30K iterations | 27.21 | 0.815 | 0.214 | 41m33s | 134 |

The Mip-NeRF 360 quality numbers are taken from its original paper, as the table notes; the other rows come from the authors' runs. The memory column of the same table is the price: 734 MB for the 30K-iteration models versus 8.6 MB for Mip-NeRF 360 [@kerbl20233d]. In short, 3D Gaussian Splatting matches the best offline method on quality, training time is comparable to the fastest grid methods, and frame rates are higher by orders of magnitude. The cost is far more memory.

## Limitations reported by the authors

From the paper's own limitations section [@kerbl20233d]:

- Poorly observed regions produce artifacts, including elongated or "splotchy" Gaussians.
- **Popping** can occur when large Gaussians appear or change blending order, partly due to the guard-band culling and the simple per-tile visibility sort. Antialiasing is left as future work.
- There is no regularization in the optimization.
- Memory is much higher than NeRF-style models. Peak training memory can exceed 20 GB in their prototype, and a large scene needs several hundred megabytes to store.
- Very large scenes may need a lower position learning rate.

## Follow-ups

**Mip-Splatting** [@yu2024mipsplatting] targets aliasing. Its authors attribute the artifacts seen when zooming or changing the camera distance to two causes: the lack of a 3D frequency constraint and the 2D screen-space dilation filter used in practice. They add a 3D smoothing filter bounded by the maximal sampling frequency of the training views, and they replace the dilation with a 2D Mip filter that approximates a box filter. This parallels what Mip-NeRF did for ray-based fields [@barron2021mipnerf].

**2D Gaussian Splatting** [@huang20242d] targets geometry. Its authors argue that 3D Gaussians are inconsistent across views as surface representations. They collapse each primitive into an oriented planar 2D Gaussian disk and use a perspective-correct ray-splat intersection instead of the affine approximation above. Depth-distortion and normal-consistency terms are added to recover accurate surfaces.

## Intuition

One useful way to think about 3D Gaussian Splatting is that it **trades a function for a dataset**. NeRF stores the scene implicitly in network weights and pays for every query. 3DGS stores the scene explicitly as a large table of primitives and pays only for those that land on screen. Empty space costs nothing, because no primitive lives there. The method can still be trained by gradient descent because each primitive is a smooth kernel whose projection has a closed form, and because sorted alpha blending matches volume rendering. The density-control heuristics are what let the table grow from a sparse SfM cloud to a few million primitives.

## Pitfalls

- **Treating the EWA covariance as exact.** It is a first-order approximation. Gaussians that are large relative to their depth or close to the image border are distorted, which is one source of popping and one motivation for 2DGS.
- **Forgetting the screen-space filter.** A Gaussian that projects smaller than a pixel aliases. Implementations dilate $\Sigma'$, and Mip-Splatting shows that how this is done matters when the rendering scale changes [@yu2024mipsplatting].
- **Optimizing $\Sigma$ directly.** Without the $R S S^\top R^\top$ factorization, a single step can produce a matrix with negative eigenvalues and a meaningless footprint.
- **Poor camera poses.** Optimization assumes the SfM poses are right. Pose errors appear as blur and floaters rather than as an explicit failure.
- **Sparse angular coverage.** Higher-order SH coefficients are unconstrained in directions no camera saw, which is why the paper warms up the bands progressively.
- **Comparing quality numbers across papers carelessly.** Results depend on test-view splits, image resolution and whether competing numbers were rerun or copied, as the paper's own table footnote shows.

## Key takeaways

- The scene is an explicit set of anisotropic Gaussians with position, covariance $R S S^\top R^\top$, sigmoid opacity and spherical-harmonics colour.
- A 3D Gaussian projects to a 2D Gaussian with covariance $J W \Sigma W^\top J^\top$: an affine map of a Gaussian plus a linearized perspective division (EWA splatting).
- Sorted front-to-back alpha blending of splats is the same image formation model as NeRF's volume rendering quadrature, so the renderer is differentiable.
- Speed comes from a tile-based rasterizer with a single global radix sort and early termination, not from a smaller network.
- Adaptive density control (clone, split, prune, opacity reset) grows a sparse SfM point cloud into a few million primitives.
- The reported trade-off is real-time rendering at high quality in exchange for much higher memory, plus artifacts that motivated Mip-Splatting and 2DGS.

## Further reading

- Kerbl et al. [@kerbl20233d]: the paper and its appendix, which details the gradients and the rasterizer.
- Zwicker et al. on EWA volume splatting [@zwicker2001ewa] and the journal version [@zwicker2002ewa]; Westover [@westover1990footprint] for the original footprint idea.
- Porter and Duff [@porter1984compositing] for compositing; Ramamoorthi and Hanrahan [@ramamoorthi2001efficient] for spherical harmonics in rendering.
- Yu et al., Mip-Splatting [@yu2024mipsplatting], and Huang et al., 2D Gaussian Splatting [@huang20242d].
- In this series: [NeRF paper notes](/content/posts/nerf-paper-notes) for the volume rendering derivation, [structure from motion and MVS](/content/posts/structure-from-motion-and-mvs) for where the initial points and poses come from, and [PointNet](/content/posts/pointnet-paper-notes) for learning directly on point sets.
