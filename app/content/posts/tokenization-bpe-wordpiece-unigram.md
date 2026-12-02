---
title: "Tokenization: BPE, WordPiece and Unigram Language Models"
date: "2026-12-02"
category: "NLP"
tags: ["NLP", "Tokenization", "Transformers", "Machine Learning"]
excerpt: "How modern NLP systems cut text into subword units: byte-pair encoding, WordPiece and the unigram language model, with from-scratch code, a likelihood derivation, SentencePiece and byte-level BPE."
status: published
series: nlp-and-nlu
seriesOrder: 1
bibliography: ["nlp.bib"]
kind: tutorial
difficulty: intro
---

## Why tokenization deserves a whole post

A neural language model never sees text. It sees a sequence of integers, each one an index into a fixed vocabulary, and everything it learns is learned about those integers. The function that turns a string into that sequence is the **tokenizer**. It runs before the first layer and after the last, and it decides what the model can and cannot represent.

There are two obvious choices, and both are bad.

- **Words.** Split on whitespace and punctuation and give every distinct word an id. Sequences stay short, but the vocabulary is open-ended. Names, numbers, typos, compounds and morphologically rich languages keep producing words that were never seen in training. Those words collapse into a single unknown token, and the model cannot even copy them.
- **Characters** (or bytes). The vocabulary is tiny and nothing is ever out of vocabulary, but sequences become several times longer. That is expensive for attention, whose cost grows quadratically with length, and it forces the network to spend capacity re-learning spelling.

**Subword tokenization** sits between the two. Frequent strings such as `the` or `tion` get their own units, and rare words are assembled from smaller pieces, down to single characters or bytes if necessary. Sennrich, Haddow and Birch made this the standard recipe for neural machine translation, reporting gains of up to 1.1 and 1.3 BLEU over a back-off dictionary baseline on English to German and English to Russian [@sennrich2016neural]. Nearly every large model since has used one of three algorithms: byte-pair encoding (BPE), WordPiece, or the unigram language model.

This tutorial builds all three from scratch in a few dozen lines each, derives what WordPiece's merge rule is actually optimizing, and then covers the engineering layer around them: SentencePiece and byte-level BPE. It ends with the failure modes that show up in practice.

## Notation and definitions

Let $\Sigma$ be a base alphabet: Unicode characters, or the 256 byte values. A **vocabulary** $\mathcal{V}$ is a finite set of strings over $\Sigma$ that always contains every symbol of $\Sigma$, so that any input can be represented.

> [!DEFINITION]
> A **segmentation** of a string $X$ over $\mathcal{V}$ is a sequence $\mathbf{x} = (x_1, \dots, x_M)$ with every $x_i \in \mathcal{V}$ and $x_1 x_2 \cdots x_M = X$ (concatenation). We write $S(X)$ for the set of all such segmentations. A **tokenizer** is a rule that picks one element of $S(X)$, or a distribution over $S(X)$. It is **lossless** if the original string, including its whitespace, can be recovered exactly from the token sequence.

Even a small vocabulary admits many segmentations. With $\mathcal{V} = \{\texttt{h}, \texttt{u}, \texttt{g}, \texttt{s}, \texttt{hu}, \texttt{ug}, \texttt{hug}\}$, the word `hugs` can be split as `hug+s`, `hu+g+s`, `h+ug+s` or `h+u+g+s`. Each algorithm below answers two separate questions:

1. **Training:** how do we choose $\mathcal{V}$ from a corpus, given a target size $\lvert \mathcal{V} \rvert$?
2. **Inference:** given $\mathcal{V}$, which element of $S(X)$ do we output?

BPE and WordPiece learn the vocabulary bottom-up by merging, and segment deterministically. The unigram model learns top-down by pruning, and has a probabilistic segmentation rule. Before any of them run, most pipelines apply **normalization** (for example Unicode NFKC) and **pre-tokenization** (splitting into words, usually at whitespace and punctuation). Merges are then learned inside words, never across them. That detail matters more than it seems, and we return to it under SentencePiece.

## Byte-pair encoding

BPE began as a data-compression scheme, as Sennrich et al. note: repeatedly replace the most frequent pair of adjacent symbols with a new symbol. Applied to a word-frequency table, the procedure is:

1. Represent every word as a sequence of characters followed by an end-of-word marker. Sennrich et al. write it as `</w>`; the code below uses `_`.
2. Count every adjacent symbol pair, weighting each word by its corpus frequency.
3. Merge the most frequent pair everywhere it occurs, add the merged symbol to the vocabulary, and record the merge.
4. Repeat until the vocabulary reaches the target size.

The final vocabulary size is the initial alphabet plus the number of merges, which makes the number of merges the single hyperparameter [@sennrich2016neural]. The end-of-word marker lets the model distinguish `st` inside a word from `st` at the end of one, and it makes detokenization unambiguous.

```python title="bpe.py"
from collections import Counter

def train_bpe(word_counts, num_merges):
    """Learn BPE merges from {word: count}. '_' marks the end of a word."""
    vocab = {tuple(w) + ("_",): c for w, c in word_counts.items()}
    merges = []
    for _ in range(num_merges):
        pairs = Counter()
        for symbols, c in vocab.items():
            for a, b in zip(symbols, symbols[1:]):
                pairs[a, b] += c
        if not pairs:
            break
        best = max(pairs, key=pairs.get)  # ties: first pair seen
        merges.append(best)
        vocab = {merge_pair(s, best): c for s, c in vocab.items()}
    return merges

def merge_pair(symbols, pair):
    out, i = [], 0
    while i < len(symbols):
        if i + 1 < len(symbols) and (symbols[i], symbols[i + 1]) == pair:
            out.append(symbols[i] + symbols[i + 1]); i += 2
        else:
            out.append(symbols[i]); i += 1
    return tuple(out)

def encode(word, merges):
    symbols = tuple(word) + ("_",)
    for pair in merges:                 # replay merges in learned order
        symbols = merge_pair(symbols, pair)
    return list(symbols)

corpus = {"low": 5, "lower": 2, "newest": 6, "widest": 3}
merges = train_bpe(corpus, 10)
for i, m in enumerate(merges, 1):
    print(i, m)
for w in ["lowest", "newer", "wider", "slow"]:
    print(w, "->", encode(w, merges))
```

Running it on the toy corpus from Sennrich et al. prints:

```text
1 ('e', 's')
2 ('es', 't')
3 ('est', '_')
4 ('l', 'o')
5 ('lo', 'w')
6 ('n', 'e')
7 ('ne', 'w')
8 ('new', 'est_')
9 ('low', '_')
10 ('w', 'i')
lowest -> ['low', 'est_']
newer -> ['new', 'e', 'r', '_']
wider -> ['wi', 'd', 'e', 'r', '_']
slow -> ['s', 'low_']
```

Notice three things. The word `lowest` never appears in the corpus, yet it is encoded as two meaningful pieces, `low` and the suffix `est_`. The pair counts are weighted, so `es` wins the first round with count $6 + 3 = 9$ because `newest` and `widest` are frequent. And inference is a **replay** of the merge list in training order, not a search for the shortest segmentation. That greedy replay is why BPE is deterministic and fast, and also why it sometimes produces odd splits: `slow` becomes `s` + `low_` because `low_` was learned as a unit.

The naive trainer recounts every pair after every merge. Production implementations index pair positions and update counts incrementally; SentencePiece, for example, describes an $O(N \log N)$ BPE trainer built on a priority queue, in place of the naive $O(N^2)$ scan [@kudo2018sentencepiece].

::demo{id="tokenizer-playground"}

The tokenizer playground trains BPE from scratch in your browser. Paste a paragraph, step through the merges one at a time, and watch which pairs win early. Then type a word that is not in your training text and see how it splits.

## WordPiece

WordPiece predates the BPE-for-NMT paper. Schuster and Nakajima introduced it for Japanese and Korean voice search, where text has no reliable spaces and the vocabulary would otherwise be unbounded [@schuster2012japanese]. Their training loop has the same shape as BPE's: start from the basic characters, then repeatedly add a new unit formed by joining two existing units. The selection rule is different, though. Instead of the most frequent pair, they add the unit that **most increases the likelihood of the training data under a language model** built on the current inventory, stopping at a target size or when the gain falls below a threshold. Kudo summarizes the difference in one line: WordPiece uses a likelihood instead of frequency [@kudo2018subword].

Google's neural machine translation system adopted WordPiece with a shared source and target vocabulary, a special marker `_` at the *start* of each word, and 8k to 32k units [@wu2016google]. BERT later used a 30,000-unit WordPiece vocabulary that marks *continuations* instead, so `playing` becomes `play` + `##ing` [@devlin2019bert]. The two marking conventions encode the same information.

### What does the likelihood criterion prefer?

The original training code was never released, so it is worth deriving what "largest likelihood gain" means in the simplest setting: a unigram language model over units with maximum-likelihood probabilities.

Let $c_u$ be the count of unit $u$ in the segmented corpus and $N = \sum_u c_u$. The maximum-likelihood unigram model sets $p_u = c_u / N$, so the corpus log-likelihood is

$$
L = \sum_u c_u \log \frac{c_u}{N} = \sum_u c_u \log c_u - N \log N .
$$

Now merge $k$ adjacent occurrences of the pair $(a, b)$, with $a \neq b$, into a new unit $ab$. Then $c_a \to c_a - k$, $c_b \to c_b - k$, $c_{ab} = k$, and $N \to N - k$, because every merge turns two tokens into one. Writing $g(c) = c \log c$, the exact change is

$$
\Delta L = g(k) + \big[g(c_a - k) - g(c_a)\big] + \big[g(c_b - k) - g(c_b)\big] - \big[g(N - k) - g(N)\big].
$$

When $k$ is small relative to $c_a$, $c_b$ and $N$, a first-order expansion $g(c - k) - g(c) \approx -k\,(\log c + 1)$ gives

$$
\begin{aligned}
\Delta L &\approx k \log k - k(\log c_a + 1) - k(\log c_b + 1) + k(\log N + 1) \\
&= k \left[ \log \frac{k\,N}{c_a\, c_b} - 1 \right] \\
&= k \left[ \log \frac{k/N}{(c_a/N)(c_b/N)} - 1 \right] = k \,\big[\operatorname{PMI}(a, b) - 1\big],
\end{aligned}
$$

where $\operatorname{PMI}(a,b) = \log \frac{p_{ab}}{p_a p_b}$ is the pointwise mutual information of the pair. This is our own back-of-the-envelope derivation, not a formula from the WordPiece papers, but it makes the contrast clear:

- **BPE** ranks pairs by $k$ alone, the raw co-occurrence count.
- **Likelihood gain** ranks by $k$ times (PMI minus one). A frequent pair whose parts are common everywhere has low PMI and can even *lower* the likelihood.
- A widely used open reconstruction, the Hugging Face course, scores pairs by $k / (c_a c_b)$ [@huggingface2026wordpiece]. It explicitly calls this its best guess, since Google never released the training code. That score ranks by PMI alone and favors rare parts that almost always occur together.

A toy count table (invented numbers, chosen to separate the three rules) shows that they can disagree completely:

```python title="merge_gain.py"
import math

def unigram_loglik(counts):
    n = sum(counts.values())
    return sum(c * math.log(c / n) for c in counts.values() if c > 0)

def exact_gain(counts, a, b, k):
    """Log-likelihood change when k adjacent (a, b) occurrences become one unit ab."""
    new = dict(counts)
    new[a] -= k; new[b] -= k; new[a + b] = k
    return unigram_loglik(new) - unigram_loglik(counts)

def leading_term(counts, a, b, k):
    n = sum(counts.values())
    return k * (math.log(k * n / (counts[a] * counts[b])) - 1)

counts = {"q": 1_000, "u": 30_000, "t": 80_000, "h": 50_000, "e": 120_000, "x": 900_000}
cands = [("q", "u", 950), ("t", "h", 20_000), ("h", "e", 9_000), ("e", "x", 25_000)]
rows = []
for a, b, k in cands:
    rows.append((a + b, k, exact_gain(counts, a, b, k), leading_term(counts, a, b, k),
                 k / (counts[a] * counts[b])))
    print(f"{a + b}: k={k:6d}  exact gain={rows[-1][2]:9.0f}  "
          f"leading term={rows[-1][3]:9.0f}  k/(c_a c_b)={rows[-1][4]:.1e}")
print("BPE (max k)            picks", max(rows, key=lambda r: r[1])[0])
print("max likelihood gain    picks", max(rows, key=lambda r: r[2])[0])
print("max k/(c_a c_b) score  picks", max(rows, key=lambda r: r[4])[0])
```

```text
qu: k=   950  exact gain=     3306  leading term=     2491  k/(c_a c_b)=3.2e-05
th: k= 20000  exact gain=    22760  leading term=    15516  k/(c_a c_b)=5.0e-06
he: k=  9000  exact gain=    -2678  leading term=    -3854  k/(c_a c_b)=1.5e-06
ex: k= 25000  exact gain=   -54532  leading term=   -57422  k/(c_a c_b)=2.3e-07
BPE (max k)            picks ex
max likelihood gain    picks th
max k/(c_a c_b) score  picks qu
```

The leading term tracks the sign and the ranking of the exact gain. It is loose for `qu`, where $k$ is 95% of $c_q$ and the small-$k$ assumption fails. Real WordPiece trainers use richer language models and many engineering shortcuts, so read this as intuition about the criterion, not as a description of any particular implementation.

### Inference: greedy longest match first

At inference time, BERT-style WordPiece does not replay merges. It keeps only the vocabulary and, for each word, repeatedly takes the **longest prefix that is in the vocabulary**, then continues from where that prefix ended, using `##`-prefixed pieces for word-internal positions. Song et al. call this strategy maximum matching (MaxMatch) and give a linear-time algorithm for it based on Aho-Corasick-style trie links [@song2021fast]. The quadratic version is short:

```python title="wordpiece.py"
def wordpiece(word, vocab, unk="[UNK]"):
    """Greedy longest-match-first (MaxMatch), BERT-style '##' continuations."""
    pieces, start = [], 0
    while start < len(word):
        end = len(word)
        while end > start:
            piece = word[start:end] if start == 0 else "##" + word[start:end]
            if piece in vocab:
                break
            end -= 1
        if end == start:          # no piece matched: the whole word is unknown
            return [unk]
        pieces.append(piece)
        start = end
    return pieces

vocab = {"un", "##aff", "##able", "aff", "##ord", "##a", "##b", "##l", "##e",
         "hug", "##s", "##ging", "##g", "##ing", "h", "##u"}
for w in ["unaffable", "hugs", "hugging", "huge", "xyz"]:
    print(f"{w:10s} -> {wordpiece(w, vocab)}")
```

```text
unaffable  -> ['un', '##aff', '##able']
hugs       -> ['hug', '##s']
hugging    -> ['hug', '##ging']
huge       -> ['hug', '##e']
xyz        -> ['[UNK]']
```

Two behaviors stand out. Greedy matching is not globally optimal: `hugging` becomes `hug` + `##ging`, not `hug` + `##g` + `##ing`, because the longest available piece wins at each step. And if any part of a word cannot be matched, BERT's reference implementation maps the *whole word* to `[UNK]`, not just the offending character [@googleresearch2018bert]. A well-trained vocabulary includes every base character, in both word-initial and `##` forms, so `[UNK]` is rare in practice, but it is a real failure mode for unusual scripts and symbols.

## The unigram language model

Kudo turned the problem around [@kudo2018subword]. Instead of growing a vocabulary by merges, assume each piece is drawn independently:

$$
P(\mathbf{x}) = \prod_{i=1}^{M} p(x_i), \qquad \sum_{v \in \mathcal{V}} p(v) = 1 ,
$$

and segment a string by choosing the most probable segmentation,

$$
\mathbf{x}^\ast = \arg\max_{\mathbf{x} \in S(X)} P(\mathbf{x}),
$$

which the Viterbi algorithm finds in $O(\lvert X \rvert \cdot \ell_{\max})$ time, where $\ell_{\max}$ is the length of the longest piece.

### Training by EM and pruning

If the vocabulary were known, the piece probabilities could be fit by maximizing the marginal likelihood of the corpus $D = \{X^{(1)}, \dots, X^{(\lvert D \rvert)}\}$, summing over the hidden segmentations:

$$
\mathcal{L}(p) = \sum_{s=1}^{\lvert D \rvert} \log \sum_{\mathbf{x} \in S(X^{(s)})} P(\mathbf{x}).
$$

This is a latent-variable problem, so Kudo uses expectation-maximization. The E-step computes the expected number of times each piece $v$ is used, $\mathbb{E}[n_v] = \sum_s \sum_{\mathbf{x}} P(\mathbf{x} \mid X^{(s)})\, n_v(\mathbf{x})$, where $n_v(\mathbf{x})$ counts occurrences of $v$ in $\mathbf{x}$. A forward-backward pass over the segmentation lattice computes these counts without enumerating segmentations. The M-step renormalizes, $p(v) \leftarrow \mathbb{E}[n_v] / \sum_u \mathbb{E}[n_u]$.

The vocabulary itself is found top-down [@kudo2018subword]:

1. Start from a large seed vocabulary, for example all characters plus the most frequent substrings.
2. Run EM to fit $p$.
3. For every piece, compute $\text{loss}_i$, how much $\mathcal{L}$ would drop if that piece were removed.
4. Keep the top $\eta\%$ of pieces by loss (Kudo gives $\eta = 80$ as an example), always keeping single characters, and repeat until the target size is reached.

### Subword regularization

The payoff of a probabilistic tokenizer is that it can return *many* segmentations, each with a probability. Kudo's **subword regularization** samples a fresh segmentation of each training sentence at every update, so the downstream model sees `hug+s`, `hugs` and `h+ug+s` and learns that they mean the same thing. The sampling distribution is sharpened or flattened by a temperature-like exponent $\alpha$:

$$
P(\mathbf{x}_i \mid X) \approx \frac{P(\mathbf{x}_i)^{\alpha}}{\sum_{j=1}^{l} P(\mathbf{x}_j)^{\alpha}},
$$

taken over the $l$-best segmentations. A small $\alpha$ is closer to uniform; a large $\alpha$ approaches the Viterbi segmentation. Kudo also describes exact sampling over all segmentations with forward-filtering backward-sampling [@kudo2018subword]. The snippet below runs Viterbi on a toy vocabulary and then enumerates all eight segmentations of `hugs` to show the effect of $\alpha$:

```python title="unigram.py"
import math
import numpy as np

# A toy unigram vocabulary: piece -> probability (single characters always kept).
p = {"h": .05, "u": .04, "g": .05, "s": .06, "hu": .03, "ug": .05,
     "gs": .02, "hug": .10, "ugs": .01, "hugs": .04}
logp = {k: math.log(v) for k, v in p.items()}

def viterbi(x):
    """Most probable segmentation under P(x) = prod p(x_i)."""
    best = [0.0] + [-math.inf] * len(x)     # best[i]: best log-prob of x[:i]
    back = [0] * (len(x) + 1)
    for end in range(1, len(x) + 1):
        for start in range(end):
            piece = x[start:end]
            if piece in logp and best[start] + logp[piece] > best[end]:
                best[end], back[end] = best[start] + logp[piece], start
    pieces, end = [], len(x)
    while end > 0:
        pieces.append(x[back[end]:end]); end = back[end]
    return pieces[::-1], best[-1]

def all_segmentations(x):
    if not x:
        yield []
    for i in range(1, len(x) + 1):
        if x[:i] in p:
            for rest in all_segmentations(x[i:]):
                yield [x[:i]] + rest

pieces, score = viterbi("hugs")
print("Viterbi:", pieces, round(score, 3), "| candidates:", len(list(all_segmentations("hugs"))))
segs = list(all_segmentations("hugs"))
lp = np.array([sum(logp[s] for s in seg) for seg in segs])
for alpha in (1.0, 0.2):
    q = np.exp(alpha * lp); q /= q.sum()     # P(x|X)^alpha, renormalized
    top = np.argsort(-q)[:3]
    print(f"alpha={alpha}:", [("+".join(segs[i]), round(float(q[i]), 3)) for i in top])
rng = np.random.default_rng(0)
q = np.exp(0.2 * lp); q /= q.sum()
print("samples:", ["+".join(segs[i]) for i in rng.choice(len(segs), 5, p=q)])
```

```text
Viterbi: ['hugs'] -3.219 | candidates: 8
alpha=1.0: [('hugs', 0.844), ('hug+s', 0.127), ('hu+gs', 0.013)]
alpha=0.2: [('hugs', 0.279), ('hug+s', 0.191), ('hu+gs', 0.121)]
samples: ['hug+s', 'h+ugs', 'h+u+g+s', 'h+u+g+s', 'hugs']
```

With $\alpha = 1$ the single-piece reading takes 84% of the mass; with $\alpha = 0.2$ the distribution flattens and the sampler produces character-level and mixed splits. BPE cannot do this directly because its segmentation is a deterministic replay. Provilkov et al. showed that randomly skipping merges during training, called **BPE-dropout**, recovers a similar regularizing effect inside the BPE framework [@provilkov2020bpe].

Kudo frames BPE and the unigram model as two compression principles: BPE is a dictionary encoder that reduces the number of symbols, while the unigram model is an entropy encoder that minimizes total code length, since an optimal code spends $-\log p_s$ bits on symbol $s$ [@kudo2018subword]. In a controlled comparison of masked language models pretrained with each tokenizer, Bostrom and Durrett report that unigram tokenization matches or outperforms BPE on downstream tasks in English and Japanese, and that its pieces align more closely with morphology [@bostrom2020byte].

## SentencePiece: no pre-tokenizer required

Everything so far assumed that the text had already been split into words. That assumption breaks for languages written without spaces, and it makes detokenization lossy: if `Hello world.` is pre-tokenized into `Hello`, `world` and `.`, the tokens no longer record whether there was a space before the period.

SentencePiece removes the assumption [@kudo2018sentencepiece]. It treats the input as a raw stream of Unicode characters, normalizes it (NFKC by default), and replaces each space with the visible meta-symbol `▁` (U+2581) before training. Whitespace then becomes an ordinary symbol that pieces can contain, so `Hello world.` might become `▁He`, `ll`, `o`, `▁world`, `.`, and detokenization is a concatenation followed by turning `▁` back into a space. The paper states the property as $\text{Decode}(\text{Encode}(\text{Normalize}(\text{text}))) = \text{Normalize}(\text{text})$ and calls it **lossless tokenization**. SentencePiece is a toolkit, not an algorithm. It implements both BPE and the unigram model behind the same interface, which is why "SentencePiece tokenizer" in a model card does not by itself tell you which one is in use.

## Byte-level BPE

Character-level BPE still needs a base alphabet, and Unicode is large. The GPT-2 report points out that a BPE over Unicode code points would need a base vocabulary of over 130,000 symbols before any merges, much more than the 32,000 to 64,000 tokens typical for BPE vocabularies [@radford2019language]. The fix is to run BPE over **UTF-8 bytes**, so the base alphabet has exactly 256 symbols and every string, in any script, including emoji, is representable with no unknown token:

```python title="bytes_demo.py"
for text in ["tokenization", "naïve café", "東京", "🙂"]:
    b = text.encode("utf-8")
    print(f"{text!r}: {len(text)} chars, {len(b)} bytes -> {list(b)}")
```

```text
'tokenization': 12 chars, 12 bytes -> [116, 111, 107, 101, 110, 105, 122, 97, 116, 105, 111, 110]
'naïve café': 10 chars, 12 bytes -> [110, 97, 195, 175, 118, 101, 32, 99, 97, 102, 195, 169]
'東京': 2 chars, 6 bytes -> [230, 157, 177, 228, 186, 172]
'🙂': 1 chars, 4 bytes -> [240, 159, 153, 130]
```

ASCII costs one byte per character, but accented Latin letters cost two, CJK characters three, and many emoji four. Merges learn the common multi-byte sequences, so frequent characters still end up as single tokens.

The GPT-2 authors also observed that unconstrained byte-level BPE wasted vocabulary on variants such as `dog.`, `dog!` and `dog?`. They prevented merges across character categories, with an exception for spaces, and the resulting vocabulary has 50,257 entries [@radford2019language]. RoBERTa later adopted a byte-level BPE vocabulary of 50K units for BERT-style pretraining (see the [BERT paper notes](/content/posts/bert-paper-notes)). Going one step further, ByT5 drops the learned vocabulary entirely and feeds raw bytes to a Transformer [@xue2022byt5], accepting longer sequences in exchange for no tokenizer at all.

## The three algorithms side by side

| | BPE | WordPiece | Unigram LM |
| --- | --- | --- | --- |
| Builds vocabulary by | merging, bottom-up | merging, bottom-up | pruning, top-down |
| Selection criterion | most frequent pair | largest likelihood gain | smallest likelihood loss when removed |
| Stored artifact | ordered merge list | vocabulary only | vocabulary with probabilities |
| Segmentation | replay merges greedily | longest match first | Viterbi (or sampling) |
| Multiple segmentations | via BPE-dropout | no | yes, natively |
| Example systems | GPT-2 and RoBERTa (byte-level) | GNMT, BERT | SentencePiece's unigram mode |

## Pitfalls

**The tokenizer is part of the model.** A checkpoint is only meaningful with the exact tokenizer, normalization rules and special tokens it was trained with. Swapping a "compatible" tokenizer silently changes the input distribution.

**Per-token metrics are not comparable across tokenizers.** Perplexity per token depends on how many tokens the text was cut into. Normalize by a unit that does not depend on the tokenizer. The GPT-2 report notes that language-modeling results are conventionally reported per canonical prediction unit, usually a character, a byte or a word [@radford2019language].

**Unequal cost across languages.** Petrov et al. found that the same text translated into different languages can differ in tokenized length by up to a factor of 15, and that byte- and character-level models still show differences of over 4 times for some language pairs [@petrov2023language]. Longer sequences mean higher cost, higher latency and less effective context for those languages.

**Whitespace and casing are content.** With SentencePiece-style tokenizers, `▁the` and `the` are different tokens. A leading space, a capital letter or a newline can change the token sequence and therefore the model's behavior. Strip or normalize text consistently between training and inference.

**Numbers and code.** Merges learned from natural text can split digit strings irregularly: one year may happen to be a single token while the next is two. That inconsistency can hurt arithmetic and exact-match tasks. Some model families add a rule for it; the LLaMA tokenizer, for example, splits all numbers into individual digits and falls back to bytes for unknown UTF-8 characters [@touvron2023llama].

**Greedy is not optimal.** Neither BPE replay nor MaxMatch finds the segmentation with the fewest tokens, let alone the most linguistically sensible one. Small vocabulary changes can produce surprisingly different splits of the same word.

## Key takeaways

- Subword tokenization trades vocabulary size against sequence length and removes out-of-vocabulary words by falling back to characters or bytes.
- **BPE** merges the most frequent adjacent pair; inference replays the merge list.
- **WordPiece** merges the pair with the largest likelihood gain. Under a unigram model that gain is approximately $k\,[\operatorname{PMI}(a,b) - 1]$, so it favors pairs that are both frequent and strongly associated. BERT segments greedily, longest match first.
- **Unigram LM** prunes a large vocabulary using EM, segments with Viterbi, and can sample segmentations for subword regularization.
- **SentencePiece** makes tokenization lossless by treating whitespace as a symbol. **Byte-level BPE** guarantees full coverage with a 256-symbol base alphabet.
- Tokenizers shape cost, fairness across languages, and metric comparability. Treat them as part of the model.

## Further reading

- Sennrich, Haddow and Birch on BPE for open-vocabulary translation [@sennrich2016neural], and the SentencePiece paper for the engineering view [@kudo2018sentencepiece].
- Kudo's subword regularization paper for the unigram model, EM training and sampling [@kudo2018subword]; BPE-dropout for the BPE analogue [@provilkov2020bpe].
- Song et al. on linear-time WordPiece [@song2021fast], and Bostrom and Durrett's controlled comparison of BPE and unigram tokenization [@bostrom2020byte].
- Next in this series: what a model does with token ids once it has them, starting with [word embeddings](/content/posts/word-embeddings-word2vec-glove). For how tokens flow through attention, see the [Transformer paper notes](/content/posts/transformer-paper-notes).
