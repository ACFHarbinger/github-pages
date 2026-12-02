---
title: "Multimodal Fusion Architectures: Early, Late and Cross-Attention Fusion"
date: "2026-12-02"
category: "Multimodal ML"
tags: ["Multimodal", "Transformers", "Attention", "Deep Learning"]
excerpt: "A survey of how neural networks combine modalities: the early/late/hybrid taxonomy, why additive late fusion misses interactions, tensor and FiLM fusion, co-attention in ViLBERT, bottlenecks, and the frozen-backbone bridges of Flamingo, BLIP-2 and LLaVA."
status: published
series: multimodal-and-graph-ml
seriesOrder: 2
bibliography: ["multimodal-graph-ml.bib", "msc_diss_refs.bib"]
kind: survey
difficulty: intermediate
---

## The fusion question

A multimodal model receives several kinds of input that describe the same situation: an image and its caption, a video and its soundtrack, a robot's camera feed and its joint angles. Each modality has its own structure (pixel grids, token sequences, waveforms) and usually its own pretrained encoder. The design question this post surveys is *where and how the streams meet*.

The answer matters for three reasons. It decides which cross-modal **interactions** a model can represent at all. It decides the **cost**: attention between a few hundred image patches and a few hundred text tokens is cheap, but between every frame of a video and every audio window it is not. And it decides **reuse**: modern systems are rarely trained from scratch, so the fusion design must let large pretrained unimodal models be connected without destroying what they already know.

The post follows the taxonomy of Baltrušaitis, Ahuja and Morency [@baltrusaitis2017multimodal], then walks through representative architectures roughly in historical order. The [CLIP notes](/content/posts/clip-paper-notes) earlier in this series cover the contrastive dual encoder in depth, so here it appears only as one point in the design space.

## A taxonomy

Baltrušaitis et al. argue that the common split into early and late fusion is too narrow, and organise multimodal learning around five challenges [@baltrusaitis2017multimodal]:

1. **Representation**: how to represent and summarise several modalities.
2. **Translation**: how to map from one modality to another (captioning, text-to-image).
3. **Alignment**: how to find correspondences between sub-elements, such as words and image regions.
4. **Fusion**: how to join information from several modalities to make a prediction.
5. **Co-learning**: how knowledge transfers between modalities, for example when one is scarce.

Two distinctions from that survey frame the rest of this post.

> [!DEFINITION]
> A **joint representation** maps all modalities into one vector, $z = f(x^{(1)}, \dots, x^{(M)})$. **Coordinated representations** keep a separate vector per modality, $z^{(m)} = f_m(x^{(m)})$, and impose a constraint between them, such as similarity of matched pairs [@baltrusaitis2017multimodal].

CLIP is the canonical coordinated model: two encoders, one similarity constraint, no joint vector. Everything below that combines modalities into shared hidden states is a joint model.

> [!DEFINITION]
> **Model-agnostic fusion** combines modalities outside any particular learner: **early** (feature-level, often concatenation), **late** (decision-level, such as averaging or voting over unimodal predictions) or **hybrid**. **Model-based fusion** builds the combination into the model itself, as in kernel methods, graphical models and neural networks [@baltrusaitis2017multimodal].

The survey notes that early fusion can exploit correlations between low-level features and trains a single model, while late fusion allows a different, well-suited model per modality and copes more easily with a missing modality.

## Setup and notation

There are $M$ modalities. Modality $m$ provides an input $x^{(m)}$, and an encoder $\phi_m$ turns it into either one vector $z^{(m)} \in \mathbb{R}^{d_m}$ or a sequence of $n_m$ token vectors $Z^{(m)} \in \mathbb{R}^{n_m \times d}$. A fusion operator $F$ combines the encoded modalities, and a head $g$ produces the output $\hat{y} = g(F(\cdot))$. For two modalities, $a$ and $b$ name them.

## Late fusion and what it assumes

Late fusion trains a predictor per modality and combines their outputs. For binary classification with unimodal logits $\ell_a(x^{(a)})$ and $\ell_b(x^{(b)})$, a common rule adds them. That rule has a clean justification, and the justification shows exactly when it fails.

### Derivation: additive logits are Bayes-optimal under conditional independence

Assume the modalities are **conditionally independent given the label**: $p(x^{(a)}, x^{(b)} \mid y) = p(x^{(a)} \mid y)\, p(x^{(b)} \mid y)$. Write $\operatorname{logit}(p) = \log \frac{p}{1-p}$. Then

$$
\begin{aligned}
\operatorname{logit} p(y{=}1 \mid x^{(a)}, x^{(b)})
&= \log \frac{p(x^{(a)}, x^{(b)} \mid 1)\, p(1)}{p(x^{(a)}, x^{(b)} \mid 0)\, p(0)} \\
&= \log \frac{p(x^{(a)} \mid 1)}{p(x^{(a)} \mid 0)} + \log \frac{p(x^{(b)} \mid 1)}{p(x^{(b)} \mid 0)} + \log \frac{p(1)}{p(0)} \\
&= \underbrace{\operatorname{logit} p(1 \mid x^{(a)})}_{\ell_a} + \underbrace{\operatorname{logit} p(1 \mid x^{(b)})}_{\ell_b} - \log \frac{p(1)}{p(0)} .
\end{aligned}
$$

The second line uses conditional independence, and the third applies Bayes' rule to each modality separately. So, under that assumption, summing calibrated unimodal logits and subtracting the prior log-odds once is exactly right. The same structure underlies the **product of experts** used for multimodal inference in the MVAE of Wu and Goodman, where the joint posterior over a latent is a product of per-modality posteriors, which also makes missing modalities easy to handle: drop that factor [@wu2018multimodal].

The assumption fails whenever the label depends on how the modalities *relate*. Sarcasm is the textbook case: the words are positive, the tone is negative, and neither alone carries the label. An additive model $\ell_a + \ell_b$ cannot express "the sign of A agrees with the sign of B", however good each unimodal model is.

## Early fusion and explicit interaction terms

Early fusion concatenates, $F = [z^{(a)}; z^{(b)}]$, and lets the head model interactions. With a nonlinear head (an MLP), interactions can be learned. But a *linear* head on a concatenation is still additive: $w^\top [z^{(a)}; z^{(b)}] = w_a^\top z^{(a)} + w_b^\top z^{(b)}$. Interactions must come from somewhere.

The **Tensor Fusion Network** (TFN) of Zadeh et al. builds them in explicitly [@zadeh2017tensor]. It appends a constant 1 to each modality embedding and takes the outer product:

$$
\begin{aligned}
z^{\otimes} &= \begin{bmatrix} z^{(a)} \\ 1 \end{bmatrix} \otimes \begin{bmatrix} z^{(b)} \\ 1 \end{bmatrix}
= \begin{bmatrix} z^{(a)} z^{(b)\top} & z^{(a)} \\ z^{(b)\top} & 1 \end{bmatrix}, \\
W \cdot z^{\otimes} &= \underbrace{\textstyle\sum_{i,j} W_{ij}\, z^{(a)}_i z^{(b)}_j}_{\text{bimodal}} + \underbrace{\textstyle\sum_i u_i z^{(a)}_i}_{\text{unimodal } a} + \underbrace{\textstyle\sum_j v_j z^{(b)}_j}_{\text{unimodal } b} + c .
\end{aligned}
$$

The constant "1" is what keeps the unimodal terms alive inside the product. With three modalities, the same construction yields unimodal, bimodal and trimodal blocks, which is how the paper describes it. The cost is the size: $\prod_m (d_m + 1)$ features, which grows multiplicatively with the number and width of modalities. Later work uses low-rank factorisations of $W$ to control this.

The experiment below makes the argument concrete on synthetic data. The label is 1 when the first feature of modality A and the first feature of modality B have the same sign, a pure interaction. Late fusion (summed logits) and early fusion with a linear head both sit at chance. A linear head on the tensor-fusion features solves it.

```python title="fusion_interactions.py"
import numpy as np

rng = np.random.default_rng(0)
n = 4000
xa = rng.normal(size=(n, 3))                # modality A features (e.g. audio)
xb = rng.normal(size=(n, 3))                # modality B features (e.g. vision)
# The label depends on an INTERACTION: does A's cue agree in sign with B's?
y = (xa[:, 0] * xb[:, 0] > 0).astype(float)
tr, te = slice(0, 3000), slice(3000, n)

def fit_logreg(Phi, y, steps=3000, lr=0.5):
    w = np.zeros(Phi.shape[1])
    for _ in range(steps):
        p = 1 / (1 + np.exp(-Phi @ w))
        w -= lr * Phi.T @ (p - y) / len(y)
    return w

def acc(Phi, w, y):
    return np.mean(((Phi @ w) > 0) == (y > 0.5))

ones = np.ones((n, 1))
A1, B1 = np.hstack([xa, ones]), np.hstack([xb, ones])

# Late fusion: one classifier per modality, add their logits at the end.
wa, wb = fit_logreg(A1[tr], y[tr]), fit_logreg(B1[tr], y[tr])
late = np.mean(((A1[te] @ wa + B1[te] @ wb) > 0) == (y[te] > 0.5))

# Early fusion: concatenate features, then one linear classifier.
early = np.hstack([xa, xb, ones])
w_early = fit_logreg(early[tr], y[tr])

# Tensor fusion (Zadeh et al.): outer product of [x_a; 1] and [x_b; 1].
tensor = np.einsum("ni,nj->nij", A1, B1).reshape(n, -1)
w_tensor = fit_logreg(tensor[tr], y[tr])

print(f"late fusion (additive logits): test acc {late:.3f}")
print(f"early fusion (concat, linear): test acc {acc(early[te], w_early, y[te]):.3f}")
print(f"tensor fusion (outer product): test acc {acc(tensor[te], w_tensor, y[te]):.3f}"
      f"   features: {tensor.shape[1]}")
```

```text
late fusion (additive logits): test acc 0.529
early fusion (concat, linear): test acc 0.533
tensor fusion (outer product): test acc 0.989   features: 16
```

This is a deliberately adversarial toy for additive models; real tasks mix additive and interactive signal. The point is structural: a fusion design either has a mechanism for interactions or it does not.

### FiLM: conditioning as fusion

Feature-wise Linear Modulation (FiLM) is a cheaper way to get multiplicative interactions [@perez2017film]. One modality (say a question) produces a per-channel scale and shift that modulate the feature maps $F$ of a network processing the other (the image):

$$
\mathrm{FiLM}(F_{c} \mid q) = \gamma_c(q)\, F_c + \beta_c(q), \qquad c = 1, \dots, C .
$$

Since $\gamma_c(q)\, F_c$ is a product of a question-dependent and an image-dependent quantity, FiLM can express interactions at a cost linear in the number of channels. Perez et al. report that FiLM layers halve the previous state-of-the-art error on the CLEVR visual reasoning benchmark [@perez2017film].

## Coordinated representations: align without fusing

Dual encoders trained with a contrastive loss, such as CLIP [@radford2021learning] and its noisier-data counterpart ALIGN (both covered in the [CLIP notes](/content/posts/clip-paper-notes)), keep the modalities separate until a dot product at the very end. This is the cheapest possible "fusion": image and text embeddings can be precomputed and indexed, so retrieval over millions of items is a nearest-neighbour search. The price is expressiveness. A single similarity score between two pooled vectors cannot represent fine-grained relations between particular words and particular regions, *Interpretation:* this is a plausible reason why dual encoders struggle with compositional queries, a weakness discussed in the [CLIP notes](/content/posts/clip-paper-notes).

Coordinated training also helps with missing modalities. Poklukar et al.'s Geometric Multimodal Contrastive (GMC) learning maps each modality, and their combination, through a shared projection head and uses a contrastive loss to align the per-modality representations with the joint one. The paper reports strong performance when modalities are missing at test time, across prediction and reinforcement-learning tasks [@poklukar2022geometric].

## Cross-attention fusion in Transformers

Once both modalities are token sequences, attention is the natural fusion operator. Scaled dot-product attention, as introduced with the Transformer, with queries from one sequence and keys and values from another is **cross-attention**:

$$
\mathrm{XAttn}\big(Z^{(a)}, Z^{(b)}\big) = \operatorname{softmax}\!\left(\frac{(Z^{(a)} W_Q)(Z^{(b)} W_K)^\top}{\sqrt{d_k}}\right) Z^{(b)} W_V \;\in\; \mathbb{R}^{n_a \times d_v}.
$$

Each token of $a$ receives a convex combination of (projected) tokens of $b$, weighted by learned relevance. This is alignment and fusion in one step: the attention matrix is a soft alignment between, say, words and image regions. The [attention notes](/content/posts/transformer-paper-notes) cover the mechanism itself.

There are two main ways to arrange it.

**Single-stream** models concatenate the token sequences, $[Z^{(a)}; Z^{(b)}]$, and run ordinary self-attention over the whole thing. Every layer can attend within and across modalities. ViLT pushes this to the minimum: instead of an object detector, it embeds image patches with a linear projection, as in the [Vision Transformer](/content/posts/vision-transformer-paper-notes), and reports being up to tens of times faster than earlier vision-and-language pre-training models with competitive or better downstream performance [@kim2021vilt].

**Dual-stream** models keep separate Transformers per modality and connect them with cross-attention. ViLBERT [@lu2019vilbert] introduces **co-attentional Transformer layers**: in each such layer, the visual stream computes queries from its own hidden states but keys and values from the language stream, and vice versa,

$$
\begin{aligned}
H^{(v)} &\leftarrow \mathrm{XAttn}\big(H^{(v)}, H^{(w)}\big), \\
H^{(w)} &\leftarrow \mathrm{XAttn}\big(H^{(w)}, H^{(v)}\big),
\end{aligned}
$$

each followed by the usual residual connections and feed-forward blocks. ViLBERT is pre-trained on the roughly 3.3 million image-caption pairs of Conceptual Captions with two proxy tasks, masked multimodal modelling and multimodal alignment prediction, and transfers to visual question answering, visual commonsense reasoning, referring expressions and caption-based image retrieval. The paper reports state-of-the-art results on all four at the time [@lu2019vilbert]. LXMERT uses a similar layout with separate object-relationship, language and cross-modality encoders [@tan2019lxmert].

ALBEF adds a step before fusion: it first aligns the unimodal image and text representations with a contrastive loss, then fuses them with cross-attention, arguing that the cross-modal encoder learns interactions more easily from aligned inputs [@li2021align]. This combines the coordinated and joint approaches in one model.

### Bottlenecks: controlling the cost

Joint self-attention over $n_a + n_b$ tokens costs $O((n_a + n_b)^2)$ per layer. For video and audio, where each modality can contribute thousands of tokens, that is expensive. Two related ideas restrict the flow of information through a small set of latent tokens.

The **Perceiver** cross-attends from a small latent array of $N \ll n$ vectors to the inputs, so the cost per cross-attention is $O(N n)$ instead of $O(n^2)$, and then processes the latents with self-attention [@jaegle2021perceiver]. **Attention bottlenecks** (MBT) apply this inside a multimodal Transformer: the modalities exchange information only through $B$ shared bottleneck tokens. Each layer's attention cost becomes

$$
O\big((n_a + B)^2 + (n_b + B)^2\big) \quad \text{instead of} \quad O\big((n_a + n_b)^2\big),
$$

which drops the cross term $2 n_a n_b$ when $B$ is small. Nagrani et al. report that forcing cross-modal information through the bottleneck improves fusion performance while reducing compute, with state-of-the-art results on several audio-visual classification benchmarks [@nagrani2021attention].

## Bridging frozen unimodal models

From around 2022, the dominant pattern changed. Training a vision-language model end to end became expensive relative to the strength of available pretrained image encoders and large language models (LLMs). The new question was how to connect a *frozen* vision encoder to a *frozen* or lightly tuned LLM with a small trainable bridge. Three designs illustrate the range.

### Flamingo: resampler plus gated cross-attention

Flamingo [@alayrac2022flamingo] keeps a pretrained vision encoder and a pretrained language model frozen, and trains two new components.

1. A **Perceiver Resampler** takes a variable number of image or video features and outputs a fixed number of visual tokens (64), using a small set of learned latent queries that cross-attend to the features.
2. **Gated cross-attention dense layers** are inserted between the frozen LM blocks. Text tokens cross-attend to the visual tokens, and the result is added to the residual stream through a tanh gate:
$$
y \leftarrow y + \tanh(\alpha_{\text{xattn}}) \cdot \mathrm{XAttn}(y, X_{\text{vis}}), \qquad y \leftarrow y + \tanh(\alpha_{\text{dense}}) \cdot \mathrm{FFW}(y).
$$
Each $\alpha$ is a layer-specific learnable scalar initialised at 0, so at initialisation the model reproduces the frozen LM exactly. The paper reports that this gating improves training stability and final performance in its ablations.

For interleaved image-text documents, a masking scheme lets each text token cross-attend only to the visual tokens of the most recent preceding image. The models are built on 1.4B, 7B and 70B Chinchilla language models (Flamingo-3B, -9B and -80B). According to the paper, one Flamingo model, given only a handful of task examples in its prompt, achieves new few-shot state-of-the-art results on a wide range of image and video tasks. On many benchmarks it also beats models that were fine-tuned on thousands of times more task-specific data [@alayrac2022flamingo].

### BLIP-2: a querying Transformer

BLIP-2 [@li2023blip2] bridges a frozen image encoder and a frozen LLM with a **Q-Former**, a lightweight Transformer of 188M parameters. It holds 32 learnable query embeddings that interact with the frozen image features through cross-attention, producing an output $Z$ of size $32 \times 768$, much smaller than the frozen image features themselves (for example $257 \times 1024$). Training has two stages.

1. **Representation learning** with the image encoder frozen: the queries are trained with image-text contrastive, image-text matching and image-grounded text generation objectives, each with a different attention mask between queries and text.
2. **Generative learning** with the LLM frozen: a fully connected layer projects $Z$ into the LLM's input embedding space, where the vectors act as **soft visual prompts** prepended to the text.

The paper reports that BLIP-2 outperforms Flamingo-80B by 8.7% on zero-shot VQAv2 with 54 times fewer trainable parameters [@li2023blip2].

### LLaVA: a linear projection and instruction data

LLaVA [@liu2023visual] is the simplest bridge of the three. It takes the CLIP ViT-L/14 visual encoder and the Vicuna LLM, and connects them with a single trainable **projection matrix** $W$ that maps visual features into the LLM's word-embedding space:

$$
H_v = W \cdot Z_v, \qquad Z_v = \phi_{\text{CLIP}}(X_v).
$$

The projected visual tokens are fed to the LLM alongside the text tokens. The paper's emphasis is on data rather than architecture: it uses the language-only GPT-4 to generate 158K multimodal instruction-following samples from image captions and bounding-box descriptions. Training has two stages: feature alignment, in which only $W$ is trained on 595K image-text pairs filtered from CC3M; and end-to-end fine-tuning, in which $W$ and the LLM are updated on the instruction data while the visual encoder stays frozen. As reported by the authors, LLaVA reaches an 85.1% relative score compared with GPT-4 on a synthetic multimodal instruction-following benchmark, and, after fine-tuning on ScienceQA and combining its answers with GPT-4's, 92.53% accuracy on that benchmark [@liu2023visual].

### The three bridges in code

The sketch below shows the three mechanisms side by side at toy scale: cross-attention from text to image patches, a set of learned queries that compress any number of patches into a fixed number of tokens (the idea behind the Perceiver Resampler and the Q-Former), and a tanh gate that leaves the frozen stream untouched at $\alpha = 0$. The weights are random, so only shapes and invariants are meaningful.

```python title="fusion_bridges.py"
import numpy as np

rng = np.random.default_rng(0)
d = 16                                       # shared model width

def softmax(z):
    z = z - z.max(-1, keepdims=True)
    e = np.exp(z)
    return e / e.sum(-1, keepdims=True)

def cross_attention(X_q, X_kv, Wq, Wk, Wv):
    """Queries from one stream attend over keys/values of another."""
    Q, K, V = X_q @ Wq, X_kv @ Wk, X_kv @ Wv
    A = softmax(Q @ K.T / np.sqrt(K.shape[1]))   # (n_q, n_kv), rows sum to 1
    return A @ V, A

W = {name: rng.normal(scale=d ** -0.5, size=(d, d)) for name in "qkv"}
text = rng.normal(size=(5, d))               # 5 text tokens
patches = rng.normal(size=(196, d))          # 14 x 14 image patches

# 1) Co-attention / cross-attention: text tokens read from image patches.
out, A = cross_attention(text, patches, W["q"], W["k"], W["v"])
print("text <- image:", out.shape, " attention rows sum to 1:",
      np.allclose(A.sum(1), 1.0))

# 2) Resampler / Q-Former idea: a fixed set of learned queries compresses any
#    number of patches into the same number of visual tokens.
latents = rng.normal(size=(32, d))           # learned query embeddings
for n_patches in (196, 576):
    vis, _ = cross_attention(latents, rng.normal(size=(n_patches, d)),
                             W["q"], W["k"], W["v"])
    print(f"{n_patches} patches -> {vis.shape[0]} visual tokens")

# 3) Flamingo-style gated residual: y <- y + tanh(alpha) * xattn(y, vis).
#    With alpha initialised at 0, the frozen language model is unchanged.
for alpha in (0.0, 0.5):
    x_attn, _ = cross_attention(text, vis, W["q"], W["k"], W["v"])
    y = text + np.tanh(alpha) * x_attn
    print(f"alpha={alpha}: max |y - text| = {np.abs(y - text).max():.3f}")
```

```text
text <- image: (5, 16)  attention rows sum to 1: True
196 patches -> 32 visual tokens
576 patches -> 32 visual tokens
alpha=0.0: max |y - text| = 0.000
alpha=0.5: max |y - text| = 0.098
```

::demo{id="attention-viewer"}

The attention viewer shows scaled dot-product attention over a sentence, with per-head maps. Cross-attention is the same computation with queries from one sequence and keys from another. While stepping through it, look at a single query row: it is exactly the soft alignment that a co-attention layer computes between a word and a set of image regions.

## Comparing the designs

| Family | Where modalities meet | Interactions | Cost driver | Examples |
| --- | --- | --- | --- | --- |
| Late fusion | decisions | additive only | one model per modality | voting, logit averaging |
| Early fusion | input features | via a nonlinear head | joint model on concatenation | concatenation + MLP |
| Tensor / FiLM | one fusion layer | explicit multiplicative | $\prod_m (d_m + 1)$ for TFN | TFN, FiLM |
| Dual encoder | final dot product | similarity only | cheapest; embeddings cacheable | CLIP, ALIGN |
| Single-stream | every layer | full | $O((n_a + n_b)^2)$ attention | ViLT |
| Dual-stream | co-attention layers | full, at chosen depths | cross-attention per layer | ViLBERT, LXMERT, ALBEF |
| Bottleneck | a few latent tokens | through $N$ latents or $B$ shared tokens | $O(N n)$ cross-attention (Perceiver); $O((n_a + B)^2 + (n_b + B)^2)$ (MBT) | Perceiver, MBT |
| Frozen bridge | resampled tokens into an LLM | LLM-mediated | small trainable bridge | Flamingo, BLIP-2, LLaVA |

*Interpretation:* the historical arc runs from hand-designed fusion layers toward letting attention do the fusion and, more recently, toward keeping the expensive unimodal models fixed and learning only the connection. These are trade-offs rather than a strict progression. Dual encoders remain the standard choice for retrieval, and late fusion remains a sensible default when modalities really are close to conditionally independent or often missing.

## Pitfalls

- **Unimodal shortcuts.** A model can score well by relying on one modality, for instance answering a visual question from the question text alone. Always report a unimodal baseline for each modality next to the multimodal result.
- **Missing modalities at test time.** Joint models trained with all modalities present can degrade sharply when one is absent. Late fusion, product-of-experts inference [@wu2018multimodal] and coordinated training such as GMC [@poklukar2022geometric] are designed with this case in mind.
- **Calibration in late fusion.** Adding logits is only justified for calibrated unimodal models (and, by the derivation above, conditionally independent modalities). Uncalibrated models let the most overconfident modality dominate.
- **Token budgets.** The number of visual tokens fed to cross-attention or to an LLM drives both cost and context-window usage. Resamplers and Q-Formers exist largely to control it.
- **Frozen does not mean free.** A frozen encoder's blind spots, such as CLIP's weakness on counting, propagate into every system built on it.
- **Comparing reported numbers across papers.** Pre-training data, model size and evaluation protocols differ widely. The few-shot results reported for Flamingo, the zero-shot VQAv2 results for BLIP-2 and LLaVA's GPT-4-judged relative score are measured in different ways and should not be ranked against each other.

## Key takeaways

- Baltrušaitis et al. frame fusion as one of five multimodal challenges and distinguish joint from coordinated representations and model-agnostic from model-based fusion [@baltrusaitis2017multimodal].
- Summing unimodal logits is Bayes-optimal when modalities are conditionally independent given the label, and blind to interactions otherwise. Tensor fusion and FiLM add explicit multiplicative terms [@zadeh2017tensor; @perez2017film].
- Cross-attention fuses and aligns in one operation. Single-stream models apply it everywhere, dual-stream models such as ViLBERT apply it in dedicated co-attention layers [@lu2019vilbert], and bottlenecks cap its cost [@jaegle2021perceiver; @nagrani2021attention].
- Modern vision-language models mostly bridge frozen unimodal backbones: Flamingo with a resampler and zero-initialised gated cross-attention, BLIP-2 with a Q-Former, LLaVA with a linear projection plus instruction data [@alayrac2022flamingo; @li2023blip2; @liu2023visual].

## Further reading

- Baltrušaitis et al. [@baltrusaitis2017multimodal] for the taxonomy, with many pre-Transformer examples.
- ViLBERT [@lu2019vilbert], LXMERT [@tan2019lxmert], ViLT [@kim2021vilt] and ALBEF [@li2021align] for the 2019-2021 generation of vision-language Transformers.
- Perceiver [@jaegle2021perceiver] and attention bottlenecks [@nagrani2021attention] for scaling fusion to long inputs.
- Flamingo [@alayrac2022flamingo], BLIP-2 [@li2023blip2] and LLaVA [@liu2023visual] for frozen-backbone bridges.
- Wu and Goodman [@wu2018multimodal] and Poklukar et al. [@poklukar2022geometric] for generative and contrastive approaches that handle missing modalities.
- In this series: [CLIP paper notes](/content/posts/clip-paper-notes) for the contrastive dual encoder. Elsewhere on the site: the [Transformer notes](/content/posts/transformer-paper-notes), [Vision Transformer notes](/content/posts/vision-transformer-paper-notes) and [BERT notes](/content/posts/bert-paper-notes) for the unimodal building blocks.
