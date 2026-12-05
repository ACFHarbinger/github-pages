---
title: "Attention Is All You Need: The Transformer, Line by Line"
date: "2026-12-02"
category: "Deep Learning"
tags: ["Deep Learning", "Transformers", "Attention", "Paper Notes", "NLP"]
excerpt: "Paper notes on Vaswani et al. (2017): scaled dot-product attention and why it divides by the square root of d_k, multi-head attention, masking, sinusoidal positions, complexity, and the training setup and results as reported."
status: published
series: deep-learning-from-first-principles
seriesOrder: 2
bibliography: ["deep-learning.bib"]
kind: paper-notes
difficulty: intermediate
---

## The paper in one paragraph

*Attention Is All You Need* [@vaswani2017attention] proposes the **Transformer**, an encoder-decoder model for sequence transduction (for example, machine translation) that drops recurrence and convolution entirely and relies only on attention plus position-wise feed-forward layers. The authors argue for three advantages: computation within a layer parallelises across positions, any two positions are linked by a path of constant length, and training is far cheaper than competing models. On WMT 2014 translation they report 28.4 BLEU for English-to-German and 41.8 BLEU for English-to-French with the large model, the latter after 3.5 days of training on eight GPUs [@vaswani2017attention]. Almost every large language, vision and multimodal model since has been built from the blocks this paper describes.

These notes go through the paper section by section and reconstruct the arguments it states only briefly. Remarks marked *Interpretation* are this post's own reading, not claims made by the paper.

## The problem: sequential computation

Before 2017 the strongest translation systems were recurrent encoder-decoders with attention. Bahdanau et al. let the decoder state $s_{i-1}$ score each encoder state $h_j$ with a small feed-forward network, $e_{ij} = v_a^\top \tanh(W_a s_{i-1} + U_a h_j)$. A softmax over $j$ then gives alignment weights, and the context vector is the weighted average of the $h_j$ [@bahdanau2015neural]. Luong et al. compared simpler multiplicative scores such as $s^\top h$ and $s^\top W h$ [@luong2015effective].

Attention fixed the information bottleneck of squeezing a whole sentence into one vector, but the encoder and decoder were still recurrent. Hidden state $h_t$ depends on $h_{t-1}$, so the $n$ steps of a sequence must be computed one after another. That rules out parallelism *within* a training example, and it gives a signal from position 1 a path of length $O(n)$ to reach position $n$. The paper's thesis is that attention alone can do the job of the recurrence.

## Scaled dot-product attention

> [!DEFINITION]
> Given $n_q$ queries $Q \in \mathbb{R}^{n_q \times d_k}$, $n_k$ keys $K \in \mathbb{R}^{n_k \times d_k}$ and matching values $V \in \mathbb{R}^{n_k \times d_v}$, **scaled dot-product attention** is
> $$
> \operatorname{Attention}(Q, K, V) = \operatorname{softmax}\!\left( \frac{Q K^\top}{\sqrt{d_k}} \right) V ,
> $$
> where the softmax acts on each row. Row $i$ of the output is a convex combination of the value vectors, weighted by how well query $i$ matches each key.

One way to read this: attention is a *soft dictionary lookup*. A hard lookup returns the value whose key equals the query. Attention returns a blend of all values, weighted by a similarity score. Because every operation is a matrix product or a row-wise softmax, a whole layer runs as a few large matrix multiplications.

### Why divide by $\sqrt{d_k}$

The paper's footnote 4 supplies the key fact. Suppose the components of $q$ and $k$ are independent with mean $0$ and variance $1$. Then

$$
\begin{aligned}
\mathbb{E}[q \cdot k] &= \sum_{i=1}^{d_k} \mathbb{E}[q_i]\,\mathbb{E}[k_i] = 0, \\
\operatorname{Var}[q \cdot k] &= \sum_{i=1}^{d_k} \operatorname{Var}[q_i k_i]
 = \sum_{i=1}^{d_k} \mathbb{E}[q_i^2]\,\mathbb{E}[k_i^2] = d_k .
\end{aligned}
$$

So the scores have standard deviation $\sqrt{d_k}$, which is $8$ for $d_k = 64$. Large score differences push the softmax towards a one-hot vector. One-hot is exactly where the softmax stops passing gradient. With $p = \operatorname{softmax}(s)$,

$$
\frac{\partial p_i}{\partial s_j} = p_i\big(\mathbb{1}[i=j] - p_j\big),
\qquad
\frac{\partial p}{\partial s} = \operatorname{diag}(p) - p\,p^\top ,
$$

and if $p$ approaches a standard basis vector $e_m$, then $\operatorname{diag}(e_m) - e_m e_m^\top = 0$. Dividing by $\sqrt{d_k}$ brings the score variance back to $1$, whatever the width. The paper states the motivation in the same terms: for large $d_k$ the dot products "grow large in magnitude, pushing the softmax function into regions where it has extremely small gradients" [@vaswani2017attention].

A short experiment makes this concrete. It draws random unit-variance queries and keys, attends over 32 keys, and records the score variance, the average largest attention weight, and the Frobenius norm of the softmax Jacobian:

```python title="scaling.py"
import numpy as np

rng = np.random.default_rng(0)
n, trials = 32, 2000                     # keys per query, random queries

def softmax(s):
    e = np.exp(s - s.max(axis=-1, keepdims=True))
    return e / e.sum(axis=-1, keepdims=True)

print(" d_k  scaled  var(q.k)  max weight  ||J||_F")
for d_k in (4, 64, 512):
    q = rng.normal(size=(trials, 1, d_k))
    K = rng.normal(size=(trials, n, d_k))
    s = (q @ K.transpose(0, 2, 1))[:, 0, :]          # raw dot products
    for scaled in (False, True):
        z = s / np.sqrt(d_k) if scaled else s
        p = softmax(z)
        # softmax Jacobian: diag(p) - p p^T; its size governs gradient flow
        J = np.einsum("ti,ij->tij", p, np.eye(n)) - p[:, :, None] * p[:, None, :]
        print(f"{d_k:4d}  {str(scaled):6s}  {z.var():8.1f}  {p.max(1).mean():10.3f}"
              f"  {np.linalg.norm(J, axis=(1, 2)).mean():7.4f}")
```

```text
 d_k  scaled  var(q.k)  max weight  ||J||_F
   4  False        4.0       0.346   0.2911
   4  True         1.0       0.160   0.2349
  64  False       64.4       0.814   0.1967
  64  True         1.0       0.164   0.2407
 512  False      513.4       0.937   0.0835
 512  True         1.0       0.164   0.2413
```

Without scaling, the score variance tracks $d_k$, the attention collapses onto one key (on average 94% of the weight at $d_k = 512$), and the Jacobian shrinks. With scaling, the statistics do not depend on $d_k$. *Interpretation:* at initialisation, queries and keys are linear projections of roughly unit-variance activations, so the unit-variance assumption is a reasonable first-order model. After training, the scale is whatever the projections learn. The fixed $1/\sqrt{d_k}$ mainly puts optimisation in a sensible regime at the start.

::demo{id="attention-viewer"}

In the attention viewer, pick a query token and compare the per-head maps. Each row is one softmax from the formula above. Try to find heads whose rows are nearly one-hot and heads that spread their weight, the two regimes the scaling argument is about.

## Multi-head attention

One attention function averages over everything a query matches. The paper notes that "with a single attention head, averaging inhibits" attending to different kinds of information at once. Multi-head attention runs $h$ attention functions in parallel on different learned projections:

$$
\begin{aligned}
\operatorname{head}_i &= \operatorname{Attention}\big(Q W_i^Q,\; K W_i^K,\; V W_i^V\big), \\
\operatorname{MultiHead}(Q, K, V) &= \operatorname{Concat}(\operatorname{head}_1, \dots, \operatorname{head}_h)\, W^O ,
\end{aligned}
$$

with $W_i^Q, W_i^K \in \mathbb{R}^{d_{\text{model}} \times d_k}$, $W_i^V \in \mathbb{R}^{d_{\text{model}} \times d_v}$ and $W^O \in \mathbb{R}^{h d_v \times d_{\text{model}}}$. The base model uses $h = 8$ and $d_k = d_v = d_{\text{model}}/h = 64$. Each head is narrower, so the total cost matches one full-width head. Stacking the per-head matrices shows that a multi-head layer has $4 d_{\text{model}}^2$ weights (plus biases), the same as four $d_{\text{model}} \times d_{\text{model}}$ projections.

The paper's ablation (Table 3, rows A, English-to-German development BLEU, as reported) holds computation constant while varying the number of heads: 24.9 BLEU with one head of width 512, 25.8 with 8 heads, 25.8 with 16, and 25.4 with 32 [@vaswani2017attention]. So more heads help, up to a point.

The NumPy implementation below follows the equations directly: split into heads, attend, concatenate, project. It also includes the causal mask discussed in the next section:

```python title="mha.py"
import numpy as np

def softmax(s, axis=-1):
    e = np.exp(s - s.max(axis=axis, keepdims=True))
    return e / e.sum(axis=axis, keepdims=True)

def attention(Q, K, V, mask=None):
    """Q: (..., n_q, d_k), K: (..., n_k, d_k), V: (..., n_k, d_v)."""
    scores = Q @ K.swapaxes(-1, -2) / np.sqrt(Q.shape[-1])
    if mask is not None:                       # mask[i, j] = False -> blocked
        scores = np.where(mask, scores, -np.inf)
    A = softmax(scores)                        # each row sums to 1
    return A @ V, A

def multi_head(X_q, X_kv, Wq, Wk, Wv, Wo, h, mask=None):
    n_q, d_model = X_q.shape
    d_k = d_model // h
    def split(M):                              # (n, d_model) -> (h, n, d_k)
        return M.reshape(M.shape[0], h, d_k).transpose(1, 0, 2)
    Q, K, V = split(X_q @ Wq), split(X_kv @ Wk), split(X_kv @ Wv)
    out, A = attention(Q, K, V, mask)          # (h, n_q, d_k)
    concat = out.transpose(1, 0, 2).reshape(n_q, d_model)
    return concat @ Wo, A

rng = np.random.default_rng(0)
n, d_model, h = 6, 16, 4
X = rng.normal(size=(n, d_model))
Wq, Wk, Wv, Wo = (rng.normal(size=(d_model, d_model)) / np.sqrt(d_model) for _ in range(4))
causal = np.tril(np.ones((n, n), dtype=bool))  # position i sees j <= i

Y, A = multi_head(X, X, Wq, Wk, Wv, Wo, h, causal)
print("output shape:", Y.shape, " attention shape:", A.shape)
print("head 0, row 2:", np.round(A[0, 2], 3))

# Causality check: changing tokens 4 and 5 must not change outputs 0..3.
X2 = X.copy(); X2[4:] = rng.normal(size=(2, d_model))
Y2, _ = multi_head(X2, X2, Wq, Wk, Wv, Wo, h, causal)
print("max change in rows 0-3:", np.abs(Y2[:4] - Y[:4]).max())
print("max change in rows 4-5:", round(float(np.abs(Y2[4:] - Y[4:]).max()), 3))
```

```text
output shape: (6, 16)  attention shape: (4, 6, 6)
head 0, row 2: [0.249 0.459 0.293 0.    0.    0.   ]
max change in rows 0-3: 0.0
max change in rows 4-5: 1.556
```

Packing the heads into one array, as the `split` reshape does, is also how real implementations get their speed: one batched matrix multiplication instead of $h$ small ones.

## Three uses of attention, and masking

The Transformer uses the same multi-head block in three roles:

1. **Encoder self-attention.** Queries, keys and values all come from the previous encoder layer, so every source position can attend to every other.
2. **Decoder self-attention, masked.** Each target position may attend only to positions at or before itself. The paper implements this "by masking out (setting to $-\infty$)" the illegal entries before the softmax. Combined with shifting the output embeddings right by one position, prediction $i$ then depends only on outputs before $i$ [@vaswani2017attention].
3. **Encoder-decoder (cross) attention.** Queries come from the decoder and keys and values from the final encoder output, which plays the role that Bahdanau-style attention played in recurrent models.

Setting a score to $-\infty$ makes its exponential exactly zero, so blocked positions receive exactly zero weight, as row 2 of head 0 shows above. The causality check confirms that changing future tokens leaves earlier outputs unchanged. That property makes **teacher forcing** possible: during training, all target positions are predicted in one parallel pass. At inference the decoder still generates one token at a time. Practical implementations also mask *padding* positions in batched variable-length inputs, as The Annotated Transformer does [@rush2018annotated].

## The rest of the layer

**Position-wise feed-forward network.** After attention, each position independently passes through a two-layer ReLU network, $\operatorname{FFN}(x) = \max(0, x W_1 + b_1) W_2 + b_2$, with inner width $d_{ff} = 2048$ for $d_{\text{model}} = 512$. Attention mixes information *across* positions; the FFN transforms each position on its own.

**Residual connections and layer normalisation.** Each sub-layer is wrapped as $\operatorname{LayerNorm}(x + \operatorname{Sublayer}(x))$: a residual connection [@he2016deep] followed by layer normalisation [@ba2016layer]. LayerNorm normalises each position's feature vector using its own mean and standard deviation, then applies a learned gain $g$ and bias $b$:

$$
\mu = \frac{1}{d}\sum_{i=1}^{d} x_i, \qquad
\sigma = \sqrt{\frac{1}{d}\sum_{i=1}^{d} (x_i - \mu)^2}, \qquad
\operatorname{LayerNorm}(x) = g \odot \frac{x - \mu}{\sigma} + b .
$$

(Implementations add a small $\epsilon$ inside the square root.) The encoder and decoder each stack $N = 6$ such layers. Placing the normalisation *after* the residual addition is now called **Post-LN**. Most later large models moved it inside the residual branch (**Pre-LN**), for reasons covered in [Why Deep Networks Train](/content/posts/why-deep-networks-train).

**Embeddings.** Input and output tokens are embedded in $d_{\text{model}}$ dimensions. The two embedding matrices and the pre-softmax projection share one weight matrix, following Press and Wolf [@press2017using], and the embeddings are multiplied by $\sqrt{d_{\text{model}}}$. The vocabulary comes from byte-pair encoding [@sennrich2016neural]; see [Tokenization: BPE, WordPiece and Unigram](/content/posts/tokenization-bpe-wordpiece-unigram).

## Positional encodings

Attention is **permutation-equivariant**: shuffle the input rows and the output rows shuffle the same way. Without extra information, "dog bites man" and "man bites dog" would get the same representations up to reordering. The paper adds a fixed **sinusoidal positional encoding** to the embeddings:

$$
PE_{(pos,\, 2i)} = \sin\!\big(pos \cdot \omega_i\big), \qquad PE_{(pos,\, 2i+1)} = \cos\!\big(pos \cdot \omega_i\big), \qquad \omega_i = 10000^{-2i/d_{\text{model}}} .
$$

The wavelengths form a geometric progression from $2\pi$ to $10000 \cdot 2\pi$. The authors chose this form because they "hypothesized it would allow the model to easily learn to attend by relative positions, since for any fixed offset $k$, $PE_{pos+k}$ can be represented as a linear function of $PE_{pos}$" [@vaswani2017attention]. The paper doesn't spell out the linear map, so here it is. For one frequency pair, by the angle-addition formulas,

$$
\begin{aligned}
\big[\sin(\omega(p+k)),\; \cos(\omega(p+k))\big]
&= \big[\sin\omega p \cos\omega k + \cos\omega p \sin\omega k,\;\; \cos\omega p \cos\omega k - \sin\omega p \sin\omega k\big] \\
&= \big[\sin\omega p,\; \cos\omega p\big]
\begin{bmatrix} \cos\omega k & -\sin\omega k \\ \sin\omega k & \cos\omega k \end{bmatrix} .
\end{aligned}
$$

The matrix depends on the offset $k$ but not on the position $p$. Stacking one such $2 \times 2$ rotation per frequency gives a block-diagonal $M_k$ with $PE_{p+k} = PE_p M_k$ for every $p$. Because rotations preserve inner products, $PE_p \cdot PE_{p+k} = \sum_i \cos(\omega_i k)$, which also depends only on $k$:

```python title="posenc.py"
import numpy as np

def sinusoidal(n_pos, d_model, base=10000.0):
    pos = np.arange(n_pos)[:, None]
    omega = base ** (-np.arange(0, d_model, 2) / d_model)   # one frequency per pair
    PE = np.zeros((n_pos, d_model))
    PE[:, 0::2] = np.sin(pos * omega)
    PE[:, 1::2] = np.cos(pos * omega)
    return PE, omega

PE, omega = sinusoidal(128, 64)
k = 7                                        # a fixed offset
# Block-diagonal rotation that depends only on k, not on the position.
M = np.zeros((64, 64))
for i, w in enumerate(omega):
    c, s = np.cos(w * k), np.sin(w * k)
    M[2*i:2*i+2, 2*i:2*i+2] = [[c, -s], [s, c]]
err = np.abs(PE[:-k] @ M - PE[k:]).max()
print(f"max |PE[pos] M_k - PE[pos+k]| over all positions: {err:.1e}")
print("dot products PE[10].PE[10+j] for j=0..4:",
      np.round([PE[10] @ PE[10 + j] for j in range(5)], 2))
print("dot products PE[90].PE[90+j] for j=0..4:",
      np.round([PE[90] @ PE[90 + j] for j in range(5)], 2))
```

```text
max |PE[pos] M_k - PE[pos+k]| over all positions: 8.9e-15
dot products PE[10].PE[10+j] for j=0..4: [32.   30.92 28.3  25.59 23.93]
dot products PE[90].PE[90+j] for j=0..4: [32.   30.92 28.3  25.59 23.93]
```

The authors also tried *learned* positional embeddings and "found that the two versions produced nearly identical results": 25.7 against 25.8 development BLEU in Table 3, row E [@vaswani2017attention]. They kept sinusoids because they "may allow the model to extrapolate to sequence lengths longer than the ones encountered during training". The paper offers this as a hypothesis and does not test it. *Interpretation:* the rotation structure above reappears, applied to queries and keys rather than added to embeddings, in rotary position embeddings [@su2021roformer]. Shaw et al. instead add learned relative-position terms inside the attention scores [@shaw2018self].

## Why self-attention: the complexity argument

Section 4 compares layer types on three criteria: compute per layer, the minimum number of sequential operations, and the maximum path length between two positions. For sequence length $n$, width $d$, kernel size $k$ and neighbourhood size $r$, Table 1 of the paper gives:

| Layer type | Complexity per layer | Sequential operations | Maximum path length |
| --- | --- | --- | --- |
| Self-attention | $O(n^2 \cdot d)$ | $O(1)$ | $O(1)$ |
| Recurrent | $O(n \cdot d^2)$ | $O(n)$ | $O(n)$ |
| Convolutional | $O(k \cdot n \cdot d^2)$ | $O(1)$ | $O(\log_k n)$ |
| Self-attention (restricted) | $O(r \cdot n \cdot d)$ | $O(1)$ | $O(n/r)$ |

The $n^2 d$ term comes from forming $QK^\top$ ($n \times d$ times $d \times n$) and then multiplying the $n \times n$ weights by $V$. Self-attention beats a recurrent layer whenever $n < d$, which the paper notes is typical for sentence-level translation with subword tokens. The other side of the same entry is the **quadratic cost in sequence length**, in both time and memory for the attention matrix. That cost became the main bottleneck once the architecture was applied to documents, images and audio. The restricted variant appears in the table, but the paper leaves it for future work.

## Training setup, as reported

All of the following is from Section 5 and Table 3 of the paper [@vaswani2017attention].

- **Data.** WMT 2014 English-German: about 4.5 million sentence pairs, byte-pair encoded with a shared vocabulary of about 37,000 tokens. WMT 2014 English-French: 36M sentences with a 32,000 word-piece vocabulary. Batches contain roughly 25,000 source and 25,000 target tokens.
- **Hardware and schedule.** One machine with 8 NVIDIA P100 GPUs. Base models: about 0.4 s per step, 100,000 steps (12 hours). Big models: 1.0 s per step, 300,000 steps (3.5 days).
- **Optimiser.** Adam [@kingma2015adam] with $\beta_1 = 0.9$, $\beta_2 = 0.98$, $\epsilon = 10^{-9}$. The learning rate follows a warmup-then-decay schedule.
- **Regularisation.** Dropout on each sub-layer output and on the embedding-plus-position sums ($P_{\text{drop}} = 0.1$ for base). Label smoothing with $\epsilon_{ls} = 0.1$ [@szegedy2016rethinking], which "hurts perplexity, as the model learns to be more unsure, but improves accuracy and BLEU score".
- **Decoding.** Beam search with beam size 4 and length penalty $\alpha = 0.6$. The base models average the last 5 checkpoints and the big models the last 20.

The learning-rate schedule is

$$
\text{lrate} = d_{\text{model}}^{-0.5} \cdot \min\!\big(\text{step}^{-0.5},\; \text{step} \cdot \text{warmup}^{-1.5}\big), \qquad \text{warmup} = 4000 .
$$

The two arguments of the $\min$ are equal at $\text{step} = \text{warmup}$, so the rate rises linearly to a peak of $(d_{\text{model}} \cdot \text{warmup})^{-1/2} = (512 \cdot 4000)^{-1/2} \approx 7.0 \times 10^{-4}$ and then decays as $\text{step}^{-1/2}$. Warmup turns out to be load-bearing for Post-LN Transformers: Xiong et al. argue that it compensates for large gradients near the output layer at initialisation [@xiong2020layer].

| | $N$ | $d_{\text{model}}$ | $d_{ff}$ | $h$ | $d_k = d_v$ | $P_{\text{drop}}$ | Steps | Parameters |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Base | 6 | 512 | 2048 | 8 | 64 | 0.1 | 100K | 65M |
| Big | 6 | 1024 | 4096 | 16 | 64 | 0.3 | 300K | 213M |

## Results, as reported

On newstest2014 (Table 2 of the paper) [@vaswani2017attention]:

| Model | EN-DE BLEU | EN-FR BLEU | Training cost (FLOPs) |
| --- | --- | --- | --- |
| Transformer (base) | 27.3 | 38.1 | $3.3 \times 10^{18}$ |
| Transformer (big) | 28.4 | 41.8 | $2.3 \times 10^{19}$ |

The paper reports that the big model beats the best previously reported English-to-German models, including ensembles, by more than 2 BLEU. The training-cost column is an estimate from training time, GPU count and an assumed sustained throughput per GPU type, not a measurement.

> [!NOTE]
> A small inconsistency in the arXiv version (v7) of the paper: the abstract and Table 2 give 41.8 BLEU for the big English-to-French model, while the running text of Section 6.1 says 41.0. These notes use the abstract and table value and flag the discrepancy.

To test generality, the authors also trained a 4-layer Transformer on English constituency parsing. They report 91.3 F1 on WSJ Section 23 when trained only on the WSJ training set (about 40K sentences), and 92.7 F1 in a semi-supervised setting, with little task-specific tuning (Table 4) [@vaswani2017attention].

## Limitations and what came next

Some limitations are stated in the paper; others became clear later.

- **Quadratic attention.** Memory and compute grow as $n^2$ in sequence length. The paper names restricted (local) attention as future work.
- **Position information is bolted on.** Absolute sinusoidal or learned encodings are added once at the input. Relative-position schemes [@shaw2018self] and rotary embeddings [@su2021roformer] build position into the attention scores instead.
- **Optimisation sensitivity.** Post-LN Transformers depend on learning-rate warmup. Xiong et al. show that Pre-LN placement makes gradients well behaved at initialisation and report that it can be trained without warmup [@xiong2020layer].
- **Interpretability claims are modest.** The paper shows attention maps that appear to track syntax. *Interpretation:* attention weights describe where information is read from, not why the model makes a decision. Treat them as a diagnostic, not an explanation.

The encoder half became BERT ([BERT paper notes](/content/posts/bert-paper-notes)), the decoder half became GPT-style language models, and the same block applied to image patches became the Vision Transformer ([ViT paper notes](/content/posts/vision-transformer-paper-notes)). Attention over graph nodes also connects to [GNN message passing](/content/posts/gnn-message-passing-from-scratch). In combinatorial optimisation, an attention encoder-decoder trained with reinforcement learning was used to construct routing solutions; see the legacy post [Attention, Learn to Solve Routing Problems](/content/posts/Attention_Learn_to_Solve_Routing_Problem) and [RL for combinatorial optimization](/content/posts/rl-for-combinatorial-optimization). For the recurrent models the Transformer replaced, see [Sequence Models before Transformers](/content/posts/sequence-models-before-transformers).

## Key takeaways

- Scaled dot-product attention, $\operatorname{softmax}(QK^\top/\sqrt{d_k})V$, is a differentiable soft lookup computed with a few matrix multiplications.
- The $1/\sqrt{d_k}$ factor cancels the variance growth of dot products ($\operatorname{Var} = d_k$ under unit-variance inputs) and keeps the softmax out of its saturated, small-gradient regime.
- Multi-head attention runs $h$ narrower attentions in parallel at roughly the cost of one wide head. In the paper's ablation, 8 or 16 heads beat 1 by 0.9 development BLEU.
- Masking with $-\infty$ enforces causality exactly, which enables teacher-forced parallel training of the decoder.
- Sinusoidal encodings make "shift by $k$" a fixed linear map (a block rotation). The paper reports learned embeddings performing nearly identically.
- Self-attention costs $O(n^2 d)$ per layer with $O(1)$ sequential steps and $O(1)$ path length, versus $O(n d^2)$, $O(n)$ and $O(n)$ for recurrence.
- Reported results: 28.4 BLEU (EN-DE) and 41.8 BLEU (EN-FR) for the big model, trained in 3.5 days on 8 P100 GPUs.

## Further reading

- Vaswani et al., *Attention Is All You Need* [@vaswani2017attention]: the paper itself. Read Sections 3 to 5 alongside these notes.
- Rush, *The Annotated Transformer* [@rush2018annotated]: the paper interleaved with a complete, runnable PyTorch implementation, including masking and the learning-rate schedule.
- Bahdanau, Cho and Bengio [@bahdanau2015neural] and Luong, Pham and Manning [@luong2015effective]: the attention mechanisms the Transformer generalises.
- Ba, Kiros and Hinton, *Layer Normalization* [@ba2016layer], and Xiong et al., *On Layer Normalization in the Transformer Architecture* [@xiong2020layer]: what the normalisation does and why its placement matters.
- Goodfellow, Bengio and Courville [@goodfellow2016deep] for background on sequence models and optimisation.
- Earlier in this series: [Backpropagation from Scratch](/content/posts/backpropagation-from-scratch). Next: [Why Deep Networks Train](/content/posts/why-deep-networks-train).
