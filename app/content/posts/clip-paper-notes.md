---
title: "CLIP: Learning Transferable Visual Models from Natural Language Supervision"
date: "2026-12-02"
category: "Multimodal ML"
tags: ["Multimodal", "Computer Vision", "Embeddings", "Paper Notes"]
excerpt: "Paper notes on CLIP: the symmetric InfoNCE objective derived from first principles, why it bounds mutual information, how prompts turn a text encoder into a zero-shot classifier, and what the paper and ALIGN report, including the limitations."
status: published
series: multimodal-and-graph-ml
seriesOrder: 1
bibliography: ["multimodal-graph-ml.bib"]
kind: paper-notes
difficulty: intermediate
---

## Why this paper matters

Supervised image classifiers learn a fixed list of labels. A model trained on ImageNet knows its 1,000 classes and nothing else, and adding a new class means collecting new labels and retraining at least the final layer. CLIP (Contrastive Language-Image Pre-training) [@radford2021learning] takes a different route. It treats the caption that comes with an image on the web as the supervision signal and learns an embedding space shared by images and text. Once trained, you can define a classifier by writing class names in plain language, with no labelled examples at all.

The idea was not new. Earlier work had already predicted words or n-grams from images, and the CLIP paper spends some time placing itself in that history. Its contribution was to show that a *contrastive* objective, a very large batch and a dataset of 400 million image-text pairs together produce representations that transfer zero-shot to dozens of benchmarks. A dual-encoder contrastive model is now the default first stage of many vision-language systems. Several of the architectures in [Multimodal Fusion Architectures](/content/posts/multimodal-fusion-architectures) start from a frozen CLIP image encoder.

These notes cover the problem, the method and its objective (derived step by step), zero-shot inference through prompts, the reported results, the limitations the authors list, and the closely related ALIGN model [@jia2021scaling]. Where a passage gives an interpretation rather than the paper's content, it is labelled as such.

## Problem statement

The paper asks whether natural-language supervision collected at internet scale can replace curated label sets for learning general visual representations. "General" is measured by *zero-shot transfer*: the model is evaluated on a downstream dataset it was never trained on, using only the class names (or a short description) as the specification of the task.

Two earlier observations framed the attempt. First, predicting the exact caption of an image is hard, because many different captions fit the same image. Second, contrastive objectives had become a strong recipe for self-supervised representation learning [@oord2018representation; @chen2020simple], and the CLIP authors cite evidence that they can learn better representations than equivalent predictive objectives. CLIP combines the two. Instead of predicting the caption, it predicts *which* caption in a batch belongs to which image.

## Setup and notation

A training batch holds $N$ matched pairs $\{(x_i, y_i)\}_{i=1}^{N}$, where $x_i$ is an image and $y_i$ its text. CLIP has two encoders:

- an image encoder $f$ (a ResNet or a Vision Transformer [@dosovitskiy2020image]);
- a text encoder $g$ (a Transformer [@vaswani2017attention] reading byte-pair-encoded text, using the activation at the end-of-sequence token).

Each encoder's output goes through a *linear* projection ($W_I$ for images, $W_T$ for text) into a shared $d$-dimensional space and is then L2-normalised:

$$
u_i = \frac{W_I f(x_i)}{\lVert W_I f(x_i) \rVert_2}, \qquad v_j = \frac{W_T g(y_j)}{\lVert W_T g(y_j) \rVert_2}.
$$

Because both vectors have unit norm, $u_i^\top v_j$ is a cosine similarity in $[-1, 1]$. A learnable temperature $\tau > 0$ scales it into a logit:

$$
s_{ij} = \frac{u_i^\top v_j}{\tau}.
$$

The $N \times N$ matrix $S = [s_{ij}]$ is the only thing the loss sees. Its diagonal holds the matched pairs and every off-diagonal entry is a mismatched pair, which acts as a negative.

## The objective, derived

### A classification problem with N classes

Read row $i$ of $S$ as the logits of an $N$-way classifier that asks "which of these $N$ texts belongs to image $x_i$?". The correct answer is $i$. Cross-entropy gives the image-to-text loss, and reading the columns gives the text-to-image loss:

$$
\begin{aligned}
\mathcal{L}_{\mathrm{I \to T}} &= -\frac{1}{N} \sum_{i=1}^{N} \log \frac{\exp(s_{ii})}{\sum_{j=1}^{N} \exp(s_{ij})}, \\
\mathcal{L}_{\mathrm{T \to I}} &= -\frac{1}{N} \sum_{j=1}^{N} \log \frac{\exp(s_{jj})}{\sum_{i=1}^{N} \exp(s_{ij})}, \\
\mathcal{L}_{\mathrm{CLIP}} &= \tfrac{1}{2}\left(\mathcal{L}_{\mathrm{I \to T}} + \mathcal{L}_{\mathrm{T \to I}}\right).
\end{aligned}
$$

This is the symmetric form of the InfoNCE loss introduced with Contrastive Predictive Coding (CPC) [@oord2018representation]. The CLIP paper gives the whole training step as a few lines of NumPy-like pseudocode (its Figure 3). The NCE in the name comes from noise-contrastive estimation [@gutmann2010noise], which estimates an unnormalised model by teaching it to tell data from noise samples.

### What the optimal score function is

Why should this objective learn anything meaningful? Fix one image $x$ and a candidate set $Y = \{y_1, \dots, y_N\}$. Suppose exactly one candidate, at an unknown index $k$, was drawn from the conditional $p(y \mid x)$ and the other $N-1$ from the marginal $p(y)$. By Bayes' rule, the posterior probability that the positive sits at index $k$ is

$$
\begin{aligned}
P(k \mid x, Y) &= \frac{p(y_k \mid x) \prod_{l \neq k} p(y_l)}{\sum_{j=1}^{N} p(y_j \mid x) \prod_{l \neq j} p(y_l)} \\
&= \frac{p(y_k \mid x)\, \big/\, p(y_k)}{\sum_{j=1}^{N} p(y_j \mid x) \,\big/\, p(y_j)}.
\end{aligned}
$$

The second line divides the numerator and the denominator by $\prod_{l=1}^{N} p(y_l)$. This expression has exactly the softmax form of one row of the loss. So the cross-entropy is minimised when

$$
\exp\big(s(x, y)\big) \propto \frac{p(y \mid x)}{p(y)},
$$

where the proportionality constant may depend on $x$ but not on $y$. In other words, the ideal similarity score is the *pointwise mutual information* $\log p(y \mid x) - \log p(y)$, up to a per-image constant. The same argument appears in the CPC paper. It is a clean explanation of why a contrastive model ends up with a geometry in which "co-occurs more often than chance" means "points in a similar direction" (this framing is an interpretation, not a claim made in the CLIP paper).

### The mutual-information bound

CPC goes one step further and connects the loss to the mutual information $I(X; Y)$. Its appendix substitutes the optimal score into the loss and simplifies. With $(x, y)$ the positive pair and $y_2, \dots, y_N$ the negatives:

$$
\begin{aligned}
\mathcal{L}^{\mathrm{opt}}_{N} &= \mathbb{E}\left[\log\left(1 + \frac{p(y)}{p(y \mid x)} \sum_{j=2}^{N} \frac{p(y_j \mid x)}{p(y_j)}\right)\right] \\
&\approx \mathbb{E}\left[\log\left(1 + \frac{p(y)}{p(y \mid x)}\,(N-1)\right)\right] \\
&\approx \mathbb{E}\left[\log \frac{p(y)}{p(y \mid x)}\right] + \log N \\
&= \log N - I(X; Y).
\end{aligned}
$$

The first approximation replaces the sum over negatives by $N-1$ times its expectation, and $\mathbb{E}_{y_j \sim p(y)}\left[p(y_j \mid x)/p(y_j)\right] = 1$. The second holds when $N\,p(y)/p(y \mid x) \gg 1$. CPC's own derivation contains the first approximation explicitly (its Equation 8) and notes that it becomes more accurate as $N$ grows.

> [!THEOREM]
> **InfoNCE lower bound** [@poole2019variational]. For any score function $s$ and $N$ pairs $(x_i, y_i)$ drawn i.i.d. from $p(x, y)$,
> $$
> I(X; Y) \;\ge\; \mathbb{E}\left[\frac{1}{N} \sum_{i=1}^{N} \log \frac{\exp(s(x_i, y_i))}{\frac{1}{N} \sum_{j=1}^{N} \exp(s(x_i, y_j))}\right] \;=\; \log N - \mathcal{L}_{\mathrm{I \to T}}.
> $$

Poole et al. prove this inequality rigorously, for every critic and every $N$, so the approximations above only describe when the bound is tight. Two consequences follow.

1. **Minimising the loss maximises a lower bound on mutual information** between the two modalities.
2. **The bound saturates at $\log N$.** The loss cannot go below zero, so $\log N - \mathcal{L}$ can never certify more than $\log N$ nats. CLIP's batch of $N = 32{,}768$ caps the estimate at $\log 32768 \approx 10.40$ nats (exactly 15 bits). Poole et al. analyse this bias in detail. It is one reason large batches help contrastive learning. Each image gets more negatives, and the classification task gets harder.

### Gradients: pull the positive, push the confusable negatives

Write $p_{ij} = \exp(s_{ij}) / \sum_{k} \exp(s_{ik})$ for the row-softmax. Differentiating the image-to-text loss with respect to the logits gives

$$
\frac{\partial \mathcal{L}_{\mathrm{I \to T}}}{\partial s_{ij}} = \frac{1}{N}\left(p_{ij} - \mathbb{1}[i = j]\right).
$$

Through $s_{ij} = u_i^\top v_j / \tau$, and ignoring the normalisation Jacobian for intuition, the gradient on an image embedding is

$$
\frac{\partial \mathcal{L}_{\mathrm{I \to T}}}{\partial u_i} = \frac{1}{N\tau}\left(\sum_{j=1}^{N} p_{ij}\, v_j \;-\; v_i\right).
$$

Gradient descent moves $u_i$ toward its own caption $v_i$ and away from a *probability-weighted average* of all the captions. Negatives the model currently confuses with the positive (large $p_{ij}$) get the strongest push, and easy negatives contribute almost nothing. The temperature controls how peaked this weighting is. A small $\tau$ concentrates the push on the hardest negatives, and a large $\tau$ spreads it evenly.

Wang and Isola [@wang2020understanding] give a complementary asymptotic picture. As $N \to \infty$, the loss splits into an *alignment* term (matched pairs close together) and a *uniformity* term (embeddings spread evenly over the unit hypersphere).

## A from-scratch implementation

The loss is a few lines of NumPy. The toy below has no real encoders. Each "caption" is a noisy copy of its "image" vector, so the noise level controls how much information the two views share. Watch $\log N - \mathcal{L}$ fall as the views become less informative about each other.

```python
import numpy as np

def l2n(x):
    return x / np.linalg.norm(x, axis=-1, keepdims=True)

def log_softmax(z, axis):
    z = z - z.max(axis=axis, keepdims=True)
    return z - np.log(np.exp(z).sum(axis=axis, keepdims=True))

def clip_loss(img, txt, tau):
    """Symmetric InfoNCE over N matched (image, text) pairs; positives on the diagonal."""
    logits = l2n(img) @ l2n(txt).T / tau            # [N, N] scaled cosine similarities
    idx = np.arange(len(logits))
    loss_i2t = -log_softmax(logits, axis=1)[idx, idx].mean()  # image -> which caption?
    loss_t2i = -log_softmax(logits, axis=0)[idx, idx].mean()  # caption -> which image?
    return (loss_i2t + loss_t2i) / 2

rng = np.random.default_rng(0)
N, d = 256, 64
img = rng.normal(size=(N, d))
print(f"log N = {np.log(N):.3f} nats")
for noise in [0.5, 1.0, 2.0, 4.0]:
    txt = img + noise * rng.normal(size=(N, d))     # a caption is a noisy view of its image
    L = clip_loss(img, txt, tau=0.07)
    print(f"noise={noise:3.1f}  loss={L:6.3f}  log N - loss = {np.log(N) - L:5.2f}")
L = clip_loss(img, rng.normal(size=(N, d)), tau=0.07)
print(f"independent pairs   loss={L:6.3f}  log N - loss = {np.log(N) - L:5.2f}")
txt = img + 1.0 * rng.normal(size=(N, d))
for tau in [1.0, 0.1, 0.07, 0.01]:
    print(f"tau={tau:4.2f}  loss={clip_loss(img, txt, tau):6.3f}")
```

Output (NumPy 2.3):

```text
log N = 5.545 nats
noise=0.5  loss= 0.004  log N - loss =  5.54
noise=1.0  loss= 0.089  log N - loss =  5.46
noise=2.0  loss= 1.289  log N - loss =  4.26
noise=4.0  loss= 3.785  log N - loss =  1.76
independent pairs   loss= 7.019  log N - loss = -1.47
tau=1.00  loss= 4.851
tau=0.10  loss= 0.434
tau=0.07  loss= 0.078
tau=0.01  loss= 0.000
```

Three things are worth noticing.

- When the views are almost identical, $\log N - \mathcal{L}$ approaches $\log 256 \approx 5.55$ and stops there, however much information the views actually share. This is the saturation described in the theorem.
- For independent pairs the estimate goes *negative*. The bound is still valid, because mutual information is non-negative anyway, but the estimate is useless. A sharp temperature makes random similarities look confident, and confident wrong answers cost more than $\log N$.
- With the data held fixed, lowering $\tau$ drives the loss toward zero. CLIP learns $\tau$ during training, which the paper does to avoid tuning it as a hyperparameter, and it clips the logit scale at 100 because the authors found this necessary for training stability (see below). *Interpretation:* the toy shows why a cap is useful. Once $\tau$ is learnable, shrinking it is an easy way to reduce the loss without improving the embeddings.

## Zero-shot classification with prompts

After training, CLIP never sees a labelled image of the target dataset. To build a $K$-class classifier:

1. Write a text for each class, for example `"a photo of a {label}."`.
2. Encode each text to get class vectors $w_1, \dots, w_K$ (unit norm).
3. Classify a new image $x$ with embedding $u$ by $\hat{c} = \operatorname*{arg\,max}_{c} \, u^\top w_c$, or take a softmax over $u^\top w_c / \tau$ to get probabilities.

The paper points out that this is multinomial logistic regression with L2-normalised inputs and weights, no bias and a temperature. In this reading the text encoder is a *hypernetwork* that generates the weights of a linear classifier from a description of the classes. The classifier is computed once per dataset and cached, so its cost is spread over every prediction.

### Prompt engineering and ensembling

Class names alone are a poor input. Pre-training captions are rarely a single word, and a bare name can be ambiguous. The paper's example is ImageNet, which contains both construction cranes and cranes that fly. Two remedies are reported [@radford2021learning]:

- **Templates.** Using `"A photo of a {label}."` instead of the bare label improved ImageNet accuracy by 1.3%. Dataset-specific context helps further. For pets, the paper uses `"A photo of a {label}, a type of pet."`.
- **Ensembling.** Encoding many templates per class and combining the resulting classifiers improved ImageNet by a further 3.5% with 80 templates. Across 36 datasets, prompt engineering and ensembling together improved zero-shot accuracy by almost 5 points on average. The authors note this is a gain similar to using about four times more compute with the baseline method.

ALIGN describes the ensembling step concretely: average the embeddings of all templates for a class, then L2-normalise [@jia2021scaling]. The synthetic toy below shows why this helps. Each (template, class) prompt lands near its class "concept" plus a template-specific error. Averaging over templates cancels part of that error. All vectors are random, and no real model is involved.

```python
import numpy as np

def l2n(x):
    return x / np.linalg.norm(x, axis=-1, keepdims=True)

# Synthetic stand-in for a trained CLIP space (no real model involved):
# each class has a "concept" direction; each (template, class) prompt lands near
# the concept plus a template-specific idiosyncrasy; images land near the concept.
rng = np.random.default_rng(1)
K, T, d, M = 20, 8, 64, 4000             # classes, templates, dim, test images
concept = l2n(rng.normal(size=(K, d)))
prompt = l2n(concept[None] + 1.2 * l2n(rng.normal(size=(T, K, d))))   # [T, K, d]
labels = rng.integers(0, K, size=M)
images = l2n(concept[labels] + 3.0 * l2n(rng.normal(size=(M, d))))

def zero_shot_acc(class_emb):
    pred = np.argmax(images @ class_emb.T, axis=1)   # nearest prompt embedding wins
    return (pred == labels).mean()

single = [zero_shot_acc(prompt[t]) for t in range(T)]
ensemble = l2n(prompt.mean(axis=0))                  # average over templates, renormalise
print(f"single template: mean acc {np.mean(single):.3f} (min {min(single):.3f}, max {max(single):.3f})")
print(f"ensemble of {T} templates: acc {zero_shot_acc(ensemble):.3f}")
print(f"oracle (true concepts):   acc {zero_shot_acc(concept):.3f}")
```

```text
single template: mean acc 0.425 (min 0.400, max 0.448)
ensemble of 8 templates: acc 0.688
oracle (true concepts):   acc 0.750
```

The size of the gain here depends on the noise levels chosen for the toy and says nothing about real CLIP models. The mechanism is the point. A class prototype estimated from several noisy prompts is closer to the true concept direction than any single prompt. Later work replaces hand-written templates with *learned* context vectors. CoOp [@zhou2021learning] keeps CLIP frozen and optimises the prompt's context tokens from a few labelled examples. It reports gains of around 15% on average over hand-crafted prompts with 16 shots per class across 11 datasets.

::demo{id="embedding-space-3d"}

The embedding-space demo above projects a set of embeddings to 3D. Fly to a point and inspect its nearest neighbours. In a joint image-text space, zero-shot classification is exactly this kind of nearest-neighbour query, with class prompts as anchors.

## Training details the paper reports

The following details are from the paper's Section 2 [@radford2021learning]:

- **Data (WIT).** 400 million (image, text) pairs collected from the internet. The collection searched for pairs whose text contained one of 500,000 queries, and kept up to 20,000 pairs per query to balance the results.
- **Encoders.** Five ResNets (ResNet-50, ResNet-101 and three EfficientNet-style scaled variants) and three Vision Transformers (ViT-B/32, ViT-B/16, ViT-L/14). The base text encoder is a 63M-parameter, 12-layer, 512-wide Transformer with 8 attention heads, a 49,152-token BPE vocabulary and sequences capped at 76 tokens. Both encoders are trained from scratch, and the projections into the joint space are linear.
- **Optimisation.** 32 epochs with Adam and decoupled weight decay, a cosine learning-rate schedule and a minibatch of 32,768. The temperature was initialised to the equivalent of 0.07 and clipped so that it could not scale the logits by more than 100, which the authors found necessary for stability.
- **Compute.** The largest ResNet (RN50x64) took 18 days on 592 V100 GPUs. The largest ViT took 12 days on 256 V100 GPUs.

The paper also explains why it chose the contrastive objective. In its Figure 2, a Transformer language model that predicts the caption learns zero-shot ImageNet classification 3x more slowly than a baseline that predicts a bag-of-words encoding of the caption. Swapping that prediction objective for the contrastive one improves efficiency by another 4x.

## Reported results

All numbers in this section are as reported by [@radford2021learning]:

- **ImageNet zero-shot.** The best CLIP model reaches 76.2% top-1, against 11.5% for the earlier Visual N-Grams zero-shot approach. This matches the original supervised ResNet-50 without using any of its 1.28 million labelled training images. Top-5 accuracy is 95%. The authors stress that the comparison with Visual N-Grams is meant as context, not a controlled comparison, because data, compute and architecture all differ.
- **Breadth.** Zero-shot CLIP was benchmarked on more than 30 datasets, covering OCR, action recognition in video, geo-localisation and fine-grained classification. The abstract says the model transfers non-trivially to most tasks and is often competitive with a fully supervised baseline without dataset-specific training.
- **Robustness.** The paper reports that zero-shot CLIP models are much more robust to natural distribution shift than standard ImageNet models (its Section 3.3 and Figure 13). It is mentioned here without numbers because the comparison depends on how robustness is measured.

## ALIGN: the same recipe at noisier scale

ALIGN [@jia2021scaling], posted to arXiv in the same month as CLIP, follows nearly the same recipe with a different bet on data. Instead of curating, it uses about 1.8 billion image alt-text pairs with only minimal frequency-based filtering. The authors argue that scale makes up for the noise. The model is a dual encoder with an EfficientNet image tower and a BERT text tower. In the main results these are EfficientNet-L2 and BERT-Large, both trained from scratch. The loss is the same symmetric normalised-softmax objective with a learned temperature, initialised at 1.0. In-batch negatives are gathered across 1,024 TPUv3 cores for an effective batch of 16,384.

On zero-shot ImageNet, ALIGN reports 76.4% top-1 against 76.2% for CLIP in its Table 4. Like CLIP, it uses prompt ensembling, which it reports adds 2.9% on ImageNet [@jia2021scaling]. ALIGN also reports state-of-the-art image-text retrieval on Flickr30K and MSCOCO at the time. *Interpretation:* read together, the two papers suggest that, for this objective, data scale can make up for much of what careful curation provides. Later open reproductions on the public LAION-5B dataset [@schuhmann2022laion] studied how performance scales with model size, data and compute [@cherti2022reproducible].

## Limitations the authors list

The CLIP paper is unusually direct about its limitations (its Section 6):

- **Far from state of the art overall.** On datasets with training splits, zero-shot CLIP is on average competitive with a linear classifier on top of ResNet-50 features, a baseline that is now well below the best task-specific models. The authors estimate that around a 1000x increase in compute would be needed for zero-shot CLIP to reach overall state-of-the-art performance, which they call infeasible with current hardware.
- **Weak on some task types.** Performance is poor on fine-grained classification (car models, flower species, aircraft variants), on abstract and systematic tasks such as counting objects, and can be near random on novel tasks like estimating the distance to the nearest car.
- **Out-of-distribution data.** Zero-shot CLIP reaches only 88% on handwritten MNIST digits, and logistic regression on raw pixels beats it. The authors found almost no MNIST-like images in the pre-training data. They read this as evidence that CLIP sidesteps, rather than solves, brittle generalisation.
- **Closed vocabulary at inference.** A zero-shot classifier can only choose among the concepts it is given. Unlike a captioning model, it cannot produce new outputs.
- **Data and social bias.** Training on unfiltered internet text gives the model social biases. The paper's broader-impacts section discusses classification tasks with social implications and argues that every deployment needs its own evaluation.

## Follow-ups and open questions

Several later papers examine the geometry and mechanics of this objective.

- **Modality gap.** Liang et al. [@liang2022mind] show that image and text embeddings in CLIP-like models occupy separate regions of the shared sphere. They attribute this to initialisation (each encoder's outputs start in a narrow cone) and to contrastive optimisation at a given temperature. Changing the gap affects zero-shot accuracy and fairness. One consequence: comparing an image embedding with another *image* embedding is a different operation from comparing it with text.
- **Removing the global softmax.** SigLIP [@zhai2023sigmoid] replaces the softmax over the batch with an independent sigmoid loss on each pair. This removes the need to normalise across the whole batch and makes batch size a free variable. The authors report that the gains from growing the batch diminish quickly, and that 32k is a reasonable size.
- **Learned prompts.** CoOp [@zhou2021learning], discussed above, is the starting point for a large literature on prompt learning for vision-language models.

Whether contrastive pre-training can close the gap on counting, spatial relations and compositional queries without generative or cross-attention components remains an open question. The fusion architectures covered in the [next post in this series](/content/posts/multimodal-fusion-architectures) are one answer the field has tried.

## Pitfalls when you use a CLIP-style model

- **Treating cosine scores as calibrated probabilities.** A softmax over $u^\top w_c/\tau$ depends on which classes are in the list. Adding or removing a class changes every probability.
- **Ignoring the prompt.** Zero-shot accuracy is sensitive to template wording. Report the templates you use and, ideally, ensemble them.
- **Mixing modalities naively.** Because of the modality gap, a fixed similarity threshold tuned on text-to-image retrieval does not carry over to image-to-image retrieval.
- **Reading $\log N - \mathcal{L}$ as a mutual-information estimate.** It is a lower bound capped at $\log N$, and it can be very loose.
- **Assuming in-distribution coverage.** The MNIST result is the paper's own warning. A large training set does not guarantee coverage of your domain.

## Key takeaways

- CLIP trains an image encoder and a text encoder to put matched pairs close together in a shared unit-norm space, using a symmetric InfoNCE loss over an $N \times N$ similarity matrix.
- The Bayes-optimal similarity under that loss is the pointwise mutual information $\log p(y \mid x) - \log p(y)$, up to a constant. The loss lower-bounds $I(X; Y)$ as $\log N - \mathcal{L}$, and the bound can never exceed $\log N$.
- The gradient pulls each embedding toward its partner and pushes it away from a softmax-weighted average of the negatives. The temperature decides how much the hardest negatives dominate.
- Zero-shot classification is a linear classifier whose weights are text embeddings of prompts. Templates and template ensembling matter, adding almost 5 points on average across 36 datasets as reported by the paper.
- As reported by its authors, CLIP matches a supervised ResNet-50 on ImageNet zero-shot (76.2%). It remains weak on counting, fine-grained and truly out-of-distribution tasks.

## Further reading

- The CLIP paper itself [@radford2021learning], especially Sections 2 (approach), 3.1 (zero-shot transfer) and 6 (limitations).
- CPC [@oord2018representation] for the original InfoNCE loss, and Poole et al. [@poole2019variational] for a careful treatment of the bounds.
- ALIGN [@jia2021scaling] for the noisy-data counterpart. SigLIP [@zhai2023sigmoid] and the modality-gap analysis [@liang2022mind] for what came next.
- In this series, [Multimodal Fusion Architectures](/content/posts/multimodal-fusion-architectures) builds on frozen CLIP encoders. The [Vision Transformer notes](/content/posts/vision-transformer-paper-notes), [Transformer notes](/content/posts/transformer-paper-notes) and [word embeddings](/content/posts/word-embeddings-word2vec-glove) cover the encoders and the older idea of learning geometry from co-occurrence.
