---
title: "Evaluating Natural Language Understanding: GLUE, SuperGLUE and Their Pitfalls"
date: "2026-12-02"
category: "NLP"
tags: ["NLP", "Evaluation", "Machine Learning", "Statistics"]
excerpt: "What GLUE and SuperGLUE measure and how quickly they saturated; annotation artifacts, hypothesis-only baselines and the HANS heuristics; dynamic and adversarial benchmarks; test-set contamination; and statistical habits that make NLU numbers trustworthy."
status: published
series: nlp-and-nlu
seriesOrder: 5
bibliography: ["nlp.bib"]
kind: survey
difficulty: intermediate
---

## What a benchmark score is supposed to tell us

"Natural language understanding" is not something we can measure directly. What we can measure is accuracy on a particular set of examples, collected in a particular way and scored with a particular metric. A benchmark is a bet that this accuracy tracks the ability we care about. The bet can fail in two ways. The examples may be solvable without the ability, through shortcuts. Or the score may move for reasons unrelated to the model, such as noise, leaked test data or tuning on the test set.

This post surveys how the field built multi-task NLU benchmarks, how those benchmarks were "solved", and what the follow-up research found when it looked closely at *how* they were solved. It closes the [NLP and NLU series](/content/posts/tokenization-bpe-wordpiece-unigram). The [BERT notes](/content/posts/bert-paper-notes) reported GLUE numbers. This post asks what those numbers mean.

### Vocabulary

> [!DEFINITION]
> **Natural language inference (NLI)**, also called recognizing textual entailment, is the task of deciding whether a *premise* sentence entails, contradicts or is neutral toward a *hypothesis* sentence. SNLI [@bowman2015large] and its multi-genre successor MultiNLI are large crowdsourced NLI datasets. Many of the analyses below use NLI because it is meant to require reasoning about the relationship between the two sentences.

> [!DEFINITION]
> A **shortcut** (or **spurious cue**) is a feature that predicts the label on a dataset's distribution without being part of the intended skill. A **saturated** benchmark is one on which models reach or exceed the human baseline, so that it no longer separates better systems from worse ones.

## GLUE: one number for many tasks

Before 2018, NLU models were usually evaluated task by task, and a model designed for one dataset was rarely tested on another. The General Language Understanding Evaluation benchmark (GLUE) of Wang et al. bundled nine English sentence and sentence-pair tasks behind a single leaderboard [@wang2018glue]:

| Group | Tasks | What they test |
| --- | --- | --- |
| Single sentence | CoLA, SST-2 | grammatical acceptability; sentiment |
| Similarity and paraphrase | MRPC, STS-B, QQP | paraphrase detection; graded similarity |
| Inference | MNLI, QNLI, RTE, WNLI | entailment, including QA and coreference recast as NLI |

Three design choices made GLUE influential:

- **A single score.** Systems are ranked by the macro-average of per-task scores, with an unweighted average for tasks that have several metrics [@wang2018glue]. Small and large tasks count equally.
- **Private test labels.** Test predictions are submitted to an evaluation server, which discourages, though it cannot prevent, tuning on the test set.
- **A diagnostic set.** An expert-constructed set of NLI examples labelled with linguistic phenomena (lexical semantics, predicate-argument structure, logic, world knowledge) lets researchers see *which* phenomena a model handles, not just its average.

GLUE also made no assumptions about model architecture, which made it a natural showcase for transfer learning. The SuperGLUE paper later suggested that this flexibility is part of why GLUE was well suited to exhibiting the transfer-learning potential of approaches like GPT and BERT [@wang2019superglue].

### How fast it saturated

Nangia and Bowman estimated human performance on GLUE with crowdworkers who learned each task from brief instructions and 20 examples, which they describe as a conservative estimate [@nangia2019human]. As reported in their abstract, the average GLUE score moved from 70.0 at launch to 83.9 by May 2019, and the non-expert humans scored 87.1. About six weeks later, the SuperGLUE paper reported that the state of the art (88.4) had surpassed that human estimate by 1.3 points, exceeding it on four tasks [@wang2019superglue]. Kiela et al. use plots of exactly this pattern, benchmarks reaching human-level scores within a few years or less, to motivate dynamic benchmarking [@kiela2021dynabench].

## SuperGLUE: a stickier successor

SuperGLUE kept GLUE's format but selected harder tasks. Candidate tasks were filtered by running a BERT-based baseline and a human baseline, and tasks that were too easy for BERT or too hard for humans were dropped [@wang2019superglue]. Eight tasks remained: BoolQ, CB, COPA, MultiRC, ReCoRD, RTE, WiC and WSC. They are scored with accuracy, F1 and exact match as appropriate. Two diagnostics accompany them: a broad-coverage linguistic diagnostic, and Winogender, which measures gender bias in coreference.

At release, as reported in the paper's Table 3, the gap was wide: a BERT baseline averaged 69.0, a stronger BERT++ variant 71.5, and the human estimate 89.8 [@wang2019superglue]. The same table shows a detail worth remembering: on WSC, the BERT baselines scored 64.3, *below* the 65.1 obtained by always predicting the most frequent class. Averages can hide a task where a model has learned nothing at all.

> [!NOTE]
> SuperGLUE's small tasks are very small. In the paper's Table 1, CB has 250 training and 250 test examples, and COPA has 400 training and 500 test examples [@wang2019superglue]. A one-point difference on a 250-example test set is two or three examples. Keep this in mind for the statistics section below.

## When high scores do not mean understanding

High accuracy on a test set drawn from the same distribution as the training set shows that a model has learned *something* predictive. It does not show that the something is the intended skill. Three lines of work made this concrete for NLI.

### Annotation artifacts and hypothesis-only baselines

Crowdworkers writing hypotheses for a given label tend to fall back on similar strategies. Gururangan et al. found that a simple text classifier that sees *only the hypothesis*, never the premise, labels about 67% of SNLI and 53% of MultiNLI correctly, against a chance rate of roughly one third [@gururangan2018annotation]. Their analysis traces this to lexical cues in how hypotheses were written. Negation words such as "nobody", "no", "never" and "nothing" are strong indicators of contradiction. Generic words such as "animal" or "outdoors" suggest entailment, because annotators generalize the premise. Purpose clauses suggest neutral, because annotators add information. Poliak et al. ran hypothesis-only models on ten NLI datasets and found that they significantly outperform the majority-class baseline on a number of them [@poliak2018hypothesis].

The logic is simple. If the label can be predicted without the premise, a model scoring well on the full task is not necessarily doing inference. The snippet builds a **synthetic** NLI-style dataset with planted artifacts that imitate the cues reported above, trains a naive Bayes classifier on hypotheses only, and evaluates it with the artifacts present and then removed. All data here are invented for illustration.

```python title="hypothesis_only_baseline.py"
import numpy as np

rng = np.random.default_rng(0)
LABELS = ["entailment", "neutral", "contradiction"]
SUBJ = ["a man", "a woman", "two kids", "a dog", "the band", "a cyclist"]
VERB = ["is walking", "is eating", "is playing", "is sitting", "is running"]
CUE = {0: ["outdoors", "a person", "an animal"],          # generic words -> entailment
       1: ["to win", "for fun", "for the first time"],    # purpose clauses -> neutral
       2: ["nobody", "never", "is sleeping"]}             # negation -> contradiction

def make(n, cue_rate):
    """Synthetic hypotheses; with prob. cue_rate the label's artifact word is used,
    otherwise a cue from a random label is used (artifact decorrelated)."""
    data = []
    for _ in range(n):
        y = int(rng.integers(3))
        src = y if rng.random() < cue_rate else int(rng.integers(3))
        words = f"{rng.choice(SUBJ)} {rng.choice(VERB)} {rng.choice(CUE[src])}".split()
        data.append((words, y))
    return data

def fit_nb(data, alpha=1.0):
    vocab = sorted({w for ws, _ in data for w in ws})
    idx = {w: i for i, w in enumerate(vocab)}
    counts = np.full((3, len(vocab)), alpha)
    prior = np.zeros(3)
    for ws, y in data:
        prior[y] += 1
        for w in ws:
            counts[y, idx[w]] += 1
    return idx, np.log(prior / prior.sum()), np.log(counts / counts.sum(1, keepdims=True))

def accuracy(model, data):
    idx, logp, logw = model
    hits = 0
    for ws, y in data:
        score = logp + sum(logw[:, idx[w]] for w in ws if w in idx)
        hits += int(np.argmax(score) == y)
    return hits / len(data)

train = make(3000, cue_rate=0.7)                  # artifacts present in training data
model = fit_nb(train)                             # sees the HYPOTHESIS ONLY
print(f"chance (3 balanced classes)    : {1/3:.3f}")
print(f"hypothesis-only, same artifacts: {accuracy(model, make(1000, 0.7)):.3f}")
print(f"hypothesis-only, artifacts off : {accuracy(model, make(1000, 0.0)):.3f}")
```

```text
chance (3 balanced classes)    : 0.333
hypothesis-only, same artifacts: 0.815
hypothesis-only, artifacts off : 0.331
```

A model that never reads the premise scores 81.5% while the artifacts hold, and drops to chance when they are removed. Two lessons follow. On the original distribution, the hypothesis-only score is a *floor* that any claimed reasoning ability must clear by a wide margin. And a test set that shares the training set's artifacts cannot reveal that the model relies on them.

### HANS: syntactic heuristics

McCoy, Pavlick and Linzen asked a sharper question: have models trained on MultiNLI adopted specific, *named* heuristics [@mccoy2019right]? They proposed three:

| Heuristic | Rule the model might use | Example where it fails |
| --- | --- | --- |
| Lexical overlap | a premise entails any hypothesis built from its words | "The doctor was paid by the actor." does not entail "The doctor paid the actor." |
| Subsequence | a premise entails any contiguous subsequence | "The doctor near the actor danced." does not entail "The actor danced." |
| Constituent | a premise entails any complete subtree | "If the artist slept, the actor ran." does not entail "The artist slept." |

They then built HANS (Heuristic Analysis for NLI Systems), a controlled evaluation set with examples where each heuristic gives the right answer and examples where it gives the wrong one. As reported, all four models evaluated, including BERT, nearly always predicted entailment on HANS: near-perfect accuracy when the true label was entailment and near-zero accuracy when it was not [@mccoy2019right]. BERT did comparatively better, especially on lexical-overlap cases, but was still far below chance on the non-entailment cases. When the authors augmented MultiNLI training with 30,000 HANS-like examples (a different set of instances), the models performed very well on HANS, though transfer to withheld sub-cases was uneven.

The HANS result has a specific shape: **the failure is predictable from a rule.** That is more informative than a lower score on a harder dataset, because it says what the model learned instead of only that it learned less.

### Contrast sets and behavioral tests

A related idea is to perturb test examples minimally so that the gold label changes. Gardner et al. call such collections **contrast sets** and built them for ten datasets. As reported in their abstract, model performance on contrast sets was significantly lower than on the original test sets, by up to 25% in some cases [@gardner2020evaluating]. Ribeiro et al.'s **CheckList** turns the same intuition into a software-testing methodology: a matrix of linguistic capabilities and test types, with templates for generating many test cases. Its abstract reports that the method found critical failures in both commercial and research models [@ribeiro2020beyond].

## Dynamic and adversarial benchmarks

If static test sets saturate and contain artifacts, one response is to keep collecting data *against* the current best models.

- **Adversarial NLI (ANLI).** Nie et al. collected NLI examples over several rounds. In each round, annotators wrote hypotheses meant to fool the current model, and the next round's model was trained on the accumulated data [@nie2020adversarial]. The authors describe the method as a moving target that does not saturate as quickly as a static benchmark.
- **Dynabench.** Kiela et al. generalized this into a platform for human-and-model-in-the-loop dataset creation, in which annotators try to write examples that a target model misclassifies but another person would not [@kiela2021dynabench]. They argue that dataset creation, model development and assessment should inform each other continuously.

Adversarial collection has critics. Bowman and Dahl argue that adversarially constructed, out-of-distribution test sets ensure that current models perform poorly but "ultimately only obscures" the abilities that benchmarks are meant to measure [@bowman2021will]. They propose four criteria that NLU benchmarks should meet: validity, reliable annotation, adequate statistical power, and disincentives for building socially biased systems. Which approach is right is still debated, and the two views are not exclusive.

## Contamination: when the test set is in the training set

Pre-training on web-scale text creates a new failure mode. Benchmark test sets are published on the web, so they can end up in pre-training corpora.

- The GPT-3 paper ran a systematic contamination study. It found minimal effects on most benchmarks, but it also reports that a bug in the filtering step caused some overlaps to be missed, and that retraining was not feasible because of the cost [@brown2020language]. Several results in that paper are flagged for potential contamination.
- Dodge et al. documented the C4 corpus and found, among other unexpected content, evaluation examples from other benchmark NLP datasets [@dodge2021documenting].
- Sainz et al. argue in a position paper that the extent of contamination is unknown because it is hard to measure, that contamination leads to overestimating the contaminated model's performance, and that the community should measure it for every benchmark [@sainz2023nlp].

Contamination interacts badly with saturation. When a benchmark is saturated, the remaining differences between models are small, and a small amount of leaked test data can be enough to reorder a leaderboard. Detecting contamination when the training data is not public is an open problem.

> [!WARNING]
> Contamination is not limited to verbatim test examples. Paraphrased items, translated items, or solutions discussed on forums can also leak. Exact-match overlap checks give a lower bound on exposure, not an upper bound.

## Statistics: how big is a difference?

Many published NLU comparisons are differences of one point or less. On small test sets, that is within sampling noise. The **paired bootstrap** resamples test items with replacement and recomputes the score difference each time, which gives an interval for the difference that respects the pairing of predictions on the same items.

The snippet uses **synthetic** per-item correctness for two models on a 300-item test set, between the sizes of SuperGLUE's CB and COPA test sets. The models agree on most items and disagree on 20.

```python title="paired_bootstrap.py"
import numpy as np

rng = np.random.default_rng(1)
n = 300                                    # a small test set
# Synthetic per-item correctness (1 = right). The two models agree on most items
# and disagree on 20: B is right on 12 of them, A on 8.
a = (rng.random(n) < 0.70).astype(int)
b = a.copy()
right_a, wrong_a = np.flatnonzero(a == 1), np.flatnonzero(a == 0)
b[rng.choice(wrong_a, 12, replace=False)] = 1   # B fixes 12 of A's errors
b[rng.choice(right_a, 8, replace=False)] = 0    # B breaks 8 of A's successes
print(f"accuracy A = {a.mean():.3f}, B = {b.mean():.3f}, diff = {b.mean() - a.mean():+.3f}")

# Paired bootstrap: resample test items with replacement, recompute the difference.
ix = rng.integers(0, n, size=(10_000, n))
diffs = b[ix].mean(1) - a[ix].mean(1)
lo, hi = np.percentile(diffs, [2.5, 97.5])
print(f"95% bootstrap interval for B - A: [{lo:+.3f}, {hi:+.3f}]")
print(f"share of resamples where B is not better: {(diffs <= 0).mean():.3f}")
```

```text
accuracy A = 0.710, B = 0.723, diff = +0.013
95% bootstrap interval for B - A: [-0.017, +0.043]
share of resamples where B is not better: 0.213
```

Model B looks 1.3 points better, but the interval comfortably includes zero, and in about a fifth of resamples B is not better at all. Only the 20 disagreements carry information about the difference. Twelve against eight is weak evidence. Two related habits help as much as the bootstrap:

- **Report variance over seeds.** Fine-tuning large pre-trained models can be unstable on small datasets; the BERT paper itself reran fine-tuning with several random restarts for this reason (see the [BERT notes](/content/posts/bert-paper-notes)). A single run per model conflates the model with its seed.
- **Do not tune on the test set.** Every look at test results that influences a decision consumes some of the test set's validity. Use a development split for decisions and report the test number once.

## A checklist for reading NLU results

1. **What is the floor?** Look for majority-class, hypothesis-only (or input-ablated) and simple lexical baselines, not just the previous state of the art.
2. **Is the claim about a skill or a dataset?** A claim about a skill needs evidence beyond the in-distribution test set, from challenge sets, contrast sets or behavioral tests.
3. **How large is the test set, and how large is the gain?** Ask for intervals or for results over several seeds.
4. **Could the test data have been seen?** For pre-trained models, look for a contamination analysis and for how it was done.
5. **What does the average hide?** Look at per-task and per-phenomenon results, such as GLUE's diagnostic set, and check for tasks near the majority-class baseline.
6. **Who is the human baseline?** Non-expert, briefly trained annotators [@nangia2019human] and expert annotators can give very different numbers.

::demo{id="benchmark-table"}

The benchmark table lists published results with links to their sources. Sort by score, then filter to a single task and compare how far apart the top entries really are. Ask which of those gaps would survive a paired bootstrap on a test set of a few hundred items.

## Pitfalls

**Treating the leaderboard as the research question.** A benchmark is an instrument. When the score becomes the goal, methods that exploit dataset quirks are rewarded as much as methods that improve the skill.

**Over-reading saturation.** Beating a human baseline on a benchmark means the benchmark can no longer measure progress. It does not mean the underlying task is solved, as the HANS and contrast-set results show.

**Over-reading failure.** The converse also holds. A model failing on an adversarially collected set selected *against that model* is expected by construction, and the failure rate depends on the selection procedure [@bowman2021will].

**Ignoring what the metric rewards.** GLUE's macro-average weights a tiny task like WNLI the same as MNLI, and SuperGLUE's weights CB the same as ReCoRD. A system can move the average a lot by gaining on a small, noisy task.

**Analogy-style probes.** Single-number probes of representation quality have their own pitfalls; the [word embeddings post](/content/posts/word-embeddings-word2vec-glove) shows how the analogy benchmark depends on excluding the input words. Robustness evaluation for modern generative models raises related issues; see [evaluating LLM robustness and red teaming](/content/posts/evaluating-llm-robustness-red-teaming).

## Key takeaways

- GLUE and SuperGLUE turned many NLU tasks into one leaderboard number. Both were quickly approached or surpassed by pre-trained Transformers: GLUE went from 70.0 at launch to above the 87.1 non-expert human estimate in a little over a year [@nangia2019human; @wang2019superglue].
- In-distribution accuracy can come from shortcuts. Hypothesis-only classifiers reach about 67% on SNLI [@gururangan2018annotation], and MNLI-trained models, including BERT, follow syntactic heuristics that HANS exposes [@mccoy2019right].
- Contrast sets, counterfactual data, behavioral tests and adversarial collection probe the decision boundary instead of the average case. Whether adversarial benchmarks measure the right thing is still debated [@bowman2021will].
- Contamination of pre-training data with test sets is a real, hard-to-measure threat to modern evaluation.
- Small test sets make one-point gains noisy. Use paired bootstrap intervals, multiple seeds and strong baselines.

## Further reading

- The GLUE [@wang2018glue] and SuperGLUE [@wang2019superglue] papers, and the human-baseline study by Nangia and Bowman [@nangia2019human].
- Gururangan et al. [@gururangan2018annotation], Poliak et al. [@poliak2018hypothesis] and McCoy et al. [@mccoy2019right] on shortcuts in NLI.
- Gardner et al. on contrast sets [@gardner2020evaluating] and CheckList [@ribeiro2020beyond].
- ANLI [@nie2020adversarial] and Dynabench [@kiela2021dynabench]; for the critique, Bowman and Dahl [@bowman2021will].
- On contamination: the GPT-3 contamination analysis [@brown2020language], Dodge et al. on C4 [@dodge2021documenting], and Sainz et al. [@sainz2023nlp].
- Related posts: [generalization and double descent](/content/posts/generalization-and-double-descent) for the learning-theory side of "high test accuracy".
- Previous in this series: [BERT paper notes](/content/posts/bert-paper-notes). The series starts with [tokenization](/content/posts/tokenization-bpe-wordpiece-unigram).
