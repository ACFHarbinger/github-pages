---
title: "GCN, GraphSAGE and GAT: Paper Notes"
date: "2026-12-02"
category: "Graph ML"
tags: ["Graph ML", "Deep Learning", "Attention", "Paper Notes"]
excerpt: "Paper notes on three foundational GNN layers: how GCN's propagation rule falls out of Chebyshev spectral filters, how GraphSAGE samples neighbourhoods to work inductively, and how GAT learns attention coefficients over neighbours, with the reported results and limitations."
status: published
series: multimodal-and-graph-ml
seriesOrder: 4
bibliography: ["multimodal-graph-ml.bib"]
kind: paper-notes
difficulty: intermediate
---

## Three papers, one template

Between 2016 and 2018, three papers defined the layers that most graph-learning code still starts from:

- **GCN** (Kipf and Welling) derived a cheap, local propagation rule from spectral graph theory and applied it to semi-supervised node classification [@kipf2017semi].
- **GraphSAGE** (Hamilton, Ying and Leskovec) recast the layer as "sample neighbours, aggregate, combine" so that a trained model can embed nodes it has never seen [@hamilton2017inductive].
- **GAT** (Veličković et al.) replaced fixed neighbour weights with learned attention coefficients [@velickovic2018graph].

All three are instances of the message-passing template introduced in [Graph Neural Networks from Scratch](/content/posts/gnn-message-passing-from-scratch): aggregate over neighbours with an order-independent function, then update. They differ in where the aggregation weights come from. GCN fixes them from node degrees, GraphSAGE uses a sampled mean (or another aggregator), and GAT computes them from the node features.

These notes summarise each paper: problem, method, key equations, reported results and the limitations the authors state. Commentary that goes beyond the papers is marked as interpretation. The GCN section spends the most time on its derivation, because the route from spectral filters to a two-line propagation rule is the conceptual core of the area.

## Background: convolution on a graph via the spectrum

On a grid, convolution is multiplication in the Fourier domain. Graph signal processing generalises the Fourier transform to graphs through the Laplacian [@shuman2013emerging].

> [!DEFINITION]
> For an undirected graph with adjacency $A$ and degree matrix $D$, the **normalised Laplacian** is $L = I_n - D^{-1/2} A D^{-1/2}$. It is symmetric positive semi-definite with eigendecomposition $L = U \Lambda U^\top$ and eigenvalues $0 = \lambda_1 \le \dots \le \lambda_n \le 2$. For a signal $x \in \mathbb{R}^n$ (one scalar per node), the **graph Fourier transform** is $\hat{x} = U^\top x$, and a **spectral filter** $g_\theta$ acts as
> $$g_\theta \star x = U\, g_\theta(\Lambda)\, U^\top x.$$

The eigenvectors with small $\lambda$ vary slowly across edges (low "frequency"), and those with large $\lambda$ oscillate. A filter that damps large eigenvalues is a low-pass filter: it smooths the signal over the graph.

Bruna et al. built the first spectral CNNs on this definition, learning one free parameter per eigenvalue [@bruna2013spectral]. That design has three problems. It needs the full eigendecomposition, which costs $O(n^3)$. Every filtering step multiplies by the dense $U$, which costs $O(n^2)$. And a filter with arbitrary spectral coefficients is not localised in the vertex domain, so a "convolution" can couple nodes that are far apart. Bruna et al. already noted that smooth spectral multipliers give spatially localised filters, which points toward polynomials.

## ChebNet: polynomial filters without eigenvectors

Defferrard, Bresson and Vandergheynst made the filter a polynomial in the Laplacian [@defferrard2016convolutional]:

$$
g_\theta(\Lambda) = \sum_{k=0}^{K-1} \theta_k \Lambda^k
\quad\Longrightarrow\quad
g_\theta \star x = U \Big(\sum_{k} \theta_k \Lambda^k\Big) U^\top x = \sum_{k} \theta_k L^k x.
$$

The second form needs no eigenvectors. It is also **exactly $K$-localised**: $(L^k)_{ij} = 0$ whenever the shortest-path distance between $i$ and $j$ exceeds $k$, because $L$ has nonzeros only on the diagonal and on edges, and each extra factor of $L$ extends paths by at most one hop. A degree-$(K-1)$ polynomial therefore only mixes nodes within $K-1$ hops, which is the graph analogue of a small convolution kernel.

The monomial basis $L^k$ is numerically poor, so ChebNet uses Chebyshev polynomials, following Hammond et al.'s work on graph wavelets [@hammond2011wavelets]. They satisfy the recurrence $T_0(y) = 1$, $T_1(y) = y$, $T_k(y) = 2y\,T_{k-1}(y) - T_{k-2}(y)$ and are orthogonal on $[-1, 1]$. Rescaling the Laplacian to $\tilde{L} = 2L/\lambda_{\max} - I_n$ maps its spectrum into $[-1, 1]$, and the filter becomes

$$
g_\theta \star x = \sum_{k=0}^{K-1} \theta_k\, T_k(\tilde{L})\, x.
$$

The vectors $\bar{x}_k = T_k(\tilde{L}) x$ follow the same recurrence, $\bar{x}_k = 2\tilde{L}\bar{x}_{k-1} - \bar{x}_{k-2}$, so the whole filter costs $K$ sparse matrix-vector products, or $O(K|E|)$ operations [@defferrard2016convolutional].

The script checks three claims on a small graph: a Chebyshev filter approximates a smooth spectral filter (here a heat kernel $e^{-2\lambda}$) quickly as $K$ grows, $T_k(\tilde{L})$ is zero beyond $k$ hops, and the renormalisation discussed next tames the operator's spectrum.

```python title="spectral_to_gcn.py"
import numpy as np
from numpy.polynomial import chebyshev as C

rng = np.random.default_rng(0)
# A path of 8 nodes plus one chord, so the graph is not too regular.
edges = [(i, i + 1) for i in range(7)] + [(1, 5)]
n = 8
A = np.zeros((n, n))
for u, v in edges:
    A[u, v] = A[v, u] = 1.0
d = A.sum(axis=1)
A_sym = A / np.sqrt(np.outer(d, d))           # D^{-1/2} A D^{-1/2}
L = np.eye(n) - A_sym                         # normalised Laplacian
lam, U = np.linalg.eigh(L)
x = rng.normal(size=n)

# 1) Exact spectral filtering needs the full eigendecomposition.
g = lambda l: np.exp(-2.0 * l)                # a smooth low-pass filter
y_exact = U @ (g(lam) * (U.T @ x))

# 2) ChebNet: K Chebyshev terms in L_tilde = 2L/lmax - I, no eigenvectors.
lmax = 2.0                                    # upper bound for normalised L
L_t = 2.0 * L / lmax - np.eye(n)
for K in [2, 3, 5, 8]:
    theta = C.chebinterpolate(lambda s: g((s + 1) * lmax / 2), K - 1)
    t_prev, t_cur = x, L_t @ x                # T_0 x, T_1 x
    y = theta[0] * t_prev + theta[1] * t_cur
    for k in range(2, K):
        t_prev, t_cur = t_cur, 2 * L_t @ t_cur - t_prev   # recurrence
        y += theta[k] * t_cur
    print(f"K={K}: relative error vs exact filter = "
          f"{np.linalg.norm(y - y_exact) / np.linalg.norm(y_exact):.1e}")

# 3) Locality: T_k(L_tilde) is zero beyond k hops.
T2 = 2 * L_t @ L_t - np.eye(n)
print("T_2 entry for nodes 0 and 3 (3 hops apart):", round(T2[0, 3], 12))

# 4) Kipf & Welling's first-order operator vs the renormalised one.
first_order = np.eye(n) + A_sym
A_t = A + np.eye(n)
d_t = A_t.sum(axis=1)
renorm = A_t / np.sqrt(np.outer(d_t, d_t))
for name, M in [("I + D^-1/2 A D^-1/2", first_order),
                ("renormalised", renorm)]:
    ev = np.linalg.eigvalsh(M)
    growth = np.linalg.norm(np.linalg.matrix_power(M, 20) @ x)
    print(f"{name:20s} eig range [{ev.min():.3f}, {ev.max():.3f}]"
          f"   ||M^20 x|| = {growth:.3g}")
```

```text
K=2: relative error vs exact filter = 2.9e-01
K=3: relative error vs exact filter = 8.8e-02
K=5: relative error vs exact filter = 4.6e-03
K=8: relative error vs exact filter = 1.0e-05
T_2 entry for nodes 0 and 3 (3 hops apart): 0.0
I + D^-1/2 A D^-1/2  eig range [0.080, 2.000]   ||M^20 x|| = 9.52e+05
renormalised         eig range [-0.306, 1.000]   ||M^20 x|| = 0.94
```

## GCN: Semi-Supervised Classification with Graph Convolutional Networks

### Problem

Kipf and Welling study **transductive semi-supervised node classification**. The whole graph and all node features are available, but only a small subset of nodes has labels. The standard benchmarks are the Citeseer, Cora and Pubmed citation networks [@sen2008collective], where nodes are documents with bag-of-words features and the task is to predict each document's topic. The paper's starting point is that graph-based regularisation methods assume connected nodes share labels, an assumption that can be too restrictive, so the paper instead conditions a neural network on the graph directly [@kipf2017semi].

### The propagation rule, derived

The derivation takes the ChebNet filter and simplifies it in four steps. Each step is from the paper (its Section 2.2); the short commentary after each is interpretation.

**Step 1: truncate to first order.** Keep only $K = 2$ Chebyshev terms ($T_0$ and $T_1$), so each layer is linear in $L$ and sees one hop. Depth, not polynomial order, provides larger receptive fields.

$$
g_{\theta'} \star x \approx \theta'_0\, x + \theta'_1\, \tilde{L}\, x, \qquad \tilde{L} = \frac{2}{\lambda_{\max}} L - I_n.
$$

**Step 2: approximate $\lambda_{\max} \approx 2$.** The normalised Laplacian's eigenvalues are at most 2, and the paper argues that the network parameters can adapt to the change in scale. Then $\tilde{L} = L - I_n = -D^{-1/2} A D^{-1/2}$, and

$$
g_{\theta'} \star x \approx \theta'_0\, x - \theta'_1\, D^{-1/2} A D^{-1/2} x.
$$

**Step 3: tie the two parameters.** Setting $\theta = \theta'_0 = -\theta'_1$ halves the parameter count, which the paper motivates as a guard against overfitting:

$$
g_\theta \star x \approx \theta \left(I_n + D^{-1/2} A D^{-1/2}\right) x.
$$

**Step 4: renormalise.** The operator $I_n + D^{-1/2} A D^{-1/2}$ has eigenvalues in $[0, 2]$. The paper notes that repeated application can cause numerical instability and exploding or vanishing gradients in deep models. The **renormalisation trick** replaces it with the same construction applied to the graph with self-loops:

$$
\begin{aligned}
\tilde{A} &= A + I_n, \qquad \tilde{D}_{ii} = \textstyle\sum_j \tilde{A}_{ij}, \\
I_n + D^{-1/2} A D^{-1/2} \;&\longrightarrow\; \hat{A} = \tilde{D}^{-1/2} \tilde{A}\, \tilde{D}^{-1/2}.
\end{aligned}
$$

The last two lines of the script show the effect. The first-order operator's largest eigenvalue is 2, so 20 applications inflate a vector's norm by roughly $2^{20}$. The renormalised operator has eigenvalues in $(-1, 1]$ and keeps the norm bounded.

Generalising from one input channel to $C$ channels and $F$ filters gives the layer, with $\Theta \in \mathbb{R}^{C \times F}$:

$$
Z = \hat{A}\, X\, \Theta, \qquad H^{(l+1)} = \sigma\!\left(\hat{A}\, H^{(l)} W^{(l)}\right).
$$

Since $\hat{A}$ is sparse, a layer costs $O(|E|\,F\,C)$ [@kipf2017semi]. Read node-wise, it says that node $i$ takes a weighted sum of its own and its neighbours' transformed features, with weight $1/\sqrt{\tilde{d}_i \tilde{d}_j}$ on neighbour $j$. High-degree neighbours count for less. This is message passing with fixed, degree-determined edge weights.

### The model and training

The paper's model is two layers deep,

$$
Z = \operatorname{softmax}\!\left(\hat{A}\; \operatorname{ReLU}\!\left(\hat{A} X W^{(0)}\right) W^{(1)}\right),
$$

trained with cross-entropy on the labelled nodes only. Because $\hat{A}$ is applied to the whole graph, every node's features influence the representations of its two-hop neighbourhood, and gradients from labelled nodes reach unlabelled ones. Training is full-batch gradient descent.

### Reported results

On the standard splits, the paper reports classification accuracies of 70.3% on Citeseer, 81.5% on Cora, 79.0% on Pubmed and 66.0% on NELL, ahead of the graph-regularisation and embedding baselines it compares against, including Planetoid [@kipf2017semi]. Averaged over random splits of the same sizes, it reports 67.9%, 80.1%, 78.9% and 58.4% respectively. The paper also compares propagation variants (its Table 3) and finds the renormalised rule best on these datasets.

### Limitations the authors state

- **Memory.** Full-batch training needs the whole graph and all activations in memory, so large graphs require mini-batching, which the paper leaves to future work.
- **Directed edges and edge features** are not naturally supported.
- **Fixed locality and self-weight.** The model assumes $K$ layers see a $K$-hop neighbourhood and gives self-connections the same importance as edges to neighbours. The paper suggests a trade-off parameter $\lambda$ in $\tilde{A} = A + \lambda I_n$.

*Interpretation:* the degree-based weights are also what makes GCN smooth so aggressively when stacked. It is the operator analysed in the [over-smoothing section](/content/posts/gnn-message-passing-from-scratch) of the previous post. Wu et al. later removed the nonlinearities entirely (SGC), precomputing $\hat{A}^K X$ and fitting a linear classifier, and report accuracy comparable to GCN on these citation benchmarks [@wu2019simplifying].

## GraphSAGE: Inductive Representation Learning on Large Graphs

### Problem

GCN as published is **transductive**: it trains on one fixed graph, and its full-batch propagation needs that whole graph. Many applications need embeddings for nodes that arrive after training, or for entirely new graphs. Hamilton, Ying and Leskovec frame the goal as learning a *function that generates embeddings* from a node's features and neighbourhood, instead of learning one embedding vector per node [@hamilton2017inductive].

### Method

For each depth $k = 1, \dots, K$ and each node $v$, GraphSAGE (SAmple and aggreGatE) runs:

$$
\begin{aligned}
h^{k}_{\mathcal{N}(v)} &= \mathrm{AGGREGATE}_k\!\left(\left\{ h^{k-1}_u : u \in \mathcal{N}_k(v) \right\}\right), \\
h^{k}_v &= \sigma\!\left( W^{k} \cdot \mathrm{CONCAT}\!\left(h^{k-1}_v,\; h^{k}_{\mathcal{N}(v)}\right) \right), \\
h^{k}_v &\leftarrow h^{k}_v \,/\, \big\| h^{k}_v \big\|_2,
\end{aligned}
$$

where $\mathcal{N}_k(v)$ is a **fixed-size uniform sample** of $v$'s neighbours, drawn afresh per depth (with replacement when a node has fewer neighbours than the sample size). Three ingredients matter.

1. **Sampling** caps the cost per node. With sample sizes $S_1, \dots, S_K$ the computation graph of one node has at most $\prod_k S_k$ leaves, regardless of the true degrees. The paper uses $K = 2$ with $S_1 = 25$ and $S_2 = 10$ and reports good performance with $S_1 \cdot S_2 \le 500$.
2. **Concatenation** of the node's own state with the aggregated neighbour state is a skip connection that keeps self-information separate. GCN instead folds the node into its own neighbourhood through the self-loop.
3. **Aggregators.** The paper studies a mean aggregator, a "GCN" variant that averages self and neighbours, an LSTM over a random permutation of neighbours, and a max-pooling aggregator $\max_u \sigma(W_{\text{pool}} h_u + b)$ applied elementwise.

Training can be supervised with a task loss, or unsupervised with a graph-based loss that pulls together nodes co-occurring on short random walks and pushes apart negative samples:

$$
J(z_u) = -\log \sigma\!\left(z_u^\top z_v\right) - Q \cdot \mathbb{E}_{v_n \sim P_n(v)} \log \sigma\!\left(-z_u^\top z_{v_n}\right),
$$

where $\sigma$ is the logistic sigmoid, $P_n$ a negative-sampling distribution and $Q$ the number of negatives. This is the skip-gram negative-sampling objective from [word embeddings](/content/posts/word-embeddings-word2vec-glove) with random walks in place of sentences, except that the $z_u$ are computed by the aggregator network instead of looked up in a table.

### Reported results

The paper evaluates on three inductive tasks: classifying papers in a citation dataset by subject, classifying Reddit posts by community, and multi-label classification of protein functions across protein-protein interaction (PPI) graphs, where testing happens on entirely unseen graphs. With supervised training it reports micro-averaged F1 of 0.839 (pool) on citation, 0.954 (LSTM) on Reddit and 0.612 (LSTM) on PPI, against 0.575, 0.585 and 0.422 for a classifier on raw features [@hamilton2017inductive]. For PPI, the paper describes the LSTM and pooling aggregators as giving substantial gains over the mean- and GCN-based ones. Its summary analysis across all six settings (three datasets, supervised and unsupervised, compared with a Wilcoxon signed-rank test) is more nuanced. The LSTM, pooling and mean aggregators all beat the GCN-style aggregator significantly, while the gains of LSTM and pooling over the mean aggregator are more marginal.

### Limitations and follow-ups

The LSTM aggregator is not permutation invariant; the paper handles that by feeding a random permutation of the neighbours, which makes the output random rather than invariant. Sampling adds variance to the gradient and to the embeddings themselves. *Interpretation:* the max-pooling and mean aggregators also fall short of the injective sum aggregation that Xu et al. later showed is needed to match the 1-WL test [@xu2019powerful]. Their results suggest this mattered less on these node-classification tasks than on graph classification.

## GAT: Graph Attention Networks

### Problem

GCN weights neighbours by a fixed function of degree, and GraphSAGE-mean weights them equally. Veličković et al. ask whether a layer can learn *how much each neighbour matters*, cheaply, without spectral computations and without knowing the whole graph in advance [@velickovic2018graph].

### Method

A GAT layer first applies a shared linear map $W \in \mathbb{R}^{F' \times F}$ to every node's features. For each edge it computes an unnormalised score with a single-layer feed-forward network parameterised by $a \in \mathbb{R}^{2F'}$, then normalises over the neighbourhood $\mathcal{N}_i$ (which includes $i$ itself) with a softmax:

$$
\begin{aligned}
e_{ij} &= \mathrm{LeakyReLU}\!\left( a^\top \left[ W h_i \,\|\, W h_j \right] \right), \\
\alpha_{ij} &= \frac{\exp(e_{ij})}{\sum_{k \in \mathcal{N}_i} \exp(e_{ik})}, \\
h'_i &= \sigma\!\Big( \sum_{j \in \mathcal{N}_i} \alpha_{ij}\, W h_j \Big),
\end{aligned}
$$

where $\|$ is concatenation and the LeakyReLU has negative slope 0.2. The scores are computed only for edges in the graph, so this is **masked attention**: the graph structure decides who can attend to whom, and the features decide how much.

**Multi-head attention** stabilises training. $K$ independent heads run in parallel and their outputs are concatenated, $h'_i = \big\|_{k=1}^{K} \sigma\big(\sum_j \alpha^k_{ij} W^k h_j\big)$, except in the final prediction layer, where the heads are averaged. On the citation datasets the paper's first layer uses $K = 8$ heads of 8 features each [@velickovic2018graph].

The cost of one head is $O(|V| F F' + |E| F')$, similar to GCN. Because the computation only needs each node's neighbourhood, the same trained model applies to unseen graphs, which makes GAT inductive as well.

The snippet computes one GAT head on a five-node graph, shows the attention distribution of one node over its neighbourhood, and runs a GraphSAGE-mean layer on the same graph and then on a graph it has never seen.

```python title="gat_and_sage.py"
import numpy as np

rng = np.random.default_rng(0)
edges = [(0, 1), (0, 2), (0, 3), (1, 2), (3, 4)]
n, F_in, F_out = 5, 3, 4
nbrs = [[] for _ in range(n)]
for u, v in edges:
    nbrs[u].append(v); nbrs[v].append(u)
H = rng.normal(size=(n, F_in))

def leaky_relu(z, slope=0.2):
    return np.where(z > 0, z, slope * z)

def gat_head(H, nbrs, W, a):
    """One GAT attention head (Velickovic et al., Eqs. 1-4)."""
    Z = H @ W                                  # shared linear map, (n, F_out)
    F = W.shape[1]
    out, alphas = np.zeros_like(Z), []
    for i in range(len(nbrs)):
        J = [i] + nbrs[i]                      # neighbourhood incl. self-loop
        e = leaky_relu(Z[i] @ a[:F] + Z[J] @ a[F:])   # a^T [W h_i || W h_j]
        alpha = np.exp(e - e.max()); alpha /= alpha.sum()   # softmax over J
        out[i] = alpha @ Z[J]                  # attention-weighted sum
        alphas.append(dict(zip(J, alpha.round(3).tolist())))
    return out, alphas

W = rng.normal(size=(F_in, F_out)) / np.sqrt(F_in)
a = rng.normal(size=2 * F_out)
out, alphas = gat_head(H, nbrs, W, a)
print("attention of node 0 over {0,1,2,3}:", alphas[0])
print("weights sum to 1:", all(abs(sum(al.values()) - 1) < 2e-3 for al in alphas))

def sage_mean_layer(H, nbrs, W, S, rng):
    """GraphSAGE layer: sample S neighbours, mean-aggregate, concat, L2-norm."""
    out = []
    for v in range(len(nbrs)):
        sample = rng.choice(nbrs[v], size=S, replace=True)  # fixed-size sample
        h_nbr = H[sample].mean(axis=0)
        h = np.maximum(np.concatenate([H[v], h_nbr]) @ W, 0.0)
        out.append(h / max(np.linalg.norm(h), 1e-12))
    return np.array(out)

W_sage = rng.normal(size=(2 * F_in, F_out)) / np.sqrt(2 * F_in)
Z1 = sage_mean_layer(H, nbrs, W_sage, S=2, rng=rng)
print("GraphSAGE output norms:", np.round(np.linalg.norm(Z1, axis=1), 3))

# Inductive use: the same weights apply to a graph never seen in training.
new_nbrs = [[1], [0, 2], [1]]                  # a 3-node path
Z_new = sage_mean_layer(rng.normal(size=(3, F_in)), new_nbrs, W_sage, 2, rng)
print("embeddings for an unseen graph:", Z_new.shape)
```

```text
attention of node 0 over {0,1,2,3}: {0: 0.215, 1: 0.213, 2: 0.364, 3: 0.209}
weights sum to 1: True
GraphSAGE output norms: [1. 1. 1. 0. 0.]
embeddings for an unseen graph: (3, 4)
```

The GAT head omits the outer nonlinearity $\sigma$ for brevity. The GraphSAGE output shows a small but real pitfall: nodes 3 and 4 have all-negative pre-activations, so ReLU returns the zero vector and the $\ell_2$ normalisation has nothing to normalise. The `1e-12` guard avoids a division by zero, but those nodes carry no information in this untrained layer.

::demo{id="gnn-message-passing"}

The demo animates message passing and aggregation on a small graph, layer by layer. *Interpretation:* while stepping through it, picture each incoming message scaled by a weight. GCN fixes that weight from the degrees, GraphSAGE-mean makes it uniform over a sample, and GAT computes it from the features. A node whose neighbours are a mix of similar and dissimilar ones is where these choices diverge most.

### Reported results

The paper reports accuracies of 83.0% on Cora, 72.5% on Citeseer and 79.0% on Pubmed (means over 100 runs), against 81.5%, 70.3% and 79.0% for GCN as published [@velickovic2018graph]. On the inductive PPI benchmark it reports a micro-averaged F1 of 0.973, against 0.768 for the best GraphSAGE configuration the authors could obtain and 0.934 for a "Const-GAT" with the same architecture but uniform attention. *Interpretation:* the Const-GAT comparison is the cleanest evidence in the paper that the learned weights, and not only the architecture, contribute.

### Limitations and follow-ups

Brody, Alon and Yahav showed that GAT's scoring function computes what they call **static attention** [@brody2021attentive]. Because $a^\top [W h_i \| W h_j]$ splits into a term in $h_i$ plus a term in $h_j$, and LeakyReLU is monotone, the ranking of neighbours $j$ by $e_{ij}$ is the same for every query node $i$. Their GATv2 moves the nonlinearity inside, $a^\top \mathrm{LeakyReLU}(W [h_i \| h_j])$, which makes the attention ranking depend on the query.

*Interpretation:* on the small citation benchmarks the gaps between GCN, GraphSAGE and GAT are a few points. Shchur et al. found that relative rankings of GNNs on these datasets change with the data split and that simpler models are often competitive under a careful, consistent protocol [@shchur2018pitfalls]. The Open Graph Benchmark was introduced partly to give larger datasets with standard, realistic splits [@hu2020open].

## Side-by-side

| | GCN | GraphSAGE | GAT |
| --- | --- | --- | --- |
| Neighbour weight | $1/\sqrt{\tilde{d}_i \tilde{d}_j}$, fixed | uniform over a sample (mean), or learned via LSTM or pooling | learned $\alpha_{ij}$ from features |
| Self-information | self-loop in $\tilde{A}$ | concatenation with own state | self included in $\mathcal{N}_i$ |
| Neighbourhood | full | fixed-size sample | full |
| Setting in paper | transductive | inductive | both |
| Origin | spectral (ChebNet, first order) | spatial | spatial, attention |

## Pitfalls when using these layers

- **Mixing up normalisations.** $D^{-1}A$ (random-walk mean), $D^{-1/2} A D^{-1/2}$ (symmetric) and $\tilde{D}^{-1/2}\tilde{A}\tilde{D}^{-1/2}$ (GCN) are different operators. Their spectra differ, and so does how they treat high-degree nodes.
- **Forgetting self-loops in GCN.** Without them, the renormalised operator loses the node's own features and the spectrum argument for stability no longer applies.
- **Assuming attention weights are explanations.** GAT's $\alpha_{ij}$ are model internals. Averaged over heads they are often inspected, but nothing in the training objective makes them faithful explanations of the prediction.
- **Over-reading small benchmark gaps.** Report means and standard deviations over seeds and, where possible, over splits.
- **Heterophily.** All three layers average over neighbours, which helps most when neighbours tend to share labels. On graphs where connected nodes tend to differ, always compare against a feature-only MLP baseline.

## Key takeaways

- GCN's rule $H' = \sigma(\hat{A} H W)$ comes from a first-order Chebyshev filter with $\lambda_{\max} \approx 2$, a single tied parameter and the renormalisation $\hat{A} = \tilde{D}^{-1/2}(A + I)\tilde{D}^{-1/2}$, which keeps the spectrum in $(-1, 1]$ [@kipf2017semi; @defferrard2016convolutional].
- GraphSAGE learns an embedding *function* from sampled neighbourhoods, which makes it inductive and bounds the cost per node [@hamilton2017inductive].
- GAT learns softmax-normalised edge weights from features with masked, multi-head attention. Its original scoring function yields static attention, which GATv2 fixes [@velickovic2018graph; @brody2021attentive].
- Reported accuracy gaps on the citation benchmarks are small and split-dependent. Larger benchmarks with standard splits give a more reliable comparison [@shchur2018pitfalls; @hu2020open].

## Further reading

- Shuman et al. [@shuman2013emerging] for graph signal processing, and Hammond et al. [@hammond2011wavelets] for the Chebyshev approximation of spectral graph filters.
- Bruna et al. [@bruna2013spectral] and Defferrard et al. [@defferrard2016convolutional] for the spectral line of work that led to GCN.
- The three papers themselves: Kipf and Welling [@kipf2017semi], Hamilton et al. [@hamilton2017inductive] and Veličković et al. [@velickovic2018graph].
- Hamilton's textbook [@hamilton2020graph], Part II on graph neural networks, for a unified treatment.
- In this series: [message passing from scratch](/content/posts/gnn-message-passing-from-scratch) for the framework and over-smoothing, [knowledge-graph embeddings](/content/posts/knowledge-graph-embeddings) for multi-relational graphs, and the [Transformer notes](/content/posts/transformer-paper-notes) for attention on the complete graph.
