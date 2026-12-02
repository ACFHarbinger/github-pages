---
title: "PointNet and PointNet++: Deep Learning on Point Sets"
date: "2026-12-02"
category: "3D Computer Vision"
tags: ["Deep Learning", "3D Vision", "Point Clouds", "Paper Notes"]
excerpt: "Paper notes on PointNet, PointNet++ and DGCNN: permutation invariance through symmetric functions, the T-Net, critical point sets, farthest point sampling with ball query, and EdgeConv on dynamic graphs."
status: published
series: computer-vision-3d
seriesOrder: 2
bibliography: ["computer-vision-3d.bib"]
kind: paper-notes
difficulty: intermediate
---

## The problem: a set is not an image

Depth sensors, lidar and the [structure-from-motion pipelines](/content/posts/structure-from-motion-and-mvs) covered elsewhere in this series all produce **point clouds**: unordered sets of 3D coordinates, sometimes with colours or normals attached. Convolutional networks expect a regular grid, so early deep 3D models converted points into something grid-like first. VoxNet [@maturana2015voxnet] and 3D ShapeNets [@wu2015shapenets] used occupancy voxels, and multi-view methods rendered the object from several cameras and ran 2D CNNs on the images; Qi et al. compare both families in detail [@qi2016volumetric]. Voxels waste memory on empty space and quantize away fine detail. Multi-view rendering depends on the choice of viewpoints and does not transfer naturally to per-point tasks such as segmentation.

PointNet [@qi2017pointnet] took the direct route: feed the raw coordinates into a network that respects the structure of a set. These notes cover PointNet, its hierarchical successor PointNet++ [@qi2017pointnetpp], and DGCNN [@wang2019dgcnn], which recasts local feature learning as message passing on a graph that is rebuilt at every layer. Each section separates what the papers state from interpretation, which is labelled as such.

## What a point-set network must respect

Let a point cloud be $S = \{\mathbf{x}_1, \dots, \mathbf{x}_n\}$ with $\mathbf{x}_i \in \mathbb{R}^d$ (usually $d = 3$, plus optional features). The PointNet paper lists three properties of such data [@qi2017pointnet]:

1. **Unordered.** A network consuming $n$ points must give the same answer for all $n!$ orderings.
2. **Interaction among points.** Points live in a metric space, and neighbourhoods carry meaning, so the model should be able to capture local structure.
3. **Invariance under transformations.** Rotating and translating the whole cloud should not change its category or the segmentation of its points.

> [!DEFINITION]
> A function $f$ of $n$ inputs is **permutation invariant** if $f(\mathbf{x}_{\pi(1)}, \dots, \mathbf{x}_{\pi(n)}) = f(\mathbf{x}_1, \dots, \mathbf{x}_n)$ for every permutation $\pi$. A per-point function $F(\mathbf{x}_1, \dots, \mathbf{x}_n) = (\mathbf{y}_1, \dots, \mathbf{y}_n)$ is **permutation equivariant** if permuting the inputs permutes the outputs the same way. Classification needs invariance; segmentation needs equivariance.

## PointNet

### Method: a symmetric function of per-point features

PointNet approximates a set function by applying the same function $h$ to every point and then combining the results with a symmetric operator:

$$
f(\{\mathbf{x}_1, \dots, \mathbf{x}_n\}) \approx g\big(h(\mathbf{x}_1), \dots, h(\mathbf{x}_n)\big), \qquad g = \gamma \circ \operatorname{MAX}.
$$

Here $h : \mathbb{R}^d \to \mathbb{R}^K$ is a multilayer perceptron shared across points (implemented as $1 \times 1$ convolutions), $\operatorname{MAX}$ takes the element-wise maximum over the $n$ vectors, and $\gamma$ is another MLP. Because the maximum does not care about order, the composition is permutation invariant by construction.

The classification network in the paper applies a shared MLP with widths $(64, 64)$, then a feature-alignment step, then a shared MLP $(64, 128, 1024)$, max-pools to a 1024-dimensional global feature, and finishes with an MLP $(512, 256, k)$ for $k$ classes [@qi2017pointnet]. The segmentation network concatenates the global feature to each point's 64-dimensional local feature, giving an $n \times 1088$ matrix, and runs more shared MLPs to predict a label per point. That concatenation is what lets a per-point prediction depend on both local geometry and global shape while staying equivariant.

The paper also tried the obvious alternatives: sorting the points into a canonical order, treating the set as a sequence for an RNN trained on random permutations, and other symmetric aggregations, namely average pooling and an attention-weighted sum. It reports that max pooling performed best "by a large winning margin" in its ablation [@qi2017pointnet].

### The T-Net: learned alignment

To approach property 3, PointNet predicts an affine transformation with a small network, the **T-Net**, and applies it to the input coordinates, an idea inspired by spatial transformer networks for images [@jaderberg2015spatial]. A second T-Net predicts a $64 \times 64$ matrix $A$ that aligns intermediate features. Because that matrix has many more parameters, the authors add a regularizer that pushes it towards an orthogonal matrix, which cannot lose information:

$$
L_{\text{reg}} = \lVert I - A A^\top \rVert_F^2 .
$$

In the supplementary details this term is added to the classification loss with weight $0.001$. The ablation reports that the input transformation alone gives a 0.8% gain, that the regularizer is necessary for the feature transformation to help, and that combining both transforms with the regularizer works best [@qi2017pointnet].

> [!NOTE]
> Interpretation: the T-Net does not make PointNet rotation invariant. It is a learned, data-dependent canonicalization that helps when training data cover the relevant poses. Exact invariance to rotations requires a different construction.

### Theory: universal approximation and critical points

The paper gives two theorems. Let $\mathcal{X}$ be the sets of $n$ points in $[0,1]^m$, and let $f : \mathcal{X} \to \mathbb{R}$ be continuous with respect to the Hausdorff distance $d_H$.

> [!THEOREM]
> **Universal approximation (Theorem 1 of the paper).** For every $\epsilon > 0$ there exist a continuous $h$ and a continuous $\gamma$ such that, for every $S \in \mathcal{X}$, $\big\lvert f(S) - \gamma\big(\operatorname{MAX}_{\mathbf{x}_i \in S} h(\mathbf{x}_i)\big) \big\rvert < \epsilon$.

The proof is in the paper's supplement. Its key idea, as the authors describe it, is that in the worst case the network can learn to voxelize space and record which cells are occupied, which is a crude but universal set encoding. The second theorem is more interesting in practice because it explains robustness.

> [!THEOREM]
> **Critical point sets (Theorem 2 of the paper).** Let $u(S) = \operatorname{MAX}_{\mathbf{x} \in S} h(\mathbf{x}) \in \mathbb{R}^K$ and $f = \gamma \circ u$. For every $S$ there are sets $C_S \subseteq S \subseteq N_S$ such that (a) $f(T) = f(S)$ whenever $C_S \subseteq T \subseteq N_S$, and (b) $\lvert C_S \rvert \le K$.

The argument is short enough to write out in full.

> [!PROOF]
> For each output coordinate $k = 1, \dots, K$, pick one point $\mathbf{x}^{(k)} \in S$ attaining the maximum, $h_k(\mathbf{x}^{(k)}) = u_k(S)$. Let $C_S = \{\mathbf{x}^{(1)}, \dots, \mathbf{x}^{(K)}\}$. It has at most $K$ distinct elements, which is (b). Next define the upper-bound shape $N_S = \{\mathbf{x} : h(\mathbf{x}) \le u(S) \text{ componentwise}\}$. Every point of $S$ belongs to $N_S$ by definition of the maximum. Now take any $T$ with $C_S \subseteq T \subseteq N_S$. For each coordinate,
>
> $$
> \begin{aligned}
> u_k(T) &\ge h_k(\mathbf{x}^{(k)}) = u_k(S) && \text{because } \mathbf{x}^{(k)} \in C_S \subseteq T, \\
> u_k(T) &\le u_k(S) && \text{because every } \mathbf{x} \in T \subseteq N_S \text{ has } h_k(\mathbf{x}) \le u_k(S).
> \end{aligned}
> $$
>
> Hence $u(T) = u(S)$ and $f(T) = \gamma(u(T)) = f(S)$, which is (a).

So the global feature, and therefore the prediction, is determined by at most $K$ points (the paper uses $K = 1024$). Deleting non-critical points changes nothing, and adding points inside the upper-bound shape changes nothing. The paper visualizes critical sets as sparse skeletons of the object, and it reports that with half the input points missing, classification accuracy drops by only 2.4% under farthest-point subsampling and 3.8% under random subsampling [@qi2017pointnet].

### A related characterization: Deep Sets

Zaheer et al. proved a complementary result for sum pooling [@zaheer2017deepsets]. For sets drawn from a countable universe, a function is permutation invariant if and only if it can be written as $\rho\big(\sum_{\mathbf{x} \in S} \phi(\mathbf{x})\big)$. For uncountable domains such as $\mathbb{R}$, they prove it only for sets of fixed size and conjecture it in general. PointNet's max and Deep Sets' sum are two instances of the same pattern: encode each element independently, aggregate symmetrically, decode.

### Worked example: invariance, critical points and grouping in NumPy

The snippet below builds an untrained PointNet-style encoder (random shared MLP, then max pooling) and checks three things on 1,024 points sampled on a sphere: that permuting the input leaves the feature bit-for-bit unchanged, that the critical set has at most $K$ points, and that the feature computed from the critical set alone equals the full feature, as Theorem 2 predicts. The second half implements the sampling and grouping layers of PointNet++, discussed next.

```python title="pointnet_sets.py"
import numpy as np

rng = np.random.default_rng(0)

def sphere(n):                                      # n points on a unit sphere
    v = rng.normal(size=(n, 3))
    return v / np.linalg.norm(v, axis=1, keepdims=True)

# --- a random, untrained PointNet-style encoder: shared MLP h, then max-pool ---
W1, W2 = rng.normal(size=(3, 64)), rng.normal(size=(64, 256)) / 8.0
def encode(P):
    h = np.maximum(P @ W1, 0.0) @ W2                # same weights for every point
    return h.max(axis=0)                            # symmetric aggregation

P = sphere(1024)
perm = rng.permutation(len(P))
print("permutation changes the feature by", np.abs(encode(P) - encode(P[perm])).max())
crit = np.unique(np.argmax(np.maximum(P @ W1, 0) @ W2, axis=0))
print(f"critical points: {len(crit)} of {len(P)} (bounded by K = {W2.shape[1]})")
print("feature from critical subset equals full feature:",
      np.allclose(encode(P[crit]), encode(P)))

# --- PointNet++ grouping: farthest point sampling + ball query ---
def farthest_point_sampling(P, m):
    idx = np.zeros(m, dtype=int)                    # start from point 0
    d = np.full(len(P), np.inf)
    for i in range(1, m):
        d = np.minimum(d, np.linalg.norm(P - P[idx[i - 1]], axis=1))
        idx[i] = np.argmax(d)                       # farthest from the chosen set
    return idx

def ball_query(P, centers, r, k):
    groups = []
    for c in centers:
        inside = np.flatnonzero(np.linalg.norm(P - c, axis=1) < r)[:k]
        inside = np.pad(inside, (0, k - len(inside)), mode="edge")  # repeat to fill
        groups.append(inside)
    return np.stack(groups)

def coverage_radius(P, centers):                    # max distance to nearest center
    return np.linalg.norm(P[:, None] - centers[None], axis=2).min(axis=1).max()

fps = P[farthest_point_sampling(P, 64)]
rnd = P[rng.choice(len(P), 64, replace=False)]
print(f"coverage radius, 64 centers: FPS {coverage_radius(P, fps):.3f}, "
      f"random {coverage_radius(P, rnd):.3f}")
G = ball_query(P, fps, r=0.3, k=32)
local = P[G] - fps[:, None, :]                      # translate to local frames
print("grouped tensor:", G.shape, "-> local coordinates", local.shape)
```

```text
permutation changes the feature by 0.0
critical points: 212 of 1024 (bounded by K = 256)
feature from critical subset equals full feature: True
coverage radius, 64 centers: FPS 0.322, random 0.655
grouped tensor: (64, 32) -> local coordinates (64, 32, 3)
```

With $K = 256$ output channels, only 212 of the 1,024 points determine the global feature, and the feature recomputed from those 212 points is identical. The coverage radius (the largest distance from any point to its nearest centre) shows why PointNet++ uses farthest point sampling: with the same 64 centres, FPS leaves no point farther than 0.322 from a centre, while uniform random sampling leaves a gap of 0.655. These numbers come from this synthetic sphere and seed, not from the papers.

### Reported results

On ModelNet40 classification with 1,024 points, the paper reports 86.2% mean per-class accuracy and 89.2% overall accuracy, compared with 77.4% overall for the authors' baseline, an MLP on hand-crafted point features [@qi2017pointnet]. ModelNet40 comes from the 3D ShapeNets work [@wu2015shapenets]. On ShapeNet part segmentation (16,881 shapes in 16 categories) it reports 83.7% mean IoU [@qi2017pointnet].

### Limitation

The PointNet++ abstract names the limitation directly: PointNet ignores the local structure of the metric space in which the points live, and that hurts both fine-grained recognition and generalization to complex scenes [@qi2017pointnetpp]. Each point is processed in isolation until the single global max pool.

## PointNet++: hierarchy through set abstraction

### Method

PointNet++ applies PointNet recursively to nested neighbourhoods, much as a CNN builds large receptive fields from small ones [@qi2017pointnetpp]. A **set abstraction** level maps an $N \times (d + C)$ input (coordinates plus features) to an $N' \times (d + C')$ output with fewer points and richer features. It has three layers.

1. **Sampling.** Choose $N'$ centroids by iterative **farthest point sampling** (FPS). Starting from one point, repeatedly add the point farthest from the set chosen so far. The paper notes that FPS covers the set better than random sampling for the same number of centroids. The strategy predates deep learning; Eldar et al. studied it for progressive image sampling [@eldar1997farthest].
2. **Grouping.** For each centroid, collect neighbours with a **ball query**: all points within radius $r$, capped at $K$ in the implementation. The output is $N' \times K \times (d + C)$.
3. **PointNet layer.** Translate each group into the centroid's local frame, $\mathbf{x}_i \mapsto \mathbf{x}_i - \hat{\mathbf{x}}$, and run a small PointNet on it to get one feature vector per centroid.

The paper argues that ball query is preferable to $k$-nearest neighbours because it fixes the spatial scale of the region. Its appendix compares the two on ModelNet40 and reports 89.3% and 90.3% accuracy for kNN with $k = 16$ and $k = 64$, against 89.1% and 90.7% for ball query with $r = 0.1$ and $r = 0.2$ [@qi2017pointnetpp].

### Non-uniform density

Real scans are dense near the sensor and sparse far away. PointNet++ proposes two density-adaptive layers [@qi2017pointnetpp]:

- **Multi-scale grouping (MSG).** Group at several radii around each centroid, run a PointNet per scale, and concatenate the features.
- **Multi-resolution grouping (MRG).** Concatenate a feature summarized from the previous level's subregions with a feature computed directly from the raw points in the region. It is cheaper than MSG because it avoids large-radius PointNets at the lowest level.

To teach the network when to trust which scale, training uses **random input dropout**: for each training cloud draw $\theta \sim \mathcal{U}[0, p]$ and drop each point with probability $\theta$, with $p = 0.95$.

### Feature propagation for segmentation

Segmentation needs a feature for every original point. PointNet++ upsamples level by level, interpolating features from the $N_l$ coarse points to the $N_{l-1}$ finer ones with an inverse-distance weighted average over the $k$ nearest coarse points:

$$
f^{(j)}(\mathbf{x}) = \frac{\sum_{i=1}^{k} w_i(\mathbf{x}) \, f_i^{(j)}}{\sum_{i=1}^{k} w_i(\mathbf{x})}, \qquad w_i(\mathbf{x}) = \frac{1}{d(\mathbf{x}, \mathbf{x}_i)^p},
$$

with defaults $p = 2$ and $k = 3$. The interpolated features are concatenated with skip-linked features from the matching abstraction level and passed through a shared MLP, the "unit PointNet" [@qi2017pointnetpp].

### Reported results

On ModelNet40, PointNet++ reports 90.7% accuracy from coordinates alone and 91.9% when face normals are added as features (using 5,000 points in that setting), against 89.2% for PointNet in the same table [@qi2017pointnetpp]. It also reports that the randomness of FPS has little effect, with a 0.17% standard deviation in test accuracy across runs.

## DGCNN: local features on a dynamic graph

DGCNN builds a $k$-nearest-neighbour graph over the points and applies an **edge convolution** (EdgeConv) [@wang2019dgcnn]. For point $i$ with neighbours $j$,

$$
\begin{aligned}
\mathbf{e}_{ij} &= h_\Theta(\mathbf{x}_i, \mathbf{x}_j - \mathbf{x}_i), \\
\mathbf{x}'_i &= \max_{j : (i, j) \in \mathcal{E}} \mathbf{e}_{ij}, \\
e'_{ijm} &= \operatorname{ReLU}\big(\boldsymbol{\theta}_m \cdot (\mathbf{x}_j - \mathbf{x}_i) + \boldsymbol{\phi}_m \cdot \mathbf{x}_i\big).
\end{aligned}
$$

The last line is the paper's concrete choice for channel $m$: the edge feature mixes the global position $\mathbf{x}_i$ with the local offset $\mathbf{x}_j - \mathbf{x}_i$. Two design points distinguish it from PointNet++:

- **The graph is dynamic.** After the first layer, neighbours are recomputed in feature space rather than in 3D, so points that are far apart but semantically similar can exchange information in deeper layers.
- **PointNet is a special case.** The paper observes that PointNet corresponds to EdgeConv with $k = 1$, which gives an empty edge set: the edge function sees only $\mathbf{x}_i$ and no neighbours.

EdgeConv is a message-passing layer with max aggregation, so readers who know graph neural networks will recognize the pattern from the [GNN message-passing post](/content/posts/gnn-message-passing-from-scratch). With $k = 20$ the paper reports 92.9% overall and 90.2% mean-class accuracy on ModelNet40 with 1,024 points, and 93.5% overall with 2,048 points, where it raises $k$ to 40 [@wang2019dgcnn].

::demo{id="point-cloud-3d"}

The point-cloud explorer above shows the operations these networks are built from. Change the sampling density and compare how evenly the points cover the surface; inspect a point's nearest neighbours, which is exactly the graph DGCNN builds in its first layer; and look at the normals, which PointNet++ feeds as extra features in its best ModelNet40 result.

## Follow-ups

- **KPConv** places convolution weights at kernel points in Euclidean space, optionally deformable, giving a true point convolution without an intermediate grid [@thomas2019kpconv].
- **Point Transformer** replaces max-pooled MLPs with self-attention over local neighbourhoods; its abstract reports 70.4% mIoU on Area 5 of the S3DIS scene segmentation benchmark [@zhao2021point]. The [Transformer paper notes](/content/posts/transformer-paper-notes) cover the attention mechanism itself.
- **Surveys.** Guo et al. survey deep learning on point clouds across classification, detection and segmentation [@guo2021deep]. ShapeNet [@chang2015shapenet] is the large shape repository behind the part-segmentation benchmark.

## Interpretation and intuition

The following is interpretation, not a claim from the papers.

- **PointNet is a learned bag of features.** Each channel of $h$ is a "probe" that fires on some region of space, and the max records whether anything landed there. Theorem 2 then says only the points that win some probe matter. Random deletions rarely remove a winner, which fits the reported robustness; by the same argument, only deletions that hit critical points can change the output at all.
- **PointNet++ trades simplicity for locality.** Sampling, grouping and local frames recreate a CNN's receptive-field hierarchy on irregular data. The cost is the neighbourhood search, which dominates the run time of naive implementations.
- **DGCNN learns the neighbourhood.** Recomputing the graph in feature space lets the receptive field follow semantics rather than distance. Read alongside the [vision transformer notes](/content/posts/vision-transformer-paper-notes), it is a step towards the content-based neighbourhoods of attention.

## Pitfalls

- **Comparing numbers across papers.** The same method can appear with different numbers in different tables. DGCNN's comparison table lists PointNet's mean-class accuracy as 86.0%, while the PointNet paper reports 86.2% [@wang2019dgcnn; @qi2017pointnet]. Quote each number from the paper that produced it, and check the sampling, number of points, normals and voting protocol before comparing.
- **Rotation.** None of these networks is rotation invariant by construction. Results depend on how training data were augmented; PointNet++'s appendix describes random rotations for ModelNet40 augmentation [@qi2017pointnetpp].
- **Normalization.** Models are typically trained on clouds centred and scaled to a unit sphere. Feeding raw scene coordinates in metres breaks the learned radii and the MLPs' input range.
- **Ball-query padding.** When fewer than $K$ points fall inside the ball, implementations pad by repeating indices (the snippet repeats the last one). Max pooling ignores duplicates, but mean pooling would not.
- **FPS cost.** Naive FPS costs $O(nm)$ distance evaluations for $m$ samples, which adds up for large scenes; it is also sequential, so it parallelizes poorly.
- **Density shift.** A model trained on uniformly sampled CAD surfaces can degrade on real scans, which is the problem MSG, MRG and random input dropout target.

## Key takeaways

- A point cloud is a set, so the network must be permutation invariant (classification) or equivariant (segmentation).
- PointNet gets invariance from a shared per-point MLP followed by max pooling, and it is a universal approximator of continuous set functions.
- The prediction depends only on a critical set of at most $K$ points, which explains PointNet's robustness to missing points.
- PointNet++ adds locality through set abstraction: farthest point sampling, ball-query grouping and a mini-PointNet in local coordinates, plus density-adaptive grouping.
- DGCNN's EdgeConv aggregates edge features over a $k$-NN graph that is recomputed in feature space at every layer.
- On ModelNet40 the reported overall accuracies are 89.2% (PointNet), 90.7% or 91.9% with normals (PointNet++), and 92.9% (DGCNN, 1,024 points), each under its own protocol.

## Further reading

- Qi et al., PointNet [@qi2017pointnet] and PointNet++ [@qi2017pointnetpp]: the supplements contain the proofs and the architecture details.
- Zaheer et al., Deep Sets [@zaheer2017deepsets] for the theory of permutation-invariant functions.
- Wang et al., DGCNN [@wang2019dgcnn] for EdgeConv and dynamic graphs.
- Guo et al. [@guo2021deep] for a map of the field after these papers.
- Within this series: [camera models and epipolar geometry](/content/posts/camera-models-and-epipolar-geometry) for where the points come from, and [NeRF](/content/posts/nerf-paper-notes) for a continuous alternative to point sets.
