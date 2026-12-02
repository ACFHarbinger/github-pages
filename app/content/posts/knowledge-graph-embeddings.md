---
title: "Knowledge Graphs and Embeddings: TransE, DistMult, ComplEx and RotatE"
date: "2026-12-02"
category: "Knowledge Graphs"
tags: ["Knowledge Graphs", "Embeddings", "Graph ML", "Machine Learning"]
excerpt: "How knowledge-graph embeddings turn link prediction into geometry: translations (TransE), diagonal bilinear forms (DistMult), complex products (ComplEx) and rotations (RotatE), which relation patterns each can express, and how MRR and Hits@k are measured in the filtered setting."
status: published
series: multimodal-and-graph-ml
seriesOrder: 5
bibliography: ["multimodal-graph-ml.bib"]
kind: explainer
difficulty: intermediate
---

## Facts as edges

A **knowledge graph** (KG) stores facts as labelled, directed edges between entities: *(Marie Curie, born in, Warsaw)*, *(Warsaw, capital of, Poland)*. Large public KGs such as Freebase, Wikidata and WordNet hold millions of such facts and back search, question answering and recommendation systems. Hogan et al. give a broad survey of how KGs are modelled, queried and built [@hogan2020knowledge].

Every real KG is incomplete. Facts that are true but missing are the norm, not the exception, so a central learning task is **link prediction** (also called knowledge-graph completion): given a query such as *(Marie Curie, nationality, ?)*, rank all entities by how plausible they are as the answer. Knowledge-graph embedding (KGE) models solve this by giving every entity and relation a vector and defining a scoring function over triples. Facts that are present in the graph should score high. The geometry the model learns then generalises to facts that are absent.

This post introduces four classic models that each encode a different geometric idea: translation (TransE), a diagonal bilinear form (DistMult), a complex bilinear form (ComplEx) and rotation (RotatE). The comparison that ties them together is which **relation patterns** (symmetry, antisymmetry, inversion, composition) each one can represent. The last part covers evaluation, where a few protocol details change reported numbers a lot.

Compared with the [message-passing networks](/content/posts/gnn-message-passing-from-scratch) earlier in this series, these models are "shallow": the embedding of an entity is a free parameter looked up in a table, not computed from its neighbourhood. That makes them simple and scalable, and it also means they are transductive. A new entity has no embedding until the model is retrained.

## Notation and the link-prediction task

> [!DEFINITION]
> A **knowledge graph** is a set of triples $\mathcal{G} \subseteq \mathcal{E} \times \mathcal{R} \times \mathcal{E}$ over a set of entities $\mathcal{E}$ and relations $\mathcal{R}$. A triple $(h, r, t)$ has a **head** $h$, a **relation** $r$ and a **tail** $t$. A **KGE model** assigns embeddings $\mathbf{e}_h, \mathbf{e}_t$ to entities and $\mathbf{w}_r$ to relations, and a **score** $f(h, r, t) \in \mathbb{R}$ that is high for plausible triples.

Bold symbols are dropped where it causes no confusion: $h$, $r$, $t$ denote both the symbols and their embeddings. $k$ is the embedding dimension, $\langle a, b, c \rangle = \sum_i a_i b_i c_i$ is the trilinear product, $\circ$ is the elementwise (Hadamard) product and $\bar{z}$ is the complex conjugate.

At test time, a query $(h, r, ?)$ is answered by scoring $(h, r, e)$ for every $e \in \mathcal{E}$ and sorting. Head queries $(?, r, t)$ work the same way. Because a KG lists only true facts, training needs **negative examples**, usually made by corrupting a true triple: replace its head or tail with a random entity and treat the result as false. That treatment is the **local closed-world assumption**, and it is sometimes wrong, since the corrupted triple may be a true fact the KG happens to lack.

Relations are often grouped by their mapping cardinality, following Bordes et al. [@bordes2013translating]: **1-to-1** (*capital of*), **1-to-N** (*has child*), **N-to-1** (*born in*) and **N-to-N** (*co-author of*). Many-valued sides are where simple models struggle.

## Relation patterns

Sun et al. organise the comparison of KGE models around three types of relation pattern that recur in real KGs: symmetry/antisymmetry, inversion and composition [@sun2019rotate]. The table splits the first type into its two halves:

| Pattern | Definition | Example |
| --- | --- | --- |
| Symmetry | $r(x, y) \Rightarrow r(y, x)$ | *married to* |
| Antisymmetry | $r(x, y) \Rightarrow \lnot r(y, x)$ | *parent of* |
| Inversion | $r_1(x, y) \Leftrightarrow r_2(y, x)$ | *hypernym* and *hyponym* |
| Composition | $r_1(x, y) \land r_2(y, z) \Rightarrow r_3(x, z)$ | *mother's husband* is *father* |

A model "can express" a pattern if there exist embeddings that satisfy it for all entities while still letting other triples be false. The four models below differ precisely in this respect.

## TransE: relations as translations

TransE [@bordes2013translating] models a relation as a translation in $\mathbb{R}^k$: if $(h, r, t)$ holds, then $h + r \approx t$. The score is a negative distance,

$$
f_{\text{TransE}}(h, r, t) = -\left\| h + r - t \right\|_p, \qquad p \in \{1, 2\}.
$$

The intuition echoes the vector offsets observed in [word embeddings](/content/posts/word-embeddings-word2vec-glove), where a single direction can encode a relationship between many word pairs. TransE is trained with a margin ranking loss over true triples $S$ and corrupted triples $S'$:

$$
\mathcal{L} = \sum_{(h, r, t) \in S} \;\; \sum_{(h', r, t') \in S'_{(h, r, t)}} \Big[\, \gamma + d(h + r, t) - d(h' + r, t') \,\Big]_+,
$$

where $[x]_+ = \max(0, x)$, $\gamma > 0$ is the margin, $d$ the chosen distance and $S'_{(h,r,t)}$ the set of triples obtained by replacing $h$ or $t$ (not both) with a random entity. The training algorithm also normalises entity embeddings to unit norm at each iteration, which prevents the trivial solution of making the loss small by inflating the norms.

### What translation can and cannot express

The patterns follow from simple vector algebra.

$$
\begin{aligned}
\text{Inversion: } & h + r_1 = t \;\Leftrightarrow\; t + (-r_1) = h, \quad \text{so } r_2 = -r_1 \text{ works.} \\
\text{Composition: } & x + r_1 = y,\; y + r_2 = z \;\Rightarrow\; x + (r_1 + r_2) = z, \quad \text{so } r_3 = r_1 + r_2. \\
\text{Symmetry: } & h + r = t \text{ and } t + r = h \;\Rightarrow\; 2r = 0 \;\Rightarrow\; r = 0 \;\Rightarrow\; h = t. \\
\text{1-to-N: } & h + r = t_1 \text{ and } h + r = t_2 \;\Rightarrow\; t_1 = t_2.
\end{aligned}
$$

TransE handles antisymmetry (any $r \ne 0$), inversion and composition. It cannot represent a symmetric relation without collapsing related entities onto the same point, and it cannot exactly represent 1-to-N, N-to-1 or N-to-N relations: all the tails of a given head are pulled toward the single point $h + r$. The per-category results in the TransE paper show this: on FB15k, filtered Hits@10 for 1-to-many relations is 65.7% when predicting the head but 19.7% when predicting the (many-valued) tail [@bordes2013translating]. Many follow-up "Trans-X" models project entities into relation-specific spaces to relax it.

## DistMult: a diagonal bilinear form

RESCAL [@nickel2011three] scores a triple with a full bilinear form $h^\top M_r t$, one $k \times k$ matrix per relation. That is expressive but costs $k^2$ parameters per relation. Yang et al. study a family of neural-embedding models and find that restricting $M_r$ to a diagonal matrix outperforms all their baselines on FB15k and is comparable to the full bilinear model on WordNet [@yang2014embedding]. The resulting model, **DistMult**, scores

$$
f_{\text{DistMult}}(h, r, t) = h^\top \operatorname{diag}(r)\, t = \langle h, r, t \rangle = \sum_{i=1}^{k} h_i\, r_i\, t_i .
$$

Each dimension acts as a latent feature, and $r_i$ weights how much agreement on feature $i$ supports the relation. DistMult handles N-to-N relations gracefully, because many heads and tails can all have large trilinear products without coinciding.

Its limitation is immediate: the trilinear product is symmetric in $h$ and $t$, so $f(h, r, t) = f(t, r, h)$ for every relation. DistMult *forces* every relation to be symmetric. It cannot tell *(Alice, parent of, Bob)* from *(Bob, parent of, Alice)*. The authors note this limitation in the paper. In practice DistMult still scores well on datasets where the entity *types* already disambiguate direction, as Sun et al. observe for FB15k [@sun2019rotate].

## ComplEx: complex embeddings break the symmetry

Trouillon et al. keep DistMult's diagonal structure but move to complex embeddings $h, r, t \in \mathbb{C}^k$ and conjugate the tail [@trouillon2016complex]:

$$
f_{\text{ComplEx}}(h, r, t) = \operatorname{Re}\!\left( \sum_{i=1}^{k} h_i\, r_i\, \bar{t}_i \right).
$$

### Worked derivation: when ComplEx is symmetric or antisymmetric

Swap head and tail and use the facts that $\operatorname{Re}(z) = \operatorname{Re}(\bar{z})$ and conjugation distributes over products:

$$
\begin{aligned}
f(t, r, h) &= \operatorname{Re}\!\Big(\sum_i t_i\, r_i\, \bar{h}_i\Big) \\
&= \operatorname{Re}\!\Big(\overline{\textstyle\sum_i t_i\, r_i\, \bar{h}_i}\Big) \\
&= \operatorname{Re}\!\Big(\sum_i \bar{t}_i\, \bar{r}_i\, h_i\Big) \\
&= f(h, \bar{r}, t).
\end{aligned}
$$

So swapping the arguments is the same as conjugating the relation. Write $r = a + i b$ with $a, b \in \mathbb{R}^k$. If $b = 0$ (a real relation), $\bar{r} = r$ and the relation is symmetric. If $a = 0$ (purely imaginary), $\bar{r} = -r$ and, since the score is linear in $r$, $f(t, r, h) = -f(h, r, t)$: the relation is antisymmetric. General relations interpolate between the two. Inversion is also free: the inverse of $r$ is $\bar{r}$.

Expanding the real part with $h = h^{\mathrm{re}} + i\, h^{\mathrm{im}}$ and likewise for $r, t$ shows ComplEx as four real DistMult terms:

$$
f_{\text{ComplEx}} = \langle r^{\mathrm{re}}, h^{\mathrm{re}}, t^{\mathrm{re}} \rangle + \langle r^{\mathrm{re}}, h^{\mathrm{im}}, t^{\mathrm{im}} \rangle + \langle r^{\mathrm{im}}, h^{\mathrm{re}}, t^{\mathrm{im}} \rangle - \langle r^{\mathrm{im}}, h^{\mathrm{im}}, t^{\mathrm{re}} \rangle .
$$

The last term carries the minus sign that breaks the head-tail symmetry. ComplEx is trained with a logistic loss on positive and sampled negative triples, with $\ell_2$ regularisation. Composition is the pattern it does not capture in general [@sun2019rotate].

## RotatE: relations as rotations

RotatE [@sun2019rotate] combines TransE's distance-based view with complex embeddings. Each relation is an elementwise rotation in $\mathbb{C}^k$, constrained to unit modulus, $|r_i| = 1$, so $r_i = e^{i \theta_{r,i}}$. A true triple should satisfy $t = h \circ r$, and the score is

$$
f_{\text{RotatE}}(h, r, t) = -\left\| h \circ r - t \right\|.
$$

Each coordinate of $h$ is rotated by angle $\theta_{r,i}$ in its own complex plane.

### Worked derivation: all four patterns

Unit-modulus complex numbers form a group under multiplication, and the patterns are statements about that group:

$$
\begin{aligned}
\text{Symmetry: } & t = h \circ r,\; h = t \circ r \;\Rightarrow\; r \circ r = \mathbf{1} \;\Leftrightarrow\; \theta_{r,i} \in \{0, \pi\}. \\
\text{Antisymmetry: } & \text{any } r \text{ with } r \circ r \ne \mathbf{1}. \\
\text{Inversion: } & t = h \circ r_1 \;\Leftrightarrow\; h = t \circ \bar{r}_1, \quad \text{so } r_2 = \bar{r}_1 \;(\theta_2 = -\theta_1). \\
\text{Composition: } & y = x \circ r_1,\; z = y \circ r_2 \;\Rightarrow\; z = x \circ (r_1 \circ r_2), \quad \text{so } \theta_3 = \theta_1 + \theta_2.
\end{aligned}
$$

Unlike TransE, symmetry no longer forces $h = t$: a rotation by $\pi$ maps $h$ to $-h$ in that coordinate, and applying it twice returns $h$. Unlike ComplEx, composition is exact, because rotation angles add.

The paper also changes the training objective. It uses a negative-sampling loss with a fixed margin $\gamma$ and the logistic sigmoid $\sigma$, writing $d_r(h, t) = \| h \circ r - t \|$, and weights each negative by how plausible the current model finds it (**self-adversarial negative sampling**). Here $f_r(h, t) = -d_r(h, t)$ is the score:

$$
\begin{aligned}
p(h'_j, r, t'_j) &= \frac{\exp\big(\alpha\, f_r(h'_j, t'_j)\big)}{\sum_i \exp\big(\alpha\, f_r(h'_i, t'_i)\big)}, \\
\mathcal{L} &= -\log \sigma\big(\gamma - d_r(h, t)\big) - \sum_{i=1}^{n} p(h'_i, r, t'_i)\, \log \sigma\big(d_r(h'_i, t'_i) - \gamma\big),
\end{aligned}
$$

where $\alpha$ is a temperature. Because sampling from $p$ would be costly, the paper uses these probabilities as weights on uniformly drawn negatives. Uniform negatives quickly become trivially easy; this weighting focuses the loss on the negatives the model currently gets wrong. Sun et al. show that the technique also improves TransE over uniform sampling (their Table 7). When TransE and ComplEx are trained with the same loss and sampling, RotatE still has the best MRR on FB15k and FB15k-237 (their Table 8) [@sun2019rotate].

### Checking the patterns numerically

The script below verifies the derivations with random embeddings: DistMult is always symmetric, ComplEx and RotatE are not, RotatE can encode symmetry, inversion and composition exactly, and TransE pays $2\|r\|$ for the reversed triple.

```python title="relation_patterns.py"
import numpy as np

rng = np.random.default_rng(0)
k = 4                                      # embedding dimension
h, t = rng.normal(size=k), rng.normal(size=k)
hc = rng.normal(size=k) + 1j * rng.normal(size=k)      # complex entities
tc = rng.normal(size=k) + 1j * rng.normal(size=k)

def transe(h, r, t):   return -np.linalg.norm(h + r - t)
def distmult(h, r, t): return np.sum(h * r * t)
def complex_(h, r, t): return np.real(np.sum(h * r * np.conj(t)))
def rotate(h, r, t):   return -np.linalg.norm(h * r - t)

r_real = rng.normal(size=k)
r_cplx = rng.normal(size=k) + 1j * rng.normal(size=k)
r_rot = np.exp(1j * rng.uniform(0, 2 * np.pi, size=k))  # unit modulus

print("score(h,r,t) == score(t,r,h)?  i.e. forced symmetry")
print("  DistMult:", np.isclose(distmult(h, r_real, t), distmult(t, r_real, h)))
print("  ComplEx: ", np.isclose(complex_(hc, r_cplx, tc), complex_(tc, r_cplx, hc)))
print("  RotatE:  ", np.isclose(rotate(hc, r_rot, tc), rotate(tc, r_rot, hc)))

# Symmetric relation in RotatE: phases in {0, pi}, so r * r = 1.
r_sym = np.exp(1j * np.pi * rng.integers(0, 2, size=k))
t_sym = hc * r_sym                         # make (h, r, t) hold exactly
print("RotatE, r^2 = 1: d(h,r,t) =", round(-rotate(hc, r_sym, t_sym), 12),
      " d(t,r,h) =", round(-rotate(t_sym, r_sym, hc), 12))

# Inversion and composition with rotations: conj(r) undoes r; r1*r2 composes.
r1, r2 = r_rot, np.exp(1j * rng.uniform(0, 2 * np.pi, size=k))
mid, end = hc * r1, hc * r1 * r2
print("RotatE inverse  d(t, conj(r1), h) =", round(-rotate(mid, np.conj(r1), hc), 12))
print("RotatE compose  d(h, r1*r2, end)  =", round(-rotate(hc, r1 * r2, end), 12))

# TransE: a symmetric relation needs r = 0, which collapses h and t together.
r_t = rng.normal(size=k)
print("TransE with t = h + r: d(h,r,t) =", round(-transe(h, r_t, h + r_t), 12),
      " d(t,r,h) =", round(-transe(h + r_t, r_t, h), 3), "= 2||r||")
```

```text
score(h,r,t) == score(t,r,h)?  i.e. forced symmetry
  DistMult: True
  ComplEx:  False
  RotatE:   False
RotatE, r^2 = 1: d(h,r,t) = 0.0  d(t,r,h) = 0.0
RotatE inverse  d(t, conj(r1), h) = 0.0
RotatE compose  d(h, r1*r2, end)  = 0.0
TransE with t = h + r: d(h,r,t) = 0.0  d(t,r,h) = 6.616 = 2||r||
```

### Summary of expressiveness

The table reproduces the pattern analysis in the RotatE paper [@sun2019rotate]:

| Model | Score $f(h, r, t)$ | Symmetry | Antisymmetry | Inversion | Composition |
| --- | --- | --- | --- | --- | --- |
| TransE | $-\lVert h + r - t \rVert$ | no | yes | yes | yes |
| DistMult | $\langle h, r, t \rangle$ | yes | no | no | no |
| ComplEx | $\operatorname{Re}\langle h, r, \bar{t} \rangle$ | yes | yes | yes | no |
| RotatE | $-\lVert h \circ r - t \rVert$ | yes | yes | yes | yes |

Expressiveness in this sense is necessary but not sufficient for good accuracy. Optimisation, regularisation and negative sampling matter as much, as the next sections show.

## Evaluation: ranks, MRR, Hits@k and the filtered setting

For each test triple $(h, r, t)$, the model ranks the true tail $t$ against every candidate entity for the query $(h, r, ?)$, and separately ranks the true head for $(?, r, t)$. Let $Q$ be the multiset of all these queries and $\operatorname{rank}_q$ the 1-based position of the correct answer for query $q$.

> [!DEFINITION]
> **Mean reciprocal rank** and **Hits@k** are
> $$\mathrm{MRR} = \frac{1}{|Q|} \sum_{q \in Q} \frac{1}{\operatorname{rank}_q}, \qquad \mathrm{Hits@}k = \frac{1}{|Q|} \sum_{q \in Q} \mathbb{1}\left[\operatorname{rank}_q \le k\right].$$
> Older papers also report the **mean rank** $\frac{1}{|Q|}\sum_q \operatorname{rank}_q$, which is dominated by a few very bad ranks; MRR is less sensitive to outliers.

**The filtered setting.** Suppose the test triple is *(Alice, has child, Carol)* and the training set contains *(Alice, has child, Bob)*. A good model ranks Bob near the top for the query *(Alice, has child, ?)*, possibly above Carol. In the **raw** setting that counts against the model, even though Bob is a correct answer. Bordes et al. introduced the **filtered** setting to fix this: before computing the rank, remove every candidate that forms a triple appearing in the training, validation or test set, except the test triple itself [@bordes2013translating]. Formally,

$$
\operatorname{rank}^{\text{filt}}_{(h, r, t)} = 1 + \Big|\big\{ e \in \mathcal{E} : f(h, r, e) > f(h, r, t),\; (h, r, e) \notin \mathcal{G}_{\text{train}} \cup \mathcal{G}_{\text{valid}} \cup \mathcal{G}_{\text{test}} \big\}\Big| .
$$

Filtered metrics are the standard today, and papers that report a single number almost always mean the filtered one.

**Ties.** The formula above counts only strictly better candidates, which silently resolves ties in the model's favour. A later re-evaluation by Sun et al. found that some reported state-of-the-art gains came from models that assign identical scores to many candidates, combined with such an optimistic tie-breaking protocol. They recommend placing the correct answer at a random position among tied candidates [@sun2019reevaluation].

### A worked example: training TransE and measuring raw vs filtered

The toy KG below has 30 entities on a chain, with relations *next* ($i \to i+1$), *prev* (its inverse), *skip2* (the composition of *next* with itself) and a 1-to-N relation *near* ($i \to i+1$ and $i \to i+2$). Twenty triples are held out for testing. The model is TransE with a squared-distance score, but trained with a softmax cross-entropy over all candidate tails ("1-N scoring", the style popularised by later work such as ConvE [@dettmers2017convolutional]) instead of the original margin loss, because full-batch gradient descent on it is short to write and converges reliably on this toy. The data and results are synthetic and illustrative only.

```python title="transe_filtered_eval.py"
import numpy as np

rng = np.random.default_rng(0)
N = 30
NEXT, PREV, SKIP2, NEAR = range(4)          # NEAR is one-to-many: i -> i+1, i+2
triples = []
for i in range(N):
    if i + 1 < N: triples += [(i, NEXT, i + 1), (i + 1, PREV, i), (i, NEAR, i + 1)]
    if i + 2 < N: triples += [(i, SKIP2, i + 2), (i, NEAR, i + 2)]
triples = np.array(triples)
rng.shuffle(triples)
test, train = triples[:20], triples[20:]
known = {tuple(x) for x in triples}         # train + test: used for filtering

def train_transe(k, steps=2000, lr=0.5):
    """Full-batch GD on a softmax cross-entropy over all candidate tails."""
    h, r, t = train.T
    E = rng.normal(scale=0.1, size=(N, k))  # entity embeddings
    R = rng.normal(scale=0.1, size=(4, k))  # relation translations
    for _ in range(steps):
        diff = (E[h] + R[r])[:, None, :] - E[None, :, :]   # (batch, N, k)
        S = -(diff ** 2).sum(-1)            # TransE score -||h + r - e||^2
        P = np.exp(S - S.max(1, keepdims=True)); P /= P.sum(1, keepdims=True)
        P[np.arange(len(t)), t] -= 1.0      # dLoss/dS
        G = 2 * P[:, :, None] * diff        # dLoss/d e_c for each candidate c
        gQ = -G.sum(1)                      # dLoss/d(h + r)
        gE = G.sum(0); np.add.at(gE, h, gQ)
        gR = np.zeros_like(R); np.add.at(gR, r, gQ)
        E -= lr * gE / len(t); R -= lr * gR / len(t)
    return E, R

def tail_rank(E, R, h, r, t, filtered):
    dist = np.linalg.norm(E[h] + R[r] - E, axis=1)
    better = dist < dist[t]
    if filtered:                            # drop other known true tails
        better &= np.array([(h, r, c) not in known for c in range(N)])
    return 1 + better.sum()

def report(E, R, rows, label):
    for filt in (False, True):
        ranks = np.array([tail_rank(E, R, *x, filt) for x in rows])
        print(f"{label:16s} {'filtered' if filt else 'raw':8s} "
              f"MRR={np.mean(1 / ranks):.3f}  Hits@1={np.mean(ranks <= 1):.2f}"
              f"  Hits@3={np.mean(ranks <= 3):.2f}")

for k in (3, 16):
    E, R = train_transe(k)
    report(E, R, test, f"k={k}, all")
    report(E, R, [x for x in test if x[1] == NEAR], f"k={k}, NEAR only")
```

```text
k=3, all         raw      MRR=0.750  Hits@1=0.50  Hits@3=1.00
k=3, all         filtered MRR=0.925  Hits@1=0.85  Hits@3=1.00
k=3, NEAR only   raw      MRR=0.562  Hits@1=0.12  Hits@3=1.00
k=3, NEAR only   filtered MRR=1.000  Hits@1=1.00  Hits@3=1.00
k=16, all        raw      MRR=0.440  Hits@1=0.10  Hits@3=0.75
k=16, all        filtered MRR=0.581  Hits@1=0.35  Hits@3=0.75
k=16, NEAR only  raw      MRR=0.521  Hits@1=0.12  Hits@3=1.00
k=16, NEAR only  filtered MRR=0.875  Hits@1=0.75  Hits@3=1.00
```

Three things are visible in this run.

1. **Filtering matters most for 1-to-N relations.** For *near*, the 3-dimensional model places $h + r$ between $i+1$ and $i+2$ (its $r_{\text{near}}$ is within about 3% of $1.5\,r_{\text{next}}$), so the *other* correct tail often outranks the held-out one. The raw Hits@1 of 0.12 rises to 1.00 once known true tails are removed. On *next*, *prev* and *skip2*, each query has exactly one true tail, so filtering has nothing to remove and raw and filtered ranks are identical. All of the raw-to-filtered gain in the "all" rows comes from *near*.
2. **Composition can generalise, in the small model.** The 3-dimensional model learns $r_{\text{skip2}} \approx 2\,r_{\text{next}}$ (within about 14%) from the training triples, and ranks every held-out *skip2* tail first or second in the filtered setting. This is the pattern analysis above, at work on unseen data. The 16-dimensional model does not learn this relation, which is part of why it generalises worse.
3. **More dimensions are not automatically better.** In this run, the 16-dimensional model fits the training triples but generalises worse than the 3-dimensional one, because nothing forces it to lay the chain out on a line. With no regularisation and a tiny KG, the extra capacity goes into memorising. This is a toy observation, not a general claim about embedding size; on real benchmarks, regularisation choices interact strongly with dimension [@lacroix2018canonical].

::demo{id="embedding-space-3d"}

The embedding-space demo shows a 3D projection of a set of embeddings, with nearest-neighbour inspection. It is not a trained TransE model, but it gives a feel for the geometry. In a TransE space, pairs linked by the same relation would be offset from each other by roughly the same vector, which is the structure the model builds in explicitly.

## What the papers report, and why benchmarks changed

The original papers evaluated on **FB15k** (a Freebase subset) and **WN18** (a WordNet subset), both introduced by Bordes et al. Reported results include (filtered unless noted):

- TransE: Hits@10 of 47.1% on FB15k and 89.2% on WN18, with filtered mean ranks of 125 and 251 [@bordes2013translating].
- DistMult: MRR 0.35 and Hits@10 57.7% on FB15k, and MRR 0.83 with Hits@10 94.2% on WN18. The paper does not say explicitly whether its ranks are filtered; it compares its Hits@10 directly with TransE's published filtered figures. The same paper's re-implementation of TransE with AdaGrad reached 53.9% Hits@10 on FB15k, which the authors attribute mainly to the optimiser [@yang2014embedding].
- ComplEx: filtered MRR 0.941 on WN18 and 0.692 on FB15k, against 0.822 and 0.654 for DistMult in the same framework [@trouillon2016complex].
- RotatE: filtered MRR 0.949 on WN18 and 0.797 on FB15k [@sun2019rotate].

Then the benchmarks themselves came under scrutiny. Toutanova and Chen showed that FB15k contains many near-duplicate and inverse relations, so a test triple $(h, r, t)$ often has its inverse $(t, r^{-1}, h)$ in the training set. They built **FB15k-237** with those relations removed [@toutanova2015observed]. Dettmers et al. quantified the same leakage, reporting that a simple rule-based model that only exploits inverse relations achieves state-of-the-art results on both WN18 and FB15k, and proposed **WN18RR** [@dettmers2017convolutional]. On these harder datasets the numbers drop sharply: RotatE reports filtered MRR 0.338 on FB15k-237 and 0.476 on WN18RR, with Hits@10 of 0.533 and 0.571 [@sun2019rotate].

Two further lessons came from re-examining training rather than models. Lacroix et al. show that the plain CP tensor decomposition, long considered weak, becomes competitive with a nuclear 3-norm regulariser and with reciprocal relations added for every triple, and that ComplEx improves further under the same treatment [@lacroix2018canonical]. Kazemi and Poole's SimplE shows that a simple modification of CP is *fully expressive*: with enough dimensions it can represent any assignment of truth values to triples [@kazemi2018simple]. *Interpretation:* together with the ConvE leakage analysis and the tie-breaking issue above, these results suggest that published gaps between KGE models often reflect training and evaluation choices as much as the scoring function.

## Pitfalls

- **Comparing raw and filtered numbers.** They are not comparable. Check which one a paper reports before putting results side by side.
- **Using leaky benchmarks.** Prefer FB15k-237 and WN18RR over FB15k and WN18, or at least report both.
- **Ignoring tie-breaking.** Count tied candidates as ranked above the correct answer, or place it randomly among them [@sun2019reevaluation].
- **False negatives during training.** Uniformly corrupted triples are occasionally true. With many negatives per positive this is usually tolerable, but it biases scores against popular entities.
- **Head and tail prediction asymmetry.** N-to-1 relations are easy in the tail direction and hard in the head direction. Report both directions, or the average, consistently.
- **Transductive by construction.** Shallow KGE models cannot embed an entity unseen at training time. Text-based approaches such as KG-BERT, which scores triples from the textual descriptions of entities and relations, point toward one way around this [@yao2019kgbert].

## Key takeaways

- Knowledge-graph embedding turns link prediction into ranking candidates by a scoring function over $(h, r, t)$, learned from true triples and corrupted negatives.
- TransE translates, DistMult takes a diagonal bilinear product, ComplEx conjugates in $\mathbb{C}^k$ and RotatE rotates. The geometry decides which of symmetry, antisymmetry, inversion and composition a model can express.
- ComplEx's key identity is $f(t, r, h) = f(h, \bar{r}, t)$: real relations are symmetric and imaginary ones antisymmetric. RotatE's patterns follow from rotation angles adding and negating.
- Evaluate with filtered MRR and Hits@k, handle ties conservatively and use leakage-free benchmarks such as FB15k-237 and WN18RR.
- Training details (loss, negatives, regularisation, reciprocal relations) can move results as much as the choice of model.

## Further reading

- Nickel et al. [@nickel2016review] for a review of relational machine learning on KGs, and Wang et al. [@wang2017knowledge] for a survey of KGE approaches.
- Hogan et al. [@hogan2020knowledge] for knowledge graphs beyond embeddings: data models, queries, reasoning and construction.
- The four model papers: TransE [@bordes2013translating], DistMult [@yang2014embedding], ComplEx [@trouillon2016complex] and RotatE [@sun2019rotate].
- Toutanova and Chen [@toutanova2015observed], Dettmers et al. [@dettmers2017convolutional] and the re-evaluation by Sun et al. [@sun2019reevaluation] on evaluation pitfalls.
- In this series: [message passing from scratch](/content/posts/gnn-message-passing-from-scratch) and [GCN, GraphSAGE and GAT](/content/posts/gcn-graphsage-gat-paper-notes) for deep, neighbourhood-based graph models, and the [CLIP notes](/content/posts/clip-paper-notes) for another case of learning a shared embedding space by ranking positives against negatives.
