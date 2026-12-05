---
title: "Backpropagation from Scratch: Computational Graphs and Reverse-Mode Autodiff"
date: "2026-12-02"
category: "Deep Learning"
tags: ["Deep Learning", "Machine Learning", "Math"]
excerpt: "How the chain rule on a computational graph becomes backpropagation: forward versus reverse mode and what each costs, a 60-line scalar autograd engine in Python, and how to check gradients numerically."
status: published
series: deep-learning-from-first-principles
seriesOrder: 1
bibliography: ["deep-learning.bib"]
kind: tutorial
difficulty: intro
---

## Why the cost of a gradient matters

Training a neural network means running some variant of gradient descent on a loss $L(\theta)$, where $\theta \in \mathbb{R}^n$ collects every weight and bias. A small image classifier has $n$ in the millions, and large language models have hundreds of billions of parameters. Every optimizer step needs the full gradient $\nabla_\theta L$, so the question is not only *how* to differentiate but *how much it costs*.

There are three obvious options, and two of them are bad:

1. **Symbolic differentiation** produces a closed-form expression for each partial derivative. Expressions for deep compositions blow up in size, and they recompute shared subexpressions over and over.
2. **Finite differences** perturb one coordinate at a time, so a gradient takes $n+1$ (or $2n$) evaluations of $L$. With $n = 10^7$ that is hopeless, and the result is only approximate.
3. **Automatic differentiation (autodiff)** applies the chain rule to the actual sequence of elementary operations the program executes. Its *reverse mode* returns the whole gradient for a small constant multiple of the cost of one evaluation of $L$, *independent of $n$* [@griewank2008evaluating; @baydin2018automatic].

Backpropagation is reverse-mode autodiff applied to a neural network's loss. Rumelhart, Hinton and Williams popularised it as a learning procedure for networks with hidden units [@rumelhart1986learning]; reverse-mode accumulation itself appeared earlier in numerical analysis [@linnainmaa1976taylor]. This post builds it from the chain rule up, explains why reverse mode beats forward mode for training, implements a working scalar engine in about 60 lines of Python, and shows how to test it.

## Computational graphs

> [!DEFINITION]
> A **computational graph** (or *evaluation trace*) of a function is a directed acyclic graph whose nodes are intermediate values $v_i$ and whose edges record which values were used to compute which. Input nodes hold the arguments; every other node is the output of an elementary operation ($+$, $\times$, $\sin$, $\exp$, ...) applied to its **parents**. A node's **children** are the nodes that consume it.

Take the running example

$$
f(x, y) = x\,y + \sin x, \qquad (x, y) = (2, 3).
$$

Following the numbering convention of Baydin et al. [@baydin2018automatic], inputs get non-positive indices. The forward trace is:

| Node | Operation | Value |
| --- | --- | --- |
| $v_{-1}$ | $x$ | $2$ |
| $v_0$ | $y$ | $3$ |
| $v_1$ | $v_{-1} \cdot v_0$ | $6$ |
| $v_2$ | $\sin v_{-1}$ | $0.909297$ |
| $v_3$ | $v_1 + v_2$ | $6.909297$ |

The input $x$ has two children ($v_1$ and $v_2$). That *fan-out* is the detail that separates a correct implementation from a subtly broken one.

## The chain rule on a graph

For a scalar output $f = v_N$, define the **adjoint** of every node as the sensitivity of the output to that node:

$$
\bar v_i \;=\; \frac{\partial f}{\partial v_i}.
$$

A node influences the output only through its children, so the multivariate chain rule gives a recurrence that runs *backwards* through the graph:

$$
\bar v_i \;=\; \sum_{j \,\in\, \mathrm{children}(i)} \bar v_j \, \frac{\partial v_j}{\partial v_i}, \qquad \bar v_N = 1.
$$

Each factor $\partial v_j / \partial v_i$ is a **local derivative**: the derivative of one elementary operation with respect to one of its arguments, evaluated at the values stored during the forward pass. For the example:

$$
\begin{aligned}
\bar v_3 &= 1 \\
\bar v_2 &= \bar v_3 \cdot \frac{\partial v_3}{\partial v_2} = 1 \\
\bar v_1 &= \bar v_3 \cdot \frac{\partial v_3}{\partial v_1} = 1 \\
\bar v_0 &= \bar v_1 \cdot \frac{\partial v_1}{\partial v_0} = \bar v_1 \, v_{-1} = 2 \\
\bar v_{-1} &= \bar v_1 \cdot \frac{\partial v_1}{\partial v_{-1}} + \bar v_2 \cdot \frac{\partial v_2}{\partial v_{-1}} = v_0 + \cos v_{-1} = 3 + \cos 2 \approx 2.583853
\end{aligned}
$$

So $\partial f/\partial x \approx 2.583853$ and $\partial f/\partial y = 2$, which matches differentiating $xy + \sin x$ by hand. The last line has *two* terms because $x$ has two children. An implementation that overwrites the adjoint instead of adding to it silently drops one of them.

## Forward mode: pushing tangents

There is a second way to organise the same chain rule. Pick an input direction and propagate **tangents** $\dot v_i = \partial v_i / \partial x$ *forwards*, alongside the values:

$$
\dot v_j \;=\; \sum_{i \,\in\, \mathrm{parents}(j)} \frac{\partial v_j}{\partial v_i}\, \dot v_i .
$$

Seeding $(\dot x, \dot y) = (1, 0)$ yields $\partial f/\partial x$ at the output. Seeding $(0, 1)$ yields $\partial f/\partial y$. A neat way to implement this is with **dual numbers** $a + b\varepsilon$, where $\varepsilon^2 = 0$: arithmetic on the real part computes values, and arithmetic on the $\varepsilon$ part computes tangents.

```python title="dual.py"
import math

class Dual:
    """a + b*eps with eps**2 = 0: carries a value and one directional derivative."""
    def __init__(self, val, tan=0.0):
        self.val, self.tan = val, tan
    def __add__(self, o):
        o = o if isinstance(o, Dual) else Dual(o)
        return Dual(self.val + o.val, self.tan + o.tan)
    def __mul__(self, o):
        o = o if isinstance(o, Dual) else Dual(o)
        return Dual(self.val * o.val, self.tan * o.val + self.val * o.tan)
    __radd__, __rmul__ = __add__, __mul__

def sin(d):
    return Dual(math.sin(d.val), math.cos(d.val) * d.tan)

def f(x, y):
    return x * y + sin(x)

# One forward pass per input direction: seed (1, 0) for df/dx, (0, 1) for df/dy.
print("df/dx =", round(f(Dual(2.0, 1.0), Dual(3.0, 0.0)).tan, 6))
print("df/dy =", round(f(Dual(2.0, 0.0), Dual(3.0, 1.0)).tan, 6))
```

```text
df/dx = 2.583853
df/dy = 2.0
```

Notice the price: **one forward pass per input**. That is fine for two inputs and ruinous for ten million.

## What each mode costs

Let $F : \mathbb{R}^n \to \mathbb{R}^m$ have Jacobian $J \in \mathbb{R}^{m \times n}$. One forward-mode pass computes a **Jacobian-vector product** (JVP), and one reverse-mode pass computes a **vector-Jacobian product** (VJP):

$$
\begin{aligned}
\text{forward mode:}\quad & \dot{\mathbf{y}} = J\,\dot{\mathbf{x}} && \text{one column of } J \text{ per pass, so } n \text{ passes for all of } J, \\
\text{reverse mode:}\quad & \bar{\mathbf{x}}^\top = \bar{\mathbf{y}}^\top J && \text{one row of } J \text{ per pass, so } m \text{ passes for all of } J.
\end{aligned}
$$

A training loss has $m = 1$ and $n$ huge, so a single reverse pass returns the entire gradient. Griewank and Walther make this precise as the *cheap gradient principle*: under their operation-count model, the cost of the gradient of a scalar function is bounded by a small constant multiple of the cost of evaluating the function itself [@griewank2008evaluating].

Reverse mode does not come for free, though. The backward sweep needs every intermediate value from the forward sweep (the local derivatives are evaluated at them), so **memory grows with the length of the trace**. For deep networks the stored activations, not the parameters, often dominate memory. *Gradient checkpointing* trades compute for memory: store only some activations and recompute the rest during the backward pass. Chen et al. describe a schedule using $O(\sqrt{n})$ memory for an $n$-layer network at the cost of one extra forward pass per mini-batch [@chen2016training].

| | Forward mode | Reverse mode |
| --- | --- | --- |
| Propagates | tangents $\dot v$, inputs to outputs | adjoints $\bar v$, outputs to inputs |
| One pass gives | $J\dot{\mathbf{x}}$ (a column) | $\bar{\mathbf{y}}^\top J$ (a row) |
| Best when | few inputs, many outputs | many inputs, few outputs |
| Extra memory | $O(1)$ per value | the whole forward trace (or checkpoints) |

## Backpropagation in a multilayer perceptron

Now specialise to a network. Write a multilayer perceptron (MLP) with $L$ layers as

$$
a^{(0)} = x, \qquad z^{(l)} = W^{(l)} a^{(l-1)} + b^{(l)}, \qquad a^{(l)} = \sigma\big(z^{(l)}\big), \qquad l = 1, \dots, L,
$$

with a scalar loss $\ell\big(a^{(L)}, y\big)$. Here $\sigma$ acts elementwise and vectors are columns. Define the **error signal** of layer $l$ as the adjoint of its pre-activation, $\delta^{(l)} = \partial \ell / \partial z^{(l)}$.

**Recurrence.** Unit $k$ of layer $l+1$ depends on unit $j$ of layer $l$ through $z^{(l+1)}_k = \sum_j W^{(l+1)}_{kj}\, \sigma\big(z^{(l)}_j\big) + b^{(l+1)}_k$. Applying the graph recurrence:

$$
\begin{aligned}
\delta^{(l)}_j
&= \sum_k \frac{\partial \ell}{\partial z^{(l+1)}_k} \, \frac{\partial z^{(l+1)}_k}{\partial z^{(l)}_j}
 = \sum_k \delta^{(l+1)}_k \, W^{(l+1)}_{kj} \, \sigma'\big(z^{(l)}_j\big), \\
\delta^{(l)} &= \Big( W^{(l+1)\top} \delta^{(l+1)} \Big) \odot \sigma'\big(z^{(l)}\big).
\end{aligned}
$$

**Parameter gradients.** Weight $W^{(l)}_{jk}$ touches only $z^{(l)}_j$, with local derivative $a^{(l-1)}_k$:

$$
\frac{\partial \ell}{\partial W^{(l)}} = \delta^{(l)} \, a^{(l-1)\top}, \qquad \frac{\partial \ell}{\partial b^{(l)}} = \delta^{(l)} .
$$

Each weight gradient is an outer product of "error arriving from above" and "activation arriving from below". It has exactly the shape of $W^{(l)}$, as it must.

**The output layer.** For classification, the last layer usually has no $\sigma$; it produces logits $z$, and the loss is softmax cross-entropy with the true class $y$:

$$
\begin{aligned}
\ell(z, y) &= -\log \frac{e^{z_y}}{\sum_j e^{z_j}} = -z_y + \log \sum_j e^{z_j}, \\
\frac{\partial \ell}{\partial z_k} &= -\mathbb{1}[k = y] + \frac{e^{z_k}}{\sum_j e^{z_j}} = p_k - \mathbb{1}[k = y].
\end{aligned}
$$

The error at the logits is simply "predicted probabilities minus the one-hot target". This identity is one reason frameworks fuse softmax and cross-entropy into one operation: the fused gradient is cheaper and numerically safer than chaining the two separately.

In code, mini-batches are usually stored as rows ($X \in \mathbb{R}^{B \times d}$, $Z = XW + b$), which transposes the formulas: $\partial \ell / \partial W = A^\top \, \partial \ell / \partial Z$. The NumPy version below implements a two-layer network by hand and checks every gradient against finite differences:

```python title="mlp_numpy.py"
import numpy as np

rng = np.random.default_rng(0)
B, d, h, k = 8, 5, 16, 3                     # batch, input, hidden, classes
X = rng.normal(size=(B, d)); y = rng.integers(0, k, size=B)
W1 = rng.normal(size=(d, h)) / np.sqrt(d); b1 = np.zeros(h)
W2 = rng.normal(size=(h, k)) / np.sqrt(h); b2 = np.zeros(k)

def forward(W1, b1, W2, b2):
    Z1 = X @ W1 + b1; A1 = np.tanh(Z1); Z2 = A1 @ W2 + b2
    Z2 = Z2 - Z2.max(axis=1, keepdims=True)          # stable log-softmax
    logp = Z2 - np.log(np.exp(Z2).sum(axis=1, keepdims=True))
    return -logp[np.arange(B), y].mean(), (A1, np.exp(logp))

loss, (A1, P) = forward(W1, b1, W2, b2)
Y = np.eye(k)[y]
dZ2 = (P - Y) / B                                    # softmax + cross-entropy
dW2 = A1.T @ dZ2; db2 = dZ2.sum(0)
dZ1 = (dZ2 @ W2.T) * (1 - A1 ** 2)                   # delta^(1)
dW1 = X.T @ dZ1;  db1 = dZ1.sum(0)

def numeric(M, eps=1e-6):
    G = np.zeros_like(M)
    for i in np.ndindex(M.shape):
        old = M[i]
        M[i] = old + eps; up = forward(W1, b1, W2, b2)[0]
        M[i] = old - eps; dn = forward(W1, b1, W2, b2)[0]
        M[i] = old; G[i] = (up - dn) / (2 * eps)
    return G

for name, M, G in [("W1", W1, dW1), ("b1", b1, db1), ("W2", W2, dW2), ("b2", b2, db2)]:
    N = numeric(M)
    print(name, f"{np.abs(N - G).max() / np.abs(N).max():.1e}")
```

```text
W1 8.9e-10
b1 1.2e-09
W2 9.4e-10
b2 6.2e-10
```

Relative discrepancies around $10^{-9}$ are what correct float64 gradients look like. A bug typically shows up as $10^{-2}$ or worse.

::demo{id="nn-architecture-3d"}

In the architecture explorer above, step through the MLP block and read off the tensor shape at each layer. Every backward quantity derived here ($\delta^{(l)}$, $\partial \ell / \partial W^{(l)}$) has exactly the shape of its forward counterpart ($z^{(l)}$, $W^{(l)}$), which is a quick sanity check when you write gradients by hand.

## A scalar autograd engine in about 60 lines

Hand-derived layer gradients don't scale to arbitrary architectures. Autograd libraries instead give every operation a local derivative rule and let the graph recurrence do the rest. PyTorch, for instance, records operations as they execute and replays them in reverse [@paszke2019pytorch]. The smallest faithful version works on scalars. The design below follows the spirit of Karpathy's *micrograd* [@karpathy2020micrograd], but stores local derivatives as numbers rather than closures, so it mirrors the adjoint recurrence line for line.

```python title="autograd.py"
import math

class Value:
    """A scalar node in a computational graph that records how it was made."""

    def __init__(self, data, parents=(), local_grads=()):
        self.data = float(data)
        self.grad = 0.0                  # adjoint dL/dself, filled by backward()
        self._parents = parents          # nodes this one was computed from
        self._local_grads = local_grads  # d(self)/d(parent) for each parent

    def __add__(self, other):
        other = other if isinstance(other, Value) else Value(other)
        return Value(self.data + other.data, (self, other), (1.0, 1.0))

    def __mul__(self, other):
        other = other if isinstance(other, Value) else Value(other)
        return Value(self.data * other.data, (self, other), (other.data, self.data))

    def __pow__(self, k):  # k is a plain number
        return Value(self.data ** k, (self,), (k * self.data ** (k - 1),))

    def sin(self):
        return Value(math.sin(self.data), (self,), (math.cos(self.data),))

    def exp(self):
        e = math.exp(self.data)
        return Value(e, (self,), (e,))

    def log(self):
        return Value(math.log(self.data), (self,), (1.0 / self.data,))

    def tanh(self):
        t = math.tanh(self.data)
        return Value(t, (self,), (1.0 - t * t,))

    def relu(self):
        return Value(max(0.0, self.data), (self,), (float(self.data > 0),))

    __radd__ = __add__
    __rmul__ = __mul__
    def __neg__(self): return self * -1.0
    def __sub__(self, other): return self + (-other)
    def __rsub__(self, other): return (-self) + other
    def __truediv__(self, other): return self * other ** -1.0

    def backward(self):
        # 1) topological order: every node appears after all of its parents
        order, seen = [], set()
        def visit(v):
            if id(v) not in seen:
                seen.add(id(v))
                for p in v._parents:
                    visit(p)
                order.append(v)
        visit(self)
        # 2) sweep in reverse, pushing each adjoint to the parents (chain rule)
        self.grad = 1.0
        for v in reversed(order):
            for p, local in zip(v._parents, v._local_grads):
                p.grad += v.grad * local   # += : a node may feed several children
```

Three design decisions carry all the weight:

- **Each operation stores its local derivatives at construction time.** For $u \cdot w$ these are $(w, u)$; for $\tanh u$ it is $1 - \tanh^2 u$. That is the forward pass saving what the backward pass will need, which is where reverse mode's memory cost comes from.
- **A topological order guarantees** that when a node's adjoint is pushed to its parents, it is already complete, meaning every child has contributed.
- **`+=` implements the sum over children.** Replace it with `=` and the $x$ in $xy + \sin x$ loses one of its two terms.

Running the example from the trace table:

```python
import math
from autograd import Value

x, y = Value(2.0), Value(3.0)
f = x * y + x.sin()          # f(x, y) = x*y + sin(x)
f.backward()
print(f"f      = {f.data:.6f}")
print(f"df/dx  = {x.grad:.6f}   (exact: y + cos x = {3 + math.cos(2):.6f})")
print(f"df/dy  = {y.grad:.6f}   (exact: x = 2)")
```

```text
f      = 6.909297
df/dx  = 2.583853   (exact: y + cos x = 2.583853)
df/dy  = 2.000000   (exact: x = 2)
```

## Gradient checking

Before trusting an engine (or a hand-written layer) to train anything, compare it against numerical derivatives.

**Why central differences.** Taylor-expand $f$ around $\theta$ in one coordinate:

$$
\begin{aligned}
f(\theta + h) &= f(\theta) + h f'(\theta) + \tfrac{h^2}{2} f''(\theta) + \tfrac{h^3}{6} f'''(\theta) + O(h^4), \\
f(\theta - h) &= f(\theta) - h f'(\theta) + \tfrac{h^2}{2} f''(\theta) - \tfrac{h^3}{6} f'''(\theta) + O(h^4), \\
\frac{f(\theta + h) - f(\theta - h)}{2h} &= f'(\theta) + \tfrac{h^2}{6} f'''(\theta) + O(h^4).
\end{aligned}
$$

The even-order terms cancel, so the truncation error is $O(h^2)$, compared with $O(h)$ for the one-sided difference $\big(f(\theta+h) - f(\theta)\big)/h$.

**Why not make $h$ tiny.** Each evaluation of $f$ carries a rounding error of roughly $\epsilon_{\text{mach}} |f|$, and dividing by $2h$ amplifies it. The total error behaves like

$$
E(h) \approx \frac{h^2}{6} |f'''| + \frac{\epsilon_{\text{mach}} |f|}{h},
\qquad
E'(h) = 0 \;\Rightarrow\; h^\star = \left( \frac{3\, \epsilon_{\text{mach}} |f|}{|f'''|} \right)^{1/3}.
$$

With float64 ($\epsilon_{\text{mach}} \approx 2.2 \times 10^{-16}$) and well-scaled functions, $h^\star$ lands near $10^{-5}$ to $10^{-6}$. In float32 the optimum is far worse, which is why gradient checks run in double precision.

**What to compare.** Absolute differences mean little when gradients span many orders of magnitude. Use a symmetric relative error,

$$
\text{rel}(g_{\text{auto}}, g_{\text{num}}) = \frac{|g_{\text{auto}} - g_{\text{num}}|}{\max\big(\tau, |g_{\text{auto}}| + |g_{\text{num}}|\big)},
$$

with a tiny floor $\tau$ to avoid dividing by zero.

The script below builds a 2-4-1 tanh network out of `Value` nodes, checks all 17 parameter gradients, and then trains it on XOR with plain gradient descent:

```python title="gradcheck.py"
import random
from autograd import Value

random.seed(0)
# A 2-4-1 tanh network on XOR, written with scalar Values.
W1 = [[Value(random.gauss(0, 1)) for _ in range(2)] for _ in range(4)]
b1 = [Value(0.0) for _ in range(4)]
W2 = [Value(random.gauss(0, 1)) for _ in range(4)]
b2 = Value(0.0)
params = [w for row in W1 for w in row] + b1 + W2 + [b2]
data = [((0, 0), 0), ((0, 1), 1), ((1, 0), 1), ((1, 1), 0)]

def loss_fn():
    total = Value(0.0)
    for (x0, x1), t in data:
        h = [(W1[j][0] * x0 + W1[j][1] * x1 + b1[j]).tanh() for j in range(4)]
        out = sum((W2[j] * h[j] for j in range(4)), b2)
        total = total + (out - t) ** 2
    return total * 0.25

# Gradient check: reverse mode vs central differences, one parameter at a time.
for p in params:
    p.grad = 0.0
loss = loss_fn()
loss.backward()
eps, worst = 1e-6, 0.0
for p in params:
    old = p.data
    p.data = old + eps; up = loss_fn().data
    p.data = old - eps; down = loss_fn().data
    p.data = old
    numeric = (up - down) / (2 * eps)
    rel = abs(numeric - p.grad) / max(1e-12, abs(numeric) + abs(p.grad))
    worst = max(worst, rel)
print(f"max relative error over {len(params)} params: {worst:.2e}")

# Plain gradient descent using the same machinery.
for step in range(501):
    for p in params:
        p.grad = 0.0
    loss = loss_fn()
    loss.backward()
    for p in params:
        p.data -= 0.1 * p.grad
    if step % 100 == 0:
        print(f"step {step:3d}  loss {loss.data:.5f}")
```

```text
max relative error over 17 params: 1.47e-09
step   0  loss 2.27483
step 100  loss 0.14122
step 200  loss 0.01812
step 300  loss 0.00046
step 400  loss 0.00001
step 500  loss 0.00000
```

The hidden layer is what makes XOR learnable. No linear model separates it, which is why it serves as the opening example of a feedforward network in Goodfellow et al. (Section 6.1) [@goodfellow2016deep]. Learning such hidden "internal representations" is exactly what backpropagation made practical [@rumelhart1986learning].

> [!TIP]
> Gradient checks are expensive ($2n$ extra evaluations), so in a real model check a random subset of coordinates on a tiny batch. Run them once per new layer or loss, not every training step.

## Pitfalls

> [!WARNING]
> Most autograd bugs are not wrong derivative formulas. They are bookkeeping errors in how adjoints are accumulated, reset or stored.

- **Forgetting to reset gradients.** Adjoints accumulate with `+=`, so a second `backward()` adds to the first. Training loops zero gradients every step; PyTorch's `optimizer.zero_grad()` exists for this reason. Deliberate accumulation across micro-batches uses the same behaviour on purpose.
- **Overwriting instead of accumulating.** The fan-out bug from the trace example. It produces gradients that are wrong but plausible-looking, and only a gradient check catches it reliably.
- **Kinks.** $\mathrm{ReLU}$ and $\max$ are not differentiable at the switch point, and our engine returns $0$ there by convention (a valid subgradient). A finite-difference check that straddles a kink disagrees with *any* convention, so isolated mismatches near zero pre-activations are expected, not bugs.
- **Randomness in the loss.** Dropout or data augmentation inside `loss_fn` makes $f(\theta + h)$ and $f(\theta - h)$ use different random draws. Fix the seed or disable them during checks. Batch normalisation in training mode couples examples in a batch, so check it with a fixed batch.
- **Numerically unstable compositions.** Computing $\log(\mathrm{softmax}(z))$ as two separate operations overflows for large logits. Subtract $\max_j z_j$ first (as in `mlp_numpy.py`) or use a fused log-softmax.
- **Mutating saved values.** Reverse mode evaluates local derivatives at the values recorded in the forward pass. Changing a tensor in place between the forward and backward passes corrupts the gradient. Frameworks either forbid this or detect it with version counters.
- **Deep graphs and recursion.** The toy `backward()` uses a recursive topological sort, so a graph deeper than Python's recursion limit (about 1000 frames by default) will crash it. Production engines traverse iteratively.

## Where this goes next

Everything else in this series assumes cheap, exact gradients. The next question is whether those gradients are *useful* in a deep network, or whether they vanish or explode on the way down. That is the subject of [Initialization, Normalization and Residual Connections](/content/posts/why-deep-networks-train). How the gradient is then *used* (SGD, momentum, Adam) is covered in [First-order methods from GD to Adam](/content/posts/first-order-methods-gd-to-adam). The loss functions being differentiated are derived in [Regression as Maximum Likelihood](/content/posts/regression-as-maximum-likelihood). For the same machinery applied to attention layers, see [the Transformer, line by line](/content/posts/transformer-paper-notes). Reinforcement-learning readers will meet the same reverse-mode engine inside policy-gradient estimators in [Policy Gradients from REINFORCE to PPO](/content/posts/policy-gradients-reinforce-to-ppo).

## Key takeaways

- A program's computational graph turns the chain rule into a local, mechanical procedure: each operation needs only its own derivative rule.
- The adjoint recurrence $\bar v_i = \sum_{j \in \mathrm{children}(i)} \bar v_j \, \partial v_j / \partial v_i$ is backpropagation. The sum over children is essential.
- Forward mode computes Jacobian-vector products (one pass per input). Reverse mode computes vector-Jacobian products (one pass per output). For a scalar loss with many parameters, reverse mode wins by a factor of roughly $n$.
- Reverse mode pays in memory, because it stores the forward trace. Checkpointing trades recomputation for memory.
- In an MLP, $\delta^{(l)} = (W^{(l+1)\top}\delta^{(l+1)}) \odot \sigma'(z^{(l)})$ and $\partial \ell / \partial W^{(l)} = \delta^{(l)} a^{(l-1)\top}$. With softmax cross-entropy, the output error is $p - \text{onehot}(y)$.
- Verify gradients with central differences in float64 using a relative error. Expect agreement near $10^{-9}$ to $10^{-7}$, with isolated exceptions only at kinks.

## Further reading

- Baydin, Pearlmutter, Radul and Siskind, *Automatic Differentiation in Machine Learning: a Survey* [@baydin2018automatic]: the best single overview of forward and reverse mode, dual numbers, and the history of the field.
- Griewank and Walther, *Evaluating Derivatives* [@griewank2008evaluating]: the reference text on algorithmic differentiation, including complexity bounds and checkpointing.
- Goodfellow, Bengio and Courville, *Deep Learning*, Chapter 6.5 on back-propagation and other differentiation algorithms [@goodfellow2016deep].
- Rumelhart, Hinton and Williams, *Learning representations by back-propagating errors* [@rumelhart1986learning]: the short Nature paper that put backpropagation at the centre of neural-network training.
- Karpathy's *micrograd* [@karpathy2020micrograd]: a compact scalar engine with a neural-network library on top, worth reading alongside the code above.
- Paszke et al., *PyTorch* [@paszke2019pytorch]: how a production library implements dynamic reverse-mode autodiff.
