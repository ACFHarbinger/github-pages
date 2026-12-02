---
title: "Word Embeddings: word2vec and GloVe, Derived"
date: "2026-12-02"
category: "NLP"
tags: ["NLP", "Embeddings", "Machine Learning", "Math"]
excerpt: "A derivation-first tour of static word embeddings: the skip-gram objective, negative sampling and its gradient, why SGNS implicitly factorizes a shifted PMI matrix, how GloVe's weighted least squares follows from co-occurrence ratios, and why analogy scores mislead."
status: published
series: nlp-and-nlu
seriesOrder: 2
bibliography: ["nlp.bib"]
kind: derivation
difficulty: intermediate
---

## From token ids to geometry

The [previous post](/content/posts/tokenization-bpe-wordpiece-unigram) ended with a sequence of integers. An integer id carries no notion of similarity: id 4127 is no closer to id 4128 than to id 9. Before any neural model can generalize from "cat" to "kitten", each id has to be mapped to a vector in a space where nearby vectors mean related things. That mapping is a **word embedding**.

This post derives the two static embedding methods that dominated NLP between 2013 and 2018, word2vec and GloVe, and connects them to an older idea: factorizing a matrix of word co-occurrence statistics. The goal is to understand *what the objectives optimize*, because that explains both their successes and their well-known failure modes. Modern contextual models, such as the one in the [BERT paper notes](/content/posts/bert-paper-notes), replace a single vector per word with a vector per occurrence, but they still start from an embedding table trained by gradient descent, and the same statistics drive them.

## The distributional hypothesis

The linguistic premise is old. Harris argued that differences in meaning correlate with differences in distribution: words that occur in similar environments tend to have similar meanings [@harris1954distributional]. Turning that into an algorithm needs three choices.

1. **What counts as a context.** Usually the words within a symmetric window of $L$ positions around a target word. Other choices (syntactic dependencies, documents) give different notions of similarity.
2. **What statistic to keep.** Raw counts are dominated by frequent words such as "the". Church and Hanks proposed **pointwise mutual information** as an association measure for lexicography [@church1990word], and it reappears below as the quantity word2vec implicitly models.
3. **How to compress.** A vocabulary of $|V| = 10^5$ words gives a $10^5 \times 10^5$ co-occurrence matrix. We want $d \approx 100$ to $300$ dimensions per word.

### Notation

Let the corpus produce a multiset $D$ of (word, context) pairs by sliding the window over the text. Write $\#(w,c)$ for the number of times the pair $(w,c)$ occurs in $D$, $\#(w) = \sum_c \#(w,c)$ and $\#(c) = \sum_w \#(w,c)$ for the marginals, and $|D|$ for the total number of pairs. Each word $w$ gets a **word vector** $\mathbf{w} \in \mathbb{R}^d$ and each context $c$ gets a separate **context vector** $\mathbf{c} \in \mathbb{R}^d$. We write $\sigma(x) = 1/(1+e^{-x})$ for the logistic function.

> [!DEFINITION]
> The **pointwise mutual information** of a word and a context is
> $$\operatorname{PMI}(w,c) = \log \frac{P(w,c)}{P(w)\,P(c)} = \log \frac{\#(w,c)\,|D|}{\#(w)\,\#(c)}.$$
> It is zero when $w$ and $c$ co-occur exactly as often as independence predicts, positive when they attract, and $-\infty$ for pairs never seen together.

Two identities about $\sigma$ do all the work in what follows:

$$
\sigma(-x) = 1 - \sigma(x), \qquad \frac{d}{dx}\log \sigma(x) = 1 - \sigma(x) = \sigma(-x).
$$

## Skip-gram and its expensive softmax

Mikolov et al. proposed two shallow architectures: continuous bag-of-words (CBOW), which predicts a word from the average of its context vectors, and **skip-gram**, which predicts each context word from the center word [@mikolov2013efficient]. Skip-gram models the conditional probability of a context given a word with a softmax over the whole vocabulary:

$$
p(c \mid w) = \frac{\exp(\mathbf{c}^\top \mathbf{w})}{\sum_{c' \in V} \exp(\mathbf{c}'^\top \mathbf{w})},
$$

and maximizes $\sum_{(w,c) \in D} \log p(c \mid w)$. The gradient with respect to the word vector is

$$
\begin{aligned}
\nabla_{\mathbf{w}} \log p(c \mid w)
&= \mathbf{c} - \frac{\sum_{c'} \exp(\mathbf{c}'^\top \mathbf{w})\, \mathbf{c}'}{\sum_{c''} \exp(\mathbf{c}''^\top \mathbf{w})} \\
&= \mathbf{c} - \mathbb{E}_{c' \sim p(\cdot \mid w)}\big[\mathbf{c}'\big].
\end{aligned}
$$

The first term pulls $\mathbf{w}$ toward the observed context. The second pushes it away from the model's current average prediction. The trouble is that the expectation sums over every word in the vocabulary, and the second paper notes this costs time proportional to $|V|$, often $10^5$ to $10^7$ terms [@mikolov2013distributed]. Doing that for every training pair is too slow for billion-word corpora. Two approximations fix it: **hierarchical softmax**, which replaces the flat softmax with a binary tree over words, and **negative sampling**, which replaces the multiclass problem with binary classification. Negative sampling is simpler and is the variant that the rest of this post analyses.

## Negative sampling: objective and gradient

Negative sampling (SGNS, for skip-gram with negative sampling) is a simplification of noise-contrastive estimation [@gutmann2010noise]. Instead of asking "which of the $|V|$ words is the context?", it asks a yes/no question: "is $(w,c)$ a real pair from the corpus, or a fake pair whose context was drawn from a noise distribution $P_n$?" The model's probability that a pair is real is $\sigma(\mathbf{w}^\top \mathbf{c})$. For each observed pair, it draws $k$ negative contexts $c_1, \dots, c_k \sim P_n$ and maximizes [@mikolov2013distributed]

$$
\ell(w,c) = \log \sigma(\mathbf{w}^\top \mathbf{c}) + \sum_{i=1}^{k} \log \sigma(-\mathbf{w}^\top \mathbf{c}_i).
$$

Goldberg and Levy wrote a careful note deriving this objective step by step from the paper's terse description [@goldberg2014word2vec]; it is worth reading alongside the original.

### The gradient, step by step

Let $x = \mathbf{w}^\top \mathbf{c}$ and $x_i = \mathbf{w}^\top \mathbf{c}_i$. Using $\frac{d}{dx}\log\sigma(x) = \sigma(-x)$ and the chain rule, with $\partial x / \partial \mathbf{w} = \mathbf{c}$ and $\partial x / \partial \mathbf{c} = \mathbf{w}$:

$$
\begin{aligned}
\frac{\partial \ell}{\partial \mathbf{w}} &= \sigma(-x)\,\mathbf{c} - \sum_{i=1}^{k} \sigma(x_i)\,\mathbf{c}_i, \\
\frac{\partial \ell}{\partial \mathbf{c}} &= \sigma(-x)\,\mathbf{w}, \\
\frac{\partial \ell}{\partial \mathbf{c}_i} &= -\sigma(x_i)\,\mathbf{w}, \qquad i = 1, \dots, k.
\end{aligned}
$$

Compare this with the softmax gradient. The positive term is the same pull toward $\mathbf{c}$, now scaled by $\sigma(-x)$, the model's current error on the real pair: once the model is confident the pair is real, the pull vanishes. The negative term replaces the expectation over all $|V|$ words with $k$ samples, each weighted by how strongly the model wrongly believes it is real. A training step touches $k + 2$ vectors instead of $|V| + 1$.

### Choices that matter in practice

The paper reports several design decisions that turned out to matter as much as the objective [@mikolov2013distributed]:

- **Number of negatives.** Values of $k$ in the range 5 to 20 are reported as useful for small training sets, and 2 to 5 for large ones.
- **Noise distribution.** The unigram distribution raised to the $3/4$ power, $P_n(c) \propto \#(c)^{3/4}$, is reported to outperform both the plain unigram and the uniform distribution. The exponent flattens the distribution, so rare contexts are drawn as negatives more often than their frequency alone would suggest.
- **Subsampling frequent words.** Each occurrence of word $w$ is discarded with probability $1 - \sqrt{t / f(w)}$, where $f(w)$ is the word's relative frequency and $t$ is a threshold, typically around $10^{-5}$. Very frequent words like "the" are mostly dropped, which speeds training and, as reported, improves the vectors of rare words.

Levy, Goldberg and Dagan later showed that much of word2vec's reported advantage over count-based methods came from such hyperparameters, and that transferring them (for example, the $3/4$ smoothing of the context distribution) to older methods closes much of the gap [@levy2015improving].

## What SGNS is really optimizing: shifted PMI

Levy and Goldberg asked what the SGNS objective converges to if the vectors are flexible enough [@levy2014neural]. The derivation is short and illuminating.

**Step 1: aggregate over the corpus.** Sum $\ell$ over all pairs in $D$ and replace the sampled negatives with their expectation. With noise distribution $P_n(c) = \#(c)/|D|$ (the plain unigram, for now), each word $w$ appears in $\#(w)$ pairs, each contributing $k$ negatives, of which a fraction $\#(c)/|D|$ is context $c$. Collecting terms for each $(w,c)$:

$$
L = \sum_{w}\sum_{c} \left[ \#(w,c)\, \log\sigma(\mathbf{w}^\top\mathbf{c}) + k\,\frac{\#(w)\,\#(c)}{|D|}\, \log\sigma(-\mathbf{w}^\top\mathbf{c}) \right].
$$

**Step 2: treat each dot product as a free variable.** If $d$ is large enough that every $x_{wc} = \mathbf{w}^\top\mathbf{c}$ can be set independently, $L$ separates into one scalar problem per cell. Differentiate the $(w,c)$ term with respect to $x = x_{wc}$:

$$
\frac{\partial L}{\partial x} = \#(w,c)\,\sigma(-x) - k\,\frac{\#(w)\,\#(c)}{|D|}\,\sigma(x).
$$

**Step 3: solve.** Set the derivative to zero and substitute $y = e^{x}$, so that $\sigma(x) = y/(1+y)$ and $\sigma(-x) = 1/(1+y)$:

$$
\begin{aligned}
\#(w,c)\,\frac{1}{1+y} &= k\,\frac{\#(w)\,\#(c)}{|D|}\,\frac{y}{1+y} \\
y &= \frac{\#(w,c)\,|D|}{k\,\#(w)\,\#(c)} \\
x = \mathbf{w}^\top\mathbf{c} &= \log \frac{\#(w,c)\,|D|}{\#(w)\,\#(c)} - \log k = \operatorname{PMI}(w,c) - \log k.
\end{aligned}
$$

> [!THEOREM]
> **(Levy and Goldberg, 2014.)** If the embedding dimension is large enough for every dot product to be chosen independently, the SGNS objective with $k$ negatives and unigram noise is maximized when $\mathbf{w}^\top\mathbf{c} = \operatorname{PMI}(w,c) - \log k$ for every pair. SGNS therefore implicitly factorizes the word-context matrix $M = \operatorname{PMI} - \log k$, the **shifted PMI** matrix, as $M = W C^\top$ [@levy2014neural].

Three caveats keep this honest:

- **The dimension is not large.** In practice $d \ll |V|$, so SGNS finds a rank-$d$ approximation of $M$, and the objective decides which cells to fit well. Cells with large $\#(w,c)$ or large expected negative counts get more weight, so it is a *weighted* low-rank factorization, not a truncated SVD.
- **Unseen pairs.** For a pair never observed, $\operatorname{PMI} = -\infty$. The objective still only pushes $x$ down with finite weight, so the low-rank solution stays finite. Levy and Goldberg proposed a sparse alternative, the **shifted positive PMI** matrix $\max(\operatorname{PMI} - \log k, 0)$, and a spectral method based on its SVD [@levy2014neural].
- **Smoothed noise.** With the $3/4$-power noise distribution, the same derivation goes through with $\#(c)$ replaced by its smoothed version, so the target becomes a PMI computed with a smoothed context distribution. Levy, Goldberg and Dagan call this *context distribution smoothing* [@levy2015improving].

### Checking the theorem numerically

The snippet below builds a small random co-occurrence table, runs gradient ascent on the aggregated objective $L$ above (full batch, no sampling), and compares the learned dot products with $\operatorname{PMI} - \log k$. With $d = |V|$ the theorem's assumption holds. With $d = 2$ it does not.

```python title="sgns_shifted_pmi.py"
import numpy as np

rng = np.random.default_rng(0)
V, k = 6, 5                                         # vocabulary size, negatives per pair
C = rng.integers(1, 60, size=(V, V)).astype(float)  # toy co-occurrence counts #(w,c)
D = C.sum()
nw, nc = C.sum(1, keepdims=True), C.sum(0, keepdims=True)
target = np.log(C * D / (nw * nc)) - np.log(k)      # shifted PMI

def sigmoid(x):
    return 1.0 / (1.0 + np.exp(-x))

def train_sgns(d, steps=20000, lr=0.002, seed=1):
    """Gradient ascent on the expected SGNS objective with d-dim vectors:
    sum_{w,c} #(w,c) log s(w.c) + k #(w)#(c)/D log s(-w.c)."""
    r = np.random.default_rng(seed)
    W, Cv = 0.1 * r.standard_normal((V, d)), 0.1 * r.standard_normal((V, d))
    neg = k * nw * nc / D
    for _ in range(steps):
        X = W @ Cv.T                                # X[w, c] = w . c
        G = C * sigmoid(-X) - neg * sigmoid(X)      # dObjective / dX, elementwise
        W, Cv = W + lr * G @ Cv, Cv + lr * G.T @ W
    return W @ Cv.T

for d in (6, 2):
    X = train_sgns(d)
    print(f"d={d}: max |w.c - (PMI - log k)| = {np.abs(X - target).max():.3f}")
print("row 0, PMI - log k:", target[0].round(2))
print("row 0, w.c (d=2)  :", train_sgns(2)[0].round(2))
```

```text
d=6: max |w.c - (PMI - log k)| = 0.000
d=2: max |w.c - (PMI - log k)| = 2.873
row 0, PMI - log k: [-1.   -1.29 -1.28 -2.24 -1.94 -3.68]
row 0, w.c (d=2)  : [-1.34 -0.99 -1.47 -2.24 -1.92 -2.77]
```

At full rank the fit is exact. At rank 2 the model compromises. It matches some cells closely and misses others by a wide margin, because two dimensions cannot reproduce an arbitrary $6 \times 6$ matrix. That compromise is where generalization comes from: words forced to share a few dimensions must share structure.

The gradient matrix `G` in the code is exactly $\partial L / \partial X$ from Step 2, and the updates `G @ Cv` and `G.T @ W` are its chain-rule pullbacks to the word and context vectors. Real word2vec performs the same updates stochastically, one pair and $k$ sampled negatives at a time.

## GloVe: start from ratios, end at weighted least squares

Pennington, Socher and Manning took the opposite route [@pennington2014glove]. Instead of discovering after the fact that a predictive objective factorizes a co-occurrence statistic, they designed an objective that fits co-occurrence statistics directly, motivated by a specific observation.

### The motivating observation

Let $X_{ij}$ be the number of times word $j$ appears in the context of word $i$, $X_i = \sum_k X_{ik}$, and $P_{ij} = X_{ij}/X_i$. The paper's Table 1 reports co-occurrence probabilities from a 6-billion-token corpus for the targets "ice" and "steam" with four probe words [@pennington2014glove]. The ratio $P(k \mid \text{ice}) / P(k \mid \text{steam})$ comes out as roughly 8.9 for "solid", 0.085 for "gas", and close to 1 for both "water" (1.36) and "fashion" (0.96). Raw probabilities mix relevance with frequency. The *ratio* isolates the dimension along which "ice" and "steam" differ.

### The derivation

GloVe asks for word vectors $\mathbf{w}_i$ and separate context vectors $\tilde{\mathbf{w}}_k$ such that some function $F$ reproduces the ratio. The derivation in the paper proceeds through a sequence of desiderata:

$$
\begin{aligned}
&\text{(1) General form:} && F(\mathbf{w}_i, \mathbf{w}_j, \tilde{\mathbf{w}}_k) = \frac{P_{ik}}{P_{jk}} \\
&\text{(2) Linear structure, use the difference:} && F(\mathbf{w}_i - \mathbf{w}_j, \tilde{\mathbf{w}}_k) = \frac{P_{ik}}{P_{jk}} \\
&\text{(3) Scalar argument, use a dot product:} && F\big((\mathbf{w}_i - \mathbf{w}_j)^\top \tilde{\mathbf{w}}_k\big) = \frac{P_{ik}}{P_{jk}} \\
&\text{(4) Homomorphism from } (\mathbb{R},+) \text{ to } (\mathbb{R}_{>0},\times): && F\big((\mathbf{w}_i - \mathbf{w}_j)^\top \tilde{\mathbf{w}}_k\big) = \frac{F(\mathbf{w}_i^\top \tilde{\mathbf{w}}_k)}{F(\mathbf{w}_j^\top \tilde{\mathbf{w}}_k)}.
\end{aligned}
$$

Step (4) is the key modelling choice: a difference of vectors should map to a ratio of probabilities. The solution is $F = \exp$, which gives

$$
\mathbf{w}_i^\top \tilde{\mathbf{w}}_k = \log P_{ik} = \log X_{ik} - \log X_i.
$$

The term $\log X_i$ does not depend on $k$, so it can be absorbed into a bias $b_i$. Adding a matching context bias $\tilde b_k$ restores the symmetry between words and contexts:

$$
\mathbf{w}_i^\top \tilde{\mathbf{w}}_k + b_i + \tilde b_k = \log X_{ik}.
$$

This cannot hold exactly for every pair, and it is undefined when $X_{ik} = 0$. GloVe therefore fits it in weighted least squares over the *nonzero* entries:

$$
J = \sum_{i,j \,:\, X_{ij} > 0} f(X_{ij}) \left( \mathbf{w}_i^\top \tilde{\mathbf{w}}_j + b_i + \tilde b_j - \log X_{ij} \right)^2,
\qquad
f(x) = \begin{cases} (x / x_{\max})^{\alpha} & x < x_{\max}, \\ 1 & \text{otherwise.} \end{cases}
$$

The weighting function does two things. It gives rare, noisy co-occurrences small weight, and it caps the influence of very frequent pairs. The paper fixes $x_{\max} = 100$ and reports that $\alpha = 3/4$ gives a modest improvement over $\alpha = 1$; it also notes the resemblance to word2vec's $3/4$-power noise distribution [@pennington2014glove]. After training, GloVe uses the sum $W + \tilde W$ as the final word vectors.

### The gradient

With residual $r_{ij} = \mathbf{w}_i^\top \tilde{\mathbf{w}}_j + b_i + \tilde b_j - \log X_{ij}$:

$$
\frac{\partial J}{\partial \mathbf{w}_i} = \sum_{j} 2 f(X_{ij})\, r_{ij}\, \tilde{\mathbf{w}}_j,
\qquad
\frac{\partial J}{\partial b_i} = \sum_{j} 2 f(X_{ij})\, r_{ij},
$$

and symmetrically for $\tilde{\mathbf{w}}_j$ and $\tilde b_j$. The paper trains with AdaGrad over randomly sampled nonzero entries [@pennington2014glove]. Because the sum runs only over nonzero cells, one epoch costs time proportional to the number of nonzero entries of $X$, not to the corpus length.

### GloVe and SGNS side by side

| | SGNS | GloVe |
| --- | --- | --- |
| Data | streams over (word, context) pairs | precomputed co-occurrence matrix |
| Target for $\mathbf{w}^\top\mathbf{c}$ | $\operatorname{PMI} - \log k$ (implicitly) | $\log X_{ij} - b_i - \tilde b_j$ (explicitly) |
| Loss shape | logistic, on real and sampled pairs | weighted squared error, nonzero cells only |
| Unseen pairs | pushed down via negatives | ignored |
| Frequency control | subsampling, $3/4$-power noise | weighting function $f$ |

The targets are closer than they look. The PMI of a cell equals $\log X_{ij}$ minus terms that depend only on $i$ or only on $j$, and those are exactly what GloVe's two biases can absorb. Both methods fit an additively shifted log co-occurrence matrix with a low-rank model. They differ mainly in the loss and the weighting. This reading is ours, not a claim from either paper, but it is consistent with the empirical finding that tuned count-based and predictive methods perform similarly [@levy2015improving].

## Analogies, and why they mislead

The headline demonstration for both methods was word analogy. Mikolov et al. built a test set of 8,869 semantic and 10,675 syntactic questions of the form "a is to b as c is to ?" [@mikolov2013efficient]. The standard answer rule, later called **3CosAdd**, returns

$$
\hat{x} = \arg\max_{x \in V \setminus \{a, b, c\}} \cos\big(\mathbf{x},\; \mathbf{b} - \mathbf{a} + \mathbf{c}\big).
$$

GloVe reported 75% accuracy on this task with 300-dimensional vectors trained on 42 billion tokens [@pennington2014glove]. Those numbers are real, but the evaluation has quirks that the formula hides.

**The input words are excluded.** Without the restriction $x \notin \{a,b,c\}$, the nearest vector to $\mathbf{b} - \mathbf{a} + \mathbf{c}$ is usually $\mathbf{c}$ itself, because the offset $\mathbf{b} - \mathbf{a}$ is small compared with the vectors. Linzen measured this on SGNS spaces: with the inputs left in the candidate pool, the nearest neighbour of the query was the third input word in 93% of cases [@linzen2016issues]. He also proposed baselines that ignore the offset. The simplest one returns the nearest neighbour of $c$, and on the plural category it reached an accuracy of 0.70 [@linzen2016issues]. Part of what analogy accuracy measures is therefore the neighbourhood structure around $c$, not the consistency of the offset. Nissim, van Noord and van der Goot made the same point about bias analogies: the exclusion rule *forces* the method to return a word different from the input, which can manufacture striking but misleading examples [@nissim2020fair].

The toy below builds vectors where "queen" is "king" plus a weak shared offset plus noise. It shows the effect directly.

```python title="analogy_exclusion.py"
import numpy as np

rng = np.random.default_rng(0)
dim = 50
words = ["king", "queen", "man", "woman", "prince", "throne", "apple", "river"]
E = {w: rng.standard_normal(dim) for w in words}
gender = 0.6 * rng.standard_normal(dim)              # a weak, shared "gender" offset
E["queen"] = E["king"] + gender + 0.8 * rng.standard_normal(dim)
E["woman"] = E["man"] + gender + 0.8 * rng.standard_normal(dim)
E["prince"] = E["king"] + 0.5 * rng.standard_normal(dim)
E = {w: v / np.linalg.norm(v) for w, v in E.items()}  # unit-normalize, as is standard

def analogy(a, b, c, exclude_inputs=True):
    """3CosAdd: argmax_x cos(x, b - a + c). 'a is to b as c is to ?'"""
    q = E[b] - E[a] + E[c]
    q /= np.linalg.norm(q)
    scores = {w: float(v @ q) for w, v in E.items()
              if not (exclude_inputs and w in (a, b, c))}
    return sorted(scores.items(), key=lambda t: -t[1])[:3]

print("with inputs excluded :", [(w, round(s, 2)) for w, s in analogy("man", "woman", "king")])
print("inputs allowed       :", [(w, round(s, 2)) for w, s in analogy("man", "woman", "king", False)])
```

```text
with inputs excluded : [('queen', 0.74), ('prince', 0.7), ('apple', 0.1)]
inputs allowed       : [('king', 0.81), ('queen', 0.74), ('prince', 0.7)]
```

With the standard exclusion, the "right" answer wins, but only narrowly over "prince", a word that is merely close to "king". With exclusion switched off, the query returns "king" itself. The offset did help: "queen" scores 0.74. But the analogy succeeded partly because the evaluation removed the strongest competitor.

**Analogy accuracy is not a measure of meaning.** Linzen also found accuracy varying widely across categories, from 0.13 to 0.90 for the same space, and the overall score is dominated by whichever categories contain the most questions [@linzen2016issues]. Treat analogies as a probe of one kind of linear regularity, not as a general benchmark. The [NLU evaluation post](/content/posts/evaluating-nlu-benchmarks) returns to this theme at a larger scale.

## Pitfalls

**Embeddings inherit corpus biases.** Because the vectors encode co-occurrence statistics, they encode the associations present in the text, including social stereotypes. Bolukbasi et al. documented gender stereotypes in word2vec vectors trained on news text and proposed a projection-based debiasing method [@bolukbasi2016man]. Nissim et al. caution that some widely circulated bias analogies are partly artifacts of the exclusion rule above [@nissim2020fair]. Both points hold at once: the bias is real, and the analogy is a poor instrument for measuring it.

**One vector per word type.** "Bank" gets one vector that averages its financial and river senses, weighted by frequency. Contextual models fix this by computing a vector per occurrence; see the [sequence models post](/content/posts/sequence-models-before-transformers) for the recurrent route and the [BERT notes](/content/posts/bert-paper-notes) for the Transformer route.

**Out-of-vocabulary words.** A word-level table has no vector for an unseen word. fastText represents each word as the sum of its character n-gram vectors, so unseen words still get a representation [@bojanowski2017enriching]. Subword tokenization, covered in the [tokenization post](/content/posts/tokenization-bpe-wordpiece-unigram), solves the same problem at the input layer.

**Word vectors versus context vectors.** SGNS learns two tables and usually discards the context table; GloVe adds them. Since the theorem above constrains only the products $\mathbf{w}^\top\mathbf{c}$, the split between the two tables is not unique: for any invertible $A$, $(WA)(CA^{-\top})^\top = WC^\top$. Properties such as "cosine similarity between word vectors" therefore depend on implementation details, not only on the objective.

**Hyperparameters dominate comparisons.** Window size, subsampling, the negative-sampling exponent, the number of negatives and whether vectors are normalized all change results. Comparisons that tune one method and not the other are not informative [@levy2015improving].

::demo{id="embedding-space-3d"}

The embedding-space flythrough projects a set of word vectors to three dimensions. Pick a word, inspect its nearest neighbours, and then look for a pair whose neighbours overlap heavily even though the words have different meanings. That pair is usually a sign of shared contexts, not shared meaning. Keep in mind that any 3D projection distorts distances from the original space.

## Key takeaways

- The skip-gram softmax gradient is "observed context minus expected context". Negative sampling replaces the expectation over $|V|$ words with $k$ sampled negatives and a binary logistic loss.
- The SGNS gradients are error-weighted: $\sigma(-x)$ on the real pair and $\sigma(x_i)$ on each negative.
- With enough dimensions, SGNS is maximized at $\mathbf{w}^\top\mathbf{c} = \operatorname{PMI}(w,c) - \log k$. In practice it computes a weighted low-rank approximation of that shifted PMI matrix.
- GloVe derives $\mathbf{w}_i^\top\tilde{\mathbf{w}}_k + b_i + \tilde b_k = \log X_{ik}$ from the requirement that vector differences encode co-occurrence ratios, then fits it by weighted least squares with $f(x) = \min(1, (x/x_{\max})^{\alpha})$.
- Both methods fit shifted log co-occurrence statistics. Hyperparameters explain much of the difference between them.
- Analogy benchmarks depend on excluding the input words. Use them as a probe, not as evidence of understanding, and expect embeddings to reflect the biases of their training text.

## Further reading

- The two word2vec papers [@mikolov2013efficient; @mikolov2013distributed], with Goldberg and Levy's derivation note as a companion [@goldberg2014word2vec].
- Levy and Goldberg on implicit matrix factorization [@levy2014neural], and Levy, Goldberg and Dagan on hyperparameters [@levy2015improving].
- The GloVe paper, including its section relating GloVe to skip-gram [@pennington2014glove].
- Linzen [@linzen2016issues] and Nissim et al. [@nissim2020fair] on analogy evaluation; Bolukbasi et al. on bias [@bolukbasi2016man]; fastText for subword vectors [@bojanowski2017enriching].
- Related posts: dimensionality reduction by SVD is covered in [PCA and SVD geometry](/content/posts/pca-svd-geometry), and the optimizers used to train embeddings in [first-order methods](/content/posts/first-order-methods-gd-to-adam). For embeddings used in retrieval, with images instead of words, see the legacy [Semantic Search](/content/reports/semantic) report.
- Previous in this series: [tokenization](/content/posts/tokenization-bpe-wordpiece-unigram). Next: [sequence models before Transformers](/content/posts/sequence-models-before-transformers).
