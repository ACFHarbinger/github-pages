---
title: "Structure from Motion and Multi-View Stereo: A Survey"
date: "2026-12-02"
category: "3D Computer Vision"
tags: ["Computer Vision", "3D Vision", "Point Clouds", "Mathematical Optimization"]
excerpt: "A survey of the classical 3D reconstruction pipeline: SIFT features, RANSAC, incremental structure from motion, bundle adjustment with the Schur complement, COLMAP, patch-based and PatchMatch multi-view stereo, and learned MVS with MVSNet."
status: published
series: computer-vision-3d
seriesOrder: 5
bibliography: ["computer-vision-3d.bib"]
kind: survey
difficulty: intermediate
---

## From photographs to geometry

Given an unordered collection of photographs of a scene, with unknown camera positions and often unknown focal lengths, recover (a) where every camera was and how it was oriented, and (b) a dense 3D model of the scene. The first problem is **structure from motion (SfM)**; its output is a set of calibrated camera poses and a *sparse* point cloud of triangulated features. The second is **multi-view stereo (MVS)**; given the poses, it estimates a depth for (nearly) every pixel and fuses the depths into a *dense* point cloud or mesh.

This pipeline is decades old and still essential. It is how Photo Tourism reconstructed landmarks from internet photos [@snavely2006photo], how later systems scaled reconstruction to city-sized collections, and it is the first step of neural rendering: both [NeRF](/content/posts/nerf-paper-notes) and [3D Gaussian Splatting](/content/posts/3d-gaussian-splatting) take their camera poses from SfM, and 3DGS also initializes its primitives from the SfM point cloud.

This survey walks through the stages in order: local features, robust matching with RANSAC, incremental SfM, bundle adjustment, the COLMAP system, and then classical and learned MVS, ending with how reconstructions are evaluated. Two-view geometry (the essential and fundamental matrices, triangulation) is assumed; it is derived in [camera models and epipolar geometry](/content/posts/camera-models-and-epipolar-geometry). Hartley and Zisserman's textbook [@hartley2004multiple] covers the geometry below in more depth.

## The pipeline at a glance

COLMAP's paper describes incremental SfM as two phases [@schonberger2016structure]:

1. **Correspondence search.** Feature extraction in each image, matching between image pairs, and geometric verification. The result is a *scene graph* whose nodes are images and whose edges are verified image pairs, plus *tracks*: the observations of each physical point across images.
2. **Incremental reconstruction.** Initialize from a carefully chosen image pair, then repeatedly register a new image, triangulate new points, run bundle adjustment and filter outliers.

MVS then runs on the registered images. Each stage feeds errors forward, so robustness at every step matters more than elegance at any single one.

## Local features: SIFT

Correspondences need image regions that can be found again under changes in scale, rotation, viewpoint and lighting. Lowe's **Scale-Invariant Feature Transform** [@lowe2004distinctive] remains the reference design:

- **Detection in scale space.** Blur the image with Gaussians at geometrically spaced scales, subtract adjacent levels to form a difference-of-Gaussians (DoG) stack, and keep local extrema in position and scale. Refine their location, and reject low-contrast points and points on edges.
- **Orientation.** Assign each keypoint a dominant gradient orientation, so the descriptor can be computed in a rotated frame.
- **Descriptor.** Around the keypoint, accumulate gradient orientations into a $4 \times 4$ grid of 8-bin histograms, giving a $4 \times 4 \times 8 = 128$-dimensional vector that is then normalized [@lowe2004distinctive].

Matching is nearest-neighbour search in descriptor space, with one important filter.

> [!DEFINITION]
> **Ratio test.** For a query descriptor, let $d_1$ and $d_2$ be the distances to its nearest and second-nearest neighbours in the other image. Accept the match only if $d_1 / d_2 < \rho$.

A correct match should be much closer than the best wrong one; an ambiguous match, for example on a repeated texture, has two near-equal candidates. Lowe reports that rejecting matches with ratio above 0.8 eliminates 90% of false matches while discarding less than 5% of correct ones on his test data [@lowe2004distinctive].

Learned alternatives now exist at both ends. SuperGlue, for example, replaces nearest-neighbour matching with a graph neural network that matches two sets of keypoints jointly via attention and optimal transport [@sarlin2020superglue]. COLMAP's paper already mentions learned features alongside SIFT [@schonberger2016structure]. The structure of the pipeline does not change.

## Robust estimation with RANSAC

Even after the ratio test, a substantial fraction of matches are wrong, and least squares is destroyed by a single gross outlier. **Random sample consensus** [@fischler1981random] fits models from minimal random samples and keeps the one with the largest consensus.

> [!DEFINITION]
> **RANSAC.** Repeat $N$ times: draw a minimal sample of $s$ correspondences, fit the model, count the correspondences whose residual is below a threshold $\tau$ (the *inliers*). Return the model with the most inliers, refitted on all of them.

### How many samples?

Let $w$ be the inlier ratio and suppose samples are drawn independently. A single sample is all inliers with probability $w^s$. We want the probability that *every* one of $N$ samples contains an outlier to be at most $1 - p$:

$$
\begin{aligned}
(1 - w^s)^N &\le 1 - p \\
N \log(1 - w^s) &\le \log(1 - p) \\
N &\ge \frac{\log(1 - p)}{\log(1 - w^s)},
\end{aligned}
$$

where the inequality flips in the last step because $\log(1 - w^s) < 0$. The exponent $s$ is what makes minimal solvers matter. A homography needs $s = 4$ point pairs, the fundamental matrix $s = 7$ (or 8 with the linear algorithm), and the calibrated essential matrix $s = 5$ with Nistér's solver [@nister2004efficient]. Fewer points per sample mean far fewer samples at low inlier ratios.

```python
import numpy as np
rng = np.random.default_rng(1)

def ransac_iters(w, s, p=0.99):
    """Samples needed so that P(at least one all-inlier sample) >= p."""
    return int(np.ceil(np.log(1 - p) / np.log(1 - w**s)))

for s, name in [(2, "line"), (4, "homography"), (5, "essential, 5-pt"),
                (7, "fundamental, 7-pt"), (8, "fundamental, 8-pt")]:
    print(f"{name:18s} s={s}:", [ransac_iters(w, s) for w in (0.9, 0.7, 0.5, 0.3)])

# Robust line fit: 60 inliers on y = 0.5x + 1, 140 gross outliers
x_in = rng.uniform(-5, 5, 60); y_in = 0.5 * x_in + 1 + rng.normal(0, 0.05, 60)
pts = np.vstack([np.c_[x_in, y_in], rng.uniform(-5, 5, (140, 2))])
N, thresh, best = ransac_iters(0.3, 2), 0.1, None
for _ in range(N):
    a, b = pts[rng.choice(len(pts), 2, replace=False)]
    n = np.array([a[1] - b[1], b[0] - a[0]]); n /= np.linalg.norm(n)
    inl = np.abs((pts - a) @ n) < thresh          # point-to-line distance
    if best is None or inl.sum() > best.sum(): best = inl
slope, icpt = np.polyfit(*pts[best].T, 1)          # refit on consensus set
ls_slope, ls_icpt = np.polyfit(*pts.T, 1)          # least squares on everything
print(f"N = {N} samples, consensus = {best.sum()} points")
print(f"RANSAC + refit: y = {slope:.3f} x + {icpt:.3f}")
print(f"plain LSQ     : y = {ls_slope:.3f} x + {ls_icpt:.3f}")
```

Output:

```text
line               s=2: [3, 7, 17, 49]
homography         s=4: [5, 17, 72, 567]
essential, 5-pt    s=5: [6, 26, 146, 1893]
fundamental, 7-pt  s=7: [8, 54, 588, 21055]
fundamental, 8-pt  s=8: [9, 78, 1177, 70188]
N = 49 samples, consensus = 60 points
RANSAC + refit: y = 0.496 x + 1.013
plain LSQ     : y = 0.181 x + 0.462
```

At 30% inliers, the five-point essential matrix needs about 1,900 samples for 99% confidence, while the eight-point fundamental matrix needs about 70,000. In the line example, 70% of the data are outliers. RANSAC recovers the true line $y = 0.5x + 1$ to within the noise, while ordinary least squares is pulled far away.

### Geometric verification

For each matched image pair, RANSAC estimates a two-view relation and keeps only the consistent matches. COLMAP proposes a multi-model version [@schonberger2016structure]. It estimates a fundamental matrix, a homography and, for calibrated images, an essential matrix. The ratio of homography to fundamental-matrix inliers flags pairs that a single homography explains; for those, the median triangulation angle of the reconstructed points separates a planar scene from a pure rotation (a panorama). Each verified pair is labelled general, planar or panoramic. This matters because a pure rotation provides no baseline: points triangulated from it would be meaningless, so such pairs are poor initializations.

## Incremental structure from motion

### Initialization

Pick a seed pair with many verified matches and a wide baseline. Estimate the essential matrix (five-point RANSAC when intrinsics are known approximately), decompose it into a rotation and translation, select the solution that places points in front of both cameras, and triangulate [@hartley2004multiple]. Because a two-view reconstruction is determined only up to a global similarity, the scale is fixed arbitrarily, for example by setting the baseline to one.

### Registration and triangulation

Each further image is registered by solving the **perspective-n-point (PnP)** problem: from 2D features in the new image that correspond to already-triangulated 3D points, estimate its pose (and, if needed, its focal length) inside RANSAC [@hartley2004multiple]. Its other features, matched to registered images, are triangulated into new points. Which image to add next matters. COLMAP proposes a next-best-view score that rewards many visible points that are also spread uniformly across the image, since a well-spread set constrains the pose better [@schonberger2016structure].

### Drift and the need for global refinement

Each registration inherits the errors of the points it was registered against, and each triangulation inherits the errors of the poses. Without refinement, incremental SfM drifts into a state it cannot recover from [@schonberger2016structure]. The refinement is bundle adjustment.

## Bundle adjustment

> [!DEFINITION]
> **Bundle adjustment (BA)** jointly refines all camera parameters $\{P_i\}$ and all 3D points $\{X_j\}$ by minimizing the total reprojection error over the observation set $\mathcal{O}$:
> $$
> \min_{\{P_i\}, \{X_j\}} \; \sum_{(i, j) \in \mathcal{O}} \rho\!\left( \big\lVert \pi(P_i, X_j) - x_{ij} \big\rVert^2 \right),
> $$
> where $x_{ij}$ is the observed position of point $j$ in image $i$, $\pi$ is the projection, and $\rho$ is an optional robust loss.

The name refers to the bundles of rays between each camera and its points, adjusted until they meet the observations. Triggs et al. give the standard modern treatment [@triggs2000bundle].

### Gauss-Newton and Levenberg-Marquardt

Stack all residuals into $r(\theta)$ with $\theta = (c, p)$ split into camera parameters $c$ and point parameters $p$. Linearize $r(\theta + \Delta) \approx r + J\Delta$ and minimize $\lVert r + J\Delta \rVert^2$. Setting the gradient to zero gives the normal equations; Levenberg-Marquardt adds damping $\lambda$ that interpolates between Gauss-Newton and gradient descent:

$$
(J^\top J + \lambda I)\,\Delta = -J^\top r.
$$

### Exploiting sparsity: the Schur complement

Each residual depends on exactly one camera and one point, so $J = [J_c \; J_p]$ is extremely sparse. Partitioning the normal equations gives

$$
\begin{pmatrix} U & W \\ W^\top & V \end{pmatrix}
\begin{pmatrix} \Delta_c \\ \Delta_p \end{pmatrix}
=
\begin{pmatrix} g_c \\ g_p \end{pmatrix},
\qquad
U = J_c^\top J_c,\; W = J_c^\top J_p,\; V = J_p^\top J_p,
$$

with damping added to the diagonals of $U$ and $V$. The key structural fact is that $V$ is **block diagonal**: a point's residuals involve no other point, so $V$ consists of independent $3 \times 3$ blocks that can be inverted in linear time. Multiply the second block row by $W V^{-1}$ and subtract it from the first:

$$
\begin{aligned}
U \Delta_c + W \Delta_p &= g_c, \\
W V^{-1} W^\top \Delta_c + W \Delta_p &= W V^{-1} g_p, \\
\Longrightarrow\quad \big(U - W V^{-1} W^\top\big)\, \Delta_c &= g_c - W V^{-1} g_p .
\end{aligned}
$$

The matrix $U - W V^{-1} W^\top$ is the **Schur complement** of $V$, called the *reduced camera system*. Its size depends only on the number of camera parameters. After solving for $\Delta_c$, back-substitution gives $\Delta_p = V^{-1}(g_p - W^\top \Delta_c)$. Since there are usually far more points than cameras, this is the difference between a tractable and an intractable solve [@triggs2000bundle; @schonberger2016structure].

```python
import numpy as np
rng = np.random.default_rng(2)
nc, npnt, dc, dp = 5, 200, 6, 3            # cameras, points, params each

# Random observation pattern: each point seen by 2-5 cameras
obs = [(i, j) for j in range(npnt)
       for i in rng.choice(nc, rng.integers(2, 6), replace=False)]
rows = 2 * len(obs)                         # 2 residuals (u, v) per observation
Jc = np.zeros((rows, nc * dc)); Jp = np.zeros((rows, npnt * dp))
for k, (i, j) in enumerate(obs):            # each row touches 1 camera, 1 point
    Jc[2*k:2*k+2, dc*i:dc*i+dc] = rng.normal(size=(2, dc))
    Jp[2*k:2*k+2, dp*j:dp*j+dp] = rng.normal(size=(2, dp))
r = rng.normal(size=rows)

U, Wm, V = Jc.T @ Jc, Jc.T @ Jp, Jp.T @ Jp  # blocks of J^T J
gc, gp = -Jc.T @ r, -Jp.T @ r
lam = 1e-3                                  # Levenberg-Marquardt damping
U += lam * np.eye(len(U)); V += lam * np.eye(len(V))

# V is block diagonal (3x3 per point): invert block by block
Vinv = np.zeros_like(V)
for j in range(npnt):
    b = slice(dp*j, dp*j+dp); Vinv[b, b] = np.linalg.inv(V[b, b])
Sred = U - Wm @ Vinv @ Wm.T                 # reduced camera system (Schur)
dc_ = np.linalg.solve(Sred, gc - Wm @ Vinv @ gp)
dp_ = Vinv @ (gp - Wm.T @ dc_)              # back-substitute points

full = np.block([[U, Wm], [Wm.T, V]])
ref = np.linalg.solve(full, np.r_[gc, gp])
print("full system size:", full.shape, " reduced system size:", Sred.shape)
print("max |difference| vs dense solve:", np.abs(np.r_[dc_, dp_] - ref).max())
```

Output:

```text
full system size: (630, 630)  reduced system size: (30, 30)
max |difference| vs dense solve: 1.7905676941154525e-12
```

The Jacobian here is random rather than a real projection derivative, because the point is the *sparsity structure*. With 5 cameras and 200 points, the dense $630 \times 630$ system collapses to a $30 \times 30$ one, and the solution matches the dense solve to round-off. Real problems have thousands of cameras and millions of points, and the reduced system is itself sparse (two cameras are coupled only if they share a point).

> [!NOTE]
> Bundle adjustment has a **gauge freedom**: applying the same similarity transform to all cameras and points leaves every reprojection unchanged. The normal equations are therefore singular without damping or an explicit gauge fix, such as holding the first camera and the scale fixed [@triggs2000bundle]. This is also why SfM without extra information recovers geometry only up to scale.

## COLMAP: incremental SfM, revisited

*Structure-from-Motion Revisited* by Schönberger and Frahm [@schonberger2016structure] is the paper behind COLMAP, a widely used open-source SfM system. It does not change the pipeline above but makes each step more robust. The paper lists five contributions, the first four of which are robustness measures:

1. **Scene graph augmentation:** the multi-model geometric verification described earlier, which classifies pairs and avoids bad initializations and panorama degeneracies.
2. **Next best view selection:** an efficient, uncertainty-driven score that prefers images whose visible points are both numerous and well spread.
3. **Robust triangulation:** a RANSAC-based scheme for triangulating feature tracks that are contaminated by wrong matches.
4. **Iterative BA, re-triangulation and outlier filtering:** after each BA, points whose reprojection error is too large are removed, and tracks that previously failed to triangulate are retried with the refined poses. This loop is repeated until it stabilizes.

The fifth, **redundant view mining**, targets dense internet collections: it groups highly overlapping cameras to make BA cheaper. The paper's headline figure shows a reconstruction of Rome with 21K of 75K images registered [@schonberger2016structure].

::demo{id="point-cloud-3d"}

The point-cloud demo shows the typical output of this stage. Rotate the cloud and compare regions: SfM points concentrate where features are distinctive (corners, texture) and are almost absent on uniform surfaces. That gap is what multi-view stereo fills.

## Multi-view stereo

With poses fixed, MVS asks a denser question: for each pixel of a reference image, at what depth does the corresponding surface point lie? The guiding signal is **photo-consistency**: a correct 3D point should look the same in every image that sees it. Furukawa and Hernández's tutorial organizes the field by output representation (depth maps, point or patch clouds, volumes, meshes) [@furukawa2015multi]; Seitz et al. provided an earlier taxonomy and benchmark [@seitz2006comparison].

### Plane sweeping and the plane-induced homography

The simplest MVS algorithm sweeps a family of planes through the reference camera's frustum. For each hypothesized depth $d$, warp every source image onto the plane at that depth, compare it with the reference image, and keep the best-scoring depth per pixel.

The warp is a homography, derived as follows. Work in the reference camera frame, where a plane with unit normal $n$ at distance $d$ is the set $\{X : n^\top X = d\}$. Let a source camera have relative pose $X_i = R_i X + t_i$. For points on the plane, $n^\top X / d = 1$, so

$$
\begin{aligned}
X_i &= R_i X + t_i \cdot 1 = R_i X + t_i \frac{n^\top X}{d} \\
&= \Big(R_i + \frac{t_i n^\top}{d}\Big) X .
\end{aligned}
$$

With pixel coordinates $x_1 \simeq K_1 X$ and $x_i \simeq K_i X_i$, substituting $X \simeq K_1^{-1} x_1$ gives

$$
x_i \simeq H_i(d)\, x_1, \qquad H_i(d) = K_i \Big(R_i + \frac{t_i n^\top}{d}\Big) K_1^{-1}.
$$

For fronto-parallel planes, $n = (0, 0, 1)^\top$. The sign convention depends on how the plane is written; Hartley and Zisserman use $n^\top X + d = 0$, which flips the sign of the second term [@hartley2004multiple]. A standard similarity measure for the comparison is zero-mean normalized cross-correlation between patches $a$ and $b$,

$$
\operatorname{NCC}(a, b) = \frac{\sum_k (a_k - \bar{a})(b_k - \bar{b})}{\sqrt{\sum_k (a_k - \bar{a})^2}\,\sqrt{\sum_k (b_k - \bar{b})^2}},
$$

which is invariant to affine changes in brightness and so tolerates exposure differences.

### PMVS: patch-based MVS

Furukawa and Ponce's **PMVS** [@furukawa2010accurate] represents the surface as a set of small oriented patches, each with a centre, a normal and a set of images that see it. It alternates three steps: *match* features to create an initial sparse set of patches, *expand* by spreading patches into neighbouring empty image cells, and *filter* patches that violate visibility consistency. Optimizing each patch's normal makes the photo-consistency comparison account for foreshortening on slanted surfaces, which a fronto-parallel window cannot.

### PatchMatch MVS in COLMAP

COLMAP's dense stage [@schonberger2016pixelwise] estimates depth and normal maps per image with PatchMatch-style propagation. Random hypotheses are refined by passing good guesses to neighbouring pixels. The method also selects, **per pixel**, which source images to trust, using photometric and geometric priors, since a source view can be occluded or badly foreshortened at one pixel and fine at the next. The depth maps are then checked for multi-view geometric consistency and fused into a point cloud.

### MVSNet: learning the cost volume

**MVSNet** by Yao et al. [@yao2018mvsnet] turns plane sweeping into an end-to-end network:

1. A 2D CNN extracts deep features from the reference and $N - 1$ source images.
2. Source feature maps are warped onto fronto-parallel planes of the reference camera with the plane-induced homography above, using differentiable bilinear sampling. This gives one feature volume $V_i$ per view.
3. The volumes are fused by a **variance-based cost metric**, which treats every view equally and accepts any number of views:
$$
C = \frac{1}{N} \sum_{i=1}^{N} \big(V_i - \bar{V}\big)^2, \qquad \bar{V} = \frac{1}{N}\sum_{i=1}^{N} V_i,
$$
with all operations element-wise.
4. A multi-scale 3D CNN regularizes the cost volume. A softmax along depth turns it into a probability volume $P$.
5. Depth is regressed as the expectation $D = \sum_{d} d \cdot P(d)$ (the "soft argmin"), which is differentiable and gives sub-plane precision. A 2D network refines the depth map using the reference image.

As reported by [@yao2018mvsnet], MVSNet outperformed earlier methods on the DTU benchmark [@aanaes2016large] in completeness and overall quality, ranked first on Tanks and Temples [@knapitsch2017tanks] before April 18, 2018 without fine-tuning, and reconstructed a DTU scan in about 230 seconds, roughly 100 times faster than COLMAP on the same machine. The cost volume's memory grows with resolution times the number of depth hypotheses. Later work reduces this cost by predicting depth coarse to fine, narrowing the depth range at each stage.

> [!NOTE]
> Interpretation: the variance metric is the learned analogue of photo-consistency. At the correct depth, all warped features describe the same surface point and their variance is small. MVSNet lets a 3D CNN learn how to turn that signal into a depth estimate, including how to fill in textureless regions from context.

## Evaluating reconstructions

Two complementary quantities appear in every benchmark, though their exact definitions vary:

- **Accuracy (precision):** how close reconstructed points are to the ground truth surface.
- **Completeness (recall):** how much of the ground truth surface is covered by the reconstruction.

Neither is meaningful alone. A method can be very accurate by outputting only a few confident points, or very complete by outputting noise everywhere. The Middlebury benchmark of Seitz et al. [@seitz2006comparison] reports both. DTU [@aanaes2016large] provides indoor object scans with structured-light ground truth. Tanks and Temples [@knapitsch2017tanks] uses laser-scanned large-scale scenes and summarizes precision and recall at a distance threshold with an F-score. Results on one benchmark transfer imperfectly to another, which is why MVSNet's generalization from DTU to Tanks and Temples was emphasized.

## Intuition

Both SfM and MVS solve the same equation, "the same 3D point must project to consistent observations", at different densities. SfM enforces it at a few thousand distinctive features per image, where matching is reliable, and spends its effort on getting the *cameras* right through RANSAC and bundle adjustment. MVS takes the cameras as given and enforces the equation at every pixel, where matching is unreliable, and spends its effort on *aggregation and regularization*: patch normals in PMVS, view selection in COLMAP, a learned 3D CNN in MVSNet. Neural rendering can be read as a third point on this spectrum: it enforces consistency on the colours of all rays at once, through a rendering model.

## Pitfalls

- **Degenerate initial pairs.** A pair related by a pure rotation or a dominant plane gives an unstable or ambiguous reconstruction. Check homography versus fundamental-matrix inliers before using it as a seed.
- **Repetitive structure.** Identical windows and symmetric facades produce matches that pass both the ratio test and RANSAC but are wrong, which can fold a reconstruction onto itself.
- **Ignoring the gauge.** Absolute scale is unobservable from images alone; it needs a known distance, GPS or another sensor.
- **Over-trusting RANSAC iteration counts.** The formula assumes independent samples and a known inlier ratio; adaptive RANSAC re-estimates $w$ from the best consensus so far.
- **Unfiltered tracks.** A single wrong correspondence in a long track biases bundle adjustment. COLMAP's iterative filter-and-retriangulate loop exists for this reason.
- **Textureless and specular regions.** Photo-consistency is uninformative there for classical MVS; learned methods help but can hallucinate plausible yet wrong geometry.

## Key takeaways

- SfM recovers camera poses and a sparse cloud; MVS uses the poses to produce dense geometry.
- SIFT plus the ratio test gives distinctive, repeatable correspondences; RANSAC with minimal solvers removes the remaining outliers, and the required number of samples grows as $w^{-s}$.
- Incremental SfM alternates registration (PnP), triangulation and bundle adjustment. BA is a sparse nonlinear least-squares problem solved with Levenberg-Marquardt and the Schur complement.
- COLMAP's contributions are robustness measures at each stage: multi-model verification, next-best-view selection, robust triangulation, and iterative BA with retriangulation and filtering.
- MVS is built on photo-consistency and plane-induced homographies. PMVS grows oriented patches, COLMAP uses PatchMatch with per-pixel view selection, and MVSNet learns cost-volume regularization end to end.
- Accuracy and completeness must be reported together.

## Further reading

- Hartley and Zisserman [@hartley2004multiple] for the geometry and its estimation.
- Lowe [@lowe2004distinctive] for SIFT; Fischler and Bolles [@fischler1981random] for RANSAC; Nistér [@nister2004efficient] for the five-point solver.
- Triggs et al. [@triggs2000bundle] on bundle adjustment.
- Snavely et al. [@snavely2006photo] and Schönberger and Frahm [@schonberger2016structure] for the evolution of large-scale SfM.
- Furukawa and Hernández's tutorial [@furukawa2015multi] for MVS; Furukawa and Ponce [@furukawa2010accurate], Schönberger et al. [@schonberger2016pixelwise] and Yao et al. [@yao2018mvsnet] for the methods above.
- In this series: [camera models and epipolar geometry](/content/posts/camera-models-and-epipolar-geometry) for the two-view foundations, [PointNet](/content/posts/pointnet-paper-notes) for learning on the resulting point clouds, and [NeRF](/content/posts/nerf-paper-notes) and [3D Gaussian Splatting](/content/posts/3d-gaussian-splatting) for what is built on top of SfM poses. The [first-order methods](/content/posts/first-order-methods-gd-to-adam) and [Newton and quasi-Newton](/content/posts/newton-quasi-newton-lbfgs) posts cover the optimization background for bundle adjustment.
