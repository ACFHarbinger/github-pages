---
title: "Object Detection: From R-CNN to YOLO to DETR"
date: "2026-12-02"
category: "Computer Vision"
tags: ["Computer Vision", "Deep Learning", "Evaluation", "Transformers"]
excerpt: "A survey of deep object detection: two-stage detectors from R-CNN to Faster R-CNN, one-stage detectors from YOLO and SSD to RetinaNet's focal loss, anchors, NMS, IoU and mAP, and DETR's set prediction with Hungarian matching."
status: published
series: computer-vision-2d
seriesOrder: 3
bibliography: ["computer-vision-2d.bib"]
kind: survey
difficulty: intermediate
---

## The detection problem

Image classification asks *what* is in a picture. Object detection asks *what* and *where*, for every object. The output is a set of variable size, each element a class label $c$, a confidence score $s$ and an axis-aligned box $b = (x_1, y_1, x_2, y_2)$. This changes the problem in three ways:

1. **Unknown cardinality.** An image may contain zero objects or fifty. A network with a fixed output shape has to represent a set of any size.
2. **Localisation and classification at once.** The detector must find boxes that hug the object and must also say what is inside them.
3. **Duplicates.** Nearby candidate boxes all see the same object, and a naive detector reports it many times.

The history of deep detectors from 2014 to 2020 can be read as a series of answers to these three problems. *Two-stage* detectors propose candidate regions and then classify each one. *One-stage* detectors predict classes and boxes densely over a grid of positions in a single pass. *Set-prediction* detectors (DETR) output a fixed-size set and learn, through a matching loss, to leave unused slots empty. This post covers each family, the shared machinery (IoU, anchors, box parameterisation, NMS), and how detectors are evaluated, with small NumPy implementations of the evaluation pieces.

It assumes familiarity with convolutional backbones. The [convolutions post](/content/posts/convolutions-from-scratch) and [ResNet notes](/content/posts/resnet-paper-notes) cover them.

## Shared machinery

### Intersection over union

> [!DEFINITION]
> The **intersection over union** of two boxes $A$ and $B$ is
> $$\operatorname{IoU}(A, B) = \frac{|A \cap B|}{|A \cup B|} = \frac{|A \cap B|}{|A| + |B| - |A \cap B|} \in [0, 1].$$
> For axis-aligned boxes the intersection is the box $[\max(x_1^A, x_1^B), \min(x_2^A, x_2^B)] \times [\max(y_1^A, y_1^B), \min(y_2^A, y_2^B)]$, with zero area if either side is negative.

IoU is scale-invariant: scaling both boxes by the same factor leaves it unchanged. That is why it is used both to decide whether a detection is correct and to assign training targets. It has one awkward property as a training signal. When two boxes do not overlap, IoU is zero whatever their distance, so its gradient is zero too. The *generalised* IoU of Rezatofighi et al. subtracts a penalty based on the smallest box enclosing both, which keeps a useful signal for disjoint boxes [@rezatofighi2019generalized]. DETR uses it as part of its box loss.

### Non-maximum suppression

Most detectors produce many overlapping candidates per object. *Greedy non-maximum suppression* (NMS) removes duplicates: sort the boxes by score, keep the best one, discard every remaining box whose IoU with it exceeds a threshold, and repeat. R-CNN already used it [@girshick2014rich], and it remained standard in later two-stage and one-stage detectors.

```python title="iou_nms.py"
import numpy as np

def iou(a, b):
    """Boxes as (x1, y1, x2, y2). Works for one box vs. an array of boxes."""
    ix1, iy1 = np.maximum(a[0], b[..., 0]), np.maximum(a[1], b[..., 1])
    ix2, iy2 = np.minimum(a[2], b[..., 2]), np.minimum(a[3], b[..., 3])
    inter = np.clip(ix2 - ix1, 0, None) * np.clip(iy2 - iy1, 0, None)
    area = lambda r: (r[..., 2] - r[..., 0]) * (r[..., 3] - r[..., 1])
    return inter / (area(a) + area(b) - inter)

def nms(boxes, scores, thr=0.5):
    """Greedy non-maximum suppression. Returns indices of kept boxes."""
    order, keep = np.argsort(-scores), []
    while order.size:
        i, order = order[0], order[1:]
        keep.append(int(i))
        order = order[iou(boxes[i], boxes[order]) <= thr]   # drop heavy overlaps
    return keep

boxes = np.array([[10, 10, 50, 50], [12, 12, 52, 52], [30, 30, 70, 70],
                  [100, 100, 140, 150], [102, 98, 141, 148]], float)
scores = np.array([0.90, 0.85, 0.60, 0.80, 0.75])
print("IoU(box0, others):", np.round(iou(boxes[0], boxes[1:]), 3))
print("kept at thr=0.5:", nms(boxes, scores, 0.5))
print("kept at thr=0.1:", nms(boxes, scores, 0.1))
```

```text
IoU(box0, others): [0.822 0.143 0.    0.   ]
kept at thr=0.5: [0, 3, 2]
kept at thr=0.1: [0, 3]
```

Boxes 1 and 4 are near-duplicates of boxes 0 and 3 and are removed. Box 2 overlaps box 0 by only 0.143, and whether it survives depends on the threshold. That is NMS's weakness: two genuinely different objects that overlap heavily, such as people in a crowd, can be merged into one. DETR's set loss removes the need for NMS altogether.

### Anchors and box parameterisation

Regressing raw pixel coordinates is hard because objects vary in size by orders of magnitude. Detectors instead predict a box *relative to a reference box* $(x_a, y_a, w_a, h_a)$ (centre, width, height). This reference is called a proposal in R-CNN and an *anchor* or *default box* in later detectors. The parameterisation introduced in R-CNN and kept by Faster R-CNN is [@girshick2014rich; @ren2017faster]:

$$
t_x = \frac{x - x_a}{w_a}, \qquad t_y = \frac{y - y_a}{h_a}, \qquad t_w = \log \frac{w}{w_a}, \qquad t_h = \log \frac{h}{h_a} .
$$

Centre offsets are measured in units of the reference size, so a one-pixel error matters more for a small box. The log makes width and height ratios additive and keeps them positive after inversion, $w = w_a e^{t_w}$. The network regresses $(t_x, t_y, t_w, t_h)$, usually with a smooth-$L_1$ loss [@girshick2015fast].

An anchor is labelled positive if it overlaps a ground-truth box enough and negative if it overlaps none. The Region Proposal Network (RPN) of Faster R-CNN uses IoU above 0.7 for positives and below 0.3 for negatives [@ren2017faster]. RetinaNet uses 0.5 and $[0, 0.4)$ [@lin2017focal]. These thresholds and the anchor shapes are hand-designed hyperparameters, which is one of the things DETR set out to remove.

## Two-stage detectors

### R-CNN: regions with CNN features

R-CNN [@girshick2014rich] applied an ImageNet-pretrained CNN to object detection with a simple pipeline:

1. Generate about 2000 class-agnostic *region proposals* per image with selective search, a bottom-up grouping method.
2. Warp each proposal to a fixed size and run the CNN on it to get a feature vector.
3. Score every feature vector with one linear SVM per class, then apply NMS per class.
4. Refine the box with a class-specific linear bounding-box regressor.

The other idea in the paper was transfer learning: pre-train on ImageNet classification, then fine-tune on the small detection dataset. As reported by [@girshick2014rich], R-CNN reached 53.3% mAP on PASCAL VOC 2012, more than 30% relative improvement over the previous best. The cost was speed. Every proposal got its own forward pass, which made training a multi-stage process with features cached to disk, and test time was measured in seconds per image.

### Fast R-CNN: share the computation

The proposals of one image overlap heavily, so most of R-CNN's computation is repeated. Fast R-CNN [@girshick2015fast], building on SPPnet's idea of pooling region features from one shared feature map, runs the CNN *once* on the whole image and pools a feature for each region with the **RoI pooling** layer: it divides each region's window on the feature map into a fixed $H \times W$ grid (for example $7 \times 7$) and max-pools each cell, producing a fixed-size feature regardless of the region's shape. Two sibling heads then output class probabilities over $K + 1$ classes (including background) and per-class box offsets, trained jointly with a multi-task loss

$$
L(p, u, t^u, v) = -\log p_u + \lambda\, [u \ge 1] \sum_{i \in \{x, y, w, h\}} \operatorname{smooth}_{L_1}(t^u_i - v_i),
$$

where $u$ is the true class, $v$ the regression target and the Iverson bracket $[u \ge 1]$ switches the box loss off for background regions. The smooth-$L_1$ function is $0.5 z^2$ for $|z| < 1$ and $|z| - 0.5$ otherwise, which is less sensitive to outliers than squared error. As reported by [@girshick2015fast], Fast R-CNN trains VGG16 9 times faster than R-CNN, is 213 times faster at test time, and reaches 66% mAP on VOC 2012 (against 62% for R-CNN in that comparison). Training is a single stage, with no SVMs and no feature cache. The proposals, though, still come from selective search running on the CPU, and that is now the bottleneck.

### Faster R-CNN: learn the proposals

Faster R-CNN [@ren2017faster] replaces selective search with a **Region Proposal Network** that shares the backbone's feature map. A small network slides over the feature map. At each position it considers $k$ anchors and predicts, for each, an objectness score and four box offsets. The paper uses 3 scales (box areas $128^2$, $256^2$ and $512^2$ pixels) and 3 aspect ratios (1:1, 1:2, 2:1), so $k = 9$. The RPN's top proposals are passed through RoI pooling to a Fast R-CNN head. Because the two networks share convolutions, proposals are nearly free.

As reported by [@ren2017faster], the full system with VGG-16 runs at 5 frames per second on a GPU and reaches 73.2% mAP on VOC 2007 test (trained on VOC 2007+2012) using 300 proposals per image. Later two-stage work added **Feature Pyramid Networks** [@lin2017feature], which give the RPN and RoI head features at several scales via a top-down path with lateral connections, and Mask R-CNN, which adds a mask branch (see the [segmentation post](/content/posts/semantic-and-instance-segmentation)).

## One-stage detectors

Two-stage detectors classify a few hundred well-chosen regions. One-stage detectors skip the proposal step and classify a dense, fixed set of locations directly. That is faster and simpler, but it creates a severe imbalance between foreground and background examples.

### YOLO: detection as one regression

YOLO ("You Only Look Once") [@redmon2016you] divides the input image into an $S \times S$ grid. Each cell predicts $B$ boxes, each with a confidence, plus one set of $C$ class probabilities shared by the cell. The confidence is trained to equal $\Pr(\text{object}) \cdot \operatorname{IoU}^{\text{truth}}_{\text{pred}}$. For PASCAL VOC the paper uses $S = 7$, $B = 2$ and $C = 20$, so the network's output is a tensor of shape

$$
S \times S \times (5B + C) = 7 \times 7 \times 30 .
$$

The loss is a sum of squared errors. It up-weights coordinate errors ($\lambda_{\text{coord}} = 5$), down-weights confidence errors in empty cells ($\lambda_{\text{noobj}} = 0.5$), and regresses square roots of width and height so that errors count more for small boxes [@redmon2016you].

As reported by [@redmon2016you], the base model runs at 45 frames per second and a smaller *Fast YOLO* at 155, with 63.4% mAP on VOC 2007 for the base model. The authors note the trade-off themselves. YOLO makes more localisation errors than Fast R-CNN but fewer background false positives, because it sees the whole image. Its grid also imposes strong spatial constraints: each cell predicts only two boxes and one class, so small objects that appear in groups, such as flocks of birds, are hard for it.

### SSD: multi-scale default boxes

SSD [@liu2016ssd] keeps the single pass but restores two ideas from two-stage detectors: reference boxes of several aspect ratios at every location, and predictions from several feature maps of different resolution. Early, high-resolution maps handle small objects and late, coarse maps handle large ones. For a $300 \times 300$ input this produces 8732 default boxes per class. Most default boxes are negatives, and SSD keeps the training signal balanced by *hard negative mining*: it keeps only the highest-loss negatives, at most three per positive. As reported by [@liu2016ssd], SSD300 reaches 74.3% mAP on VOC 2007 test at 59 frames per second on a Titan X, and SSD512 reaches 76.9%.

### RetinaNet and the focal loss

Lin et al. asked why one-stage detectors still trailed two-stage ones in accuracy. Their answer: the **extreme foreground-background imbalance** of dense detection [@lin2017focal]. A dense detector evaluates on the order of $10^5$ anchors per image, and almost all of them are easy background. Each easy negative contributes a small loss, but there are so many that together they dominate the gradient. Two-stage detectors avoid this because the proposal stage already filters out most background. One-stage detectors had relied on heuristics such as hard negative mining.

Write $p \in [0, 1]$ for the predicted probability of the positive class and $y \in \{0, 1\}$ for the label. Define $p_t = p$ if $y = 1$ and $p_t = 1 - p$ otherwise, so that $p_t$ is the probability assigned to the correct answer. Binary cross-entropy is then $\mathrm{CE}(p_t) = -\log p_t$.

> [!DEFINITION]
> The **focal loss** with focusing parameter $\gamma \ge 0$ and class weight $\alpha_t$ is
> $$\mathrm{FL}(p_t) = -\alpha_t (1 - p_t)^{\gamma} \log p_t .$$

The modulating factor $(1 - p_t)^\gamma$ goes to zero for well-classified examples ($p_t \to 1$) and stays near 1 for misclassified ones. Dividing the two losses (ignoring $\alpha_t$) gives the down-weighting directly:

$$
\begin{aligned}
\frac{\mathrm{CE}(p_t)}{\mathrm{FL}(p_t)} &= \frac{-\log p_t}{-(1 - p_t)^{\gamma} \log p_t} = (1 - p_t)^{-\gamma}, \\
\gamma = 2,\; p_t = 0.9 &\;\Rightarrow\; (0.1)^{-2} = 100, \qquad
\gamma = 2,\; p_t = 0.99 \;\Rightarrow\; (0.01)^{-2} = 10^4 .
\end{aligned}
$$

The first value matches the paper's own example: with $\gamma = 2$, an example with $p_t = 0.9$ has 100 times lower loss than under cross-entropy [@lin2017focal]. The paper reports $\gamma = 2$ and $\alpha = 0.25$ as the best setting. It also initialises the classifier bias so that every anchor starts with foreground probability $\pi = 0.01$, which prevents the many background anchors from producing a large, destabilising loss in the first iterations.

```python title="focal_loss.py"
import numpy as np

def ce(pt):            return -np.log(pt)
def focal(pt, g=2.0):  return -(1 - pt) ** g * np.log(pt)
for pt in [0.1, 0.5, 0.9, 0.99]:
    print(f"p_t={pt:4.2f}  CE={ce(pt):.4f}  FL={focal(pt):.6f}  CE/FL={ce(pt)/focal(pt):8.1f}")

# 100,000 easy negatives (p_t = 0.99) versus 100 hard positives (p_t = 0.3)
for name, f in [("CE", ce), ("FL", focal)]:
    easy, hard = 1e5 * f(0.99), 1e2 * f(0.3)
    print(f"{name}: easy-negative share of total loss = {easy / (easy + hard):.3f}")
```

```text
p_t=0.10  CE=2.3026  FL=1.865094  CE/FL=     1.2
p_t=0.50  CE=0.6931  FL=0.173287  CE/FL=     4.0
p_t=0.90  CE=0.1054  FL=0.001054  CE/FL=   100.0
p_t=0.99  CE=0.0101  FL=0.000001  CE/FL= 10000.0
CE: easy-negative share of total loss = 0.893
FL: easy-negative share of total loss = 0.002
```

In this synthetic example, $10^5$ easy negatives make up 89% of the cross-entropy loss although each is classified with 99% confidence. Under the focal loss their share drops to 0.2%. RetinaNet itself is a plain design: a ResNet-FPN backbone with 9 anchors per position on each pyramid level and small classification and box subnetworks. As reported by [@lin2017focal], the best model (ResNet-101-FPN) reaches 39.1 AP on COCO test-dev, which the authors report as surpassing the two-stage detectors of the time.

## Evaluation: precision, recall and mAP

A detection counts as a **true positive** if its IoU with an unmatched ground-truth box of the same class reaches a threshold. Each ground-truth box can be matched once, so duplicates count as false positives. PASCAL VOC set the threshold at 0.5, deliberately low to allow for imprecise annotations [@everingham2010pascal]. Sorting detections of one class by score and sweeping a cut-off gives a precision-recall curve. *Average precision* (AP) summarises it, and *mAP* averages AP over classes. The details matter, because three definitions are in common use:

- **VOC 2007 (11-point).** AP is the mean of the *interpolated* precision $p_{\text{interp}}(r) = \max_{r' \ge r} p(r')$ at the eleven recalls $r \in \{0, 0.1, \dots, 1\}$ [@everingham2010pascal].
- **VOC 2010 onward (all points).** The interpolated curve is integrated at every recall where it changes. The challenge organisers say the 11-point sampling was too crude to discriminate between methods at low AP [@everingham2015pascal].
- **COCO.** Interpolated precision is sampled at 101 recall points ($0, 0.01, \dots, 1$) and AP is additionally *averaged over ten IoU thresholds* $0.50, 0.55, \dots, 0.95$, with up to 100 detections per image. COCO also reports $\text{AP}_{50}$ and $\text{AP}_{75}$ at single thresholds, and $\text{AP}_S$, $\text{AP}_M$, $\text{AP}_L$ for objects with area below $32^2$, between $32^2$ and $96^2$, and above $96^2$ pixels. These settings are defined in the official evaluation code [@cocoapi2015]. In COCO papers, "AP" means this averaged quantity, which some papers write as mAP@[.5, .95] [@ren2017faster]. The dataset itself has 2.5 million labelled instances of 91 object types in 328k images [@lin2014microsoft].

```python title="average_precision.py"
import numpy as np

def pr_curve(scores, is_tp, n_gt):
    order = np.argsort(-scores)
    tp = np.cumsum(is_tp[order]); fp = np.cumsum(~is_tp[order])
    return tp / n_gt, tp / (tp + fp)                     # recall, precision

def ap_interp(rec, prec, points):
    """Mean of interpolated precision p_interp(r) = max_{r' >= r} p(r') at given recalls."""
    return np.mean([prec[rec >= r].max() if np.any(rec >= r) else 0.0 for r in points])

def ap_all_points(rec, prec):
    """Area under the interpolated (monotone) PR curve, VOC2010+ style."""
    r = np.concatenate([[0], rec, [1]]); p = np.concatenate([[0], prec, [0]])
    p = np.maximum.accumulate(p[::-1])[::-1]            # make precision non-increasing
    idx = np.where(r[1:] != r[:-1])[0]
    return np.sum((r[idx + 1] - r[idx]) * p[idx + 1])

# 10 detections of one class, 6 ground-truth objects; TP/FP already decided at IoU >= 0.5
scores = np.array([.95, .91, .88, .80, .74, .62, .55, .43, .31, .20])
is_tp  = np.array([1, 1, 0, 1, 0, 1, 0, 0, 1, 0], bool)
rec, prec = pr_curve(scores, is_tp, n_gt=6)
print("recall   :", np.round(rec, 2))
print("precision:", np.round(prec, 2))
print(f"11-point AP (VOC2007) : {ap_interp(rec, prec, np.linspace(0, 1, 11)):.4f}")
print(f"101-point AP (COCO)   : {ap_interp(rec, prec, np.linspace(0, 1, 101)):.4f}")
print(f"all-point AP (VOC2010): {ap_all_points(rec, prec):.4f}")
```

```text
recall   : [0.17 0.33 0.33 0.5  0.5  0.67 0.67 0.67 0.83 0.83]
precision: [1.   1.   0.67 0.75 0.6  0.67 0.57 0.5  0.56 0.5 ]
11-point AP (VOC2007) : 0.6616
101-point AP (COCO)   : 0.6620
all-point AP (VOC2010): 0.6620
```

The detector never finds the sixth object, so recall stops at $5/6$. The three definitions agree closely on this toy curve and diverge more on real, jagged ones. COCO's averaging over IoU thresholds is a much larger change than the recall sampling: roughly right boxes score well at IoU 0.5 and poorly at 0.95, so COCO AP rewards precise localisation, and VOC and COCO numbers cannot be compared.

> [!WARNING]
> mAP is not a single metric. Before comparing two numbers, check the dataset split (VOC 2007 test vs 2012 test, COCO val vs test-dev), the IoU threshold or range, the AP interpolation and the maximum number of detections per image. Several of the papers below report on different splits.

## DETR: detection as set prediction

DETR (DEtection TRansformer) [@carion2020end] removes anchors, proposal heuristics and NMS. A CNN backbone produces a feature map. A Transformer encoder applies self-attention across all spatial positions. A Transformer decoder takes a fixed set of $N$ learned embeddings called **object queries** and outputs $N$ predictions in parallel, each a class distribution over $C + 1$ labels (the extra label $\varnothing$ means "no object") and a box $\hat b \in [0, 1]^4$ given as normalised centre, height and width. The published models use $N = 100$, well above the number of objects in a typical COCO image. Self-attention between queries lets the predictions coordinate with each other, so they can avoid duplicating an object without NMS. The [Transformer notes](/content/posts/transformer-paper-notes) cover the encoder-decoder, and the [linear programming post](/content/posts/linear-programming-and-simplex) is relevant for the assignment problem below.

### Bipartite matching

To train on a set, DETR first decides which prediction is responsible for which object. Pad the ground-truth set $y$ with $\varnothing$ to size $N$ and search over permutations $\sigma \in \mathfrak{S}_N$ of the predictions:

$$
\hat\sigma = \operatorname*{arg\,min}_{\sigma \in \mathfrak{S}_N} \sum_{i=1}^{N} \mathcal{L}_{\text{match}}\big(y_i, \hat y_{\sigma(i)}\big),
$$

$$
\mathcal{L}_{\text{match}}\big(y_i, \hat y_{\sigma(i)}\big) = -\mathbf{1}_{\{c_i \ne \varnothing\}}\, \hat p_{\sigma(i)}(c_i) + \mathbf{1}_{\{c_i \ne \varnothing\}}\, \mathcal{L}_{\text{box}}\big(b_i, \hat b_{\sigma(i)}\big) .
$$

This is a linear assignment problem, solved exactly in polynomial time by the Hungarian algorithm [@kuhn1955hungarian]. Padded $\varnothing$ entries cost nothing to match, so the matching is driven by the real objects. Note that the matching cost uses the class *probability* $\hat p$, not its logarithm. The authors state that this makes the class term commensurable with the box term and that it worked better empirically [@carion2020end].

Given the matching, the **Hungarian loss** is the usual detection loss on matched pairs:

$$
\mathcal{L}_{\text{Hungarian}}(y, \hat y) = \sum_{i=1}^{N} \Big[ -\log \hat p_{\hat\sigma(i)}(c_i) + \mathbf{1}_{\{c_i \ne \varnothing\}}\, \mathcal{L}_{\text{box}}\big(b_i, \hat b_{\hat\sigma(i)}\big) \Big],
$$

with the log-probability term down-weighted by a factor of 10 when $c_i = \varnothing$, for class balance. The box loss is $\mathcal{L}_{\text{box}} = \lambda_{\text{iou}} \mathcal{L}_{\text{GIoU}} + \lambda_{L_1} \lVert b_i - \hat b_{\sigma(i)} \rVert_1$. The $L_1$ term alone would weight large boxes more than small ones, and the scale-invariant GIoU term compensates [@carion2020end; @rezatofighi2019generalized].

The snippet below builds the matching cost for two objects and four query slots, using only the $L_1$ part of the box cost for brevity. It solves the assignment by brute force over permutations, which is fine for four slots. Real implementations use an $O(N^3)$ version of the Hungarian algorithm or a related shortest-augmenting-path solver.

```python title="set_matching.py"
import numpy as np
from itertools import permutations

def l1(a, b): return np.abs(a - b).sum()
gt_cls = [2, 0]                                          # two objects, classes 2 and 0
gt_box = np.array([[.30, .40, .20, .30], [.70, .60, .25, .20]])   # (cx, cy, w, h)
prob = np.array([[.10, .10, .70, .10],                  # 4 query slots x (3 classes + "no object")
                 [.60, .10, .10, .20],
                 [.05, .05, .05, .85],
                 [.20, .10, .50, .20]])
pred_box = np.array([[.31, .41, .22, .28], [.69, .62, .24, .21],
                     [.50, .50, .10, .10], [.33, .38, .18, .33]])
# cost[i, j] = -p_j(c_i) + L1(b_i, b_j); objects padded with "no object" cost 0
cost = np.array([[-prob[j, c] + l1(gt_box[i], pred_box[j]) for j in range(4)]
                 for i, c in enumerate(gt_cls)])
best = min(permutations(range(4), 2), key=lambda s: sum(cost[i, j] for i, j in enumerate(s)))
print("cost matrix:\n", np.round(cost, 3))
print("object -> query:", dict(enumerate(best)), " (queries left over predict 'no object')")
```

```text
cost matrix:
 [[-0.64  0.64  0.55 -0.4 ]
 [ 0.59 -0.55  0.5   0.59]]
object -> query: {0: 0, 1: 1}  (queries left over predict 'no object')
```

Query 3 is also a fair candidate for object 0 (cost $-0.40$), but query 0 is better (cost $-0.64$). With one-to-one matching, query 3 is assigned to $\varnothing$, and the loss pushes it towards "no object". That is how a set loss suppresses duplicates during training instead of after inference.

### Reported results and limitations

As reported by [@carion2020end], DETR with a ResNet-50 backbone (41.3M parameters, 6 encoder and 6 decoder layers) reaches 42.0 AP on COCO validation, matching a tuned Faster R-CNN-FPN baseline with a similar parameter count, and runs at 28 frames per second. The comparison by object size is uneven: DETR is better on large objects ($\text{AP}_L$ +7.8) and worse on small ones ($\text{AP}_S$ −5.5), which the authors attribute to global attention over a single low-resolution feature map. Training is also long: 500 epochs for the main results, against 109 epochs for the longest (9x) Faster R-CNN schedule in the paper's comparison.

Deformable DETR addresses both problems. Each query attends only to a small set of sampling points around a reference point, across several feature levels. Its authors report better accuracy than DETR, especially on small objects, with 10 times fewer training epochs [@zhu2021deformable].

## The families side by side

| Family | Candidates | Duplicate handling | Strength | Weakness |
| --- | --- | --- | --- | --- |
| Two-stage (Faster R-CNN) | ~300 learned proposals, refined | NMS | accurate localisation, small objects via FPN | more components, slower |
| One-stage (YOLO, SSD, RetinaNet) | dense grid or anchors, ~$10^4$–$10^5$ | NMS | fast, simple | foreground-background imbalance (focal loss) |
| Set prediction (DETR) | $N$ learned queries | one-to-one matching in the loss | no anchors or NMS, global reasoning | slow training, small objects (original version) |

> [!NOTE]
> **Commentary.** The three families differ mainly in *how targets are assigned* during training. Two-stage and anchor-based detectors assign targets with IoU thresholds, a many-to-one rule that produces duplicates, which NMS then removes. DETR assigns targets one-to-one by optimisation, so duplicates are penalised during training. Reading a new detector paper, the first question worth asking is how it assigns targets. This is a reading of the papers above, not a claim made by any one of them.

## Pitfalls

- **Comparing mAP across protocols.** VOC mAP at IoU 0.5 and COCO AP over $[0.5, 0.95]$ differ substantially for the same detector. Splits differ too (VOC 2007 test, COCO val, COCO test-dev).
- **Box conventions.** Corner format $(x_1, y_1, x_2, y_2)$ versus centre format $(c_x, c_y, w, h)$, pixel versus normalised coordinates, and whether $x_2$ is inclusive (VOC-era code often added 1 to widths). Mixing them gives silently wrong IoUs.
- **NMS threshold tuning.** Low thresholds merge distinct overlapping objects. High thresholds leave duplicates. The best value depends on how crowded the dataset is.
- **Anchor mismatch.** An object that no anchor matches above the positive IoU threshold provides no positive training signal.
- **Speed claims.** Frames per second depend on GPU, input size, batch size and whether proposal generation or NMS is counted. The Fast R-CNN timing, for example, excludes selective search [@girshick2015fast].

## Key takeaways

- Detection outputs a variable-size set of (class, score, box) triples. The design question is how a fixed-shape network represents such a set.
- **Two-stage** detectors went from per-region CNNs (R-CNN) to shared features with RoI pooling (Fast R-CNN) to learned anchor-based proposals (Faster R-CNN).
- **One-stage** detectors predict densely. YOLO uses a coarse grid, SSD adds multi-scale default boxes, and RetinaNet's focal loss $-\alpha_t (1 - p_t)^\gamma \log p_t$ fixes the imbalance that held them back.
- **IoU, NMS and AP** are the shared machinery. COCO AP averages over IoU thresholds $0.50{:}0.05{:}0.95$, so it rewards precise boxes far more than VOC's AP at 0.5.
- **DETR** treats detection as set prediction, assigning targets by Hungarian matching. This removes anchors and NMS, at the cost (in the original) of long training and weaker small-object accuracy.

## Further reading

- Girshick et al., *R-CNN* [@girshick2014rich]; Girshick, *Fast R-CNN* [@girshick2015fast]; Ren et al., *Faster R-CNN* [@ren2017faster].
- Redmon et al., *YOLO* [@redmon2016you]; Liu et al., *SSD* [@liu2016ssd]; Lin et al., *Focal Loss for Dense Object Detection* [@lin2017focal].
- Lin et al., *Feature Pyramid Networks* [@lin2017feature], the multi-scale backbone used by most later detectors.
- Lin et al., *Microsoft COCO* [@lin2014microsoft] and Everingham et al. on PASCAL VOC [@everingham2010pascal; @everingham2015pascal].
- Carion et al., *DETR* [@carion2020end] and Zhu et al., *Deformable DETR* [@zhu2021deformable].
- Kuhn, *The Hungarian method for the assignment problem* [@kuhn1955hungarian], the algorithm behind DETR's matching.
- Next in the series: [semantic and instance segmentation](/content/posts/semantic-and-instance-segmentation), which extends Faster R-CNN to masks, and the [Vision Transformer notes](/content/posts/vision-transformer-paper-notes). Detectors are also a common target of [adversarial examples](/content/posts/adversarial-examples-fgsm-pgd).
