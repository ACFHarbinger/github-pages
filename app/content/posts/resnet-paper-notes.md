---
title: "Deep Residual Learning (ResNet): Paper Notes"
date: "2026-12-02"
category: "Computer Vision"
tags: ["Computer Vision", "Deep Learning", "Paper Notes"]
excerpt: "Notes on He et al.'s residual networks: the degradation problem, the residual reformulation, identity versus projection shortcuts, bottleneck blocks, the reported ImageNet and CIFAR-10 results, and the identity-mappings follow-up."
status: published
series: computer-vision-2d
seriesOrder: 2
bibliography: ["computer-vision-2d.bib"]
kind: paper-notes
difficulty: intermediate
---

## The paper in one paragraph

*Deep Residual Learning for Image Recognition* by He, Zhang, Ren and Sun [@he2016deep] starts from an observation that should not happen: adding layers to a reasonably deep convolutional network can make its **training** error go up. The authors call this the *degradation problem*. Their fix is to let each small stack of layers learn a residual $F(x)$ and add the input back through a parameter-free *shortcut*, so the block outputs $F(x) + x$. With this change they train networks of 50, 101 and 152 layers on ImageNet and up to 1202 layers on CIFAR-10. As reported by [@he2016deep], an ensemble of residual nets reaches 3.57% top-5 error on the ImageNet test set and won first place in the ILSVRC 2015 classification task. A follow-up paper by the same authors analyses why identity shortcuts work and proposes the *pre-activation* block [@he2016identity].

These notes summarise both papers: the problem, the method and its equations, the architecture, the reported numbers, the limitations and what came after. Sections and callouts marked *Commentary* are interpretation rather than summary. The [convolutions post](/content/posts/convolutions-from-scratch) covers the layer arithmetic used below, and [why deep networks train](/content/posts/why-deep-networks-train) puts residual connections next to initialisation and normalisation.

## Problem: deeper plain networks train worse

By 2015 the trend was clear: VGG [@simonyan2014very] and GoogLeNet [@szegedy2014going] had shown that depth helps on ImageNet [@russakovsky2015imagenet]. The classic obstacle to depth, vanishing or exploding gradients, had been largely handled by careful initialisation [@he2015delving] and batch normalisation [@ioffe2015batch]. Yet when He et al. stacked more layers onto a *plain* network (convolutions, BN and ReLU, with no shortcuts) the deeper model did worse.

Their ImageNet comparison is between an 18-layer and a 34-layer plain network built from the same design rules. As reported in Table 2 of [@he2016deep], top-1 validation error (10-crop) is 27.94% for plain-18 and 28.54% for plain-34. More importantly, the training curves show that the 34-layer net has *higher training error* throughout training. That rules out overfitting as the explanation.

> [!NOTE]
> The authors argue that this is **not** vanishing gradients. The plain nets use BN, and they report checking that both forward activations and backward gradients have healthy norms. They describe it as an optimisation difficulty and conjecture that deep plain nets may have very slow convergence rates, leaving the cause open [@he2016deep].

The argument that the deeper net *should* do at least as well is a construction:

> [!DEFINITION]
> **Construction argument.** Take a trained shallow network and add layers that compute the identity. The deeper network then represents exactly the same function, so the best achievable training error of the deeper architecture is no higher than that of the shallow one.

The degradation result says SGD does not find that solution, or anything as good, in practice. The conclusion He et al. draw is that solvers may find it hard to approximate an identity map with a stack of nonlinear layers.

## Method: learn the residual

Let $H(x)$ be the mapping that a few stacked layers should compute. Instead of asking the layers for $H$ directly, ask them for the residual $F(x) := H(x) - x$ and add $x$ back:

$$
y = F(x, \{W_i\}) + x .
$$

Here $x$ and $y$ are the block's input and output, and $F$ is typically two $3 \times 3$ convolutions with BN and a ReLU between them. The addition is element-wise, channel by channel, and a ReLU is applied after it. If the identity is the right thing to do, the solver only has to push the weights of $F$ towards zero, which is much easier than fitting an identity with ReLU layers. The paper's own framing is *preconditioning*: if the optimal function is closer to the identity than to zero, it is easier to learn a perturbation from the identity than to learn the function from scratch [@he2016deep]. They support this with a measurement: the standard deviation of the residual branches' responses is generally small, and smaller in deeper ResNets (their Fig. 7).

The shortcut adds no parameters and no computation beyond the addition. This gives a clean experiment: a ResNet and its plain counterpart can have identical depth, width, parameters and FLOPs.

When the shapes of $x$ and $F(x)$ differ (more channels, smaller spatial size), the shortcut needs a projection $W_s$:

$$
y = F(x, \{W_i\}) + W_s\, x .
$$

He et al. note that a square $W_s$ could be used everywhere but report that identity is sufficient, so $W_s$ (a $1 \times 1$ convolution, strided where needed) is used only to match dimensions. A residual branch with a single linear layer, $y = W_1 x + x$, is just another linear layer, and they report no advantage from it.

### Three shortcut options

Where the number of channels increases, the paper compares three choices (Table 3 of [@he2016deep]):

| Option | Dimension-increasing shortcuts | Other shortcuts | Extra parameters |
| --- | --- | --- | --- |
| A | identity, zero-padded extra channels, stride 2 | identity | none |
| B | $1 \times 1$ projection | identity | a few |
| C | $1 \times 1$ projection | $1 \times 1$ projection | many |

For ResNet-34, as reported, top-1 errors are 25.03% (A), 24.52% (B) and 24.19% (C), against 28.54% for plain-34. The authors attribute B's edge over A to the zero-padded channels having no residual learning, and C's small edge to the thirteen extra projection layers. Since the differences are small, they conclude that projections are not essential for solving degradation and use option B for the deeper models.

## The architecture

All ImageNet ResNets share a stem and four stages. The stem is a $7 \times 7$, 64-channel, stride-2 convolution followed by $3 \times 3$ max pooling with stride 2, which turns a $224 \times 224$ crop into $56 \times 56$ maps. (The [convolutions post](/content/posts/convolutions-from-scratch) derives these sizes from the output-size formula.) Each later stage halves the resolution with a stride-2 convolution and doubles the channel count. This follows the VGG rule the paper quotes: same feature-map size means same number of filters, and halving the map doubles the filters, so the cost per layer stays roughly constant. The network ends with global average pooling and a 1000-way fully connected layer. Training uses SGD with mini-batch 256, learning rate 0.1 divided by 10 on plateaus, weight decay $10^{-4}$, momentum 0.9, BN after every convolution, and no dropout [@he2016deep].

### Basic and bottleneck blocks

ResNet-18 and ResNet-34 use the *basic* block: two $3 \times 3$ convolutions. ResNet-50, -101 and -152 use the *bottleneck* block: a $1 \times 1$ convolution that reduces channels by a factor of 4, a $3 \times 3$ convolution at the reduced width, and a $1 \times 1$ convolution that restores the width. The paper states that the bottleneck was adopted for training-time reasons and that the two designs in its Fig. 5 have similar time complexity [@he2016deep]. Counting weights confirms this for the pair shown there:

$$
\begin{aligned}
\text{basic (64-d)} &: \; 2 \cdot (3 \cdot 3 \cdot 64 \cdot 64) = 73{,}728, \\
\text{bottleneck (256-d)} &: \; 256 \cdot 64 + 3 \cdot 3 \cdot 64 \cdot 64 + 64 \cdot 256 = 69{,}632 .
\end{aligned}
$$

The bottleneck block carries 4 times as many channels on the shortcut at about the same cost. This is why the paper stresses identity shortcuts for bottlenecks: a projection shortcut from 256 to 256 channels would add $256^2 = 65{,}536$ weights per block, roughly doubling its size and time, as the authors point out.

### Worked example: parameters and FLOPs from the stage table

The stage table in the paper (Table 1) gives blocks per stage of $[2,2,2,2]$ for ResNet-18, $[3,4,6,3]$ for ResNet-34 and -50, $[3,4,23,3]$ for ResNet-101 and $[3,8,36,3]$ for ResNet-152, with base widths 64, 128, 256 and 512. The script below rebuilds every model from that table, counts convolution and fully connected weights (ignoring BN), and counts multiply-adds for a $224 \times 224$ input. It uses option-B projections on the first block of each stage that changes shape.

```python title="resnet_cost.py"
def conv(cin, cout, k, hw_out):
    """Return (weights, multiply-adds) of a bias-free k x k conv."""
    w = k * k * cin * cout
    return w, w * hw_out * hw_out

def resnet(blocks, bottleneck):
    P, M = 0, 0
    p, m = conv(3, 64, 7, 112); P += p; M += m          # conv1, stride 2
    cin, hw = 64, 56                                     # after 3x3 max pool
    for stage, (n, width) in enumerate(zip(blocks, [64, 128, 256, 512])):
        cout = 4 * width if bottleneck else width
        for b in range(n):
            if b == 0 and stage > 0:
                hw //= 2                                 # first block downsamples
            if bottleneck:
                layers = [(cin, width, 1), (width, width, 3), (width, cout, 1)]
            else:
                layers = [(cin, width, 3), (width, width, 3)]
            for ci, co, k in layers:
                p, m = conv(ci, co, k, hw); P += p; M += m
            if cin != cout:                              # projection shortcut (option B)
                p, m = conv(cin, cout, 1, hw); P += p; M += m
            cin = cout
    P += cin * 1000 + 1000; M += cin * 1000              # global pool + fc
    return P, M

for name, blocks, bn in [("ResNet-18", [2, 2, 2, 2], False), ("ResNet-34", [3, 4, 6, 3], False),
                         ("ResNet-50", [3, 4, 6, 3], True), ("ResNet-101", [3, 4, 23, 3], True),
                         ("ResNet-152", [3, 8, 36, 3], True)]:
    P, M = resnet(blocks, bn)
    print(f"{name:10s} params {P/1e6:5.1f}M   multiply-adds {M/1e9:5.2f}e9")

basic = 2 * 3 * 3 * 64 * 64
bottle = 256 * 64 + 3 * 3 * 64 * 64 + 64 * 256
print("basic block (64-d):", basic, " bottleneck (256-d):", bottle,
      " bottleneck + projection shortcut:", bottle + 256 * 256)
```

```text
ResNet-18  params  11.7M   multiply-adds  1.81e9
ResNet-34  params  21.8M   multiply-adds  3.66e9
ResNet-50  params  25.5M   multiply-adds  3.86e9
ResNet-101 params  44.4M   multiply-adds  7.57e9
ResNet-152 params  60.0M   multiply-adds 11.28e9
basic block (64-d): 73728  bottleneck (256-d): 69632  bottleneck + projection shortcut: 135168
```

The multiply-add counts match the FLOPs row of the paper's Table 1 ($1.8$, $3.6$, $3.8$, $7.6$ and $11.3 \times 10^9$) to the precision given there. The parameter counts are this script's own arithmetic, not numbers from the paper. Two things stand out. Going from ResNet-34 to ResNet-50 adds 16 layers but barely changes FLOPs, which is what the bottleneck buys. And the 152-layer network still costs less than VGG-16 and VGG-19 (15.3 and 19.6 billion FLOPs, as reported by [@he2016deep]).

The 3D architecture viewer lets you step through a residual network block by block. Try switching between a plain stack and a residual stack and follow where the shortcut tensors join the main path, and where a projection is needed because the channel count changes.

::demo{id="nn-architecture-3d"}

## Reported results

All numbers in this section are as reported by [@he2016deep] unless another source is cited.

**Plain versus residual, ImageNet.** With option-A shortcuts (so no extra parameters), the comparison flips. ResNet-18 reaches 27.88% top-1 error and ResNet-34 25.03%, so the 34-layer residual net beats the 18-layer one by 2.8 points, while plain-34 was worse than plain-18. The training curves show the 34-layer ResNet with lower training error, which is the direct evidence that degradation is addressed. At 18 layers, plain and residual nets reach similar accuracy, but the ResNet converges faster.

**Going deeper, ImageNet.** Table 3 (10-crop validation) reports top-1/top-5 errors of 22.85/6.71 for ResNet-50, 21.75/6.05 for ResNet-101 and 21.43/5.71 for ResNet-152. With multi-scale fully convolutional testing (Table 4), the single ResNet-152 reaches 19.38% top-1 and 4.49% top-5 on validation. An ensemble of six models of different depths gives 3.57% top-5 on the test set (Table 5).

**CIFAR-10.** Here the paper deliberately uses thin networks: $6n + 2$ layers with 16, 32 and 64 filters on $32 \times 32$, $16 \times 16$ and $8 \times 8$ maps. Plain nets again get worse with depth. ResNets improve from 20 to 110 layers. ResNet-110 (1.7M parameters) reports 6.43% test error (best of 5 runs; mean $6.61 \pm 0.16$). The 1202-layer network (19.4M parameters) trains to a similar training error but gets 7.93% test error. The authors attribute this to overfitting on a small dataset without strong regularisation and leave the question open.

**Transfer.** Swapping VGG-16 for ResNet-101 inside Faster R-CNN raises COCO validation mAP@[.5, .95] from 21.2% to 27.2%, which the paper describes as a 28% relative improvement. The detection, localisation and segmentation entries built on ResNets also won first places in the ILSVRC and COCO 2015 competitions [@he2016deep]. The [object detection survey](/content/posts/object-detection-rcnn-to-detr) describes that detector.

## Follow-up: identity mappings and pre-activation

The second paper [@he2016identity] asks *why* identity shortcuts matter and whether the ReLU after the addition should be there. Write residual unit $l$ as

$$
y_l = h(x_l) + F(x_l, W_l), \qquad x_{l+1} = f(y_l),
$$

where $h$ is the shortcut and $f$ the after-addition activation. The original ResNet has $h(x) = x$ and $f = \mathrm{ReLU}$.

### Derivation: signal propagation with identity $h$ and $f$

Suppose both $h$ and $f$ are identities, so $x_{l+1} = x_l + F(x_l, W_l)$. Unroll the recursion from any shallower unit $l$ to any deeper unit $L$:

$$
\begin{aligned}
x_{l+2} &= x_{l+1} + F(x_{l+1}, W_{l+1}) = x_l + F(x_l, W_l) + F(x_{l+1}, W_{l+1}), \\
x_L &= x_l + \sum_{i=l}^{L-1} F(x_i, W_i) .
\end{aligned}
$$

The deep feature is the shallow feature *plus a sum* of residuals. A plain network instead computes a product of matrices applied to $x_0$. Now differentiate a loss $\mathcal{E}$ with the chain rule:

$$
\begin{aligned}
\frac{\partial \mathcal{E}}{\partial x_l}
&= \frac{\partial \mathcal{E}}{\partial x_L}\, \frac{\partial x_L}{\partial x_l}
= \frac{\partial \mathcal{E}}{\partial x_L} \left( I + \frac{\partial}{\partial x_l} \sum_{i=l}^{L-1} F(x_i, W_i) \right) .
\end{aligned}
$$

The gradient at unit $l$ has a term $\partial \mathcal{E} / \partial x_L$ that arrives *directly*, without passing through any weight layer. The second term would have to equal exactly $-I$ for the whole thing to vanish, which is unlikely across a mini-batch. The paper's conclusion is that a layer's gradient cannot be driven to zero merely by making the weights very small [@he2016identity].

### Why the shortcut should not be scaled

Replace the identity by a scaling, $h(x_l) = \lambda_l x_l$, still with $f$ the identity. Unrolling the same way gives

$$
\begin{aligned}
x_L &= \Big( \prod_{i=l}^{L-1} \lambda_i \Big)\, x_l + \sum_{i=l}^{L-1} \hat F(x_i, W_i), \\
\frac{\partial \mathcal{E}}{\partial x_l} &= \frac{\partial \mathcal{E}}{\partial x_L} \left( \prod_{i=l}^{L-1} \lambda_i + \frac{\partial}{\partial x_l} \sum_{i=l}^{L-1} \hat F(x_i, W_i) \right),
\end{aligned}
$$

where $\hat F$ absorbs the scalars into the residual functions. The direct term is now a product of $L - l$ factors. If every $\lambda_i > 1$ it explodes exponentially, and if every $\lambda_i < 1$ it vanishes exponentially. The signal is then forced through the weight layers, which is exactly what the shortcut was meant to avoid [@he2016identity]. The same argument covers gates (as in highway networks [@srivastava2015highway]), $1 \times 1$ convolutions and dropout on the shortcut, because they all multiply the direct path by something other than the identity.

The following simulation checks this in a randomly initialised 50-block network with 64 units per layer. It back-propagates a unit-norm gradient from the output to the input and prints the norm that arrives.

```python title="shortcut_gradients.py"
import numpy as np
rng = np.random.default_rng(0)
D, L = 64, 50                                   # width, number of blocks

def run(kind, lam=1.0, gain=1.0, branch_scale=0.1):
    """Forward a random deep net, then backprop a unit-norm gradient to the input."""
    Ws = [rng.standard_normal((D, D)) * gain * np.sqrt(2.0 / D) for _ in range(L)]
    x = rng.standard_normal(D)
    masks = []
    for W in Ws:                                # forward pass
        h = W @ x
        m = (h > 0).astype(float); masks.append(m)
        if kind == "plain":
            x = m * h                           # x_{l+1} = relu(W x_l)
        else:
            x = lam * x + branch_scale * m * h  # x_{l+1} = lam * x_l + F(x_l)
    g = rng.standard_normal(D); g /= np.linalg.norm(g)   # dL/dx_L
    for W, m in zip(reversed(Ws), reversed(masks)):      # backward pass
        branch = W.T @ (m * g)
        g = branch if kind == "plain" else lam * g + branch_scale * branch
    return np.linalg.norm(g)                    # ||dL/dx_0||

print(f"plain, He init         : {run('plain'):.3e}")
print(f"plain, 0.8 x He init   : {run('plain', gain=0.8):.3e}")
print(f"residual, lam = 1.0    : {run('res'):.3e}")
print(f"residual, lam = 0.9    : {run('res', lam=0.9):.3e}   (0.9**50 = {0.9**50:.3e})")
print(f"residual, lam = 1.1    : {run('res', lam=1.1):.3e}   (1.1**50 = {1.1**50:.3e})")
```

```text
plain, He init         : 1.345e+00
plain, 0.8 x He init   : 7.073e-07
residual, lam = 1.0    : 1.359e+00
residual, lam = 0.9    : 6.542e-03   (0.9**50 = 5.154e-03)
residual, lam = 1.1    : 1.339e+02   (1.1**50 = 1.174e+02)
```

A plain network keeps its gradient norm only if the initialisation is exactly right. He initialisation [@he2015delving] does this, but a 20% error in the scale shrinks the gradient by six orders of magnitude over 50 layers. The identity-shortcut network keeps a gradient of order one. A shortcut scaled by 0.9 or 1.1 tracks $\lambda^{50}$ closely, as the derivation predicts. This toy is only an illustration: it has no BN, no convolutions and no training. It shows the *direct-path* term at work, not the degradation phenomenon itself.

### Pre-activation units

To make $f$ an identity too, the second paper moves BN and ReLU *before* each weight layer inside the residual branch. The addition is then the last operation of the unit, and nothing is applied to the sum. They call this *full pre-activation*: $x_{l+1} = x_l + W_2\, \sigma(\mathrm{BN}(W_1\, \sigma(\mathrm{BN}(x_l))))$, where $\sigma$ is ReLU. The reported CIFAR-10 errors (Table 3 of [@he2016identity]) improve for every depth tried, for example from 6.61% to 6.37% for ResNet-110, from 5.93% to 5.46% for ResNet-164, and from 7.61% to 4.92% for ResNet-1001. With a mini-batch of 64 instead of 128 the 1001-layer net reports 4.62% (Table 4). On ImageNet, the original ResNet-200 does worse than ResNet-152 (21.8% vs 21.3% top-1 on a $320 \times 320$ crop), and the authors trace this to overfitting. The pre-activation ResNet-200 reports 20.7% (Table 5 of [@he2016identity]). The authors explain part of the gain by regularisation: every weight layer now sees a normalised input.

The ablations in that paper are as informative as the final design. On ResNet-110, replacing identity shortcuts with $1 \times 1$ convolutional shortcuts gives 12.22% error versus the 6.61% baseline. Placing BN after the addition, or putting ReLU before the addition so that the residual can only be non-negative, also hurts [@he2016identity].

## Limitations and open questions

- **The cause of degradation is not explained.** The original paper describes it, rules out overfitting and (for BN networks) vanishing gradients, and leaves the cause as future work [@he2016deep]. Later explanations include the *shattered gradients* analysis of Balduzzi et al., who show that gradient correlations in feedforward nets decay exponentially with depth, while in nets with skip connections they decay sublinearly [@balduzzi2017shattered]. Whether that fully accounts for degradation is still debated.
- **The effective depth is smaller than the nominal depth.** Veit et al. rewrite a ResNet as a collection of paths of different lengths, show with lesion studies that deleting single blocks barely hurts a trained ResNet, and report that most of the gradient in a 110-layer ResNet comes from paths 10 to 34 layers deep [@veit2016residual].
- **Very deep is not automatically better.** The 1202-layer CIFAR net and the original ResNet-200 overfit [@he2016deep; @he2016identity]. Zagoruyko and Komodakis argue that wider, shallower residual networks are more accurate and faster to train, and report that a 16-layer wide ResNet beats the thousand-layer thin ones on their benchmarks [@zagoruyko2016wide].
- **Architecture versus training recipe.** Bello et al. revisit ResNets with modern training and scaling strategies and conclude that these may matter more than architectural changes [@bello2021revisiting]. Comparisons between a 2015 ResNet number and a newer model's number are therefore often comparisons between training recipes.

> [!NOTE]
> **Commentary.** The construction argument guarantees that a deeper *architecture* contains a solution as good as the shallow one. It says nothing about whether SGD from a random start finds it. ResNet changes the parameterisation so that the "do nothing" solution sits at the origin of each block's weights, where a small initialisation already places it. Seen this way, a residual block is a reparameterisation that makes a good solution easy to reach. This framing is a reading of the paper's preconditioning argument, not a result from it.

## What came after

Residual connections became a default component well beyond image classification.

- **Width and cardinality.** Wide ResNets trade depth for width [@zagoruyko2016wide]. ResNeXt splits the bottleneck into many parallel, identically shaped paths and reports that increasing this *cardinality* improves accuracy at fixed complexity [@xie2017aggregated].
- **Dense connectivity.** DenseNet concatenates every earlier feature map instead of adding the input, giving $L(L+1)/2$ connections in an $L$-layer block [@huang2017densely].
- **Backbones for dense prediction.** ResNets became the standard backbone for detection and segmentation (Faster R-CNN, FPN, Mask R-CNN, DeepLab), covered in the [detection](/content/posts/object-detection-rcnn-to-detr) and [segmentation](/content/posts/semantic-and-instance-segmentation) posts.
- **Transformers.** Every Transformer layer wraps attention and the MLP in residual connections with layer normalisation. See the [Transformer paper notes](/content/posts/transformer-paper-notes) and the [Vision Transformer notes](/content/posts/vision-transformer-paper-notes). The common "pre-LN" arrangement mirrors the pre-activation idea: normalise inside the branch and keep the residual stream clean.
- **Modernised ConvNets.** ConvNeXt starts from a ResNet and changes it step by step towards a Vision Transformer's design. Its authors report results that compete with Swin Transformers on ImageNet, COCO and ADE20K [@liu2022convnet].

## Pitfalls when reading or reproducing ResNet results

- **Which error?** Top-1 or top-5, 10-crop or single-crop, validation or test, single model or ensemble. The 3.57% figure is a top-5 *test* error of an *ensemble*. Single-model validation numbers are higher.
- **Which shortcut option?** ResNet-18/34 numbers in Table 2 use option A. The deeper models use option B. Many reimplementations use B everywhere.
- **Where is the stride?** The paper says only that conv3\_1, conv4\_1 and conv5\_1 downsample with stride 2. Implementations differ on whether a bottleneck puts that stride on its first $1 \times 1$ or on its $3 \times 3$ convolution, so check the placement before comparing to a paper number.
- **Post- versus pre-activation.** "ResNet" can mean either the 2015 block or the 2016 pre-activation block. They are not interchangeable when loading pretrained weights.
- **Toy experiments.** It is easy to "reproduce" degradation with a badly initialised network and no BN. The paper's claim is stronger: degradation appears even with BN and He initialisation.

## Key takeaways

- **Degradation:** deeper plain networks can have *higher training error* than shallower ones, even though a deeper net can represent the shallower one exactly.
- **Residual learning** reparameterises a block as $y = F(x) + x$, so the identity is the easy default. Identity shortcuts add no parameters, which makes fair plain-versus-residual comparisons possible.
- **Projection shortcuts** are needed only when shapes change. Option A, B and C differ little in accuracy, and bottleneck blocks depend on identity shortcuts to stay cheap.
- **Reported results:** ResNet-34 beats ResNet-18 where plain-34 loses to plain-18, ResNet-152 costs less than VGG-16 in FLOPs, and an ensemble gives 3.57% top-5 ImageNet test error [@he2016deep].
- **Identity mappings:** with identity $h$ and $f$, $x_L = x_l + \sum F$, so gradients reach every unit through a direct term. Scaled, gated or convolutional shortcuts make that term a product that vanishes or explodes [@he2016identity].

## Further reading

- He et al., *Deep Residual Learning for Image Recognition*: the original paper, including the CIFAR-10 layer-response analysis and detection results [@he2016deep].
- He et al., *Identity Mappings in Deep Residual Networks*: propagation analysis, shortcut ablations and pre-activation units [@he2016identity].
- Srivastava, Greff and Schmidhuber, *Highway Networks*: the concurrent gated-shortcut architecture [@srivastava2015highway].
- Veit, Wilber and Belongie, *Residual Networks Behave Like Ensembles of Relatively Shallow Networks* [@veit2016residual].
- Balduzzi et al., *The Shattered Gradients Problem* [@balduzzi2017shattered].
- Xie et al., *ResNeXt* [@xie2017aggregated]; Huang et al., *DenseNet* [@huang2017densely]; Zagoruyko and Komodakis, *Wide ResNets* [@zagoruyko2016wide].
- Bello et al., *Revisiting ResNets* [@bello2021revisiting] and Liu et al., *A ConvNet for the 2020s* [@liu2022convnet], for how much of a result comes from the training recipe.
