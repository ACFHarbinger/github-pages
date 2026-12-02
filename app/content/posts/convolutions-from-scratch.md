---
title: "Convolutions from Scratch: Kernels, Padding, Stride and Receptive Fields"
date: "2026-12-02"
category: "Computer Vision"
tags: ["Computer Vision", "Deep Learning", "Math"]
excerpt: "Discrete convolution versus cross-correlation, a derivation of the output-size formula, padding, stride and dilation, receptive-field recursion, im2col, classic filters and backpropagation through a convolutional layer, all in NumPy."
status: published
series: computer-vision-2d
seriesOrder: 1
bibliography: ["computer-vision-2d.bib"]
kind: tutorial
difficulty: intro
---

## Why convolution?

A $224 \times 224$ RGB image has $150{,}528$ input values. A fully connected layer that maps it to a hidden layer of the same size would need about $2.3 \times 10^{10}$ weights, and nothing in that layer would know that neighbouring pixels are related or that a cat in the top-left corner is still a cat in the bottom-right. Convolutional layers fix both problems with two assumptions about images:

1. **Locality.** Useful features (edges, corners, textures) depend on small neighbourhoods, so each output only looks at a small window of the input.
2. **Stationarity.** A feature detector that works in one place should work everywhere, so the same small set of weights is reused at every position (*weight sharing*).

The idea is older than deep learning. Hubel and Wiesel described cells in the cat visual cortex that respond to oriented stimuli in a small region of the visual field [@hubel1962receptive]. Fukushima's Neocognitron stacked layers of locally connected, shift-tolerant units [@fukushima1980neocognitron]. LeCun and colleagues trained such networks end-to-end with backpropagation on handwritten digits [@lecun1989backpropagation], and LeNet-5 combined local receptive fields, shared weights and spatial subsampling into the template that modern CNNs still follow [@lecun1998gradient].

This post builds a convolutional layer from the ground up: the definition, the arithmetic of output shapes, receptive fields, the matrix-multiplication trick that makes it fast, and the backward pass. Everything is checked with short NumPy programs. The [backpropagation post](/content/posts/backpropagation-from-scratch) is a useful companion for the gradient section.

## Convolution versus cross-correlation

Index a single-channel image $x$ and a kernel $w$ by integer coordinates. The two candidate operations are:

> [!DEFINITION]
> The **discrete convolution** of $x$ with $w$ is
> $$(x * w)[i, j] = \sum_{m} \sum_{n} x[i - m,\, j - n]\, w[m, n].$$
> The **cross-correlation** of $x$ with $w$ is
> $$(x \star w)[i, j] = \sum_{m} \sum_{n} x[i + m,\, j + n]\, w[m, n].$$
> Sums run over the kernel's support, for example $m, n \in \{0, \dots, k-1\}$ for a $k \times k$ kernel.

The only difference is the sign of the offset. Substituting $m \to -m$, $n \to -n$ shows that correlating with $w$ is the same as convolving with the kernel rotated by 180 degrees, $\tilde w[m, n] = w[-m, -n]$:

$$
x \star w = x * \tilde w .
$$

True convolution is commutative and associative, which is why signal processing prefers it: two filters applied in sequence equal one filter $w_1 * w_2$. Cross-correlation has neither property. Deep-learning libraries nevertheless implement cross-correlation and call it convolution. Because the kernel is learned, the network can learn the flipped version just as easily, so the distinction disappears for learned filters [@dumoulin2016guide; @goodfellow2016deep]. It matters when you port a hand-designed filter from a signal-processing text into a deep-learning framework, as the code below shows.

### Translation equivariance

> [!THEOREM]
> Let $(T_{a,b} x)[i, j] = x[i - a, j - b]$ shift an image by $(a, b)$ on an infinite grid. Then cross-correlation commutes with shifts: $(T_{a,b} x) \star w = T_{a,b}(x \star w)$.

> [!PROOF]
> $$
> \begin{aligned}
> \big((T_{a,b} x) \star w\big)[i, j] &= \sum_{m,n} (T_{a,b}x)[i + m, j + n]\, w[m, n] \\
> &= \sum_{m,n} x[i - a + m,\, j - b + n]\, w[m, n] \\
> &= (x \star w)[i - a, j - b] = \big(T_{a,b}(x \star w)\big)[i, j].
> \end{aligned}
> $$

Shifting the input shifts the feature map by the same amount. This is *equivariance*, not invariance: the response moves with the object. Invariance to small shifts comes later, from pooling and striding, and it is only approximate. On a finite image, borders and strides break exact equivariance, which is one of the pitfalls listed at the end.

### Multi-channel layers

A real layer maps $C$ input channels to $F$ output channels. With weights $W \in \mathbb{R}^{F \times C \times k \times k}$, bias $b \in \mathbb{R}^F$, stride $s$ and dilation $d$, output channel $f$ at position $(i, j)$ is

$$
Y[f, i, j] = b_f + \sum_{c=1}^{C} \sum_{m=0}^{k-1} \sum_{n=0}^{k-1} W[f, c, m, n]\; X[c,\; s\,i + d\,m,\; s\,j + d\,n],
$$

where $X$ has already been zero-padded. Each output channel sums over *all* input channels; the kernel slides only over the two spatial axes. The layer has $F C k^2 + F$ parameters regardless of image size, compared with billions for the fully connected layer in the introduction.

The following function implements the single-channel case with explicit loops and checks the shape against the formula derived in the next section.

```python title="corr2d.py"
import numpy as np

def out_size(n, k, p=0, s=1, d=1):
    k_eff = d * (k - 1) + 1                      # dilated kernel extent
    return (n + 2 * p - k_eff) // s + 1

def corr2d(x, w, p=0, s=1, d=1):
    """Single-channel cross-correlation, the operation deep-learning 'conv' layers compute."""
    x = np.pad(x, p)
    k = w.shape[0]
    H = out_size(x.shape[0], k, 0, s, d)
    W = out_size(x.shape[1], k, 0, s, d)
    y = np.zeros((H, W))
    for i in range(H):
        for j in range(W):
            patch = x[i*s : i*s + d*(k-1) + 1 : d, j*s : j*s + d*(k-1) + 1 : d]
            y[i, j] = np.sum(patch * w)
    return y

x = np.arange(25, dtype=float).reshape(5, 5)
w = np.array([[1., 0., -1.], [2., 0., -2.], [1., 0., -1.]])   # Sobel-x
for p, s, d in [(0, 1, 1), (1, 1, 1), (1, 2, 1), (2, 1, 2)]:
    y = corr2d(x, w, p, s, d)
    print(f"p={p} s={s} d={d}: output {y.shape}, formula {out_size(5, 3, p, s, d)}")
print(corr2d(x, w))
# true convolution = cross-correlation with the kernel flipped in both axes
print(np.allclose(corr2d(x, w[::-1, ::-1]), -corr2d(x, w)))
```

```text
p=0 s=1 d=1: output (3, 3), formula 3
p=1 s=1 d=1: output (5, 5), formula 5
p=1 s=2 d=1: output (3, 3), formula 3
p=2 s=1 d=2: output (5, 5), formula 5
[[-8. -8. -8.]
 [-8. -8. -8.]
 [-8. -8. -8.]]
True
```

The input is a ramp that increases by 1 per column, so the horizontal gradient is constant. Cross-correlating with the Sobel-x kernel gives $-8$ everywhere, while true convolution (the flipped kernel) gives $+8$. For an antisymmetric kernel like Sobel, the convolution-versus-correlation convention flips the sign of the response.

## Output size: deriving the formula

Consider one spatial axis with input length $i$, kernel size $k$, zero padding $p$ on each side, stride $s$ and dilation $d$. We derive the output length $o$ in four steps.

**Step 1: valid positions.** With $p = 0$, $s = 1$, $d = 1$, the kernel's first tap can sit at positions $0, 1, \dots, i - k$, since the last tap at $t + k - 1$ must satisfy $t + k - 1 \le i - 1$. That is $i - k + 1$ positions.

**Step 2: padding.** Padding adds $p$ zeros on each side, so the effective input length becomes $i + 2p$ and the count becomes $i + 2p - k + 1$.

**Step 3: stride.** With stride $s$ the start positions are $0, s, 2s, \dots$, and the largest allowed start is $i + 2p - k$. The number of multiples of $s$ in $[0, i + 2p - k]$ is $\lfloor (i + 2p - k)/s \rfloor + 1$.

**Step 4: dilation.** Dilation inserts $d - 1$ gaps between kernel taps, so a kernel of size $k$ spans $\hat k = k + (k-1)(d-1) = d(k-1) + 1$ input positions. Replacing $k$ by $\hat k$ gives the general result:

$$
\begin{aligned}
o &= \left\lfloor \frac{i + 2p - \hat k}{s} \right\rfloor + 1, \qquad \hat k = d\,(k - 1) + 1 .
\end{aligned}
$$

This is Relationship 15 in Dumoulin and Visin's guide, which also covers pooling and transposed convolutions [@dumoulin2016guide].

### Worked examples

- **LeNet-5.** The network maps a $32 \times 32$ input to six $28 \times 28$ feature maps in its first layer [@lecun1998gradient]. With $p = 0$ and $s = 1$, $28 = 32 - k + 1$ gives $k = 5$.
- **ResNet stem.** ResNet's first layer is a $7 \times 7$ convolution with stride 2 that produces a $112 \times 112$ map from a $224 \times 224$ crop [@he2016deep]. With $p = 3$: $\lfloor (224 + 6 - 7)/2 \rfloor + 1 = \lfloor 111.5 \rfloor + 1 = 112$. The following $3 \times 3$ max pool with stride 2 and $p = 1$ gives $\lfloor (112 + 2 - 3)/2 \rfloor + 1 = 56$, matching the $56 \times 56$ size of the first residual stage.
- **Dilated, same size.** A $3 \times 3$ kernel with $d = 2$ spans $\hat k = 5$ positions, so $p = 2$ keeps a $5 \times 5$ input at $5 \times 5$ (the last row of the output above).

### Named padding schemes

| Scheme | Padding (stride 1, odd $k$) | Output length |
| --- | --- | --- |
| valid | $p = 0$ | $i - k + 1$ |
| same (half) | $p = (k - 1)/2$ | $i$ |
| full | $p = k - 1$ | $i + k - 1$ |

"Same" padding is only symmetric for odd kernels. With an even kernel, frameworks pad one more pixel on one side, and implementations disagree about which side.

> [!WARNING]
> With $s > 1$ the floor makes the map from $i$ to $o$ many-to-one. For example, with $k = 3$, $p = 1$, $s = 2$, inputs of length 5 and 6 both give $o = 3$ [@dumoulin2016guide]. Any layer that upsamples back (a transposed convolution in a decoder) must be told which input size to restore, or skip connections will not line up.

## Receptive fields

> [!DEFINITION]
> The **receptive field** of a unit is the set of input pixels that can influence its value. Its size $r_l$ for a unit in layer $l$ counts pixels along one axis.

A unit in layer $l$ sees $k_l$ units of layer $l - 1$. Adjacent units in layer $l - 1$ are $j_{l-1}$ input pixels apart, where $j$ (the *jump*, or cumulative stride) is the product of all earlier strides. Each extra tap therefore adds $j_{l-1}$ input pixels to the receptive field:

$$
\begin{aligned}
r_0 &= 1, & j_0 &= 1, \\
r_l &= r_{l-1} + (\hat k_l - 1)\, j_{l-1}, & j_l &= j_{l-1}\, s_l .
\end{aligned}
$$

Unrolling the recursion gives a closed form,

$$
r_L = 1 + \sum_{l=1}^{L} (\hat k_l - 1) \prod_{q=1}^{l-1} s_q ,
$$

which is the expression derived in more generality (with padding offsets and multi-path networks) by Araujo et al. [@araujo2019computing].

Two consequences follow:

- **Stacks of small kernels.** Two stride-1 $3 \times 3$ layers have $r = 1 + 2 + 2 = 5$, the same as one $5 \times 5$ layer, with $2 \cdot 9 = 18$ instead of $25$ weights per channel pair and an extra nonlinearity in between. Three of them match a $7 \times 7$ layer with 27 instead of 49 weights. This is the argument the VGG paper gives for using only $3 \times 3$ convolutions [@simonyan2014very].
- **Strides compound.** Every stride multiplies the jump, so layers after a downsampling step grow the receptive field faster. Dilation achieves the same growth without losing resolution: with dilations $1, 2, 4, 8$ the receptive field roughly doubles at every layer ($3, 7, 15, 31$ below), the exponential expansion used by Yu and Koltun for dense prediction [@yu2016multiscale].

```python title="receptive_field.py"
def receptive_field(layers):
    """layers: list of (name, kernel, stride, dilation). Returns rows of (name, r, jump)."""
    r, j, rows = 1, 1, []
    for name, k, s, d in layers:
        k_eff = d * (k - 1) + 1
        r = r + (k_eff - 1) * j          # grow by (k_eff - 1) input-pixel jumps
        j = j * s                        # distance between adjacent outputs, in input pixels
        rows.append((name, r, j))
    return rows

vgg_like = [("conv3", 3, 1, 1), ("conv3", 3, 1, 1), ("pool2", 2, 2, 1),
            ("conv3", 3, 1, 1), ("conv3", 3, 1, 1), ("pool2", 2, 2, 1),
            ("conv3", 3, 1, 1), ("conv3", 3, 1, 1), ("conv3", 3, 1, 1)]
dilated = [("conv3 d=1", 3, 1, 1), ("conv3 d=2", 3, 1, 2),
           ("conv3 d=4", 3, 1, 4), ("conv3 d=8", 3, 1, 8)]
for title, net in [("VGG-like", vgg_like), ("dilated stack", dilated)]:
    print(title)
    for name, r, j in receptive_field(net):
        print(f"  {name:10s} RF={r:3d}  jump={j}")
```

```text
VGG-like
  conv3      RF=  3  jump=1
  conv3      RF=  5  jump=1
  pool2      RF=  6  jump=2
  conv3      RF= 10  jump=2
  conv3      RF= 14  jump=2
  pool2      RF= 16  jump=4
  conv3      RF= 24  jump=4
  conv3      RF= 32  jump=4
  conv3      RF= 40  jump=4
dilated stack
  conv3 d=1  RF=  3  jump=1
  conv3 d=2  RF=  7  jump=1
  conv3 d=4  RF= 15  jump=1
  conv3 d=8  RF= 31  jump=1
```

After the second pooling layer each $3 \times 3$ convolution adds 8 pixels rather than 2, because adjacent units are now 4 input pixels apart.

> [!NOTE]
> The theoretical receptive field says which pixels *can* matter, not how much they do. Luo et al. measured the *effective* receptive field, the gradient of a unit with respect to the input, and found that it is roughly Gaussian and occupies only a fraction of the theoretical one [@luo2017understanding]. Central pixels have many more paths to the output than border pixels, so they dominate.

The interactive explorer lets you change kernel size, padding, stride and dilation and watch the output grid and receptive field update. Try a stride of 2 on an even-sized input, then on an odd-sized one, and compare the output sizes with the formula.

::demo{id="conv-explorer"}

## Convolution as one matrix multiplication: im2col

The loop implementation is correct but slow. Since the layer is linear in $X$, it can be rewritten as a matrix product. *im2col* ("image to columns") copies each receptive-field patch, across all $C$ channels, into one column of a matrix:

$$
\operatorname{cols}(X) \in \mathbb{R}^{(C k^2) \times (H_o W_o)}, \qquad
W_{\text{mat}} \in \mathbb{R}^{F \times (C k^2)}, \qquad
Y_{\text{mat}} = W_{\text{mat}}\, \operatorname{cols}(X) \in \mathbb{R}^{F \times (H_o W_o)} .
$$

Reshaping $Y_{\text{mat}}$ gives the $F \times H_o \times W_o$ output. Chellapilla et al. called this "unrolling" the convolution and used it to run CNNs through optimised BLAS matrix products on CPUs and GPUs [@chellapilla2006high]. cuDNN describes the same idea as *lowering* convolution to matrix multiplication, and notes its main cost: with stride 1 every input pixel is copied up to $k^2$ times, so the lowered matrix uses much more memory than the input. cuDNN's answer is to compute on tiles of the lowered matrix, materialising them lazily in on-chip memory instead of building the whole thing; the paper also discusses FFT-based convolution as an alternative and explains its memory and stride drawbacks [@chetlur2014cudnn].

There is a second matrix view that is useful for theory. Flatten $x$ and $y$ into vectors. A convolution is then $y = T x$ for a sparse, doubly block-Toeplitz matrix $T$ whose rows hold shifted copies of the kernel. Its transpose $T^\top$ maps output-shaped arrays back to input-shaped ones. That is exactly what backpropagation needs, and it is why the upsampling layer in segmentation decoders is called a *transposed* convolution [@dumoulin2016guide].

## Backpropagation through a convolution

Take stride 1, no padding and no dilation to keep indices readable:

$$
Y[f, i, j] = b_f + \sum_{c, m, n} W[f, c, m, n]\, X[c, i + m, j + n].
$$

Let $\delta[f, i, j] = \partial L / \partial Y[f, i, j]$ be the upstream gradient. Each parameter or input value appears in many output positions, so the chain rule sums over all of them.

**Weights.** $W[f, c, m, n]$ multiplies $X[c, i + m, j + n]$ in every output position $(i, j)$ of channel $f$:

$$
\frac{\partial L}{\partial W[f, c, m, n]} = \sum_{i, j} \delta[f, i, j]\; X[c, i + m, j + n] .
$$

This is a cross-correlation of the input with the upstream gradient, which plays the role of the kernel.

**Bias.** $\partial L / \partial b_f = \sum_{i,j} \delta[f, i, j]$.

**Inputs.** Fix an input location $X[c, u, v]$. It contributes to output $(i, j)$ through tap $(m, n) = (u - i, v - j)$ whenever that tap exists. Substituting $i = u - m$, $j = v - n$:

$$
\begin{aligned}
\frac{\partial L}{\partial X[c, u, v]} &= \sum_{f} \sum_{m, n} \delta[f, u - m, v - n]\; W[f, c, m, n] \\
&= \sum_f \big(\delta[f] * W[f, c]\big)[u, v],
\end{aligned}
$$

with $\delta$ treated as zero outside its domain. The input gradient is a **true convolution** of the upstream gradient with the kernel, evaluated over the "full" range, or equivalently a cross-correlation of the zero-padded gradient (padding $k - 1$) with the kernel rotated by 180 degrees and with the roles of $C$ and $F$ swapped. With stride $s > 1$, the same formula applies after inserting $s - 1$ zeros between gradient entries. This is the transposed convolution again.

In im2col form the backward pass is two more matrix products and a scatter-add (*col2im*) that sums each column back into the overlapping patches it came from. The code checks all three gradients against central finite differences and against the "full convolution with the rotated kernel" identity.

```python title="conv_im2col_backprop.py"
import numpy as np
rng = np.random.default_rng(0)

def im2col(x, k, s=1):
    """x: (C, H, W) -> columns: (C*k*k, H_out*W_out), no padding."""
    C, H, W = x.shape
    Ho, Wo = (H - k) // s + 1, (W - k) // s + 1
    cols = np.empty((C * k * k, Ho * Wo))
    for i in range(Ho):
        for j in range(Wo):
            cols[:, i * Wo + j] = x[:, i*s:i*s+k, j*s:j*s+k].ravel()
    return cols, Ho, Wo

def conv_forward(x, w, s=1):
    """x: (C, H, W), w: (F, C, k, k) -> y: (F, H_out, W_out) via one GEMM."""
    F, C, k, _ = w.shape
    cols, Ho, Wo = im2col(x, k, s)
    return (w.reshape(F, -1) @ cols).reshape(F, Ho, Wo), cols

def conv_backward(dy, x, w, cols, s=1):
    F, C, k, _ = w.shape
    dW = (dy.reshape(F, -1) @ cols.T).reshape(w.shape)       # dL/dW
    dcols = w.reshape(F, -1).T @ dy.reshape(F, -1)            # dL/dcols
    dx = np.zeros_like(x)                                     # col2im: scatter-add
    Ho, Wo = dy.shape[1:]
    for i in range(Ho):
        for j in range(Wo):
            dx[:, i*s:i*s+k, j*s:j*s+k] += dcols[:, i*Wo + j].reshape(C, k, k)
    return dx, dW

x = rng.standard_normal((2, 6, 6))
w = rng.standard_normal((3, 2, 3, 3))
y, cols = conv_forward(x, w, s=1)
dy = rng.standard_normal(y.shape)                 # upstream gradient, L = sum(dy * y)
dx, dW = conv_backward(dy, x, w, cols, s=1)

def num_grad(f, a, eps=1e-6):
    g = np.zeros_like(a)
    for idx in np.ndindex(a.shape):
        old = a[idx]; a[idx] = old + eps; fp = f(); a[idx] = old - eps; fm = f(); a[idx] = old
        g[idx] = (fp - fm) / (2 * eps)
    return g

L = lambda: np.sum(dy * conv_forward(x, w)[0])
print("y shape:", y.shape, " cols shape:", cols.shape)
print("max |dx - numeric|:", np.abs(dx - num_grad(L, x)).max())
print("max |dW - numeric|:", np.abs(dW - num_grad(L, w)).max())
# dL/dx equals a 'full' correlation of dy with the 180-degree-rotated kernel
dy_pad = np.pad(dy, ((0, 0), (2, 2), (2, 2)))
w_rot = w[:, :, ::-1, ::-1].transpose(1, 0, 2, 3)          # (C, F, k, k)
dx_full, _ = conv_forward(dy_pad, w_rot)
print("full-conv identity holds:", np.allclose(dx, dx_full))
```

```text
y shape: (3, 4, 4)  cols shape: (18, 16)
max |dx - numeric|: 4.205709558391391e-09
max |dW - numeric|: 3.95154242660567e-09
full-conv identity holds: True
```

The lowered matrix has $2 \cdot 3^2 = 18$ rows and $4 \cdot 4 = 16$ columns, while the input has only $72$ values: im2col stored $288$ numbers for $72$ inputs, the memory blow-up mentioned above. The analytic gradients agree with finite differences to about $10^{-9}$, which is the expected error of a central difference with $\varepsilon = 10^{-6}$.

## Classic hand-designed filters

Before kernels were learned, image processing designed them by hand. They remain useful as sanity checks and as intuition for what first-layer filters do [@szeliski2022computer].

| Filter | Kernel | Effect |
| --- | --- | --- |
| Box blur | $\tfrac{1}{9}\begin{bmatrix}1&1&1\\1&1&1\\1&1&1\end{bmatrix}$ | local average, removes noise and detail |
| Gaussian blur | $\tfrac{1}{16}\begin{bmatrix}1&2&1\\2&4&2\\1&2&1\end{bmatrix}$ | smoother average, no ringing |
| Sobel-x | $\begin{bmatrix}1&0&-1\\2&0&-2\\1&0&-1\end{bmatrix}$ | horizontal derivative, responds to vertical edges |
| Laplacian | $\begin{bmatrix}0&1&0\\1&-4&1\\0&1&0\end{bmatrix}$ | second derivative, responds to blobs and edges |
| Sharpen | $\begin{bmatrix}0&-1&0\\-1&5&-1\\0&-1&0\end{bmatrix}$ | identity minus Laplacian, boosts detail |

Three properties are worth noticing.

- **Weights summing to one** (blurs, sharpen) preserve the mean brightness of flat regions. **Weights summing to zero** (Sobel, Laplacian) respond with zero to flat regions, so they detect change.
- **Separability.** The Gaussian kernel above is the outer product $\tfrac14[1,2,1]^\top \cdot \tfrac14[1,2,1]$, and Sobel-x is $[1,2,1]^\top [1,0,-1]$. A separable $k \times k$ kernel can be applied as a vertical then a horizontal 1D pass, costing $2k$ instead of $k^2$ multiplications per pixel.
- **Learned first layers often look similar.** Trained CNNs frequently learn oriented edge detectors and colour-contrast filters in their first layer, and Goodfellow et al. discuss the resemblance between such features and the Gabor-like responses of simple cells in visual cortex [@goodfellow2016deep].

## Pitfalls

- **Convolution or correlation?** Classical formulas for Sobel, Prewitt or derivative-of-Gaussian kernels assume true convolution. Plugged into a deep-learning `conv2d`, antisymmetric kernels change sign, as the first code block showed.
- **Off-by-one shapes with stride.** Write the floor explicitly. Two different input sizes can produce the same output size when $s > 1$, which breaks encoder-decoder skip connections unless sizes are tracked.
- **Border effects.** Zero padding introduces artificial dark borders, so edge detectors fire on the image boundary. Reflection or replication padding reduces this. Padding also breaks exact translation equivariance near the border.
- **Aliasing from stride.** Subsampling a feature map without low-pass filtering first can alias high frequencies, so a one-pixel shift of the input can change a strided network's output by more than the equivariance argument suggests. Szeliski covers the sampling theory behind this, and why image pyramids blur before they decimate [@szeliski2022computer].
- **Layout and parameter counts.** Libraries differ on channel order (`NCHW` vs `NHWC`) and kernel layout. A $3 \times 3$ layer from 256 to 256 channels has $3 \cdot 3 \cdot 256 \cdot 256 = 589{,}824$ weights: the $C$ factor is easy to forget.
- **Theoretical versus effective receptive field.** A large theoretical receptive field does not guarantee that a unit uses the whole context [@luo2017understanding].

## Key takeaways

- Deep-learning "convolution" is cross-correlation. For learned kernels the difference is a reparameterisation, but it flips the sign of hand-designed antisymmetric filters.
- Output length is $\lfloor (i + 2p - \hat k)/s \rfloor + 1$ with $\hat k = d(k-1)+1$; it follows from counting valid kernel positions.
- Receptive fields grow by $(\hat k_l - 1)$ times the cumulative stride at each layer. Stacked small kernels and dilations grow them cheaply, but the effective receptive field is smaller and roughly Gaussian.
- A convolution is a linear map. im2col turns it into one matrix product at a memory cost of up to $k^2$ copies of the input.
- The weight gradient is a correlation of the input with the upstream gradient. The input gradient is a full convolution with the rotated kernel, which is the transposed convolution.

Next in the series, [ResNet paper notes](/content/posts/resnet-paper-notes) show how these layers are stacked hundreds deep, and [semantic and instance segmentation](/content/posts/semantic-and-instance-segmentation) uses transposed and dilated convolutions to make dense, per-pixel predictions. For a view of convolution on irregular domains, see [message passing on graphs](/content/posts/gnn-message-passing-from-scratch).

## Further reading

- Dumoulin and Visin, *A guide to convolution arithmetic for deep learning*: every shape relationship, with diagrams, including pooling and transposed convolutions [@dumoulin2016guide].
- Goodfellow, Bengio and Courville, *Deep Learning*, chapter 9: convolution, pooling, priors and the neuroscientific background [@goodfellow2016deep].
- Araujo, Norris and Sim, *Computing Receptive Fields of Convolutional Neural Networks*: an interactive derivation that handles padding and multi-path networks [@araujo2019computing].
- Luo et al., *Understanding the Effective Receptive Field in Deep Convolutional Neural Networks* [@luo2017understanding].
- Chetlur et al., *cuDNN*: how convolution is lowered to matrix multiplication in practice [@chetlur2014cudnn].
- Szeliski, *Computer Vision: Algorithms and Applications*, 2nd edition: linear filtering, separability, sampling and aliasing [@szeliski2022computer].
- LeCun et al., *Gradient-based learning applied to document recognition*: the LeNet-5 paper [@lecun1998gradient].
