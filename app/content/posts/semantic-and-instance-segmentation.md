---
title: "Semantic and Instance Segmentation: FCN, U-Net, DeepLab and Mask R-CNN"
date: "2026-12-02"
category: "Computer Vision"
tags: ["Computer Vision", "Deep Learning", "Evaluation"]
excerpt: "A survey of dense prediction: fully convolutional networks, U-Net's encoder-decoder with skips, DeepLab's atrous convolution and ASPP, Mask R-CNN and RoIAlign, how mIoU, Dice and panoptic quality are computed, and Segment Anything."
status: published
series: computer-vision-2d
seriesOrder: 4
bibliography: ["computer-vision-2d.bib"]
kind: survey
difficulty: intermediate
---

## Three segmentation tasks

Segmentation assigns labels to *pixels* rather than to images or boxes. Three variants are common, and they differ in what counts as a distinct output:

> [!DEFINITION]
> - **Semantic segmentation** assigns every pixel a class from a fixed set $\{1, \dots, K\}$. Two adjacent cars become one "car" region.
> - **Instance segmentation** detects each countable object and outputs a binary mask for it, so two adjacent cars become two masks. Pixels that belong to no detected object are left unlabelled.
> - **Panoptic segmentation** combines the two. Every pixel gets a class, and pixels of countable *things* (cars, people) also get an instance id, while amorphous *stuff* (road, sky) does not [@kirillov2019panoptic].

The central tension in all three is between **what** and **where**. Classification networks gain semantic power by downsampling: a ResNet's last feature map is 32 times smaller than its input. Segmentation needs per-pixel output at full resolution. Every architecture in this post is a different way of getting both. FCN fuses coarse and fine layers, U-Net uses a symmetric decoder with skip connections, DeepLab avoids downsampling with dilated convolutions, and Mask R-CNN segments inside each detected box.

The [convolutions post](/content/posts/convolutions-from-scratch) derives the output-size formula, transposed convolutions and dilation used throughout. The [detection survey](/content/posts/object-detection-rcnn-to-detr) covers Faster R-CNN, which Mask R-CNN extends.

## Fully convolutional networks

Long, Shelhamer and Darrell observed that a classification CNN is almost a dense predictor already [@long2015fully]. Its only position-specific layers are the fully connected ones at the end. A fully connected layer that acts on a $7 \times 7 \times 512$ feature map is the same computation as a $7 \times 7$ convolution with 4096 output channels. Rewritten this way ("convolutionalised"), the network accepts inputs of any size and outputs a spatial *map* of class scores instead of one vector. Each output location is the classifier applied to one receptive field of the input, and the convolutions are shared across overlapping windows, so dense evaluation is efficient.

The output map is coarse, with stride 32 for VGG16. FCN upsamples it back to the input size with a **transposed convolution** (the paper calls it "backwards strided convolution"), initialised to bilinear interpolation and optionally learned. The upsampling recovers the size but not the lost detail. As the authors note, the final prediction layer's 32-pixel stride caps how fine the output's detail can be.

### Skip architecture

FCN's answer is to fuse predictions from earlier, finer layers. Write $S_{32}$ for class scores from the last layer (stride 32), and $S_{16}, S_8$ for scores computed by $1 \times 1$ convolutions on `pool4` (stride 16) and `pool3` (stride 8). With $\uparrow_2$ a learned $2\times$ upsampling:

$$
\begin{aligned}
\text{FCN-32s}&: \; \uparrow_{32}\! \big(S_{32}\big), \\
\text{FCN-16s}&: \; \uparrow_{16}\! \big(S_{16} + \uparrow_2 S_{32}\big), \\
\text{FCN-8s}&: \; \uparrow_{8}\! \big(S_8 + \uparrow_2 (S_{16} + \uparrow_2 S_{32})\big) .
\end{aligned}
$$

Coarse layers say *what*, fine layers say *where*, and summing the score maps combines them. As reported by [@long2015fully], adding the stride-16 skip raises validation mean IU from 59.4 to 62.4, and the stride-8 skip gives a further small gain to 62.7. On the PASCAL VOC 2012 test set FCN-8s reaches 62.2% mean IU, a 20% relative improvement over the previous state of the art, with inference under a fifth of a second per image. The method trains end-to-end, pixels to pixels, by fine-tuning ImageNet classifiers. Every architecture below inherits this setup.

## U-Net: a symmetric encoder-decoder

U-Net [@ronneberger2015unet] was designed for biomedical images, where labelled examples are scarce and thin structures matter, such as the one-pixel borders between touching cells. It makes FCN's skip idea symmetric:

- A **contracting path** of repeated blocks: two unpadded $3 \times 3$ convolutions with ReLU, then $2 \times 2$ max pooling with stride 2, doubling the channels at each level.
- An **expanding path** that mirrors it. Each step upsamples the feature map with a $2 \times 2$ "up-convolution", halves the channels, **concatenates** the corresponding feature map from the contracting path, and applies two more $3 \times 3$ convolutions.

The concatenation passes high-resolution features straight to the decoder. FCN *adds* class scores, while U-Net *concatenates* features and lets later convolutions decide how to combine them. The network has 23 convolutional layers [@ronneberger2015unet].

Because the convolutions are unpadded, each one shrinks the map by 2 pixels, so a $572 \times 572$ input tile gives a $388 \times 388$ output, and the skip features must be cropped before concatenation. This leads to the **overlap-tile** strategy. To segment a large image, predict overlapping tiles and fill in the missing context at the image border by mirroring. Every output pixel then sees its full context, and there are no padding artefacts.

Two training details carry much of the method:

- **Elastic deformations** as data augmentation, which the authors describe as key when only a few annotated images are available.
- A **pixel-wise weighted loss** that emphasises the thin gaps between touching cells:

$$
w(\mathbf{x}) = w_c(\mathbf{x}) + w_0 \exp\!\left( -\frac{\big(d_1(\mathbf{x}) + d_2(\mathbf{x})\big)^2}{2\sigma^2} \right),
$$

where $w_c$ balances class frequencies and $d_1$, $d_2$ are the distances to the nearest and second-nearest cell border. The paper uses $w_0 = 10$ and $\sigma \approx 5$ pixels. Pixels squeezed between two cells get a large weight, which forces the network to separate them.

As reported by [@ronneberger2015unet], U-Net won the ISBI 2015 cell-tracking challenge categories it entered. It reached an average IoU of 92% on the PhC-U373 dataset (35 partially annotated training images), against 83% for the second-best method, and 77.5% on DIC-HeLa (20 training images), against 46%. Segmenting a $512 \times 512$ image takes under a second on a GPU of the time. The architecture has since been reused far beyond microscopy, including as the denoising network in diffusion models (see [generative models](/content/posts/generative-models-vae-gan-diffusion)), and in 3D as V-Net, which also introduced a Dice-based loss for volumetric medical data [@milletari2016vnet].

## DeepLab: atrous convolution

DeepLab [@chen2018deeplab] attacks the resolution problem at its source. Instead of downsampling and then recovering detail, it stops downsampling in the last stages and compensates for the lost receptive-field growth with **atrous** (dilated) convolution. The name comes from the French *à trous*, "with holes".

> [!DEFINITION]
> A 1D **atrous convolution** with rate $r$ of input $x$ with a filter $w$ of length $K$ is
> $$y[i] = \sum_{k=1}^{K} x[i + r \cdot k]\, w[k].$$
> Rate $r = 1$ is ordinary convolution. Equivalently, it convolves $x$ with an upsampled filter that has $r - 1$ zeros inserted between consecutive taps.

A $3 \times 3$ filter at rate $r$ covers a $(2r + 1) \times (2r + 1)$ window with only 9 weights. In the notation of the convolutions post, the effective kernel size is $\hat k = r(k - 1) + 1$.

### Why it preserves resolution: a derivation

Consider a stride-2 layer followed by a 3-tap filter $w$. After the stride, adjacent samples of the feature map are 2 input positions apart, so the next filter combines inputs at spacing 2:

$$
\begin{aligned}
z[j] &= u[2j] \qquad \text{(stride-2 output of the earlier layer } u\text{)}, \\
y[j] &= \sum_{k=0}^{2} z[j + k]\, w[k] = \sum_{k=0}^{2} u[2j + 2k]\, w[k] .
\end{aligned}
$$

Now remove the stride, keeping $u$ at full resolution, and use rate 2 in the next layer:

$$
y^{\text{atrous}}[i] = \sum_{k=0}^{2} u[i + 2k]\, w[k] \quad\Longrightarrow\quad y^{\text{atrous}}[2j] = y[j] .
$$

The atrous output contains the strided output at its even positions and fills in the odd positions too, at the cost of computing them. In a deep network, removing the stride of one layer requires dilating *every later layer* by the same factor, and the factors multiply when several strides are removed. DeepLab applies this to the last pooling layers of VGG16 or ResNet, reducing the downsampling from 32x to 8x [@chen2018deeplab]. The weights pretrained on ImageNet can be reused unchanged, because the dilation only spaces out the taps. The snippet checks both facts.

```python title="atrous.py"
import numpy as np

def corr1d(x, w, d=1):
    """'Valid' 1D cross-correlation with dilation d."""
    span = d * (len(w) - 1) + 1
    return np.array([np.dot(x[i:i + span:d], w) for i in range(len(x) - span + 1)])

x = np.arange(12, dtype=float) ** 2
w = np.array([1.0, -2.0, 1.0])                    # second difference
for d in [1, 2, 4]:
    w_holes = np.zeros(d * (len(w) - 1) + 1); w_holes[::d] = w   # insert d-1 zeros ("trous")
    same = np.allclose(corr1d(x, w, d), corr1d(x, w_holes))
    print(f"rate {d}: span {len(w_holes):2d} taps, 3 weights, equals zero-filled kernel: {same}")

# output stride: what atrous convolution buys. A stride-2 layer halves resolution;
# setting its stride to 1 and dilating every later 3-tap layer by 2 keeps it.
x = np.random.default_rng(1).standard_normal(64)
w1, w2 = np.array([1., 2., 1.]) / 4, np.array([1., 0., -1.])
y_strided = corr1d(corr1d(x, w1)[::2], w2)              # stride 2, then conv
y_atrous = corr1d(corr1d(x, w1), w2, d=2)                # no stride, dilated conv
print("strided:", y_strided.shape, " atrous:", y_atrous.shape,
      " atrous[::2] == strided:", np.allclose(y_atrous[::2], y_strided))
```

```text
rate 1: span  3 taps, 3 weights, equals zero-filled kernel: True
rate 2: span  5 taps, 3 weights, equals zero-filled kernel: True
rate 4: span  9 taps, 3 weights, equals zero-filled kernel: True
strided: (29,)  atrous: (58,)  atrous[::2] == strided: True
```

The convolution explorer below shows the same effect in 2D. Set the dilation to 2 and then 4 and watch the receptive field grow while the number of kernel weights stays at 9. Then compare a stride-2 layer with a dilated stride-1 layer and look at the output grid sizes.

::demo{id="conv-explorer"}

### ASPP and CRFs

Objects appear at many scales. **Atrous spatial pyramid pooling** (ASPP) applies several parallel atrous convolutions with different rates to the same feature map and fuses their outputs. The DeepLab paper's ASPP-L uses rates $\{6, 12, 18, 24\}$ [@chen2018deeplab]. To sharpen boundaries, the original DeepLab post-processes the score map with a fully connected conditional random field, which encourages pixels with similar colour and position to share labels. As reported by [@chen2018deeplab], the system reaches 79.7% mIoU on the PASCAL VOC 2012 test set. DeepLabv3 adds image-level features to ASPP and reports improvements over earlier versions *without* the CRF post-processing [@chen2017rethinking]. DeepLabv3+ adds a light decoder, reintroducing an encoder-decoder for sharper boundaries [@chen2018encoder]. In effect, the DeepLab line ended up combining atrous convolution with the U-Net idea.

> [!NOTE]
> Atrous convolution trades memory for resolution. A stride-8 ResNet keeps its last-stage feature maps 16 times larger in area than a stride-32 one, and those are the layers with the most channels. In practice this is why DeepLab-style models are often run with output stride 16 during training and 8 at test time [@chen2017rethinking].

## Mask R-CNN: instance segmentation

Semantic segmentation cannot tell two touching objects of the same class apart. Mask R-CNN [@he2017mask] takes the detection route instead. It extends Faster R-CNN with a third head, parallel to the classification and box heads, that predicts an $m \times m$ binary mask for each region of interest. The total loss per RoI is $L = L_{\text{cls}} + L_{\text{box}} + L_{\text{mask}}$.

Two design choices make it work.

**Decoupled masks.** The mask head outputs $K$ masks per RoI, one per class, each passed through a per-pixel sigmoid. $L_{\text{mask}}$ is the average binary cross-entropy on the mask of the *ground-truth* class only. Classes do not compete at the pixel level, and the classification head alone decides which mask to output. The authors report this decoupling as essential. A per-pixel softmax over classes, as in FCN, performed poorly for instance segmentation in their experiments [@he2017mask].

**RoIAlign.** RoI pooling (from [Fast R-CNN](/content/posts/object-detection-rcnn-to-detr)) quantises twice: the RoI's floating-point coordinates are rounded to the feature-map grid, and the RoI is divided into bins whose boundaries are rounded again. On a stride-16 feature map, rounding by up to half a cell is an error of up to 8 input pixels. That is harmless for classification but significant for a pixel mask. RoIAlign removes all rounding. It samples each bin at regularly spaced points, computes feature values there by **bilinear interpolation** from the four neighbouring grid cells, and then pools. For a sampling point at fractional position $(u, v)$ between grid cells $(u_0, v_0)$ and $(u_0 + 1, v_0 + 1)$, with $\alpha = u - u_0$ and $\beta = v - v_0$:

$$
f(u, v) = (1 - \alpha)(1 - \beta) f_{u_0, v_0} + \alpha (1 - \beta) f_{u_0 + 1, v_0} + (1 - \alpha)\beta f_{u_0, v_0 + 1} + \alpha \beta f_{u_0 + 1, v_0 + 1} .
$$

This is differentiable in the features, so gradients flow back into the backbone as before. As reported by [@he2017mask], this "seemingly minor change" improves mask accuracy by a relative 10% to 50%, with larger gains under stricter localisation metrics. Mask R-CNN runs at 5 frames per second, and with ResNet-101-FPN reaches 35.7 mask AP on COCO test-dev, ahead of the COCO 2015 and 2016 challenge winners [@he2017mask].

## Measuring segmentation

### Pixel accuracy, mIoU and friends

Accumulate a confusion matrix $n \in \mathbb{N}^{K \times K}$ over the whole evaluation set, where $n_{ij}$ counts pixels of true class $i$ predicted as class $j$. Let $t_i = \sum_j n_{ij}$ be the number of pixels of class $i$. FCN reports four metrics built from it [@long2015fully]:

$$
\begin{aligned}
\text{pixel accuracy} &= \frac{\sum_i n_{ii}}{\sum_i t_i}, \qquad
\text{mean accuracy} = \frac{1}{K} \sum_i \frac{n_{ii}}{t_i}, \\
\text{mean IoU} &= \frac{1}{K} \sum_i \frac{n_{ii}}{t_i + \sum_j n_{ji} - n_{ii}}, \qquad
\text{frequency-weighted IoU} = \frac{1}{\sum_k t_k} \sum_i t_i\, \frac{n_{ii}}{t_i + \sum_j n_{ji} - n_{ii}} .
\end{aligned}
$$

The IoU denominator is the union: pixels that truly are class $i$ ($t_i$), plus pixels predicted as $i$ ($\sum_j n_{ji}$), minus the overlap counted twice. **mIoU** is the standard headline metric for semantic segmentation on PASCAL VOC and Cityscapes [@cordts2016cityscapes]. Two conventions matter. The matrix is accumulated over the *whole dataset* before dividing, rather than averaging per-image IoUs. And pixels marked "void" or "ignore" in the ground truth are excluded.

```python title="seg_metrics.py"
import numpy as np
rng = np.random.default_rng(0)

def confusion(gt, pred, K, ignore=255):
    """K x K matrix: rows = ground truth class, columns = predicted class."""
    keep = gt != ignore
    return np.bincount(K * gt[keep] + pred[keep], minlength=K * K).reshape(K, K)

def seg_metrics(n):
    tp = np.diag(n).astype(float)
    gt_count, pred_count = n.sum(1), n.sum(0)
    iou = tp / (gt_count + pred_count - tp)
    return {"pixel_acc": tp.sum() / n.sum(),
            "mean_acc": np.mean(tp / gt_count),
            "per_class_IoU": np.round(iou, 3),
            "mIoU": iou.mean(),
            "fwIoU": np.sum(gt_count / n.sum() * iou)}

# 3 classes on a 100 x 100 label map: background (90%), road (9%), pole (1%)
gt = np.zeros((100, 100), int); gt[:, 90:99] = 1; gt[:, 99] = 2
gt[0, :5] = 255                                   # a few "void" pixels, ignored
lazy = np.where(gt == 255, 255, 0)                # predicts background everywhere
noisy = gt.copy(); flip = rng.random(gt.shape) < 0.1
noisy[flip & (gt != 255)] = rng.integers(0, 3, (flip & (gt != 255)).sum())
for name, pred in [("all-background", lazy), ("10% noise", noisy)]:
    pred = np.where(pred == 255, 0, pred)
    m = seg_metrics(confusion(gt, pred, 3))
    print(f"{name}: pixel acc {m['pixel_acc']:.3f}, mean acc {m['mean_acc']:.3f}, "
          f"IoU per class {m['per_class_IoU']}, mIoU {m['mIoU']:.3f}, fwIoU {m['fwIoU']:.3f}")

iou = np.linspace(0.1, 0.9, 5)
print("IoU :", iou, "\nDice:", np.round(2 * iou / (1 + iou), 3))
```

```text
all-background: pixel acc 0.900, mean acc 0.333, IoU per class [0.9 0.  0. ], mIoU 0.300, fwIoU 0.810
10% noise: pixel acc 0.934, mean acc 0.938, IoU per class [0.931 0.694 0.222], mIoU 0.616, fwIoU 0.903
IoU : [0.1 0.3 0.5 0.7 0.9] 
Dice: [0.182 0.462 0.667 0.824 0.947]
```

A model that predicts "background" everywhere gets 90% pixel accuracy on this synthetic map and 81% frequency-weighted IoU, but only 30% mIoU. Pixel accuracy and fwIoU are dominated by large classes, while mIoU gives the rare pole class the same weight as the background. The noisy predictor shows the other side. Even 10% random label noise destroys most of the 1-pixel-wide pole class (IoU 0.22), because each wrong pixel enlarges the union of a small class a lot.

### Dice and the IoU relationship

Medical imaging often reports the **Dice coefficient** $D = 2|A \cap B| / (|A| + |B|)$ instead, and V-Net popularised a differentiable version as a training loss for imbalanced volumes [@milletari2016vnet]. Dice and IoU ($J$) are monotone functions of each other. Write $I = |A \cap B|$ and $U = |A \cup B| = |A| + |B| - I$:

$$
D = \frac{2I}{|A| + |B|} = \frac{2I}{U + I} = \frac{2 I / U}{1 + I / U} = \frac{2J}{1 + J}, \qquad J = \frac{D}{2 - D} .
$$

They rank any two predictions *for the same image* identically, but Dice is always at least as large as IoU (last line of the output above), so the two numbers are not interchangeable in tables. Averaged over a dataset, the two can rank models differently, because the transform is nonlinear.

### Instance and panoptic metrics

Instance segmentation reuses the COCO detection protocol of the [detection survey](/content/posts/object-detection-rcnn-to-detr), with mask IoU in place of box IoU: AP is averaged over IoU thresholds 0.50 to 0.95. Panoptic segmentation uses **panoptic quality** [@kirillov2019panoptic]. Predicted and true segments of the same class are matched if their IoU exceeds 0.5. Because segments in a panoptic output do not overlap, this matching is provably unique. Per class, with matched pairs $\mathit{TP}$, unmatched predictions $\mathit{FP}$ and unmatched ground truths $\mathit{FN}$:

$$
\mathrm{PQ} = \frac{\sum_{(p, g) \in \mathit{TP}} \operatorname{IoU}(p, g)}{|\mathit{TP}| + \tfrac12 |\mathit{FP}| + \tfrac12 |\mathit{FN}|}
= \underbrace{\frac{\sum_{(p, g) \in \mathit{TP}} \operatorname{IoU}(p, g)}{|\mathit{TP}|}}_{\text{segmentation quality}} \times \underbrace{\frac{|\mathit{TP}|}{|\mathit{TP}| + \tfrac12 |\mathit{FP}| + \tfrac12 |\mathit{FN}|}}_{\text{recognition quality}} .
$$

Because PQ is averaged over classes rather than over segments, frequent classes do not dominate it. It factors into how well matched segments overlap and an F1-like detection score.

## Segment Anything: promptable segmentation

All the models above are trained for a fixed label set on one dataset. Segment Anything (SAM) [@kirillov2023segment] reframes the task. Given an image and a **prompt** (points, a box, a rough mask or, experimentally, text), return a valid mask for the object the prompt refers to. A single point on a shirt is ambiguous, since it could mean the shirt or the person, so SAM predicts multiple masks per prompt with a confidence for each.

The architecture is split for interactivity. A heavyweight image encoder, an MAE-pretrained [@he2021masked] Vision Transformer (see the [ViT notes](/content/posts/vision-transformer-paper-notes)), computes an image embedding once. A light prompt encoder and mask decoder then turn each prompt into masks in about 50 ms in a web browser, as reported by [@kirillov2023segment]. Training data came from a "data engine" in which model-assisted annotation and later fully automatic mask generation produced **SA-1B**: over 1 billion masks on 11 million licensed, privacy-respecting images, which the authors report as 400 times more masks than any previous segmentation dataset.

The authors evaluate SAM mainly by zero-shot transfer to tasks it was not trained for, such as edge detection, object proposals and instance segmentation from detector boxes. They also list its limitations explicitly. It can miss fine structures and hallucinate small disconnected components. Its boundaries are less crisp than those of methods that "zoom in". It is not real-time end-to-end with the heavy encoder. And the authors note that it is not obvious how to turn semantic or panoptic segmentation into simple prompts [@kirillov2023segment]. SAM is a class-agnostic mask generator, not a replacement for a trained semantic segmenter.

A parallel trend unifies the three tasks in one architecture. Mask2Former predicts a set of masks with a Transformer decoder that uses masked cross-attention, in the style of [DETR](/content/posts/object-detection-rcnn-to-detr), and its authors report outperforming specialised architectures on panoptic, instance and semantic benchmarks [@cheng2022masked].

> [!NOTE]
> **Commentary.** Read in order, these papers revisit the same trade-off between resolution and context. FCN and U-Net recover resolution through skips. DeepLab avoids losing it, then adds a decoder anyway. Mask R-CNN sidesteps it by working at a fixed resolution inside each box. Mask2Former and SAM treat segments as set elements predicted by attention. This framing is an editorial summary, not a claim from the cited papers.

## Pitfalls

- **Reporting pixel accuracy on imbalanced data.** As the example shows, it can reward a model that ignores rare classes. Report per-class IoU alongside mIoU.
- **Per-image versus dataset mIoU.** Averaging per-image IoUs and accumulating a dataset confusion matrix give different numbers, especially when classes are absent from some images.
- **Ignore labels.** Forgetting to mask void or boundary pixels (label 255 in PASCAL VOC) both distorts metrics and trains the model on ambiguous pixels.
- **Checkerboard artefacts and misalignment.** Upsampling with transposed convolutions whose kernel size is not divisible by the stride can produce uneven overlap patterns. Mismatched padding conventions misalign skip connections by a pixel, which matters in U-Net-style concatenation (see the warning about stride and output size in the [convolutions post](/content/posts/convolutions-from-scratch)).
- **Resolution at evaluation.** Many benchmarks evaluate at original resolution. Predicting at reduced resolution and upsampling the labels with nearest-neighbour interpolation loses thin structures.
- **Treating SAM as semantic segmentation.** SAM returns masks without class labels unless combined with a classifier or detector.

## Key takeaways

- Segmentation needs semantics (from deep, downsampled features) and localisation (from shallow, high-resolution ones). Every architecture here is a way of combining the two.
- **FCN** convolutionalises classifiers and fuses coarse and fine score maps. **U-Net** concatenates encoder features into a symmetric decoder and trains well from very few images.
- **Atrous convolution** removes downsampling without shrinking receptive fields. A strided layer followed by a filter equals the even samples of an unstrided layer followed by a rate-2 filter. **ASPP** combines several rates.
- **Mask R-CNN** adds a per-class sigmoid mask head to Faster R-CNN. **RoIAlign** replaces quantised RoI pooling with bilinear sampling, which matters a lot for pixel-accurate masks.
- **mIoU** (from a dataset-level confusion matrix), **Dice** ($D = 2J/(1+J)$), mask AP and **PQ** measure different things. Pixel accuracy is easily dominated by large classes.
- **SAM** turns segmentation into a promptable, class-agnostic task trained on over 1 billion masks, with documented limitations on fine structures and semantics.

## Further reading

- Long, Shelhamer and Darrell, *Fully Convolutional Networks for Semantic Segmentation* [@long2015fully].
- Ronneberger, Fischer and Brox, *U-Net* [@ronneberger2015unet]; Milletari et al., *V-Net* [@milletari2016vnet].
- Chen et al., *DeepLab* [@chen2018deeplab], *DeepLabv3* [@chen2017rethinking] and *DeepLabv3+* [@chen2018encoder]; Yu and Koltun on dilated convolutions [@yu2016multiscale].
- He et al., *Mask R-CNN* [@he2017mask]; Kirillov et al., *Panoptic Segmentation* [@kirillov2019panoptic].
- Cheng et al., *Mask2Former* [@cheng2022masked]; Kirillov et al., *Segment Anything* [@kirillov2023segment].
- Cordts et al., *The Cityscapes Dataset* [@cordts2016cityscapes], a standard benchmark for urban scene segmentation.
