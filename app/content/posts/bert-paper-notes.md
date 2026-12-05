---
title: "BERT: Paper Notes on Masked Language Modeling"
date: "2026-12-02"
category: "NLP"
tags: ["NLP", "Paper Notes", "Transformers", "Deep Learning"]
excerpt: "Notes on BERT: why left-to-right pre-training limits understanding tasks, the masked language model and next-sentence objectives, the input representation, the fine-tuning recipe, reported results and ablations, and what RoBERTa's replication changed."
status: published
series: nlp-and-nlu
seriesOrder: 4
bibliography: ["nlp.bib"]
kind: paper-notes
difficulty: intermediate
---

## The paper in one paragraph

**BERT: Pre-training of Deep Bidirectional Transformers for Language Understanding**, by Devlin, Chang, Lee and Toutanova [@devlin2019bert], pre-trains a Transformer encoder on unlabeled text with two self-supervised tasks: predicting randomly masked tokens from both their left and right context (the **masked language model**, MLM), and predicting whether a second segment follows the first (**next sentence prediction**, NSP). It then fine-tunes all parameters on each downstream task, adding only a small output layer. As reported in the abstract, this obtained new state-of-the-art results on eleven NLP tasks, including a GLUE score of 80.5 and SQuAD v1.1 test F1 of 93.2 [@devlin2019bert].

These notes summarize what the paper says. Sections marked **Our reading** are interpretation, not claims from the paper. For the underlying architecture, see the [Transformer paper notes](/content/posts/transformer-paper-notes). For the tokenizer, see [tokenization](/content/posts/tokenization-bpe-wordpiece-unigram).

## The problem: pre-training was one-directional

By 2018, two routes for reusing pre-trained language models existed [@devlin2019bert]:

- **Feature-based.** ELMo trains forward and backward LSTM language models and feeds a learned combination of their internal states to a task-specific architecture as extra features [@peters2018deep]. Each direction is trained separately, and the two are only concatenated.
- **Fine-tuning.** OpenAI GPT pre-trains a left-to-right Transformer language model and fine-tunes all of it on the downstream task with minimal task-specific parameters [@radford2018improving]. Every token can only attend to tokens on its left.

The paper argues that the unidirectional constraint is a major limitation for tasks like question answering, where the representation of a token should use context from both sides [@devlin2019bert]. The obvious fix, a language model that conditions on both sides at once, does not work directly. In a multi-layer bidirectional model, each word could indirectly "see itself" (the paper's phrase), and predicting the next word would become trivial.

## Method

### Architecture

BERT is the encoder half of the original Transformer [@vaswani2017attention], with self-attention over all positions in both directions. The paper reports two sizes, with $L$ layers, hidden size $H$, $A$ attention heads, and feed-forward size $4H$ [@devlin2019bert]:

| Model | $L$ | $H$ | $A$ | Parameters (reported) |
| --- | --- | --- | --- | --- |
| BERT-base | 12 | 768 | 12 | 110M |
| BERT-large | 24 | 1024 | 16 | 340M |

BERT-base was chosen to match the size of OpenAI GPT for comparison.

### Input representation

Every input is a single token sequence that can hold one segment or a packed pair of segments (for example, a question and a passage). Tokens come from a WordPiece vocabulary of 30,000 units [@devlin2019bert]. The sequence is framed with two special tokens:

```text
[CLS] my dog is cute [SEP] he likes play ##ing [SEP]
  A    A   A   A   A    A    B    B    B     B     B     <- segment
  0    1   2   3   4    5    6    7    8     9    10     <- position
```

The input vector at position $t$ is the sum of three learned embeddings:

$$
\mathbf{x}_t = \mathbf{E}_{\text{token}}[w_t] + \mathbf{E}_{\text{segment}}[s_t] + \mathbf{E}_{\text{position}}[t],
\qquad s_t \in \{A, B\},\; t < 512 .
$$

The final hidden state of `[CLS]`, written $C \in \mathbb{R}^H$, serves as an aggregate representation for classification. The final hidden state of token $t$ is $T_t \in \mathbb{R}^H$.

### Where do 110M and 340M come from?

A useful check on any architecture description is to count its parameters. The snippet counts weights and biases of a BERT encoder with a 30,000-token vocabulary, 512 positions, two segments, and feed-forward size $4H$.

```python title="bert_params.py"
def bert_params(L, H, vocab=30_000, max_len=512, segments=2):
    """Parameter count of a BERT encoder (weights + biases), feed-forward size 4H."""
    emb = (vocab + max_len + segments) * H + 2 * H        # three tables + LayerNorm
    attn = 4 * (H * H + H)                                # Q, K, V and output projections
    ffn = (H * 4 * H + 4 * H) + (4 * H * H + H)           # two dense layers
    layer = attn + ffn + 2 * (2 * H)                      # + two LayerNorms
    pooler = H * H + H                                    # dense layer on [CLS]
    return emb, layer, L * layer + emb + pooler

for name, L, H in [("BERT-base", 12, 768), ("BERT-large", 24, 1024)]:
    emb, layer, total = bert_params(L, H)
    print(f"{name:10s}: embeddings {emb/1e6:5.1f}M, per layer {layer/1e6:5.2f}M, "
          f"total {total/1e6:6.1f}M")
```

```text
BERT-base : embeddings  23.4M, per layer  7.09M, total  109.1M
BERT-large: embeddings  31.2M, per layer 12.60M, total  334.6M
```

Both totals land close to the reported figures. Two structural facts fall out. First, about a fifth of BERT-base is the embedding table, which is why later work such as ALBERT factorizes it [@lan2020albert]. Second, the number of heads $A$ does not appear in the count: splitting $H$ into more heads reshapes the projections without adding parameters. Per layer, the feed-forward block holds twice as many parameters as attention ($8H^2$ versus $4H^2$).

### Objective 1: masked language modeling

The MLM task makes bidirectional pre-training possible by hiding the tokens to be predicted. The procedure in the paper is [@devlin2019bert]:

1. Choose 15% of the WordPiece positions at random.
2. For each chosen position, replace the token with `[MASK]` 80% of the time, with a random token 10% of the time, and leave it unchanged 10% of the time.
3. Predict the original token at every chosen position with a softmax over the vocabulary, using the final hidden state $T_i$.

Let $\mathcal{M}$ be the set of chosen positions, $x$ the original sequence and $\tilde{x}$ the corrupted one. The loss is the cross-entropy over chosen positions only:

$$
\mathcal{L}_{\text{MLM}}(\theta) = - \sum_{i \in \mathcal{M}} \log p_\theta\big(x_i \mid \tilde{x}\big),
\qquad
p_\theta(\,\cdot \mid \tilde{x}) = \operatorname{softmax}\big(W_{\text{out}}\, T_i + b_{\text{out}}\big).
$$

Why not always use `[MASK]`? The `[MASK]` token never appears during fine-tuning, so a model that only ever saw it at prediction positions would face a mismatch between pre-training and fine-tuning inputs. The 10% random and 10% unchanged cases mean the model cannot know which input tokens are corrupted. It must keep a good contextual representation of *every* token. The paper notes that random replacement touches only 1.5% of all tokens (10% of 15%) and does not seem to hurt language understanding [@devlin2019bert].

Here is the procedure as code. It follows the common convention of a label of $-100$ for positions that do not count toward the loss.

```python title="mlm_masking.py"
import numpy as np

SPECIAL = {"[CLS]", "[SEP]", "[PAD]"}
IGNORE = -100   # label for positions that do not contribute to the MLM loss

def mlm_mask(tokens, vocab, rng, p=0.15, p_mask=0.8, p_random=0.1):
    """BERT-style masking. Returns (inputs, labels): labels hold the original
    token at selected positions and IGNORE everywhere else."""
    inputs, labels = list(tokens), [IGNORE] * len(tokens)
    for i, tok in enumerate(tokens):
        if tok in SPECIAL or rng.random() >= p:
            continue
        labels[i] = tok                      # the model must predict the original
        u = rng.random()
        if u < p_mask:
            inputs[i] = "[MASK]"             # 80%: replace with [MASK]
        elif u < p_mask + p_random:
            inputs[i] = vocab[rng.integers(len(vocab))]   # 10%: random token
        # else 10%: keep the token unchanged (but still predict it)
    return inputs, labels

rng = np.random.default_rng(0)
vocab = ["the", "cat", "sat", "on", "mat", "dog", "ran", "##s", "a", "park"]
sent = ["[CLS]", "the", "cat", "sat", "on", "the", "mat", "[SEP]",
        "a", "dog", "ran", "in", "the", "park", "[SEP]"]
inp, lab = mlm_mask(sent, vocab, rng, p=0.3)   # higher rate so the toy shows all cases
for t, x, y in zip(sent, inp, lab):
    if y != IGNORE:
        print(f"{t:>5s} -> input {x:>6s}, label {y}")

# Empirical rates over many tokens with the real settings (p = 0.15).
toks = ["cat"] * 200_000
inp, lab = mlm_mask(toks, vocab, rng)
sel = np.array([y != IGNORE for y in lab])
masked = np.array([x == "[MASK]" for x in inp])
same = sel & np.array([x == "cat" for x in inp])
print(f"selected {sel.mean():.3%} | [MASK] {masked.mean():.3%} | "
      f"kept {same.mean():.3%} | random {(sel & ~masked & ~same).mean():.3%}")
```

```text
  cat -> input [MASK], label cat
  sat -> input    ran, label sat
  ran -> input   park, label ran
   in -> input [MASK], label in
  the -> input    the, label the
 park -> input [MASK], label park
selected 15.117% | [MASK] 12.131% | kept 1.634% | random 1.352%
```

The toy sentence shows all three cases: `[MASK]`, a random replacement (`sat` becomes `ran`), and an unchanged token that is still a prediction target (`the`). Over 200,000 tokens, the rates come out near the expected 15%, 12%, 1.5% and 1.5%. The "kept" rate is slightly above 1.5% because the random replacement sometimes draws the original token, here with probability $1/10$ in a ten-word vocabulary.

> [!NOTE]
> MLM learns from only about 15% of positions per sequence, whereas a left-to-right language model gets a training signal at every position. The paper addresses whether this slows convergence: its ablation finds MLM converges slightly more slowly than left-to-right training but starts outperforming it almost immediately in absolute accuracy [@devlin2019bert].

### Objective 2: next sentence prediction

Many tasks, such as question answering and natural language inference, depend on the relationship between two segments. To pre-train for this, each example is a pair $(A, B)$ where 50% of the time $B$ is the segment that actually follows $A$ in the corpus (label `IsNext`), and 50% of the time it is a random segment from the corpus (`NotNext`) [@devlin2019bert]. A binary classifier on $C$ predicts the label. The total pre-training loss is the sum $\mathcal{L}_{\text{MLM}} + \mathcal{L}_{\text{NSP}}$.

### Pre-training data and schedule

The paper pre-trains on BooksCorpus (800M words) [@zhu2015aligning] and English Wikipedia (2,500M words), using text passages only and ignoring lists, tables and headers [@devlin2019bert]. It stresses using a document-level corpus, not shuffled sentences, so that long contiguous sequences are available. As reported in the appendix, training used batches of 256 sequences of up to 512 tokens for 1,000,000 steps; to save compute, 90% of the steps used sequence length 128 and the rest used 512. Training BERT-large took four days on 16 Cloud TPUs.

## Fine-tuning

The fine-tuning recipe is the paper's most influential contribution in practice. For each task, the task's inputs are packed into the same `[CLS] A [SEP] B [SEP]` format, a small output layer is added, and *all* parameters are trained end to end [@devlin2019bert]:

| Task type | Input | Output layer |
| --- | --- | --- |
| Single-sentence classification (e.g. SST-2) | sentence as A | softmax on $C W^\top$, with $W \in \mathbb{R}^{K \times H}$ for $K$ labels |
| Sentence-pair classification (e.g. MNLI) | premise as A, hypothesis as B | same, on $C$ |
| Extractive QA (SQuAD) | question as A, passage as B | start vector $S$ and end vector $E$ |
| Token tagging (e.g. NER) | sentence as A | per-token classifier on each $T_i$ |

For extractive question answering, the probability that passage token $i$ starts the answer is a softmax of dot products with a learned start vector, and the span score combines start and end [@devlin2019bert]:

$$
P_{\text{start}}(i) = \frac{\exp(S \cdot T_i)}{\sum_j \exp(S \cdot T_j)},
\qquad
\operatorname{score}(i, j) = S \cdot T_i + E \cdot T_j, \quad j \ge i .
$$

The only new parameters are $S, E \in \mathbb{R}^H$: 1,536 numbers for BERT-base. The paper reports that the optimal fine-tuning hyperparameters are task-specific but that a small grid works well across tasks: batch size 16 or 32, Adam learning rate $5 \times 10^{-5}$, $3 \times 10^{-5}$ or $2 \times 10^{-5}$, and 2 to 4 epochs [@devlin2019bert]. It also notes that BERT-large fine-tuning was sometimes unstable on small datasets, so several random restarts were run and the best model on the development set was selected.

**Our reading.** The fine-tuning table is a design argument as much as a recipe. Every task becomes "encode once, read off a cheap head", so improvements in pre-training transfer to every task at once. That is the property that made BERT a platform rather than a single model.

## Reported results

All numbers below are as reported by Devlin et al. [@devlin2019bert].

- **GLUE.** BERT-large reached a GLUE score of 80.5 on the test server, a 7.7-point absolute improvement, and MNLI accuracy of 86.7%, a 4.6-point absolute improvement over the prior state of the art.
- **SQuAD v1.1.** Test F1 of 93.2, a 1.5-point improvement. **SQuAD v2.0:** test F1 of 83.1, a 5.1-point improvement.
- **Scale.** Larger models gave a strict accuracy improvement on all four GLUE datasets examined, including MRPC, which has only 3,600 labeled training examples.
- **Feature-based use still works.** On CoNLL-2003 named entity recognition, concatenating the top four hidden layers of BERT-base as fixed features reached 96.1 development F1, close to 96.4 for full fine-tuning.

GLUE itself, and how much such scores should be trusted, is the subject of the [next post](/content/posts/evaluating-nlu-benchmarks).

### Ablations

The paper's Table 5 isolates the pre-training tasks using BERT-base, with development-set results [@devlin2019bert]:

| Pre-training | MNLI-m | QNLI | MRPC | SST-2 | SQuAD F1 |
| --- | --- | --- | --- | --- | --- |
| MLM + NSP (BERT-base) | 84.4 | 88.4 | 86.7 | 92.7 | 88.5 |
| MLM only (no NSP) | 83.9 | 84.9 | 86.5 | 92.6 | 87.9 |
| Left-to-right, no NSP | 82.1 | 84.3 | 77.5 | 92.1 | 77.8 |

The paper concludes that removing NSP hurts QNLI, MNLI and SQuAD, and that the left-to-right model is worse on every task, with large drops on MRPC and SQuAD. A further ablation of the 80/10/10 masking mix (Table 8) found fine-tuning "surprisingly robust" to the choice, while using only `[MASK]` hurt the feature-based NER setting [@devlin2019bert].

## Limitations noted by the paper and later work

- **Pre-train/fine-tune mismatch.** `[MASK]` exists only in pre-training. The 80/10/10 mix reduces but does not remove the mismatch.
- **Independence of masked predictions.** Each masked token is predicted independently given the corrupted input, so the model never learns a joint distribution over the masked tokens. BERT is not a generative model of text in the usual sense, and sampling from it is awkward.
- **Cost of long inputs.** Attention is quadratic in sequence length. The paper itself trains mostly at length 128 for this reason, and inputs are capped at 512 tokens.
- **Fine-tuning variance.** Restarts on small datasets matter. Comparisons between BERT-style models that do not control for seeds can mislead.

## RoBERTa: was BERT undertrained?

Liu et al. ran a replication study of BERT pre-training that varied one design choice at a time [@liu2019roberta]. In the words of their abstract, they found that "BERT was significantly undertrained". The changes, each examined separately in the paper, were:

- **Dynamic masking.** The original implementation masked each sequence once during preprocessing. To avoid reusing one mask for 40 epochs, the data was duplicated 10 times, so each sequence was still seen with the same mask four times. RoBERTa generates a new mask every time a sequence is fed to the model, which the authors expect to matter most when pre-training for more steps or on larger datasets. In their comparison, dynamic masking came out comparable to or slightly better than static masking [@liu2019roberta].
- **No NSP.** Comparing input formats, the authors found that training on contiguous full sentences without the NSP loss *matched or slightly improved* downstream performance, in contrast to the BERT ablation above. They suggest that the original ablation may have removed only the loss term while keeping the segment-pair input format [@liu2019roberta].
- **Large batches.** Training with batches of 8,000 sequences, with the learning rate adjusted.
- **Byte-level BPE.** A 50,000-unit byte-level BPE vocabulary in the style of GPT-2 [@radford2019language] instead of the 30,000-unit WordPiece vocabulary. See the [tokenization post](/content/posts/tokenization-bpe-wordpiece-unigram) for the difference.
- **More data, longer training.** Pre-training data grew from 16GB of text (BookCorpus plus Wikipedia) to over 160GB, and training ran for up to 500,000 steps at the large batch size. The paper's Table 4 shows development scores improving at each step of this progression [@liu2019roberta].

With these changes and the BERT-large architecture, RoBERTa reported a score of 88.5 on the public GLUE leaderboard, matching the best published result at the time [@liu2019roberta]. The abstract draws the broader lesson that these results "raise questions about the source of recently reported improvements".

**Our reading.** RoBERTa is a methodological paper as much as a model. Its central claim is that comparisons between pre-training objectives are confounded by data size, training length and implementation details. The NSP result is a concrete example: the same question, asked with different input formats, got opposite answers.

## Follow-ups worth knowing

- **ALBERT** shares parameters across layers, factorizes the embedding matrix, and replaces NSP with a self-supervised loss focused on inter-sentence coherence [@lan2020albert].
- **SpanBERT** masks contiguous random spans instead of single tokens and predicts the span content from its boundary representations. As reported in its abstract, it reaches 94.6 and 88.7 F1 on SQuAD 1.1 and 2.0 with the same data and size as BERT-large [@joshi2020spanbert].
- **What do the heads do?** Clark et al. found attention heads that attend to delimiter tokens, to fixed positional offsets, or broadly over the sentence, and certain heads that track direct objects, determiners and coreferent mentions with high accuracy [@clark2019does].
- **BERTology.** Rogers, Kovaleva and Rumshisky survey over 150 studies of what BERT learns and how [@rogers2020primer].

::demo{id="attention-viewer"}

The attention viewer shows per-head attention maps for a sentence. Look for heads whose weight piles up on a delimiter token or on the previous position. Clark et al. report exactly these patterns in BERT, so they are worth recognizing. Remember that the viewer's weights are illustrative, not BERT's.

::demo{id="tokenizer-playground"}

To see the input side, train a small vocabulary in the tokenizer playground and look at how rare words split into pieces. The playground uses BPE rather than WordPiece, and BERT marks word-internal pieces with `##`, but both split rare words into frequent pieces.

## Key takeaways

- BERT pre-trains a bidirectional Transformer encoder by masking 15% of tokens (80% `[MASK]`, 10% random, 10% unchanged) and predicting them from both sides. A next-sentence task was added for segment-pair reasoning.
- Inputs are `[CLS] A [SEP] B [SEP]` with summed token, segment and position embeddings. Every downstream task becomes "encode, then a small head", and all parameters are fine-tuned.
- Reported results at publication: GLUE 80.5, MNLI 86.7%, SQuAD v1.1 F1 93.2, SQuAD v2.0 F1 83.1.
- Parameter counts follow from the architecture: about a fifth of BERT-base is the embedding table, and head count does not change the total.
- RoBERTa found that BERT was undertrained, that NSP can be dropped, and that data, batch size and training length explain a large share of later "improvements".

## Further reading

- The BERT paper, especially the ablations in Section 5 and the appendix on masking [@devlin2019bert].
- RoBERTa [@liu2019roberta] for a model of careful replication.
- ELMo [@peters2018deep] and GPT [@radford2018improving] for the two paradigms BERT combined.
- The BERTology survey [@rogers2020primer] and the attention analysis by Clark et al. [@clark2019does].
- Related: the [Transformer paper notes](/content/posts/transformer-paper-notes) and, for images, the [Vision Transformer notes](/content/posts/vision-transformer-paper-notes), which adapt the same encoder.
- Previous in this series: [sequence models before Transformers](/content/posts/sequence-models-before-transformers). Next: [evaluating NLU](/content/posts/evaluating-nlu-benchmarks).
