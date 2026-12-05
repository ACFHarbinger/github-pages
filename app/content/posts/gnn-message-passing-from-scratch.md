---
title: "Graph Neural Networks from Scratch: Message Passing"
date: "2026-12-02"
category: "Graph ML"
tags: ["Graph ML", "Deep Learning", "Machine Learning"]
excerpt: "A from-scratch introduction to graph neural networks: graphs as matrices, the message-passing framework, why layers must be permutation equivariant, a NumPy layer you can check, readout, over-smoothing and the Weisfeiler-Lehman limit on expressivity."
status: published
series: multimodal-and-graph-ml
seriesOrder: 3
bibliography: ["multimodal-graph-ml.bib"]
kind: tutorial
difficulty: intro
---

## Why graphs need their own networks

A great deal of data is relational. Molecules are atoms joined by bonds. Road networks are intersections joined by streets. Citation networks are papers joined by references, and knowledge bases are entities joined by typed relations. In each case the interesting signal lives partly in the objects and partly in *how they are connected*.

The standard deep-learning toolbox assumes a regular structure. A convolutional network expects a grid in which every pixel has the same number of neighbours, arranged in the same order. A recurrent network expects a sequence with a first and a last element. A graph has neither property. A node can have one neighbour or a thousand, and there is no canonical "left neighbour" or "first neighbour". Any numbering of the nodes is arbitrary, so a model whose output changes when the numbering changes is computing something about the numbering, not about the graph.

Graph neural networks (GNNs) are the family of architectures built around that constraint. The earliest formulation is the graph neural network model of Scarselli et al. [@scarselli2009graph]. Most modern variants fit a single template that Gilmer et al. called *message passing* [@gilmer2017neural]: each node repeatedly collects information from its neighbours, summarises it with an order-independent function, and updates its own state. This post builds that template from scratch, checks its defining symmetry numerically, and then looks at two of its limits: over-smoothing when layers are stacked, and the Weisfeiler-Lehman bound on what message passing can distinguish.

The [paper notes on GCN, GraphSAGE and GAT](/content/posts/gcn-graphsage-gat-paper-notes) pick up where this post stops, with the three most widely used concrete layers.

## Graphs as matrices

> [!DEFINITION]
> A **graph** $G = (V, E)$ is a finite set of nodes $V$ with $|V| = n$ and a set of edges $E \subseteq V \times V$. It is **undirected** if $(u, v) \in E$ implies $(v, u) \in E$. The **neighbourhood** of a node is $\mathcal{N}(v) = \{u : (u, v) \in E\}$ and its **degree** is $d_v = |\mathcal{N}(v)|$.

Once the nodes are numbered $1, \dots, n$, the graph can be stored in three arrays:

- the **adjacency matrix** $A \in \{0, 1\}^{n \times n}$ with $A_{uv} = 1$ if $(u, v) \in E$, which is symmetric for undirected graphs;
- the **degree matrix** $D = \operatorname{diag}(d_1, \dots, d_n)$, where $d_v = \sum_u A_{vu}$;
- the **node-feature matrix** $X \in \mathbb{R}^{n \times d}$, whose row $x_v$ holds the $d$ input features of node $v$ (atom type, word counts of a paper, and so on).

Edges can carry features too, written $e_{uv}$. They are left out of the code below to keep it short, but the general framework includes them.

Two matrix products do most of the work in this post. The product $AX$ has row $v$ equal to $\sum_{u \in \mathcal{N}(v)} x_u$, the *sum* of the neighbours' features. The product $D^{-1} A X$ has row $v$ equal to the *mean* of the neighbours' features. Multiplying by $A$ is therefore one step of "ask your neighbours", and stacking such products reaches further: $(A^k)_{uv}$ counts the walks of length $k$ from $u$ to $v$.

Typical tasks come in three granularities:

| Task | Output | Example |
| --- | --- | --- |
| Node-level | a label or value per node | the topic of each paper in a citation graph [@sen2008collective] |
| Edge-level | a score per node pair | whether a link exists, as in [knowledge-graph completion](/content/posts/knowledge-graph-embeddings) |
| Graph-level | one label per graph | a property of a whole molecule [@gilmer2017neural] |

## The symmetry a graph layer must respect

Renumbering the nodes is a permutation. Write it as a **permutation matrix** $P \in \{0,1\}^{n \times n}$: each row and each column has exactly one 1, and $P^\top P = I$. Renumbering turns the adjacency matrix into $P A P^\top$ (rows and columns both reorder) and the features into $P X$ (rows reorder).

> [!DEFINITION]
> A function $F$ that maps $(A, X)$ to node outputs $H \in \mathbb{R}^{n \times k}$ is **permutation equivariant** if $F(P A P^\top, P X) = P\, F(A, X)$ for every permutation matrix $P$. A function $f$ that maps $(A, X)$ to a single vector is **permutation invariant** if $f(P A P^\top, P X) = f(A, X)$.

Node-level outputs should be equivariant: renumbering the nodes should renumber the outputs and change nothing else. Graph-level outputs should be invariant. The same idea for sets, without edges, is the subject of Deep Sets [@zaheer2017deep]. Bronstein et al. use symmetries of this kind as the organising principle of their "geometric deep learning" programme [@bronstein2021geometric].

A plain multilayer perceptron applied to the flattened adjacency matrix fails this test. It assigns a separate weight to "the edge between node 3 and node 7", so the same graph with different labels produces different outputs. A model can be pushed toward invariance with data augmentation over permutations, but there are $n!$ of them. Building the symmetry into the layer is far cheaper.

## The message-passing framework

Gilmer et al. observed that several earlier graph models are special cases of one scheme, which they named **message passing neural networks** (MPNNs) [@gilmer2017neural]. Every node $v$ carries a hidden state $h_v^{(t)}$, initialised with $h_v^{(0)} = x_v$. Layer $t$ runs three steps.

$$
\begin{aligned}
m_v^{(t+1)} &= \bigoplus_{u \in \mathcal{N}(v)} M_t\!\left(h_v^{(t)}, h_u^{(t)}, e_{uv}\right) && \text{(message and aggregate)} \\
h_v^{(t+1)} &= U_t\!\left(h_v^{(t)}, m_v^{(t+1)}\right) && \text{(update)} \\
\hat{y} &= R\!\left(\{\!\{ h_v^{(T)} : v \in V \}\!\}\right) && \text{(readout, after } T \text{ layers)}
\end{aligned}
$$

Here $M_t$ is a learned **message function**, $U_t$ a learned **update function** and $R$ a **readout** that maps the multiset $\{\!\{\cdot\}\!\}$ of final node states to a graph-level prediction. The aggregation $\bigoplus$ must not depend on the order of its arguments. Gilmer et al. used a sum. Mean and max are the other common choices, and attention-weighted sums appear in [GAT](/content/posts/gcn-graphsage-gat-paper-notes).

Three consequences follow directly from the template.

1. **Weights are shared across nodes.** The same $M_t$ and $U_t$ apply at every node, as a convolution kernel is shared across pixel positions. The parameter count does not depend on $n$, so one model can process graphs of different sizes.
2. **Receptive fields grow one hop per layer.** After $T$ layers, $h_v^{(T)}$ depends only on the $T$-hop neighbourhood of $v$.
3. **Locality is a modelling choice.** A Transformer layer is message passing on the complete graph with attention as the aggregation. The [Transformer notes](/content/posts/transformer-paper-notes) can be read in that light, and Battaglia et al. discuss this relational view at length [@battaglia2018relational].

In matrix form, the simple layer implemented below is

$$
H^{(t+1)} = \sigma\!\left(H^{(t)} W_{\text{self}} + D^{-1} A H^{(t)} W_{\text{nbr}} + \mathbf{1} b^\top\right),
$$

where $W_{\text{self}}, W_{\text{nbr}} \in \mathbb{R}^{d_t \times d_{t+1}}$ and $b \in \mathbb{R}^{d_{t+1}}$ are learned, $\mathbf{1}$ is the all-ones vector and $\sigma$ is an elementwise nonlinearity (ReLU here). It is message passing with $M_t(h_v, h_u) = h_u$, mean aggregation and a linear-plus-ReLU update.

### Worked derivation: why this layer is equivariant

The proof uses only $P^\top P = I$ and the fact that row-wise operations commute with reordering rows. Let $A' = P A P^\top$ and $H' = P H$ be the relabelled inputs.

$$
\begin{aligned}
A' \mathbf{1} &= P A P^\top \mathbf{1} = P A \mathbf{1} && (P^\top \mathbf{1} = \mathbf{1}) \\
\Rightarrow\; D' &= P D P^\top, \qquad D'^{-1} = P D^{-1} P^\top && \text{(degrees are relabelled)} \\
D'^{-1} A' H' &= P D^{-1} P^\top \, P A P^\top \, P H && \\
&= P D^{-1} A H && (P^\top P = I) \\
H' W_{\text{self}} + D'^{-1} A' H' W_{\text{nbr}} + \mathbf{1} b^\top &= P\left(H W_{\text{self}} + D^{-1} A H W_{\text{nbr}}\right) + P \mathbf{1} b^\top && (P\mathbf{1} = \mathbf{1}) \\
\sigma(P Z) &= P\, \sigma(Z) && (\sigma \text{ acts elementwise})
\end{aligned}
$$

So one layer maps $(A', PH)$ to $P H^{(t+1)}$. A composition of equivariant layers is equivariant, so the whole stack is. For the readout, a sum is invariant because $\mathbf{1}^\top P H = (P^\top \mathbf{1})^\top H = \mathbf{1}^\top H$.

## A message-passing layer in NumPy

The code below builds a six-node graph (a triangle with a three-node tail), applies two layers, and then *checks* the derivation numerically with a random relabelling. The last line shows a counterexample: multiplying by a fixed $n \times n$ matrix that ignores the graph mixes rows by position and is not equivariant.

```python title="mp_layer.py"
import numpy as np

rng = np.random.default_rng(0)

# A 6-node graph: a triangle (0, 1, 2) with a tail 2-3-4-5.
edges = [(0, 1), (1, 2), (0, 2), (2, 3), (3, 4), (4, 5)]
n = 6
A = np.zeros((n, n))
for u, v in edges:
    A[u, v] = A[v, u] = 1.0            # undirected graph: symmetric adjacency

X = rng.normal(size=(n, 3))            # node features, one row per node

def init_layer(d_in, d_out):
    s = 1.0 / np.sqrt(d_in)
    return {"W_self": rng.normal(scale=s, size=(d_in, d_out)),
            "W_nbr": rng.normal(scale=s, size=(d_in, d_out)),
            "b": np.zeros(d_out)}

def mp_layer(A, H, p):
    """One message-passing layer: mean of neighbour states, then update."""
    deg = A.sum(axis=1, keepdims=True)              # (n, 1)
    M = (A @ H) / np.maximum(deg, 1.0)              # aggregate: neighbour mean
    Z = H @ p["W_self"] + M @ p["W_nbr"] + p["b"]   # combine with own state
    return np.maximum(Z, 0.0)                       # ReLU

def gnn(A, X, layers):
    H = X
    for p in layers:
        H = mp_layer(A, H, p)
    return H

def readout(H):
    return H.sum(axis=0)                            # sum pooling

layers = [init_layer(3, 8), init_layer(8, 4)]
H = gnn(A, X, layers)
print("degrees:", A.sum(axis=1).astype(int))
print("node embeddings:", H.shape, "graph embedding:", readout(H).shape)

# Relabel the nodes with a random permutation matrix P.
P = np.eye(n)[rng.permutation(n)]
H_perm = gnn(P @ A @ P.T, P @ X, layers)
print("equivariant, f(PAP^T, PX) == P f(A, X):", np.allclose(H_perm, P @ H))
print("readout invariant:", np.allclose(readout(H_perm), readout(H)))

# A layer that ignores the graph structure is NOT equivariant if it mixes
# rows by position, e.g. multiplying by a fixed (non-permuted) matrix.
B = rng.normal(size=(n, n))
print("fixed row-mixing equivariant:",
      np.allclose(B @ (P @ X), P @ (B @ X)))
```

Running it prints:

```text
degrees: [2 2 3 2 2 1]
node embeddings: (6, 4) graph embedding: (4,)
equivariant, f(PAP^T, PX) == P f(A, X): True
readout invariant: True
fixed row-mixing equivariant: False
```

A few implementation notes:

- The `np.maximum(deg, 1.0)` guard handles isolated nodes, which would otherwise divide by zero. An isolated node simply receives a zero message.
- Dense matrices are fine for teaching. Real graphs are sparse, and libraries store an edge list and implement `A @ H` as a scatter-add over edges. The cost is then $O(|E|\, d)$ per layer rather than $O(n^2 d)$.
- Training uses ordinary backpropagation through these matrix products. Nothing about the gradient computation is graph-specific; see [backpropagation from scratch](/content/posts/backpropagation-from-scratch).

::demo{id="gnn-message-passing"}

The demo animates the same computation on a small graph. Step through one layer at a time and watch a single node's state: after layer 1 it reflects its direct neighbours, after layer 2 their neighbours too. After $T$ layers, a node's state can depend only on nodes within $T$ hops.

## Readout: from node states to a graph prediction

For graph-level tasks the node states must be pooled into one vector. Any permutation-invariant function of the multiset of rows works. The common choices are the sum $\sum_v h_v$, the mean $\frac{1}{n} \sum_v h_v$ and the elementwise max. Each keeps a different amount of information. The sum keeps the size of the graph, the mean discards it, and the max keeps only the extreme value of each feature. Gilmer et al. also used a learned set-to-set readout [@gilmer2017neural]. Xu et al. recommend concatenating the pooled states of *every* layer, not just the last, because shallow layers retain local structure that deeper layers may wash out [@xu2019powerful].

The choice matters in practice. A molecular property that scales with the number of atoms is easy to fit with a sum readout and awkward with a mean. A property such as "contains at least one aromatic ring" is closer to a max.

## Over-smoothing: what happens when you stack layers

If one layer sees one hop, it seems natural to stack twenty layers to see twenty hops. In practice the accuracy of many GNNs drops after a handful of layers. Li, Han and Wu showed that graph convolution is a form of Laplacian smoothing and that applying it repeatedly makes the node features converge, so nodes from different classes become hard to separate [@li2018deeper]. The phenomenon is called **over-smoothing**.

The linear part of the argument is a short eigenvalue calculation. Take the GCN propagation matrix with self-loops (derived in the [GCN notes](/content/posts/gcn-graphsage-gat-paper-notes)):

$$
S = \tilde{D}^{-1/2} \tilde{A} \tilde{D}^{-1/2}, \qquad \tilde{A} = A + I, \qquad \tilde{D} = \operatorname{diag}(\tilde{A} \mathbf{1}).
$$

$S$ is symmetric, so it has an orthonormal eigendecomposition $S = \sum_{i=1}^n \lambda_i u_i u_i^\top$. For a connected graph, its eigenvalues lie in $(-1, 1]$, the largest is $\lambda_1 = 1$ with multiplicity one, and its eigenvector is $u_1 \propto \tilde{D}^{1/2} \mathbf{1}$, that is, proportional to $\sqrt{\tilde{d}_v}$. (The self-loops rule out the eigenvalue $-1$ that a bipartite graph would otherwise have.) Ignoring weights and nonlinearities, $k$ layers compute $S^k H$:

$$
\begin{aligned}
S^k H &= \sum_{i=1}^{n} \lambda_i^k \, u_i u_i^\top H \\
&= u_1 u_1^\top H + \sum_{i=2}^{n} \lambda_i^k \, u_i u_i^\top H \\
\left\| S^k H - u_1 u_1^\top H \right\|_F &\le \left(\max_{i \ge 2} |\lambda_i|\right)^k \, \|H\|_F \;\xrightarrow{k \to \infty}\; 0.
\end{aligned}
$$

The limit $u_1 u_1^\top H$ has rank one: every node's representation is the same vector, scaled by $\sqrt{\tilde{d}_v}$. All the information that distinguished node $v$ from node $w$ has been averaged away, and it decays geometrically at the rate of the second-largest eigenvalue magnitude. That eigenvalue is close to 1 when the graph is poorly connected (a long path, two loosely joined communities), so smoothing is slow there and fast in dense, well-mixed graphs.

The script below measures the relative distance of $S^k H$ from the span of $u_1$ on the same six-node graph.

```python title="oversmoothing.py"
import numpy as np

rng = np.random.default_rng(1)
edges = [(0, 1), (1, 2), (0, 2), (2, 3), (3, 4), (4, 5)]
n = 6
A = np.zeros((n, n))
for u, v in edges:
    A[u, v] = A[v, u] = 1.0

# Symmetric normalisation with self-loops (the GCN propagation matrix).
A_hat = A + np.eye(n)
d = A_hat.sum(axis=1)
S = A_hat / np.sqrt(np.outer(d, d))      # D^{-1/2} (A + I) D^{-1/2}

# The top eigenvector of S is proportional to sqrt(d).
u = np.sqrt(d) / np.linalg.norm(np.sqrt(d))
eigs = np.sort(np.linalg.eigvalsh(S))[::-1]
print("eigenvalues of S:", np.round(eigs, 3))

def dist_to_span(H, u):
    """Frobenius distance from H to the subspace {u c^T}."""
    return np.linalg.norm(H - np.outer(u, u @ H))

H = rng.normal(size=(n, 2))
for k in [0, 1, 2, 4, 8, 16, 32]:
    Hk = np.linalg.matrix_power(S, k) @ H
    r = dist_to_span(Hk, u) / np.linalg.norm(Hk)
    print(f"k={k:2d}  relative distance to span(sqrt(d)) = {r:.4f}")
```

```text
eigenvalues of S: [ 1.     0.878  0.451  0.    -0.    -0.246]
k= 0  relative distance to span(sqrt(d)) = 0.9216
k= 1  relative distance to span(sqrt(d)) = 0.6463
k= 2  relative distance to span(sqrt(d)) = 0.5651
k= 4  relative distance to span(sqrt(d)) = 0.4602
k= 8  relative distance to span(sqrt(d)) = 0.2943
k=16  relative distance to span(sqrt(d)) = 0.1083
k=32  relative distance to span(sqrt(d)) = 0.0136
```

The second eigenvalue is $0.878$, and $0.878^{32} \approx 0.016$, which matches the last row closely. Oono and Suzuki extend the argument to layers with weights and ReLU nonlinearities. They show that, under conditions on the weights' singular values relative to the graph spectrum, the representations approach a subspace that carries no information beyond connected components and node degrees, exponentially fast in depth [@oono2019graph].

> [!WARNING]
> The linear analysis describes a tendency, not a law. Learned weights, residual connections, normalisation layers and the self term $H W_{\text{self}}$ can all counteract smoothing. Over-smoothing is one reason deep GNNs are hard to train, alongside "over-squashing" of information through bottleneck edges, but how much each factor matters on a given dataset is an empirical question.

Common mitigations include residual or "jumping knowledge" connections that let the output see early layers, keeping a separate self weight as in the layer above, and decoupling feature transformation from propagation. Wu et al. go in the opposite direction with SGC, which removes nonlinearities and precomputes $S^k X$ once, then fits a logistic regression on top. They report accuracy comparable to GCN on several citation benchmarks at a much lower training cost [@wu2019simplifying]. That result suggests that on those benchmarks a large share of the benefit comes from the smoothing itself.

## How expressive is message passing?

A GNN can only separate two graphs if it produces different embeddings for them. Which graphs can message passing tell apart? Xu et al. [@xu2019powerful] and, independently, Morris et al. [@morris2018weisfeiler] answered this with a classical graph-isomorphism heuristic.

> [!DEFINITION]
> The **1-dimensional Weisfeiler-Lehman (1-WL) test**, also called colour refinement, assigns every node the same initial colour. In each round, every node's new colour is an injective relabelling of the pair (its own colour, the multiset of its neighbours' colours). If two graphs end with different colour histograms, they are certainly not isomorphic. If the histograms agree, the test is inconclusive.

The 1-WL update has exactly the shape of a message-passing layer: combine your own state with an aggregate over the multiset of your neighbours' states.

> [!THEOREM]
> (Xu et al., 2019, Lemma 2 and Theorem 3, paraphrased.) If a message-passing GNN maps two graphs to different embeddings, the 1-WL test also distinguishes them. Conversely, a GNN whose aggregation, update and readout are all injective on multisets is as powerful as 1-WL.

The first half is an upper bound: no message-passing GNN, however large, separates graphs that 1-WL cannot. The classic failure case is a 6-cycle versus two disjoint triangles. Every node in both graphs has degree 2, so every node sees the same multiset of colours in every round, and the test never separates them. Yet one graph is connected and the other is not, and one contains triangles and the other does not.

The second half explains the choice of aggregation. Sum is injective on bounded multisets (with suitable features), but mean and max are not: mean cannot tell $\{1, 2\}$ from $\{1, 1, 2, 2\}$, and max additionally cannot tell $\{1, 2\}$ from $\{1, 2, 2\}$. Xu et al. propose the **Graph Isomorphism Network** (GIN), whose update is

$$
h_v^{(t+1)} = \mathrm{MLP}^{(t)}\!\left( \left(1 + \epsilon^{(t)}\right) h_v^{(t)} + \sum_{u \in \mathcal{N}(v)} h_u^{(t)} \right),
$$

with a learnable or fixed scalar $\epsilon$. The sum keeps multiplicities and the MLP supplies the injective update, by the universal approximation theorem. They report that GIN fits training sets that mean- and max-based GNNs underfit, and that it performs strongly on graph classification benchmarks [@xu2019powerful].

The script runs 1-WL on the disjoint union of two graphs, so that both share one colour palette, and then checks the three aggregators on small multisets.

```python title="wl_test.py"
import numpy as np
from collections import Counter

def wl_test(edges_g, edges_h, n, rounds=3):
    """1-WL on the disjoint union, so both graphs share one colour palette.
    Returns True if the colour histograms differ (graphs proven distinct)."""
    edges = edges_g + [(u + n, v + n) for u, v in edges_h]
    adj = [[] for _ in range(2 * n)]
    for u, v in edges:
        adj[u].append(v); adj[v].append(u)
    colours = [0] * (2 * n)                     # all nodes start identical
    for _ in range(rounds):
        sigs = [(colours[v], tuple(sorted(colours[u] for u in adj[v])))
                for v in range(2 * n)]
        palette = {s: i for i, s in enumerate(sorted(set(sigs)))}
        colours = [palette[s] for s in sigs]
    return Counter(colours[:n]) != Counter(colours[n:])

def cycle(nodes):
    return [(nodes[i], nodes[(i + 1) % len(nodes)]) for i in range(len(nodes))]

hexagon = cycle([0, 1, 2, 3, 4, 5])
two_triangles = cycle([0, 1, 2]) + cycle([3, 4, 5])
path = [(0, 1), (1, 2), (2, 3), (3, 4), (4, 5)]
star_ish = [(0, 1), (0, 2), (0, 3), (0, 4), (4, 5)]
print("hexagon vs two triangles distinguished:", wl_test(hexagon, two_triangles, 6))
print("path vs star-like tree distinguished:  ", wl_test(path, star_ish, 6))

# Aggregators applied to multisets of neighbour features (scalars here).
pairs = {"{1,2} vs {1,1,2,2}": ([1, 2], [1, 1, 2, 2]),
         "{1,2} vs {1,2,2}":   ([1, 2], [1, 2, 2])}
for name, f in [("sum", np.sum), ("mean", np.mean), ("max", np.max)]:
    seen = [f"{k}: {f(a) != f(b)}" for k, (a, b) in pairs.items()]
    print(f"{name:4s}", "   ".join(seen))
```

```text
hexagon vs two triangles distinguished: False
path vs star-like tree distinguished:   True
sum  {1,2} vs {1,1,2,2}: True   {1,2} vs {1,2,2}: True
mean {1,2} vs {1,1,2,2}: False   {1,2} vs {1,2,2}: True
max  {1,2} vs {1,1,2,2}: False   {1,2} vs {1,2,2}: False
```

Being bounded by 1-WL is a precise statement about distinguishing *structure*. With informative node features, such as atom types, many graphs that 1-WL cannot separate on structure alone become separable. Morris et al. propose higher-order GNNs that pass messages between tuples of nodes, mirroring the stronger $k$-WL tests, at a cost that grows quickly with $k$ [@morris2018weisfeiler]. Whether a given application needs more than 1-WL power is a question about the data, and characterising which practical tasks do is still an active research area.

## Pitfalls

- **Forgetting self-information.** A layer that uses only $D^{-1} A H$ throws away the node's own state at every step. Either add self-loops or keep a separate self weight, as the layer above does.
- **Assuming deeper is better.** Over-smoothing means that 2 to 4 message-passing layers are a common default. Measure before stacking more.
- **Picking an aggregator without thinking about multiplicity.** Mean is robust to degree variation, which helps on graphs with hubs, but it cannot count. Sum can count but its outputs scale with degree, which may need normalisation.
- **Leaking test labels through the graph.** In transductive node classification, test nodes are in the graph during training, and their features are visible to their neighbours. That is part of the standard setup, but labels must never be. Shchur et al. also show that GNN rankings on the citation benchmarks change with the train/validation/test split, so results from a single fixed split should be read with care [@shchur2018pitfalls].
- **Dense adjacency at scale.** An $n \times n$ dense matrix is infeasible for large $n$. Use sparse edge lists, and for very large graphs, neighbour sampling as in GraphSAGE [@hamilton2017inductive].

## Key takeaways

- A graph layer must be **permutation equivariant**, and a graph-level readout must be **permutation invariant**. Both follow from building layers out of shared weights and order-independent aggregations.
- The **message-passing** template [@gilmer2017neural] (message, aggregate, update, readout) covers most GNNs. One layer expands the receptive field by one hop.
- Repeated normalised propagation converges to a rank-one, degree-only signal at a geometric rate set by the second eigenvalue. This is **over-smoothing** [@li2018deeper; @oono2019graph].
- Message-passing GNNs are at most as powerful as the **1-WL test**. Sum aggregation with an MLP update (GIN) reaches that bound; mean and max do not [@xu2019powerful].

## Further reading

- Gilmer et al. [@gilmer2017neural] for the MPNN framework and its application to molecular property prediction.
- Hamilton's book *Graph Representation Learning* [@hamilton2020graph] for a textbook treatment of everything in this post.
- Bronstein et al. [@bronstein2021geometric] for the symmetry-first view, and Battaglia et al. [@battaglia2018relational] for graph networks as a general relational inductive bias.
- Xu et al. [@xu2019powerful] and Morris et al. [@morris2018weisfeiler] on expressivity; Li, Han and Wu [@li2018deeper] and Oono and Suzuki [@oono2019graph] on over-smoothing.
- The Open Graph Benchmark [@hu2020open] for realistic, larger-scale datasets with standardised splits.
- In this series: [GCN, GraphSAGE and GAT paper notes](/content/posts/gcn-graphsage-gat-paper-notes) and [knowledge-graph embeddings](/content/posts/knowledge-graph-embeddings). For a GNN-style encoder used on routing problems, see [attention models for routing](/content/posts/Attention_Learn_to_Solve_Routing_Problem) and [RL for combinatorial optimization](/content/posts/rl-for-combinatorial-optimization).
