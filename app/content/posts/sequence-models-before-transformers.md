---
title: "Sequence Models before Transformers: RNNs, LSTMs and Seq2Seq with Attention"
date: "2026-12-02"
category: "NLP"
tags: ["NLP", "Deep Learning", "Attention", "Machine Learning"]
excerpt: "Recurrent networks, backpropagation through time and why gradients vanish or explode; how LSTM and GRU gates fix the gradient path; and how encoder-decoder models with additive attention set the stage for the Transformer."
status: published
series: nlp-and-nlu
seriesOrder: 3
bibliography: ["nlp.bib"]
kind: explainer
difficulty: intermediate
---

## Why look back

The Transformer replaced recurrence in most of NLP after 2017 [@vaswani2017attention], so it is fair to ask why recurrent networks deserve a post. There are three reasons. First, the problems that recurrent models ran into, especially gradients that shrink or blow up over long spans, are the problems that attention was designed to sidestep, and they come back whenever a model processes long sequences step by step. Second, the **attention mechanism** itself was introduced inside a recurrent encoder-decoder, and its original form is easier to understand there. Third, gated recurrence keeps reappearing in new architectures, so the ideas have not gone away.

This post builds the story in order: the simple recurrent network, backpropagation through time, the vanishing and exploding gradient analysis, gated cells (LSTM and GRU), the sequence-to-sequence framework, and finally additive attention. The [previous post](/content/posts/word-embeddings-word2vec-glove) produced one vector per word type. The models here produce a vector per word *occurrence* that depends on everything read so far.

## The simple recurrent network

A recurrent neural network (RNN) reads a sequence $x_1, \dots, x_T$ of input vectors, such as word embeddings, and maintains a hidden state $h_t \in \mathbb{R}^n$ that summarizes the prefix $x_{1:t}$. Elman's simple recurrent network feeds the previous hidden state back as an extra input at every step [@elman1990finding]:

$$
\begin{aligned}
h_t &= \tanh\!\big(W h_{t-1} + U x_t + b\big), \\
\hat{y}_t &= \operatorname{softmax}\!\big(V h_t + c\big).
\end{aligned}
$$

The same weights $W$, $U$, $V$ are used at every position, so the model handles sequences of any length with a fixed number of parameters. As a language model, $\hat{y}_t$ is a distribution over the next token, and training minimizes the summed cross-entropy $\mathcal{L} = \sum_t \mathcal{L}_t$ with $\mathcal{L}_t = -\log \hat{y}_t[x_{t+1}]$.

## Backpropagation through time

To train the RNN we unroll it over the sequence. The unrolled network is a deep feed-forward network with one layer per time step and tied weights, and ordinary backpropagation on it is called **backpropagation through time** (BPTT) [@werbos1990backpropagation]. The general mechanics of backpropagation are covered in [backpropagation from scratch](/content/posts/backpropagation-from-scratch). Here we only need the structure of one term.

Write $a_t = W h_{t-1} + U x_t + b$ for the pre-activation, so $h_t = \tanh(a_t)$. The Jacobian of one step is

$$
\frac{\partial h_t}{\partial h_{t-1}} = \operatorname{diag}\!\big(\tanh'(a_t)\big)\, W = \operatorname{diag}\!\big(1 - h_t^{2}\big)\, W .
$$

The loss at time $t$ depends on the hidden state at an earlier time $k$ only through the chain of intermediate states, so

$$
\frac{\partial \mathcal{L}_t}{\partial h_k}
= \frac{\partial \mathcal{L}_t}{\partial h_t} \prod_{j=k+1}^{t} \frac{\partial h_j}{\partial h_{j-1}}
= \frac{\partial \mathcal{L}_t}{\partial h_t} \prod_{j=k+1}^{t} \operatorname{diag}\!\big(1 - h_j^{2}\big)\, W .
$$

The gradient for the shared matrix $W$ sums contributions from every pair $k \le t$:

$$
\frac{\partial \mathcal{L}}{\partial W} = \sum_{t=1}^{T} \sum_{k=1}^{t} \frac{\partial \mathcal{L}_t}{\partial h_t} \left( \prod_{j=k+1}^{t} \frac{\partial h_j}{\partial h_{j-1}} \right) \frac{\partial^{+} h_k}{\partial W},
$$

where $\partial^{+} h_k / \partial W$ is the "immediate" derivative that treats $h_{k-1}$ as a constant. Each long-range term, where $t - k$ is large, contains a product of $t - k$ Jacobians. That product is the source of all the trouble.

In practice, gradients are computed over windows of a fixed length, a scheme called **truncated BPTT**. It bounds memory and compute, but it also means the model receives no gradient signal at all for dependencies longer than the window.

## Vanishing and exploding gradients

Take norms of the product. Using $\|AB\| \le \|A\|\,\|B\|$ and $|\tanh'| \le 1$:

$$
\left\| \prod_{j=k+1}^{t} \operatorname{diag}\!\big(1 - h_j^{2}\big)\, W \right\|
\;\le\; \prod_{j=k+1}^{t} \big\|\operatorname{diag}(1 - h_j^{2})\big\|\, \|W\|
\;\le\; \|W\|^{\,t-k}.
$$

If the largest singular value of $W$ is below 1, the bound decays geometrically in $t - k$. Contributions from distant time steps then become negligible next to recent ones, and the model effectively stops learning long-range dependencies. If $\|W\|$ is above 1, the bound allows exponential growth, although saturation of $\tanh$ can still keep the actual product small.

Bengio, Simard and Frasconi made this precise in 1994 [@bengio1994learning]. Their analysis shows a fundamental tension: for a recurrent system to store information robustly, so that small perturbations of the input do not erase what it remembers, its dynamics must be contracting near the stored states. Contracting dynamics, though, are exactly what make gradients from the distant past vanish. Either the network is sensitive to noise or it struggles to learn long-term dependencies by gradient descent.

Pascanu, Mikolov and Bengio first derived the conditions for a linear recurrence and then extended them to nonlinear activations [@pascanu2013difficulty]. Let $\lambda_1$ be the absolute value of the largest eigenvalue of $W$, and let $\gamma$ bound the derivative of the activation ($\gamma = 1$ for $\tanh$, $\gamma = 1/4$ for the logistic sigmoid). Then $\lambda_1 < 1/\gamma$ is sufficient for long-term components to vanish, and $\lambda_1 > 1/\gamma$ is necessary for them to explode. They also proposed the remedy for explosion that is still standard today: **gradient norm clipping**, which rescales the gradient $g$ to $\tau\, g / \|g\|$ whenever $\|g\| > \tau$ for a threshold $\tau$.

> [!NOTE]
> Exploding gradients are easy to detect (the loss spikes or becomes NaN) and easy to treat with clipping. Vanishing gradients are silent: training proceeds normally, and the model simply never learns the long-range dependency. That asymmetry is why architectural fixes targeted vanishing gradients.

## LSTM: an additive memory path

The long short-term memory (LSTM) network of Hochreiter and Schmidhuber attacks vanishing gradients by changing the architecture [@hochreiter1997long]. The central idea is a memory cell whose self-connection has weight one, which they call the **constant error carousel**: error that flows back along it is neither scaled up nor down. Multiplicative gates control what is written to and read from the cell. The forget gate, which lets the cell decay or reset its contents, was added later by Gers, Schmidhuber and Cummins [@gers2000learning]. Today's "standard" LSTM includes it:

$$
\begin{aligned}
f_t &= \sigma\big(W_f h_{t-1} + U_f x_t + b_f\big) && \text{forget gate} \\
i_t &= \sigma\big(W_i h_{t-1} + U_i x_t + b_i\big) && \text{input gate} \\
o_t &= \sigma\big(W_o h_{t-1} + U_o x_t + b_o\big) && \text{output gate} \\
g_t &= \tanh\big(W_g h_{t-1} + U_g x_t + b_g\big) && \text{candidate} \\
c_t &= f_t \odot c_{t-1} + i_t \odot g_t && \text{cell update} \\
h_t &= o_t \odot \tanh(c_t) && \text{output}
\end{aligned}
$$

Here $\odot$ is elementwise multiplication and every gate has values in $(0, 1)$.

### Why the cell path helps

Differentiate the cell update along the direct path, holding the gates fixed:

$$
\frac{\partial c_t}{\partial c_{t-1}} \bigg|_{\text{direct}} = \operatorname{diag}(f_t),
\qquad
\prod_{j=k+1}^{t} \frac{\partial c_j}{\partial c_{j-1}} \bigg|_{\text{direct}} = \operatorname{diag}\!\Big( \prod_{j=k+1}^{t} f_j \Big).
$$

Compare this with the vanilla RNN. There is no weight matrix in the product and no $\tanh'$ factor, only the forget gates. When the network learns to keep $f_j \approx 1$ for a unit, the gradient along that unit's cell passes through many steps almost unchanged. The update is **additive** ($c_t = f_t \odot c_{t-1} + \dots$) rather than a repeated squashing, which is the same reason residual connections help very deep feed-forward networks; see [why deep networks train](/content/posts/why-deep-networks-train).

Two caveats. The full gradient also flows through $h_{t-1}$ into every gate, and those paths can still vanish. And nothing *forces* $f_t \approx 1$: the network has to learn it. A common practical trick is to initialize the forget-gate bias $b_f$ to a positive value so that the cell starts out remembering.

The snippet below compares the norm of the Jacobian product $\partial h_t / \partial h_0$ in a vanilla $\tanh$ RNN with the direct cell path $\partial c_t / \partial c_0$ of an LSTM whose forget-gate pre-activations are noisy around a bias $b_f$.

```python title="gradient_through_time.py"
import numpy as np

rng = np.random.default_rng(0)
n, T = 32, 100
X = rng.standard_normal((T, n))                      # random inputs, already projected

def rnn_jacobian_norms(radius):
    """||dh_t / dh_0|| for h_t = tanh(W h_{t-1} + x_t), W rescaled to a spectral radius."""
    W = rng.standard_normal((n, n))
    W *= radius / np.max(np.abs(np.linalg.eigvals(W)))
    h, J, norms = np.zeros(n), np.eye(n), {}
    for t in range(1, T + 1):
        h = np.tanh(W @ h + X[t - 1])
        J = (1 - h**2)[:, None] * W @ J               # diag(tanh') W  times  previous J
        norms[t] = np.linalg.norm(J, 2)
    return norms

def lstm_cell_path_norms(forget_bias):
    """Direct path of the LSTM cell: dc_t/dc_{t-1} = diag(f_t), f_t = sigmoid(pre + b_f)."""
    J, norms = np.ones(n), {}
    for t in range(1, T + 1):
        f = 1 / (1 + np.exp(-(0.5 * rng.standard_normal(n) + forget_bias)))
        J = f * J                                     # product of diagonal Jacobians
        norms[t] = np.abs(J).max()
    return norms

rows = {"tanh RNN, radius 0.9": rnn_jacobian_norms(0.9),
        "tanh RNN, radius 3.0": rnn_jacobian_norms(3.0),
        "LSTM cell, b_f = 0":   lstm_cell_path_norms(0.0),
        "LSTM cell, b_f = 5":   lstm_cell_path_norms(5.0)}
print(f"{'path':22s}" + "".join(f"{'t=' + str(t):>10s}" for t in (1, 10, 50, 100)))
for name, r in rows.items():
    print(f"{name:22s}" + "".join(f"{r[t]:10.1e}" for t in (1, 10, 50, 100)))
```

```text
path                         t=1      t=10      t=50     t=100
tanh RNN, radius 0.9     1.6e+00   1.4e-02   2.4e-12   1.6e-25
tanh RNN, radius 3.0     4.6e+00   4.8e+01   7.5e+05   1.9e+11
LSTM cell, b_f = 0       7.2e-01   2.7e-03   5.2e-15   8.5e-30
LSTM cell, b_f = 5       1.0e+00   9.5e-01   7.3e-01   5.1e-01
```

The vanilla RNN either vanishes (radius 0.9: twenty-five orders of magnitude in 100 steps) or explodes (radius 3.0). The LSTM cell path is no magic either: with forget gates around $\sigma(0) = 0.5$ it vanishes just as fast. With forget gates near one, the signal survives 100 steps at half strength. The architecture does not guarantee long memory. It makes long memory *representable with a simple, learnable setting*, which is a much easier thing for gradient descent to find.

### Which parts of the LSTM matter?

Greff et al. ran a large ablation over eight LSTM variants on speech recognition, handwriting recognition and polyphonic music modeling [@greff2017lstm]. As reported in their abstract, none of the variants significantly improved on the standard architecture, and the forget gate and the output activation function were the most critical components.

## GRU: fewer gates, same idea

Cho et al. introduced a simpler gated unit as part of their RNN encoder-decoder for statistical machine translation [@cho2014learning]. It is now called the **gated recurrent unit** (GRU):

$$
\begin{aligned}
z_t &= \sigma\big(W_z h_{t-1} + U_z x_t\big) && \text{update gate} \\
r_t &= \sigma\big(W_r h_{t-1} + U_r x_t\big) && \text{reset gate} \\
\tilde{h}_t &= \tanh\big(W (r_t \odot h_{t-1}) + U x_t\big) && \text{candidate} \\
h_t &= z_t \odot h_{t-1} + (1 - z_t) \odot \tilde{h}_t && \text{interpolation}
\end{aligned}
$$

The GRU merges the cell and hidden state and couples forgetting with writing: the update gate $z_t$ interpolates between keeping the old state and taking the candidate. The direct path Jacobian is $\operatorname{diag}(z_t)$, which plays the role of the LSTM's forget gate. The reset gate decides how much of the previous state enters the candidate; when it is close to zero, the candidate ignores the past. Because every unit has its own gates, Cho et al. expect units to specialize to different time scales: units capturing short-term dependencies tend to have frequently active reset gates, and units capturing longer-term dependencies have mostly active update gates [@cho2014learning]. (Conventions differ between papers and libraries on whether $z_t$ or $1 - z_t$ multiplies the old state; the structure is the same.)

Chung et al. compared LSTM and GRU units on polyphonic music and speech signal modeling and, in their words, found the GRU "comparable to LSTM", with both gated units better than plain $\tanh$ units [@chung2014empirical].

## Sequence to sequence

Many NLP tasks map a sequence to a sequence of a different length: translation, summarization, question answering. Sutskever, Vinyals and Le proposed the now-standard **encoder-decoder** recipe [@sutskever2014sequence], and Cho et al. described a closely related RNN encoder-decoder at the same time [@cho2014learning]:

1. An **encoder** RNN reads the source $x_1, \dots, x_{T_x}$ and its final state becomes a fixed-length vector $v$.
2. A **decoder** RNN, initialized from $v$, generates the target one token at a time, feeding each generated token back as the next input, and models $p(y_1, \dots, y_{T_y} \mid x) = \prod_{i} p(y_i \mid y_{<i}, v)$.
3. Training maximizes the log-likelihood of reference translations with the decoder fed the *reference* previous tokens (teacher forcing). Decoding uses beam search.

Sutskever et al. used deep LSTMs with four layers and reported several findings [@sutskever2014sequence]:

- On WMT'14 English to French, an ensemble of five LSTMs reached a BLEU score of 34.81 by direct decoding, compared with 33.30 for a phrase-based statistical baseline.
- Reversing the order of the words in the source sentence (but not the target) was, in their words, "extremely valuable". As reported, it reduced test perplexity from 5.8 to 4.7 and increased test BLEU from 25.9 to 30.6.

The reversal trick is revealing. Reversed, the first source words sit close to the first target words, which creates short-range dependencies that gradient descent can find early. It is a workaround for the bottleneck that the next section removes.

### The fixed-length bottleneck

The decoder sees the source only through one vector $v$ of fixed size, however long the sentence. Bahdanau, Cho and Bengio conjectured that this fixed-length vector is a bottleneck for translation quality, especially on long sentences [@bahdanau2015neural].

## Additive attention

Their fix keeps *all* encoder states and lets the decoder choose which ones to read at every step [@bahdanau2015neural]. The encoder is a bidirectional RNN, so each **annotation** $h_j$ concatenates a forward and a backward state and summarizes the whole sentence with a focus around position $j$. At decoder step $i$, with previous decoder state $s_{i-1}$:

$$
\begin{aligned}
e_{ij} &= v_a^{\top} \tanh\!\big(W_a s_{i-1} + U_a h_j\big) && \text{alignment score} \\
\alpha_{ij} &= \frac{\exp(e_{ij})}{\sum_{k=1}^{T_x} \exp(e_{ik})} && \text{attention weights} \\
c_i &= \sum_{j=1}^{T_x} \alpha_{ij}\, h_j && \text{context vector} \\
s_i &= f\big(s_{i-1}, y_{i-1}, c_i\big), \quad p(y_i \mid y_{<i}, x) = g\big(y_{i-1}, s_i, c_i\big).
\end{aligned}
$$

The score function is a one-hidden-layer network, which is why this form is called **additive** attention. The alignment is *soft*: $c_i$ is a weighted average, so the whole model stays differentiable and is trained end to end, with no alignment supervision. The weights $\alpha_{ij}$ form an alignment matrix between target and source positions that can be inspected after training.

### A worked example

Here is one decoder step computed by hand with random parameters: four source positions, three-dimensional states, and a five-unit scoring layer.

```python title="additive_attention.py"
import numpy as np

rng = np.random.default_rng(42)
Tx, n, p = 4, 3, 5                  # source length, state size, attention hidden size
H = rng.standard_normal((Tx, n))    # encoder annotations h_1..h_4 (one row each)
s_prev = rng.standard_normal(n)     # decoder state s_{i-1}
W_a = rng.standard_normal((p, n))   # projects the decoder state
U_a = rng.standard_normal((p, n))   # projects each annotation
v_a = rng.standard_normal(p)

# Additive (Bahdanau) scores: e_ij = v_a^T tanh(W_a s_{i-1} + U_a h_j)
e = np.tanh(W_a @ s_prev + H @ U_a.T) @ v_a
alpha = np.exp(e - e.max()); alpha /= alpha.sum()   # softmax over source positions
c = alpha @ H                                       # context vector c_i

print("scores  e    :", e.round(3))
print("weights alpha:", alpha.round(3), " sum =", alpha.sum().round(6))
print("context c    :", c.round(3))
# Note: U_a @ h_j does not depend on the decoder step, so it can be precomputed once.
```

```text
scores  e    : [ 0.007 -1.099 -0.249  0.907]
weights alpha: [0.219 0.073 0.169 0.539]  sum = 1.0
context c    : [-0.303  0.051  0.486]
```

Position 4 receives more than half of the weight, so the context vector is pulled toward $h_4$. In a trained model, these weights would peak on the source words being translated at step $i$. The softmax subtracts the maximum score first, a standard trick that leaves the result unchanged and avoids overflow.

### Reported effect

Bahdanau et al. compared their attention model (RNNsearch) with a plain encoder-decoder (RNNencdec) on English to French, with models trained on sentences of up to 30 or 50 words [@bahdanau2015neural]. In their Table 1, on all test sentences, RNNsearch-50 scored 26.75 BLEU against 17.82 for RNNencdec-50. They also reported that RNNsearch-30 outperformed RNNencdec-50, and that while the plain encoder-decoder's quality dropped sharply as sentences grew longer, RNNsearch-50 showed no deterioration even for sentences of 50 words or more.

### From additive to dot-product attention

Luong, Pham and Manning compared several scoring functions, including the dot product $s_i^{\top} h_j$ and a bilinear "general" form $s_i^{\top} W h_j$, and proposed global and local variants [@luong2015effective]. As reported in their abstract, local attention gave a gain of 5.0 BLEU points over non-attentional systems on WMT English-German. Dot-product scores are cheaper because they reduce to matrix multiplications. The Transformer keeps exactly this idea, scales the dot product by $1/\sqrt{d_k}$, and removes the recurrence altogether so that every position attends to every other position in parallel [@vaswani2017attention]. The [Transformer paper notes](/content/posts/transformer-paper-notes) pick up from here.

::demo{id="attention-viewer"}

The attention viewer computes scaled dot-product attention over a sentence. Compare it with the additive form above: pick one query token, look at its row of weights, and check that the weights sum to one. Then ask which source tokens a recurrent decoder would have had to squeeze into a single vector without attention.

## Pitfalls

**Truncation hides long dependencies.** With truncated BPTT, the gradient never connects events farther apart than the window, whatever the architecture. Long-memory claims should be checked against the training window.

**Clipping treats a symptom.** Gradient clipping prevents explosions from wrecking training but does nothing for vanishing gradients. Watch the gradient norm as well as the loss.

**Teacher forcing creates a train/test mismatch.** During training the decoder always sees correct previous tokens. At test time it sees its own predictions, so one early mistake can compound. Beam search mitigates this but does not remove it.

**Attention weights are not explanations.** An alignment matrix is a useful diagnostic, but a high weight does not prove the model *used* that token for the reason a human would. Treat attention maps as hypotheses to test, not as ground truth.

**Sequential computation limits speed.** An RNN must process step $t$ before step $t+1$, so a sequence of length $T$ takes $T$ sequential steps however much hardware is available. The Transformer paper names this lack of parallelism within a training example as a central motivation for dropping recurrence [@vaswani2017attention].

## Key takeaways

- An RNN shares weights across time and is trained by backpropagation through time. Long-range gradient terms contain products of many Jacobians $\operatorname{diag}(\tanh'(a_j))\,W$.
- Those products vanish or explode geometrically, and there is a basic tension between storing information robustly and learning it by gradient descent [@bengio1994learning]. Clipping handles explosion; vanishing needs architecture.
- The LSTM's cell update is additive, and its direct-path Jacobian is $\operatorname{diag}(f_t)$. Forget gates near one carry gradients across many steps. The GRU achieves the same effect with an update gate.
- Seq2seq maps sequences to sequences with an encoder-decoder pair but squeezes the source into one fixed-length vector.
- Additive attention removes the bottleneck by recomputing a weighted average of all encoder states at every decoder step. Dot-product attention, and then the Transformer, followed directly.

## Further reading

- Bengio, Simard and Frasconi on why long-term dependencies are hard [@bengio1994learning], and Pascanu et al. on exploding gradients and clipping [@pascanu2013difficulty].
- The LSTM paper [@hochreiter1997long], the forget gate [@gers2000learning], and the ablation study of Greff et al. [@greff2017lstm].
- Cho et al. on the GRU and the RNN encoder-decoder [@cho2014learning]; Sutskever et al. on seq2seq [@sutskever2014sequence].
- Bahdanau et al. [@bahdanau2015neural] and Luong et al. [@luong2015effective] on attention for translation.
- For sequence modelling beyond text, the legacy [Time Series Forecasting](/content/reports/timeseries) report surveys current forecasting models, including Transformer and linear-complexity architectures. For a routing application of attention-based encoder-decoders, see the notes on [Attention, Learn to Solve Routing Problems](/content/posts/Attention_Learn_to_Solve_Routing_Problem).
- Previous in this series: [word embeddings](/content/posts/word-embeddings-word2vec-glove). Next: [BERT paper notes](/content/posts/bert-paper-notes).
