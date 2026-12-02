---
title: "Camera Models, Homographies and Epipolar Geometry"
date: "2026-12-02"
category: "3D Computer Vision"
tags: ["Computer Vision", "3D Vision", "Math"]
excerpt: "From the pinhole camera to the fundamental matrix: homogeneous coordinates, homography estimation by DLT, the epipolar constraint derived step by step, and why the normalized eight-point algorithm works."
status: published
series: computer-vision-3d
seriesOrder: 1
bibliography: ["computer-vision-3d.bib"]
kind: derivation
difficulty: intermediate
---

## Why two pictures constrain each other

A single photograph loses depth. Every point along a ray through the camera centre lands on the same pixel, so one image alone cannot tell a small nearby object from a large distant one. A second photograph taken from a different place changes this. The ray through a pixel in the first image projects to a *line* in the second image, and the matching pixel must lie somewhere on that line. This one-dimensional search is what makes stereo matching, visual odometry, structure from motion and, downstream, neural rendering practical.

This post derives that constraint from first principles. We start with the pinhole camera and homogeneous coordinates, look at homographies (the special case where the scene is a plane or the camera only rotates), and then derive the epipolar constraint, the essential matrix $E$ and the fundamental matrix $F$. We finish with the eight-point algorithm of Longuet-Higgins [@longuethiggins1981computer], the normalization that Hartley showed is essential for using it on real pixel coordinates [@hartley1997defense], and the recovery of camera pose from $E$. The standard reference for everything here is Hartley and Zisserman's *Multiple View Geometry* [@hartley2004multiple], and Szeliski's textbook gives a gentler tour [@szeliski2022computer].

Later posts in this series build on this one: [structure from motion and multi-view stereo](/content/posts/structure-from-motion-and-mvs) chains many two-view estimates into a reconstruction, and both [NeRF](/content/posts/nerf-paper-notes) and [3D Gaussian Splatting](/content/posts/3d-gaussian-splatting) consume the camera matrices that pipeline produces.

## Homogeneous coordinates

Perspective projection divides by depth, which is not a linear operation in ordinary coordinates. Homogeneous coordinates turn it into a matrix product followed by a single division at the very end.

> [!DEFINITION]
> A point $(u, v)$ of the image plane is represented by any vector $\mathbf{x} = (\lambda u, \lambda v, \lambda)^\top$ with $\lambda \neq 0$. Two homogeneous vectors represent the same point when they are proportional, written $\mathbf{x} \simeq \mathbf{y}$. The set of such equivalence classes is the projective plane $\mathbb{P}^2$. Points of 3D space are written likewise as 4-vectors $\mathbf{X} = (X, Y, Z, 1)^\top$ up to scale.

Two facts make homogeneous coordinates convenient for geometry:

- A line $au + bv + c = 0$ is the 3-vector $\mathbf{l} = (a, b, c)^\top$, and a point lies on it exactly when $\mathbf{l}^\top \mathbf{x} = 0$.
- The line through two points is their cross product $\mathbf{l} = \mathbf{x}_1 \times \mathbf{x}_2$, and the intersection of two lines is $\mathbf{x} = \mathbf{l}_1 \times \mathbf{l}_2$.

We will also need the cross product written as a matrix. For $\mathbf{t} = (t_1, t_2, t_3)^\top$,

$$
[\mathbf{t}]_\times = \begin{bmatrix} 0 & -t_3 & t_2 \\ t_3 & 0 & -t_1 \\ -t_2 & t_1 & 0 \end{bmatrix}, \qquad [\mathbf{t}]_\times \mathbf{a} = \mathbf{t} \times \mathbf{a}.
$$

This matrix is skew-symmetric, has rank 2 when $\mathbf{t} \neq \mathbf{0}$, and its null space is spanned by $\mathbf{t}$.

## The pinhole camera

### From similar triangles to a matrix

Put the camera centre at the origin, looking down the positive $Z$ axis, with the image plane at distance $f$ (the focal length). A point $(X, Y, Z)$ projects through the centre and meets the plane at $(fX/Z,\, fY/Z)$ by similar triangles. Pixel coordinates add two more effects: the principal point $(c_x, c_y)$ where the optical axis meets the sensor, and possibly different scales $f_x, f_y$ in the two pixel directions. In homogeneous coordinates,

$$
\begin{aligned}
\lambda \begin{bmatrix} u \\ v \\ 1 \end{bmatrix}
&= \begin{bmatrix} f_x & s & c_x \\ 0 & f_y & c_y \\ 0 & 0 & 1 \end{bmatrix}
\begin{bmatrix} X \\ Y \\ Z \end{bmatrix}
= K \mathbf{X}_{\text{cam}}, \\
u &= \frac{f_x X + s Y}{Z} + c_x, \qquad v = \frac{f_y Y}{Z} + c_y,
\end{aligned}
$$

where $\lambda = Z$ is the depth and $s$ is a skew term that is zero for essentially all modern sensors. The upper-triangular $K$ is the **intrinsic matrix**.

### Extrinsics and the projection matrix

Scene points are usually given in a world frame. A rigid motion maps world coordinates to camera coordinates, $\mathbf{X}_{\text{cam}} = R \mathbf{X}_{\text{w}} + \mathbf{t}$, with $R \in SO(3)$ and $\mathbf{t} \in \mathbb{R}^3$. These are the **extrinsics**. Composing,

$$
\lambda \mathbf{x} = K \, [R \mid \mathbf{t}] \, \mathbf{X}_{\text{w}} = P \mathbf{X}_{\text{w}}, \qquad P \in \mathbb{R}^{3 \times 4}.
$$

$P$ is defined up to scale, so it has 11 degrees of freedom: 5 intrinsic ($f_x, f_y, s, c_x, c_y$) and 6 extrinsic (3 rotation, 3 translation). The camera centre in world coordinates is $\mathbf{C} = -R^\top \mathbf{t}$, the null vector of $P$.

Two practical notes. Real lenses add radial and tangential distortion, which is not linear in homogeneous coordinates; calibration estimates it along with $K$, and Zhang's method, which uses several views of a planar checkerboard, is the standard recipe [@zhang2000flexible]. And conventions differ: some libraries use $\mathbf{X}_{\text{cam}} = R(\mathbf{X}_{\text{w}} - \mathbf{C})$, others flip the $Y$ or $Z$ axis (OpenGL cameras look down $-Z$). Most bugs in multi-view code are convention bugs.

> [!NOTE]
> Back-projecting a pixel gives a ray, not a point: $\mathbf{X}(\lambda) = \mathbf{C} + \lambda R^\top K^{-1} \mathbf{x}$. This is exactly the ray that [NeRF](/content/posts/nerf-paper-notes) marches along to render a pixel.

## Homographies

### When two views are related by a 3x3 matrix

In general, a pixel in one view does not determine its match in another: depth is missing. There are two important exceptions.

1. **The camera only rotates** ($\mathbf{t} = \mathbf{0}$). Then $\mathbf{x}' \simeq K' R K^{-1} \mathbf{x}$ for every scene point, at every depth. Panorama stitching relies on this.
2. **The scene is a plane.** Let camera 1 be $K[I \mid \mathbf{0}]$ and camera 2 be $K'[R \mid \mathbf{t}]$, and let the points satisfy $\mathbf{n}^\top \mathbf{X} = d$ in camera-1 coordinates. Then

$$
\begin{aligned}
\mathbf{X}_2 &= R \mathbf{X} + \mathbf{t} = R \mathbf{X} + \mathbf{t} \, \frac{\mathbf{n}^\top \mathbf{X}}{d} = \left(R + \frac{\mathbf{t} \mathbf{n}^\top}{d}\right) \mathbf{X}, \\
\mathbf{x}' &\simeq K' \left(R + \frac{\mathbf{t} \mathbf{n}^\top}{d}\right) K^{-1} \mathbf{x} = H \mathbf{x}.
\end{aligned}
$$

The trick in the first line is multiplying $\mathbf{t}$ by $\mathbf{n}^\top \mathbf{X} / d$, which equals 1 on the plane. $H$ is a $3 \times 3$ invertible matrix defined up to scale, so it has 8 degrees of freedom. This plane-induced homography reappears in [multi-view stereo](/content/posts/structure-from-motion-and-mvs), where networks such as MVSNet warp features onto a sweep of fronto-parallel planes.

### Estimating H: the direct linear transform

Given correspondences $\mathbf{x}_i \leftrightarrow \mathbf{x}'_i$, we cannot write $\mathbf{x}'_i = H \mathbf{x}_i$ directly because of the unknown scale. Equality up to scale means the two vectors are parallel, so their cross product vanishes:

$$
\mathbf{x}'_i \times H \mathbf{x}_i = \mathbf{0}.
$$

Write the rows of $H$ as $\mathbf{h}^{1\top}, \mathbf{h}^{2\top}, \mathbf{h}^{3\top}$ and $\mathbf{x}'_i = (u'_i, v'_i, 1)^\top$. Expanding the cross product,

$$
\begin{aligned}
\mathbf{x}'_i \times H \mathbf{x}_i
&= \begin{bmatrix}
v'_i \, \mathbf{h}^{3\top} \mathbf{x}_i - \mathbf{h}^{2\top} \mathbf{x}_i \\
\mathbf{h}^{1\top} \mathbf{x}_i - u'_i \, \mathbf{h}^{3\top} \mathbf{x}_i \\
u'_i \, \mathbf{h}^{2\top} \mathbf{x}_i - v'_i \, \mathbf{h}^{1\top} \mathbf{x}_i
\end{bmatrix} = \mathbf{0}, \\[4pt]
\begin{bmatrix}
\mathbf{0}^\top & -\mathbf{x}_i^\top & v'_i \mathbf{x}_i^\top \\
\mathbf{x}_i^\top & \mathbf{0}^\top & -u'_i \mathbf{x}_i^\top
\end{bmatrix}
\begin{bmatrix} \mathbf{h}^1 \\ \mathbf{h}^2 \\ \mathbf{h}^3 \end{bmatrix} &= \mathbf{0}.
\end{aligned}
$$

The third component is a linear combination of the first two, so each correspondence gives two independent equations in the 9 entries of $\mathbf{h}$. Four correspondences in general position (no three collinear) give eight equations, enough to fix $\mathbf{h}$ up to scale. With more points and noise we solve the homogeneous least-squares problem

$$
\min_{\mathbf{h}} \lVert A \mathbf{h} \rVert_2 \quad \text{subject to} \quad \lVert \mathbf{h} \rVert_2 = 1,
$$

whose solution is the right singular vector of $A$ with the smallest singular value (see the [PCA and SVD post](/content/posts/pca-svd-geometry) for why). In NumPy:

```python title="dlt_homography.py"
import numpy as np
np.set_printoptions(suppress=True)

def dlt_homography(x, xp):
    """Estimate H with xp ~ H x from n >= 4 correspondences (n x 2 arrays)."""
    rows = []
    for (u, v), (up, vp) in zip(x, xp):
        p = np.array([u, v, 1.0])
        rows.append(np.r_[np.zeros(3), -p, vp * p])   # 1st component of x' x (H x) = 0
        rows.append(np.r_[p, np.zeros(3), -up * p])   # 2nd component
    A = np.array(rows)
    h = np.linalg.svd(A)[2][-1]                       # right singular vector, smallest sigma
    H = h.reshape(3, 3)
    return H / H[2, 2]

H_true = np.array([[1.2, 0.1, 30.0], [-0.05, 0.9, 10.0], [1e-4, 2e-4, 1.0]])
square = np.array([[0, 0], [100, 0], [100, 100], [0, 100]], dtype=float)
hom = np.c_[square, np.ones(4)] @ H_true.T
warped = hom[:, :2] / hom[:, 2:]
H = dlt_homography(square, warped)
print(np.round(H, 4))
print("max abs error vs H_true:", f"{np.abs(H - H_true).max():.1e}")
```

```text
[[ 1.2     0.1    30.    ]
 [-0.05    0.9    10.    ]
 [ 0.0001  0.0002  1.    ]]
max abs error vs H_true: 7.4e-12
```

Four exact correspondences recover $H$ to machine precision. With noisy pixel coordinates the same normalization trick described below for $F$ applies, and with outliers the DLT is wrapped in RANSAC [@fischler1981random].

## Epipolar geometry

### Vocabulary

Take two cameras with centres $\mathbf{C}$ and $\mathbf{C}'$. The segment joining them is the **baseline**. Any scene point $\mathbf{X}$ together with the two centres spans a plane, the **epipolar plane**. That plane cuts each image in a line, the **epipolar lines** $\mathbf{l}$ and $\mathbf{l}'$. Every epipolar line in an image passes through one special point, the **epipole** $\mathbf{e}$ (or $\mathbf{e}'$), which is the image of the other camera's centre. The geometric fact we want is this: if $\mathbf{x}$ and $\mathbf{x}'$ are images of the same 3D point, then $\mathbf{x}'$ lies on the epipolar line of $\mathbf{x}$.

### Deriving the essential matrix

Choose camera 1's frame as the world frame, so the cameras are $K[I \mid \mathbf{0}]$ and $K'[R \mid \mathbf{t}]$, and a point has coordinates $\mathbf{X}_1$ in frame 1 and $\mathbf{X}_2 = R \mathbf{X}_1 + \mathbf{t}$ in frame 2. Work in **normalized image coordinates** $\hat{\mathbf{x}} = K^{-1} \mathbf{x}$ and $\hat{\mathbf{x}}' = K'^{-1} \mathbf{x}'$, so that $\hat{\mathbf{x}} \simeq \mathbf{X}_1$ and $\hat{\mathbf{x}}' \simeq \mathbf{X}_2$.

> [!THEOREM]
> For any scene point seen by both cameras, $\hat{\mathbf{x}}'^\top E \, \hat{\mathbf{x}} = 0$ with $E = [\mathbf{t}]_\times R$.

> [!PROOF]
> Express everything in frame 2, where $\mathbf{C}'$ is the origin and $\mathbf{C}$ sits at $R\mathbf{0} + \mathbf{t} = \mathbf{t}$. The three vectors $\mathbf{X}_2$ (from $\mathbf{C}'$ to the point), $\mathbf{t}$ (from $\mathbf{C}'$ to $\mathbf{C}$) and $R\mathbf{X}_1 = \mathbf{X}_2 - \mathbf{t}$ (from $\mathbf{C}$ to the point) all lie in the epipolar plane. The vector $\mathbf{t} \times R \mathbf{X}_1$ is normal to that plane, so it is orthogonal to $\mathbf{X}_2$:
>
> $$
> \begin{aligned}
> 0 &= \mathbf{X}_2^\top \left( \mathbf{t} \times R \mathbf{X}_1 \right) \\
>   &= \mathbf{X}_2^\top [\mathbf{t}]_\times R \, \mathbf{X}_1 \\
>   &= (Z_2 \hat{\mathbf{x}}')^\top [\mathbf{t}]_\times R \, (Z_1 \hat{\mathbf{x}}) .
> \end{aligned}
> $$
>
> Dividing by the positive depths $Z_1 Z_2$ gives $\hat{\mathbf{x}}'^\top [\mathbf{t}]_\times R \, \hat{\mathbf{x}} = 0$. One can also check the first line algebraically: substituting $\mathbf{X}_2 = R\mathbf{X}_1 + \mathbf{t}$, the term $\mathbf{t}^\top (\mathbf{t} \times \cdot)$ vanishes and so does $(R\mathbf{X}_1)^\top (\mathbf{t} \times R\mathbf{X}_1)$, because a cross product is orthogonal to both of its factors.

This is the relation Longuet-Higgins published in 1981, together with a linear algorithm for estimating $E$ from eight correspondences [@longuethiggins1981computer].

### The fundamental matrix

Substituting $\hat{\mathbf{x}} = K^{-1} \mathbf{x}$ and $\hat{\mathbf{x}}' = K'^{-1}\mathbf{x}'$ moves the constraint to pixel coordinates:

$$
\begin{aligned}
0 &= (K'^{-1} \mathbf{x}')^\top E \, (K^{-1} \mathbf{x}) \\
  &= \mathbf{x}'^\top \underbrace{K'^{-\top} [\mathbf{t}]_\times R \, K^{-1}}_{F} \, \mathbf{x}.
\end{aligned}
$$

$F$ is the **fundamental matrix**. It encodes the same epipolar geometry without requiring calibration, which is why it can be estimated from uncalibrated images; Luong and Faugeras give a detailed analysis of its estimation and stability [@luong1996fundamental]. Reading off its properties:

- **Epipolar lines.** $\mathbf{l}' = F\mathbf{x}$ is the line in image 2 on which $\mathbf{x}'$ must lie, and $\mathbf{l} = F^\top \mathbf{x}'$ is its counterpart in image 1.
- **Epipoles.** Since every epipolar line passes through the epipole, $\mathbf{e}'^\top F \mathbf{x} = 0$ for all $\mathbf{x}$, hence $F^\top \mathbf{e}' = \mathbf{0}$ and likewise $F\mathbf{e} = \mathbf{0}$.
- **Rank 2.** $[\mathbf{t}]_\times$ has rank 2, so $\det F = 0$. With the scale ambiguity this leaves 7 degrees of freedom.

### The singular values of E

$E$ is more constrained than $F$. Its singular values are $(\sigma, \sigma, 0)$, which follows in two lines:

$$
\begin{aligned}
E^\top E &= R^\top [\mathbf{t}]_\times^\top [\mathbf{t}]_\times R = R^\top \left( \lVert \mathbf{t} \rVert^2 I - \mathbf{t}\mathbf{t}^\top \right) R, \\
\operatorname{eig}\left(\lVert \mathbf{t} \rVert^2 I - \mathbf{t}\mathbf{t}^\top\right) &= \left\{ \lVert \mathbf{t} \rVert^2, \ \lVert \mathbf{t} \rVert^2, \ 0 \right\}.
\end{aligned}
$$

The identity $[\mathbf{t}]_\times^\top [\mathbf{t}]_\times = \lVert \mathbf{t} \rVert^2 I - \mathbf{t}\mathbf{t}^\top$ is the matrix form of $\lVert \mathbf{t} \times \mathbf{a} \rVert^2 = \lVert \mathbf{t} \rVert^2 \lVert \mathbf{a} \rVert^2 - (\mathbf{t}^\top \mathbf{a})^2$. A rotation does not change eigenvalues, so the singular values of $E$ are $\lVert \mathbf{t} \rVert$, $\lVert \mathbf{t} \rVert$ and $0$. Because the overall scale of $\mathbf{t}$ is unobservable from images alone, $E$ has 5 degrees of freedom: 3 for rotation and 2 for the direction of translation.

### A worked example: rectified stereo

Let the second camera be a pure sideways shift, $R = I$ and $\mathbf{t} = (t_x, 0, 0)^\top$. Then

$$
\begin{aligned}
E = [\mathbf{t}]_\times &= \begin{bmatrix} 0 & 0 & 0 \\ 0 & 0 & -t_x \\ 0 & t_x & 0 \end{bmatrix}, \qquad
E \hat{\mathbf{x}} = \begin{bmatrix} 0 \\ -t_x \\ t_x \hat{v} \end{bmatrix}, \\
\hat{\mathbf{x}}'^\top E \hat{\mathbf{x}} &= -t_x \hat{v}' + t_x \hat{v} = t_x (\hat{v} - \hat{v}') = 0 .
\end{aligned}
$$

So $\hat{v}' = \hat{v}$: matches lie on the same image row. The epipolar lines are horizontal and the epipole $\mathbf{e} = (1, 0, 0)^\top$ is a point at infinity in the $x$ direction. Stereo rectification warps a general image pair into exactly this configuration, so that disparity search becomes a scan along rows.

## The eight-point algorithm

### Linear estimation

Each correspondence gives one linear equation in the nine entries of $F$. Writing $\mathbf{x} = (u, v, 1)^\top$, $\mathbf{x}' = (u', v', 1)^\top$ and $\mathbf{f}$ for $F$ read row by row,

$$
\begin{aligned}
\mathbf{x}'^\top F \mathbf{x} &= \sum_{j,k} x'_j F_{jk} x_k = (\mathbf{x}' \otimes \mathbf{x})^\top \mathbf{f} = 0, \\
\mathbf{x}' \otimes \mathbf{x} &= (u'u,\ u'v,\ u',\ v'u,\ v'v,\ v',\ u,\ v,\ 1)^\top.
\end{aligned}
$$

Stacking $n \ge 8$ rows gives $A\mathbf{f} = \mathbf{0}$, solved, as for the homography, by the singular vector of $A$ with the smallest singular value. The result will not have rank 2 when the data are noisy, so the second step replaces it with the closest rank-2 matrix in the Frobenius norm. By the Eckart–Young theorem, that matrix is obtained by zeroing the smallest singular value:

$$
F = U \operatorname{diag}(\sigma_1, \sigma_2, \sigma_3) V^\top \quad \longmapsto \quad F' = U \operatorname{diag}(\sigma_1, \sigma_2, 0) V^\top .
$$

For the essential matrix the analogous projection sets the two non-zero singular values equal, $E' = U \operatorname{diag}(1, 1, 0) V^\top$.

### Why normalization matters

Applied directly to pixel coordinates, the algorithm can be badly unstable. Hartley's 1997 paper, pointedly titled *In defense of the eight-point algorithm*, traced the problem to conditioning [@hartley1997defense]. With coordinates in the hundreds of pixels, the columns of $A$ range from about $10^5$ (the $u'u$ terms) down to $1$ (the last column). The singular vector we need is then very sensitive to noise. The fix is to apply a similarity transform $T$ to the points of each image before building $A$:

1. Translate so that the centroid of the points is at the origin.
2. Scale isotropically so that the mean distance from the origin is $\sqrt{2}$, so that an "average" point is $(1, 1, 1)^\top$.
3. Estimate $\hat{F}$ from the transformed points $\hat{\mathbf{x}} = T\mathbf{x}$, $\hat{\mathbf{x}}' = T'\mathbf{x}'$ and enforce rank 2.
4. Undo the transforms: $F = T'^\top \hat{F} \, T$, since $\hat{\mathbf{x}}'^\top \hat{F} \hat{\mathbf{x}} = \mathbf{x}'^\top (T'^\top \hat{F} T) \mathbf{x}$.

The experiment below builds two synthetic cameras ($f = 800$ px, a 10 degree yaw and a sideways baseline), adds 0.5 px Gaussian noise to 32 correspondences, estimates $F$ both ways, and measures the Sampson distance (a first-order approximation to the geometric reprojection error) on 168 held-out, noise-free correspondences. It also reports the ratio between the largest and second-smallest singular values of $A$, which governs how well the null vector is determined.

```python title="eight_point.py"
import numpy as np

rng = np.random.default_rng(0)
K = np.array([[800.0, 0, 320], [0, 800.0, 240], [0, 0, 1]])
a = np.deg2rad(10.0)                                   # camera 2: yaw by 10 degrees
R = np.array([[np.cos(a), 0, np.sin(a)], [0, 1, 0], [-np.sin(a), 0, np.cos(a)]])
t = np.array([-1.0, 0.1, 0.05])
X = rng.uniform([-2, -2, 4], [2, 2, 8], size=(200, 3))  # points in front of both cameras

def project(P, X):
    x = (P @ np.c_[X, np.ones(len(X))].T).T
    return x[:, :2] / x[:, 2:]

x1 = project(K @ np.c_[np.eye(3), np.zeros(3)], X)
x2 = project(K @ np.c_[R, t], X)
x1n = x1 + rng.normal(0, 0.5, x1.shape)                # 0.5 px Gaussian noise
x2n = x2 + rng.normal(0, 0.5, x2.shape)

def normalize(x):
    c = x.mean(0)
    s = np.sqrt(2) / np.mean(np.linalg.norm(x - c, axis=1))
    return np.array([[s, 0, -s * c[0]], [0, s, -s * c[1]], [0, 0, 1]])

def eight_point(x1, x2, normalized=True):
    T1 = normalize(x1) if normalized else np.eye(3)
    T2 = normalize(x2) if normalized else np.eye(3)
    p1 = (T1 @ np.c_[x1, np.ones(len(x1))].T).T
    p2 = (T2 @ np.c_[x2, np.ones(len(x2))].T).T
    A = np.einsum('ni,nj->nij', p2, p1).reshape(len(p1), 9)  # row: kron(x2, x1)
    F = np.linalg.svd(A)[2][-1].reshape(3, 3)
    U, S, Vt = np.linalg.svd(F)
    F = U @ np.diag([S[0], S[1], 0.0]) @ Vt                    # enforce rank 2
    F = T2.T @ F @ T1                                          # undo normalization
    sv = np.linalg.svd(A, compute_uv=False)
    return F / np.linalg.norm(F), sv[0] / sv[-2]

def sampson(F, x1, x2):
    h1, h2 = np.c_[x1, np.ones(len(x1))], np.c_[x2, np.ones(len(x2))]
    Fx1, Ftx2 = h1 @ F.T, h2 @ F
    num = np.sum(h2 * Fx1, axis=1) ** 2
    return np.sqrt(num / (Fx1[:, 0]**2 + Fx1[:, 1]**2 + Ftx2[:, 0]**2 + Ftx2[:, 1]**2))

def skew(v):
    return np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])

Ki = np.linalg.inv(K)
F_true = Ki.T @ skew(t) @ R @ Ki
F_true /= np.linalg.norm(F_true)
print(f"true F, residual on clean points: {np.abs(sampson(F_true, x1, x2)).max():.1e} px")
for name, norm in [("unnormalized", False), ("normalized  ", True)]:
    F, cond = eight_point(x1n[:8 * 4], x2n[:8 * 4], norm)   # fit on 32 noisy matches
    err = sampson(F, x1[32:], x2[32:])                        # test on 168 clean matches
    print(f"{name}: cond(A) ~ {cond:.1e}, mean Sampson error {err.mean():.3f} px, "
          f"max {err.max():.3f} px")
```

```text
true F, residual on clean points: 2.3e-13 px
unnormalized: cond(A) ~ 1.1e+05, mean Sampson error 0.698 px, max 2.425 px
normalized  : cond(A) ~ 2.2e+01, mean Sampson error 0.313 px, max 1.904 px
```

The first line confirms the derivation: $F = K^{-\top}[\mathbf{t}]_\times R K^{-1}$ satisfies the constraint to round-off on exact data. On this synthetic setup normalization shrinks the condition ratio by more than three orders of magnitude and roughly halves the mean error on held-out points. These numbers are illustrative and depend on the seed, the noise level and the geometry. Hartley's paper reports a systematic comparison on real images [@hartley1997defense].

## From E back to camera pose

When $K$ and $K'$ are known, $E = K'^\top F K$ can be decomposed into motion. Let $E = U \operatorname{diag}(1, 1, 0) V^\top$ with $\det U = \det V = +1$ (flip signs if needed), and

$$
W = \begin{bmatrix} 0 & -1 & 0 \\ 1 & 0 & 0 \\ 0 & 0 & 1 \end{bmatrix}.
$$

Then the rotation is $R = U W V^\top$ or $R = U W^\top V^\top$, and the translation direction is $\mathbf{t} = \pm \mathbf{u}_3$, the third column of $U$ [@hartley2004multiple]. That gives four candidate poses. Only one places the reconstructed points in front of both cameras, so we triangulate a point or two and keep the candidate that passes this **cheirality** test. Triangulation itself is a small least-squares problem; Hartley and Sturm analyse which error to minimize and give an optimal two-view method [@hartley1997triangulation].

Eight points are more than the minimum. $E$ has 5 degrees of freedom, and Nistér's five-point solver estimates it from five calibrated correspondences [@nister2004efficient]. $F$ has 7, and a seven-point method uses the cubic constraint $\det F = 0$. Minimal solvers matter inside RANSAC, where the expected number of iterations grows quickly with the sample size; the [structure-from-motion survey](/content/posts/structure-from-motion-and-mvs) works through that calculation.

## Intuition

- **The constraint is coplanarity.** Everything follows from three vectors lying in one plane: the baseline and the two viewing rays. $E$ is that statement written as a bilinear form.
- **$F$ maps points to lines.** A point in image 1 cannot determine its match, only the line it must lie on. Depth chooses where along the line.
- **Homographies are the degenerate case.** If all points lie on a plane, or the camera only rotates, depth no longer matters and the point-to-line map collapses to a point-to-point map. That is good for stitching but bad for estimating $F$, because a plane does not constrain all of $F$'s degrees of freedom.
- **Normalization is preconditioning.** It is the same idea as standardizing features before linear regression or, more broadly, the conditioning arguments in [first-order optimization](/content/posts/first-order-methods-gd-to-adam). The algebra is unchanged; only the numerical behaviour improves.

::demo{id="point-cloud-3d"}

The point-cloud explorer above renders a synthetic 3D scene through a virtual pinhole camera. As you orbit it, notice that you are changing exactly the extrinsics $R$ and $\mathbf{t}$ of this post while $K$ stays fixed. Pick two viewpoints and imagine the baseline between them: the epipolar plane through any point you inspect contains both camera centres.

## Pitfalls

> [!WARNING]
> **Which image is primed?** This post follows Hartley and Zisserman, $\mathbf{x}'^\top F \mathbf{x} = 0$ with $\mathbf{x}$ in image 1. Some libraries use the transpose. Mixing conventions silently swaps the two epipoles and gives epipolar lines that look plausible but are wrong.

- **Degenerate scenes.** Planar scenes and pure rotations do not determine $F$. Robust pipelines fit both a homography and $F$ and compare their inlier counts before deciding which model to trust. COLMAP's geometric verification does this, labelling each image pair as general, planar or panoramic [@schonberger2016structure].
- **Skipping rank-2 enforcement.** Without it the epipolar lines do not meet in a single epipole, and anything that decomposes $F$ or $E$ misbehaves.
- **Algebraic versus geometric error.** The DLT and the eight-point algorithm minimize $\lVert A\mathbf{f} \rVert$, which has no direct meaning in pixels. Use them for initialization and refine by minimizing reprojection or Sampson error, as [bundle adjustment](/content/posts/structure-from-motion-and-mvs) does.
- **Lens distortion.** Epipolar lines are straight only after undistortion. Feeding raw fisheye coordinates to the eight-point algorithm violates the model.
- **Scale.** Two views give translation only up to scale. Absolute scale needs a known baseline, an object of known size, or another sensor.
- **Outliers.** A single bad match can ruin a least-squares fit. Every practical estimator sits inside RANSAC [@fischler1981random].

## Key takeaways

- A pinhole camera is $P = K[R \mid \mathbf{t}]$: 5 intrinsic and 6 extrinsic parameters acting on homogeneous coordinates.
- Two views of a plane, or two views from a rotating camera, are related by a homography $H$ (8 degrees of freedom), estimated linearly by the DLT from $\mathbf{x}' \times H\mathbf{x} = \mathbf{0}$.
- For general scenes, the coplanarity of baseline and rays gives $\hat{\mathbf{x}}'^\top E \hat{\mathbf{x}} = 0$ with $E = [\mathbf{t}]_\times R$, and in pixels $\mathbf{x}'^\top F \mathbf{x} = 0$ with $F = K'^{-\top} E K^{-1}$.
- $F$ has rank 2 and 7 degrees of freedom; $E$ has singular values $(\sigma, \sigma, 0)$ and 5 degrees of freedom.
- The eight-point algorithm is a linear null-space problem followed by a projection onto rank-2 matrices. Normalize the coordinates first.
- Decomposing $E$ yields four poses; cheirality picks one. Minimal solvers and RANSAC make all of this robust.

## Further reading

- Hartley and Zisserman, *Multiple View Geometry in Computer Vision* [@hartley2004multiple]: the definitive treatment of cameras, homographies, epipolar geometry and their estimation, including normalization and the Sampson error.
- Szeliski, *Computer Vision: Algorithms and Applications* [@szeliski2022computer]: image formation, calibration and structure from motion in a broader context. The second edition is free online.
- Longuet-Higgins [@longuethiggins1981computer] and Hartley [@hartley1997defense]: the two papers behind the eight-point algorithm as it is used today.
- Zhang [@zhang2000flexible] for calibration, Luong and Faugeras [@luong1996fundamental] for the fundamental matrix in depth, and Nistér [@nister2004efficient] for the five-point solver.
- Next in this series: [PointNet and PointNet++](/content/posts/pointnet-paper-notes) for learning on the point clouds that these geometric pipelines produce, and the [SfM and MVS survey](/content/posts/structure-from-motion-and-mvs) for scaling two views to thousands.
