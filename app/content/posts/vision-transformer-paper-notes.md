---
title: "An Image Is Worth 16x16 Words: Vision Transformer Notes"
date: "2026-12-02"
category: "Computer Vision"
tags: ["Computer Vision", "Transformers", "Attention", "Paper Notes"]
excerpt: "Notes on the Vision Transformer: patch embeddings, the class token, learned position embeddings, the inductive-bias and data-scale results as reported by Dosovitskiy et al., and the follow-ups DeiT (data-efficient training) and Swin (shifted windows)."
status: published
series: computer-vision-2d
seriesOrder: 5
bibliography: ["computer-vision-2d.bib"]
kind: paper-notes
difficulty: intermediate
---

## The paper in one paragraph

*An Image is Worth 16x16 Words* by Dosovitskiy et al. [@dosovitskiy2021image] asks whether a standard Transformer encoder, the one used for text [@vaswani2017attention; @devlin2019bert], can classify images with as few vision-specific changes as possible. The recipe: cut the image into $16 \times 16$ patches, flatten each patch, project it linearly to a vector, add a learned position embedding, prepend a learnable classification token, and run an unmodified Transformer encoder. The answer the paper reports depends on data. Trained on ImageNet alone, the Vision Transformer (ViT) lands a few points below comparable ResNets. Pre-trained on 14M to 300M images, it matches or beats state-of-the-art convolutional networks while, as reported, using less pre-training compute. The authors summarise this as "large scale training trumps inductive bias". Two follow-ups shaped how ViTs are used in practice. DeiT showed how to train them well on ImageNet alone [@touvron2020training]. Swin reintroduced locality and hierarchy so that Transformers could serve as general backbones for detection and segmentation [@liu2021swin].

These notes summarise the three papers. Sections and callouts marked *Commentary* contain interpretation rather than summary. The [Transformer paper notes](/content/posts/transformer-paper-notes) cover self-attention itself, and the [ResNet notes](/content/posts/resnet-paper-notes) cover the residual connections that every Transformer layer relies on.

## Problem: attention for images without convolutions

Before ViT, attention in vision was mostly combined with convolutions or replaced some of them inside a CNN-shaped architecture. Applying full self-attention to pixels is expensive. A $224 \times 224$ image has $50{,}176$ pixels, and attention cost grows with the square of the sequence length. The ViT authors avoid both problems by making each *patch* a token. With patch size $P$, an $H \times W$ image becomes $N = HW / P^2$ tokens, which is $196$ for $224 \times 224$ images and $P = 16$. That sequence length is ordinary for NLP Transformers, so standard implementations can be used almost unchanged, which was an explicit design goal [@dosovitskiy2021image].

## Method

### Notation

Let $x \in \mathbb{R}^{H \times W \times C}$ be the image, $P$ the patch size, $N = HW / P^2$ the number of patches and $D$ the model width. Write $x_p^i \in \mathbb{R}^{P^2 C}$ for the $i$-th flattened patch, $E \in \mathbb{R}^{(P^2 C) \times D}$ for the patch-embedding matrix, $x_{\text{class}} \in \mathbb{R}^D$ for a learnable classification token and $E_{\text{pos}} \in \mathbb{R}^{(N + 1) \times D}$ for learnable position embeddings. LN is layer normalisation [@ba2016layer], MSA is multi-head self-attention and MLP is a two-layer perceptron with a GELU nonlinearity.

### The four equations

The model is completely described by four equations (Eqs. 1-4 of [@dosovitskiy2021image]):

$$
\begin{aligned}
z_0 &= \big[\, x_{\text{class}};\; x_p^1 E;\; x_p^2 E;\; \dots;\; x_p^N E \,\big] + E_{\text{pos}}, \\
z'_\ell &= \operatorname{MSA}\big(\operatorname{LN}(z_{\ell - 1})\big) + z_{\ell - 1}, && \ell = 1, \dots, L, \\
z_\ell &= \operatorname{MLP}\big(\operatorname{LN}(z'_\ell)\big) + z'_\ell, && \ell = 1, \dots, L, \\
y &= \operatorname{LN}\big(z_L^0\big) .
\end{aligned}
$$

Here $z_L^0$ is the output state of the class token after the last of $L$ layers. A classification head on $y$ (an MLP with one hidden layer during pre-training, a single linear layer during fine-tuning) produces the logits. Layer normalisation is applied *before* each block, the "pre-LN" arrangement, with a residual connection around each block. This mirrors the pre-activation residual unit discussed in the [ResNet notes](/content/posts/resnet-paper-notes).

**The class token.** Following BERT's `[class]` token [@devlin2019bert], a learned vector is prepended to the sequence. It has no image content of its own. Through attention it collects information from all patches, and its final state represents the image.

**Position embeddings.** Self-attention is *permutation-equivariant*: shuffle the input tokens and the outputs are shuffled the same way (a short proof follows). Without position information, ViT would treat an image as a bag of patches. The paper adds standard learnable 1D position embeddings and reports no significant gains from 2D-aware variants [@dosovitskiy2021image]. Its analysis shows why: the learned embeddings come to encode 2D structure on their own. Nearby patches get similar embeddings, and patches in the same row or column look alike.

> [!THEOREM]
> Let $\operatorname{SA}(X) = \operatorname{softmax}\!\big(X W_q (X W_k)^\top / \sqrt{d}\big)\, X W_v$ with the softmax taken row-wise, and let $\Pi$ be any $N \times N$ permutation matrix. Then $\operatorname{SA}(\Pi X) = \Pi\, \operatorname{SA}(X)$.

> [!PROOF]
> Write $S(X) = X W_q W_k^\top X^\top / \sqrt{d}$. Then $S(\Pi X) = \Pi S(X) \Pi^\top$, which permutes the rows and the columns of the score matrix in the same way. The row-wise softmax commutes with both permutations: permuting entries within a row permutes the softmax outputs the same way, and reordering rows reorders the results. So $\operatorname{softmax}(S(\Pi X)) = \Pi\, \operatorname{softmax}(S(X))\, \Pi^\top$. Multiplying by the values $\Pi X W_v$ gives
> $$
> \begin{aligned}
> \operatorname{SA}(\Pi X) &= \Pi\, \operatorname{softmax}(S(X))\, \Pi^\top \Pi\, X W_v \\
> &= \Pi\, \operatorname{softmax}(S(X))\, X W_v = \Pi\, \operatorname{SA}(X),
> \end{aligned}
> $$
> since $\Pi^\top \Pi = I$. The MLP and LN act on each token separately, so they commute with $\Pi$ too, and the property holds for the whole encoder.

Adding $E_{\text{pos}}$ breaks this symmetry, because the embedding is tied to the *slot*, not to the content. The snippet below checks both cases numerically.

### Patch embedding is a strided convolution

Flattening non-overlapping $P \times P$ patches and multiplying by $E$ is exactly a convolution with kernel size $P$, stride $P$ and $D$ output channels. With the output-size formula from the [convolutions post](/content/posts/convolutions-from-scratch), a $224 \times 224$ input gives $\lfloor (224 - 16) / 16 \rfloor + 1 = 14$ positions per side and $14^2 = 196$ tokens. Most implementations compute it as a convolution. The paper also describes a *hybrid* variant in which the patches come from a CNN feature map instead of raw pixels [@dosovitskiy2021image].

```python title="vit_embedding.py"
import numpy as np
rng = np.random.default_rng(0)
H = W = 224; C = 3; P = 16; D = 768                 # ViT-B/16 at 224 x 224

x = rng.standard_normal((H, W, C))
N = (H // P) * (W // P)                             # number of patches
patches = x.reshape(H // P, P, W // P, P, C).transpose(0, 2, 1, 3, 4).reshape(N, P * P * C)
E = rng.standard_normal((P * P * C, D)) * 0.02      # patch-embedding matrix
x_class = np.zeros((1, D)); E_pos = rng.standard_normal((N + 1, D)) * 0.02
z0 = np.concatenate([x_class, patches @ E]) + E_pos
print("patches:", patches.shape, " z0:", z0.shape)

# the same projection written as a convolution with kernel = stride = P
def conv_kernel_eq_stride(x, Wk, P):
    out = np.empty((H // P, W // P, Wk.shape[-1]))
    for i in range(H // P):
        for j in range(W // P):
            out[i, j] = np.tensordot(x[i*P:(i+1)*P, j*P:(j+1)*P], Wk, axes=3)
    return out
conv_out = conv_kernel_eq_stride(x, E.reshape(P, P, C, D), P).reshape(N, D)
print("patch embedding == stride-16 conv:", np.allclose(conv_out, patches @ E))

def vit_params(L, D, mlp, P=16, C=3, n_cls=1000, N=196):
    embed = P * P * C * D + D + (N + 1) * D + D          # E, bias, E_pos, class token
    block = (4 * D * D + 4 * D) + (2 * D * mlp + mlp + D) + 2 * 2 * D   # MSA, MLP, 2 LNs
    return embed + L * block + 2 * D + (D * n_cls + n_cls)               # final LN, head
for name, L, D_, mlp in [("ViT-B/16", 12, 768, 3072), ("ViT-L/16", 24, 1024, 4096)]:
    print(f"{name}: {vit_params(L, D_, mlp) / 1e6:.1f}M parameters")
```

```text
patches: (196, 768)  z0: (197, 768)
patch embedding == stride-16 conv: True
ViT-B/16: 86.6M parameters
ViT-L/16: 304.3M parameters
```

The paper's model table lists ViT-Base as 12 layers, width 768, MLP size 3072 and 12 heads (86M parameters), ViT-Large as 24 layers, width 1024, MLP size 4096 and 16 heads (307M), and ViT-Huge as 32 layers, width 1280, MLP size 5120 and 16 heads (632M) [@dosovitskiy2021image]. The count above, with a 1000-class linear head, is this script's own arithmetic. It agrees with the table for ViT-B and comes close for ViT-L. The exact total depends on the head and input resolution. Almost all parameters sit in the encoder blocks, at about $12 D^2$ per layer. The "/16" in a model name is the patch size. Smaller patches mean more tokens, so ViT-H/14 has 256 tokens at $224 \times 224$ instead of 196.

### Fine-tuning at higher resolution

ViTs are usually pre-trained at one resolution and fine-tuned at a higher one. Keeping $P$ fixed, a larger image gives more tokens, and the learned $E_{\text{pos}}$ no longer matches. The paper handles this by **2D-interpolating** the pre-trained position embeddings to the new grid. It notes that this step and the patch extraction are the only places where knowledge of the image's 2D structure is put in by hand [@dosovitskiy2021image].

## Inductive bias and data scale

The paper is explicit about what ViT gives up compared with a CNN. In a CNN, locality, 2D neighbourhood structure and translation equivariance are built into every layer (see the equivariance theorem in the [convolutions post](/content/posts/convolutions-from-scratch)). In ViT, only the per-token MLPs are local and translation-equivariant, and self-attention is global from the first layer. Apart from patching and position-embedding interpolation, all spatial relations must be learned from data [@dosovitskiy2021image].

The experiments test the consequence by pre-training on datasets of increasing size and then fine-tuning on ImageNet. The three pre-training sets are ImageNet-1k (1.3M images), ImageNet-21k (14M images, 21k classes) and Google's internal JFT-300M (303M images, 18k classes). As reported by [@dosovitskiy2021image]:

- Pre-trained on **ImageNet** alone, ViT-Large models do *worse* than ViT-Base despite moderate regularisation. The introduction describes ViTs trained on mid-sized datasets without strong regularisation as a few percentage points below comparable ResNets.
- With **ImageNet-21k**, Large and Base perform similarly.
- Only with **JFT-300M** does the larger model show its full benefit, and ViT overtakes the ResNet baselines (BiT).
- In linear few-shot evaluation on subsets of JFT, ResNets do better on the smaller subsets but plateau sooner, while ViT keeps improving with more data.

The headline numbers, for ViT-H/14 pre-trained on JFT-300M, are 88.55% top-1 on ImageNet, 90.72% on ImageNet-ReaL, 94.55% on CIFAR-100 and 77.63% averaged over the 19-task VTAB suite. The paper reports 2.5k TPUv3-core-days of pre-training for this model, against 9.9k for the BiT-L ResNet baseline [@dosovitskiy2021image].

> [!WARNING]
> "Large-scale training trumps inductive bias" is the paper's summary of *its* experiments: supervised pre-training, with JFT-300M as the largest dataset, evaluated by transfer to classification. It is not a general theorem. The follow-ups below show that much of the data gap can be closed by training procedure, and that putting locality back helps on dense prediction tasks.

### What the network learns

The paper's analysis section offers three observations [@dosovitskiy2021image]:

1. The leading principal components of the learned patch-embedding filters look like reasonable basis functions for describing the fine structure inside a patch with few dimensions.
2. Learned position embeddings encode distance: closer patches have more similar embeddings, and row-column structure appears.
3. The authors define a **mean attention distance**: the average image-space distance between a query patch and the patches it attends to, weighted by attention. The authors compare it to the receptive-field size of a CNN. Even in the first layers, some heads spread their attention over most of the image while others stay local. The local heads are less pronounced in hybrid models with a ResNet stem, which suggests they play the role of early convolutions. Attention distance grows with depth.

Two later analyses support and sharpen this. Cordonnier et al. prove that a multi-head self-attention layer with enough heads can express any convolutional layer, and observe that trained attention layers often attend to grid-like patterns as convolutions do [@cordonnier2020relationship]. Raghu et al. compare internal representations and find that ViT's representations are more uniform across layers than a ResNet's. They attribute this to early global aggregation by self-attention and to strong propagation of features through residual connections [@raghu2021vision].

The attention viewer lets you inspect attention weights from query tokens to keys. Pick a query position, compare the attention patterns of different heads, and look for the mix of local and global heads described above.

::demo{id="attention-viewer"}

## Follow-up 1: DeiT, data-efficient training

JFT-300M is not public, which limited who could reproduce or build on ViT. Touvron et al. [@touvron2020training] showed that the ViT architecture can be trained competitively on **ImageNet-1k only**, on a single machine.

**Training recipe.** DeiT's gains come mostly from the training procedure rather than the architecture. It combines strong data augmentation (RandAugment, Mixup, CutMix, random erasing), repeated augmentation, stochastic depth and an AdamW-based optimiser. For comparison, the DeiT paper lists ViT-B/16 trained on ImageNet only, as reported in the original ViT paper, at 77.9% top-1 at resolution 384. DeiT-B, the same 86M-parameter architecture, reaches 81.8% at resolution 224 and 83.1% at 384 with no external data. Training takes two to three days on a single 8-GPU node (53 hours of pre-training, plus an optional 20 hours of fine-tuning) [@touvron2020training].

**Distillation token.** DeiT also adds a second learnable token, the *distillation token*, appended next to the class token. The class token is trained on the true label and the distillation token on a teacher network's prediction. With student logits $Z_s$, teacher logits $Z_t$, softmax $\psi$ and true label $y$, the paper's **hard distillation** objective uses the teacher's argmax $y_t = \operatorname*{arg\,max}_c Z_t(c)$ as a second label:

$$
\mathcal{L}_{\text{hard}} = \tfrac{1}{2}\, \mathcal{L}_{\text{CE}}\big(\psi(Z_s), y\big) + \tfrac{1}{2}\, \mathcal{L}_{\text{CE}}\big(\psi(Z_s), y_t\big) .
$$

In the distillation-token version, the first term is computed from the class token's head and the second from the distillation token's head. At test time the two heads' predictions are combined. Compared with classical soft distillation, which matches temperature-scaled softmax distributions with a KL term [@touvron2020training], the hard version needs no temperature or weighting parameter. The paper reports it working better for transformers: 83.0% versus 81.8% for DeiT-B at 224 when only the class token is used.

Two reported findings stand out:

- **A convnet teacher works better than a transformer teacher.** The default teacher is a RegNetY-16GF. The authors suggest that the student inherits some of the convnet's inductive bias through distillation [@touvron2020training].
- The best distilled DeiT-B (fine-tuned at 384 with longer training) reaches **85.2%** top-1 on ImageNet-1k with no external data, above the ViT-B pre-trained on JFT-300M at the same resolution (84.15%), as reported by [@touvron2020training].

Steiner et al. later ran a systematic study of data, augmentation, regularisation and compute ("AugReg"). They report that more compute combined with AugReg can match models trained on an order of magnitude more data. For example, ViTs trained on the public ImageNet-21k match or beat their JFT-300M counterparts [@steiner2022train].

## Follow-up 2: Swin, a hierarchical vision Transformer

ViT keeps a single resolution (stride 16) throughout and attends globally, so its cost is quadratic in the number of tokens. Classification tolerates that. Detection and segmentation need high-resolution, multi-scale feature maps, where it becomes prohibitive. Swin Transformer [@liu2021swin] restores two CNN properties:

1. **Hierarchy.** Start from $4 \times 4$ patches (stride 4) and reduce resolution between stages with *patch merging*, which concatenates the features of each $2 \times 2$ group of neighbouring tokens and projects them linearly. This yields feature maps at strides 4, 8, 16 and 32, the same layout as a ResNet. That makes Swin a drop-in backbone for FPN, Mask R-CNN or U-Net-style decoders (see the [detection](/content/posts/object-detection-rcnn-to-detr) and [segmentation](/content/posts/semantic-and-instance-segmentation) posts).
2. **Locality.** Compute self-attention only within non-overlapping windows of $M \times M$ tokens, with $M = 7$ by default.

### Cost: global versus window attention

For an $h \times w$ grid of tokens with $C$ channels, the paper gives the cost of one attention module (omitting the softmax) as

$$
\begin{aligned}
\Omega(\text{MSA}) &= 4 h w C^2 + 2 (h w)^2 C, \\
\Omega(\text{W-MSA}) &= 4 h w C^2 + 2 M^2 h w C .
\end{aligned}
$$

The first term covers the four $C \times C$ projections (queries, keys, values, output), applied to every token in both cases. The second term covers the products $Q K^\top$ and $A V$. Globally, each of the $hw$ queries meets all $hw$ keys, which gives $(hw)^2 C$ per product. Within windows, each query meets only the $M^2$ keys of its window, which gives $M^2 hw C$ [@liu2021swin]. With $M$ fixed, window attention is **linear** in the number of tokens.

### Shifted windows

Disjoint windows never exchange information. Swin therefore alternates two partitions in consecutive blocks: a regular one, and one displaced by $(\lfloor M/2 \rfloor, \lfloor M/2 \rfloor)$ tokens. A window in the shifted partition straddles the boundaries of up to four windows of the regular partition, so information crosses window boundaries every other layer. The implementation stays efficient by *cyclically* shifting the feature map, so the batch of windows keeps the same size, and masking attention between tokens that were not adjacent before the shift. Swin also replaces absolute position embeddings with a learned **relative position bias** $B$ added inside the softmax, $\operatorname{softmax}(QK^\top / \sqrt{d} + B)\, V$. Since relative offsets within a window lie in $[-M + 1, M - 1]$ per axis, $B$ is indexed from a $(2M - 1) \times (2M - 1)$ table [@liu2021swin; @shaw2018self].

```python title="attention_cost.py"
import numpy as np
rng = np.random.default_rng(0)

def self_attention(X, Wq, Wk, Wv):
    Q, K, V = X @ Wq, X @ Wk, X @ Wv
    A = Q @ K.T / np.sqrt(Q.shape[1])
    A = np.exp(A - A.max(1, keepdims=True)); A /= A.sum(1, keepdims=True)
    return A @ V

N, D = 9, 8
X = rng.standard_normal((N, D)); Wq, Wk, Wv = (rng.standard_normal((D, D)) for _ in range(3))
perm = rng.permutation(N)
out, out_perm = self_attention(X, Wq, Wk, Wv), self_attention(X[perm], Wq, Wk, Wv)
print("no position embedding, permutation equivariant:", np.allclose(out[perm], out_perm))
pos = rng.standard_normal((N, D))
out, out_perm = self_attention(X + pos, Wq, Wk, Wv), self_attention(X[perm] + pos, Wq, Wk, Wv)
print("with position embedding, permutation equivariant:", np.allclose(out[perm], out_perm))

# cost of one attention layer (multiply-adds), Swin paper's Eq. (1) and (2)
def msa(h, w, C):     return 4 * h * w * C**2 + 2 * (h * w)**2 * C
def wmsa(h, w, C, M): return 4 * h * w * C**2 + 2 * M**2 * h * w * C
for side in [56, 112, 224]:                        # tokens per side, C = 96, window M = 7
    g, l = msa(side, side, 96), wmsa(side, side, 96, 7)
    print(f"{side}x{side} tokens: global {g/1e9:7.2f} GFLOPs, window {l/1e9:5.2f} GFLOPs, ratio {g/l:5.1f}")
```

```text
no position embedding, permutation equivariant: True
with position embedding, permutation equivariant: False
56x56 tokens: global    2.00 GFLOPs, window  0.15 GFLOPs, ratio  13.8
112x112 tokens: global   30.67 GFLOPs, window  0.58 GFLOPs, ratio  52.8
224x224 tokens: global  485.23 GFLOPs, window  2.32 GFLOPs, ratio 209.0
```

The first two lines confirm the theorem: without position embeddings, permuting the tokens just permutes the outputs. The cost lines evaluate the two formulas for one layer of Swin-T's first stage ($56 \times 56$ tokens for a $224 \times 224$ image, $C = 96$) and for inputs 2 and 4 times larger per side. Doubling the side length multiplies global attention's cost by about 16 but window attention's by only about 4. The figures are the formulas' operation counts, not measured runtimes.

### Reported results

The Swin variants are Swin-T ($C = 96$, blocks per stage $\{2, 2, 6, 2\}$), Swin-S ($C = 96$, $\{2, 2, 18, 2\}$), Swin-B ($C = 128$) and Swin-L ($C = 192$), the last two with $\{2, 2, 18, 2\}$. As reported by [@liu2021swin], when trained on ImageNet-1k at 224, Swin-T, Swin-S and Swin-B reach 81.3%, 83.0% and 83.5% top-1 (DeiT-B: 81.8% in the same table). With ImageNet-22k pre-training, the best model reaches 87.3% top-1 on ImageNet-1k. As detection and segmentation backbones, the paper reports 58.7 box AP and 51.1 mask AP on COCO test-dev and 53.5 mIoU on ADE20K, which it describes as +2.7 box AP, +2.6 mask AP and +3.2 mIoU over the previous state of the art.

## Limitations and open questions

- **Data and compute.** The original ViT results depend on JFT-300M, a dataset that is not public, and on large pre-training budgets [@dosovitskiy2021image]. DeiT and AugReg reduce but do not remove the dependence on training recipe [@touvron2020training; @steiner2022train].
- **Quadratic attention.** Global attention limits resolution and patch size. Swin's windows trade global context in early layers for linear cost [@liu2021swin].
- **Single scale.** Plain ViT has no feature pyramid, which matters for small objects and dense prediction.
- **Architecture versus recipe.** ConvNeXt modernises a ResNet step by step towards Transformer design choices and reports results competitive with Swin [@liu2022convnet]. How much of the ViT-versus-CNN gap comes from architecture, and how much from training procedure and scale, is still debated.
- **Self-supervision.** Masked autoencoders reconstruct pixels of randomly masked patches (masking ratios around 75%) [@he2021masked]. DINO trains ViTs by self-distillation without labels and reports that their attention maps contain explicit information about object segmentation [@caron2021emerging]. Both reduce the dependence on labelled data, and an MAE-pretrained ViT is the image encoder of [Segment Anything](/content/posts/semantic-and-instance-segmentation). Whether self-supervised ViTs make large labelled pre-training sets unnecessary in general is an open question.

> [!NOTE]
> **Commentary.** One way to read the three papers: ViT tests how little image-specific structure a model can get away with, given enough data. DeiT shows that "enough data" can partly be replaced by augmentation, regularisation and a convnet teacher, which is another way of supplying prior knowledge. Swin puts locality, hierarchy and relative positions back into the architecture and gains on dense prediction. The same priors move between the architecture, the training recipe and the data. This reading is editorial, not a claim made in the papers.

## Pitfalls when using ViTs

- **Resolution changes.** Changing the input size changes the token count. Position embeddings must be interpolated, and fine-tuning at a new resolution is normally needed.
- **Patch-size bookkeeping.** ViT-B/16 and ViT-B/32 differ by a factor of 4 in token count and roughly in compute. Results are not comparable across patch sizes.
- **Preprocessing.** Pre-trained checkpoints expect specific normalisation and resizing. A mismatch costs accuracy silently.
- **Class token versus pooling.** Some ViT variants replace the class token with global average pooling over patch tokens. Heads trained for one do not transfer to the other.
- **Comparing numbers.** ImageNet-1k-only, ImageNet-21k-pretrained and JFT-pretrained results sit in different regimes. So do 224 and 384 test resolutions and distilled and undistilled models. Check all four before comparing.
- **Attention maps are not explanations.** Attention weights show where information is mixed in one layer, not which pixels caused a decision. Treat attention visualisations as descriptive.

## Key takeaways

- **ViT** turns an image into a sequence of $N = HW/P^2$ linearly embedded patches, prepends a class token, adds learned 1D position embeddings and runs a standard pre-LN Transformer encoder. The patch embedding is a convolution with kernel and stride $P$.
- **Self-attention is permutation-equivariant.** Position embeddings supply spatial order, and the learned ones come to encode 2D structure.
- **Data scale**, as reported: ViT trails ResNets when trained on ImageNet alone, roughly matches them with ImageNet-21k, and surpasses them with JFT-300M. ViT-H/14 reaches 88.55% ImageNet top-1 [@dosovitskiy2021image].
- **DeiT** trains the same architecture to 81.8% (224) and 83.1% (384) on ImageNet-1k alone, and to 85.2% with hard distillation through a distillation token from a convnet teacher [@touvron2020training].
- **Swin** uses shifted $7 \times 7$ windows, patch merging and relative position bias. That gives cost linear in image size and a ResNet-like pyramid, and with it strong detection and segmentation results [@liu2021swin].

## Further reading

- Dosovitskiy et al., *An Image is Worth 16x16 Words* [@dosovitskiy2021image], including the appendix on position-embedding variants and attention distance.
- Touvron et al., *Training data-efficient image transformers & distillation through attention* [@touvron2020training].
- Liu et al., *Swin Transformer* [@liu2021swin]; Shaw et al., *Self-Attention with Relative Position Representations* [@shaw2018self].
- Vaswani et al., *Attention Is All You Need* [@vaswani2017attention], and the [Transformer paper notes](/content/posts/transformer-paper-notes).
- Cordonnier et al. on attention versus convolution [@cordonnier2020relationship]; Raghu et al., *Do Vision Transformers See Like Convolutional Neural Networks?* [@raghu2021vision].
- Steiner et al., *How to train your ViT?* [@steiner2022train]; He et al., *Masked Autoencoders* [@he2021masked]; Caron et al., *DINO* [@caron2021emerging].
- For image-text models built on ViT encoders, see the [CLIP paper notes](/content/posts/clip-paper-notes) and [multimodal fusion architectures](/content/posts/multimodal-fusion-architectures).
