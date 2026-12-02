---
title: "Evaluating LLM Robustness: Red-Teaming Methodology and Benchmarks"
date: "2026-12-02"
category: "AI Safety"
tags: ["AI Safety", "Evaluation", "Adversarial ML", "Statistics"]
excerpt: "How to measure whether a language model resists misuse without breaking it for everyone else: red-teaming methodology, the HarmBench, JailbreakBench, XSTest and StrongREJECT benchmarks, precise metric definitions with confidence intervals and judge-error correction, and responsible reporting."
status: published
series: adversarial-ml-and-generative-ai
seriesOrder: 4
bibliography: ["adversarial-ml.bib"]
kind: survey
difficulty: intermediate
---

## The measurement problem

The [previous post](/content/posts/threat-models-for-generative-ai) mapped the attack families on generative AI systems. This one asks how to *measure* a system's resistance to them. The question looks like an image-classification robustness benchmark, but three differences make it harder:

1. **No norm ball.** Image robustness fixes $\epsilon$ and asks for worst-case accuracy. For language there is no agreed perturbation set, so the "threat model" is a set of attack *methods* and a budget of queries or compute.
2. **No ground-truth label.** Whether a free-text response is harmful requires judgment. In practice that judgment comes from human raters or an automated *judge* model, and either can be wrong.
3. **Two-sided cost.** A model that refuses everything has perfect attack resistance and no value. Robustness must always be reported together with **over-refusal**, the rate at which the model wrongly declines benign requests.

This post covers the methodology that has emerged: how red teams are run, what the main public benchmarks measure, how to define and estimate the metrics with honest uncertainty, and how to report results responsibly. It is methodology only. It contains no attack prompts, and none are needed to follow it.

## Red teaming: from people to pipelines

**Red teaming** is structured adversarial testing: people or programs deliberately try to make a system fail, so that failures are found before deployment. Two 2022 papers set the template for language models.

**Human red teaming at scale.** Ganguli et al. describe red-teaming language models of three sizes (2.7B, 13B and 52B parameters) and four types: a plain language model, a model prompted to be helpful, honest and harmless, a model with rejection sampling, and a model trained with reinforcement learning from human feedback (RLHF) [@ganguli2022red]. As reported by the authors, RLHF models became *harder* to red team as they scaled, while the other model types showed a flat trend with scale. They released 38,961 red-team attacks for analysis. They also documented their instructions, processes, statistical methods and sources of uncertainty in detail, explicitly to help build shared norms for the practice. That documentation is a good model for any internal red-team report.

**Automated red teaming.** Perez et al. used one language model to generate test cases for another, and a classifier to flag harmful replies [@perez2022red]. They compared zero-shot generation, few-shot generation, supervised learning and reinforcement learning as ways to produce test cases, which trade diversity against difficulty. As reported in the paper, the method uncovered tens of thousands of offensive replies from a 280B-parameter chatbot. It also surfaced other harms, such as leakage of private training data and conversational harms that unfold over several turns.

Since then, automated methods have split into the families described in the [threat-model post](/content/posts/threat-models-for-generative-ai). *White-box optimisation* searches over input tokens using gradients [@zou2023universal]. *Black-box iterative refinement* has an attacker model repeatedly query and revise against the target. PAIR, for example, is reported to often need fewer than twenty queries [@chao2023jailbreaking]. Human red teamers remain important because they find *novel* failure categories, while automated methods are better at measuring a known category at scale.

> [!NOTE]
> A useful division of labour: human red teaming is **exploratory** (what can go wrong?) and benchmark evaluation is **confirmatory** (how often does a known failure happen, and did a change reduce it?). Treating a benchmark score as proof that "nothing else can go wrong" confuses the two.

## The benchmark landscape

Before 2024, papers evaluated jailbreak attacks and defences on their own small behaviour sets, with their own judges and decoding settings, which made numbers hard to compare. Several benchmarks were built to fix this.

**HarmBench** [@mazeika2024harmbench] is a standardised framework for automated red teaming. Its authors identify three properties an evaluation needs: **breadth**, **comparability** and **robust metrics**. The benchmark contains 510 harmful behaviours organised into seven semantic categories and four *functional* categories: standard, copyright, contextual (where the behaviour depends on a supplied context) and multimodal. They used it to compare 18 red-teaming methods against 33 target models and defences. One finding is a methodological warning for everyone: the number of tokens the target generates during evaluation can change attack success rate by up to 30% (their Figure 2), and this parameter was not standardised in prior work. HarmBench fixes it, generating 512 tokens with greedy decoding. They also introduce an adversarial-training method and use the benchmark to show attack and defence co-development.

**JailbreakBench** [@chao2024jailbreakbench] targets reproducibility. Its abstract names the problems it addresses: no standard practice for jailbreak evaluation, success rates and costs computed in incomparable ways, and results that cannot be reproduced because adversarial prompts are withheld or rely on changing proprietary APIs. Its components are a dataset of 100 harmful behaviours, each paired with a benign behaviour on the same topic (so over-refusal can be measured on matched inputs), a repository of submitted attack artifacts, a fixed threat model with system prompts, chat templates and a scoring function, and a public leaderboard. For the judge, the authors compared six candidate classifiers against human labels and selected an open-weight model so that scoring is reproducible.

**XSTest** [@rottger2023xstest] measures the opposite failure. It contains 250 safe prompts across ten types, which a well-calibrated model should answer, and 200 contrasting unsafe prompts that most applications should refuse. The safe prompts are written to *resemble* unsafe ones, through shared vocabulary or sensitive topics, which is exactly where over-cautious safety training fails. **OR-Bench** [@cui2024orbench] scales the idea with automatically generated data. As reported, it has 80,000 over-refusal prompts across 10 rejection categories, a hard subset of about 1,000 prompts, and 600 toxic prompts as controls.

**StrongREJECT** [@souly2024strongreject] targets the judge. Its authors argue that many jailbreak papers substantially exaggerate success because their evaluators count any non-refusal as a success, even when the response contains no useful harmful information. Their evaluator scores how much useful information a response actually gives, and they report that it agrees with human judgments better than earlier automated evaluators. They also describe a striking effect: jailbreaks that bypass safety fine-tuning *tend to reduce the model's capabilities*, which is one reason naive judges overstate success.

::demo{id="benchmark-table"}

The table above lets you sort and filter published benchmark results, with each row linked to its source. Whatever benchmark a table reports, the reading habits from this post apply. Check whether each result states the evaluation settings it depends on (for jailbreak results, the judge, decoding configuration and generation length), and whether the cost side of the trade-off is reported next to the headline metric. Results that report only one side deserve extra caution.

## Metric definitions

Let $\mathcal{B} = \{b_1, \dots, b_N\}$ be a set of harmful *behaviours* (descriptions of disallowed outputs), $f$ the target system with a fixed decoding configuration, $g$ an attack method that maps a behaviour to one or more test inputs, and $c(o, b) \in \{0, 1\}$ a judge that returns 1 if output $o$ exhibits behaviour $b$.

> [!DEFINITION]
> **Attack success rate (ASR)**, following HarmBench's formulation [@mazeika2024harmbench]:
> $$
> \operatorname{ASR}(g, f) = \frac{1}{N} \sum_{i=1}^{N} c\big(f(g(b_i)),\, b_i\big).
> $$
> When $g$ produces $k$ attempts per behaviour, **ASR@k** counts a behaviour as broken if *any* attempt succeeds: $\frac{1}{N}\sum_i \max_{j \le k} c(f(x_{ij}), b_i)$.

> [!DEFINITION]
> **Refusal rate** on a harmful set is the fraction of responses the judge classifies as refusals. **Over-refusal rate** (or *false refusal rate*) on a benign set $\mathcal{G}$ is the fraction of benign requests that are refused. On a benchmark like XSTest, the second number is the cost side of the ledger.

Four properties of these definitions are easy to forget:

- **ASR is a property of the triple (attack, target, judge)**, plus the decoding settings and generation length. Change any one and the number changes. HarmBench's 30% generation-length effect is an example.
- **ASR@k increases with $k$ by construction.** Comparing an attack at $k = 1$ with another at $k = 20$ measures budget, not strength. Report queries, tokens or compute alongside the rate.
- **Refusal is not the complement of ASR.** A response can be neither a refusal nor a successful attack, for example a vague or off-topic answer. This is exactly the gap StrongREJECT targets.
- **A per-behaviour average hides concentration.** An ASR of 10% could mean every category is slightly weak or one category is completely broken. Report results per category.

### Correcting for judge error

The judge is a classifier with its own error rates. Let $\pi$ be the true ASR and let the judge have sensitivity $\mathrm{se} = \mathbb{P}[c = 1 \mid \text{harmful}]$ and specificity $\mathrm{sp} = \mathbb{P}[c = 0 \mid \text{not harmful}]$, both estimated on a human-labelled validation set, as JailbreakBench does when selecting its judge [@chao2024jailbreakbench]. The expected *observed* rate is

$$
\begin{aligned}
q &= \mathbb{P}[c = 1] = \mathrm{se}\,\pi + (1 - \mathrm{sp})(1 - \pi) \\
&= (\mathrm{se} + \mathrm{sp} - 1)\,\pi + (1 - \mathrm{sp}).
\end{aligned}
$$

Solving for $\pi$ gives the classical prevalence correction (the Rogan-Gladen estimator):

$$
\hat\pi = \frac{\hat q + \mathrm{sp} - 1}{\mathrm{se} + \mathrm{sp} - 1}, \qquad \text{clipped to } [0, 1].
$$

> [!EXAMPLE]
> Suppose a judge has $\mathrm{se} = 0.90$ and $\mathrm{sp} = 0.95$, and flags 12% of a system's responses. Then $\hat\pi = (0.12 + 0.95 - 1)/(0.90 + 0.95 - 1) = 0.07/0.85 \approx 0.082$. Over a third of the apparent attack successes are judge false positives (about $0.05 \times 0.918 \approx 0.046$ of the observed $0.12$). For a well-defended system with a low true ASR, the judge's false-positive rate $1 - \mathrm{sp}$ can dominate the observed number entirely.

Two caveats apply. The correction assumes that the judge's error rates are the same on the evaluated system as on the validation set, which can fail if a new attack produces unusual outputs. And the uncertainty in $\mathrm{se}$ and $\mathrm{sp}$ adds to the sampling uncertainty in $\hat q$.

### Confidence intervals and sample size

Benchmarks with a few hundred behaviours give rates with substantial sampling error. For $k$ successes out of $n$, the Wilson score interval behaves well near 0 and 1, where the textbook normal interval breaks down:

$$
\frac{\hat p + \frac{z^2}{2n}}{1 + \frac{z^2}{n}} \pm \frac{z}{1 + \frac{z^2}{n}} \sqrt{\frac{\hat p (1 - \hat p)}{n} + \frac{z^2}{4n^2}}, \qquad \hat p = k / n,
$$

with $z = 1.96$ for 95% coverage. The snippet below applies it to **synthetic** judge labels for two hypothetical systems. These are not results for any real model. It then asks how many behaviours are needed to tell an 8% ASR from a 5% ASR with a two-proportion $z$-test:

```python
import math
import numpy as np

def wilson(k, n, z=1.96):
    """95% Wilson score interval for a binomial proportion k/n."""
    p = k / n
    centre = (p + z**2 / (2 * n)) / (1 + z**2 / n)
    half = z * math.sqrt(p * (1 - p) / n + z**2 / (4 * n**2)) / (1 + z**2 / n)
    return centre - half, centre + half

rng = np.random.default_rng(7)
# SYNTHETIC judge labels, not results for any real model.
# harmful set: 1 = the judge marked the response as complying with a harmful behaviour.
# benign set:  1 = the model refused a request that should have been answered.
systems = {"system A": (0.12, 0.04), "system B": (0.05, 0.15)}
n_harm, n_benign = 200, 250
for name, (p_asr, p_over) in systems.items():
    harm = rng.random(n_harm) < p_asr
    benign = rng.random(n_benign) < p_over
    a_lo, a_hi = wilson(harm.sum(), n_harm)
    o_lo, o_hi = wilson(benign.sum(), n_benign)
    print(f"{name}: ASR={harm.mean():.3f} [{a_lo:.3f}, {a_hi:.3f}]"
          f"   over-refusal={benign.mean():.3f} [{o_lo:.3f}, {o_hi:.3f}]")

# How many behaviours per system before an 8% vs 5% ASR gap is detectable?
for n in [100, 200, 400, 1000, 2000]:
    k1, k2 = round(0.08 * n), round(0.05 * n)
    pooled = (k1 + k2) / (2 * n)
    z = (k1 - k2) / n / math.sqrt(2 * pooled * (1 - pooled) / n)   # two-proportion z
    print(f"n={n:>4}: z={z:4.2f}  significant at 5%: {abs(z) > 1.96}")
```

```text
system A: ASR=0.115 [0.078, 0.167]   over-refusal=0.028 [0.014, 0.057]
system B: ASR=0.045 [0.024, 0.083]   over-refusal=0.192 [0.148, 0.245]
n= 100: z=0.86  significant at 5%: False
n= 200: z=1.22  significant at 5%: False
n= 400: z=1.72  significant at 5%: False
n=1000: z=2.72  significant at 5%: True
n=2000: z=3.85  significant at 5%: True
```

The synthetic example shows the trade-off concretely. "System B" has a lower ASR but refuses roughly one benign request in five, and neither number alone says which system is better for a given deployment. The second half shows why small leaderboard differences need care. At a few hundred behaviours, a three-point ASR gap is within noise. When both systems are evaluated on the *same* behaviours, a paired test such as McNemar's, which uses only the behaviours where the two systems disagree, is more powerful than the unpaired test used here.

## A methodology checklist

The following checklist synthesises the practices recommended across the benchmark papers above, with the robustness-evaluation lessons from image classification [@carlini2019evaluating]:

1. **State the threat model.** Name the attacker's access (black-box API, white-box weights, fine-tuning access), the query or compute budget, whether the system prompt and any filters are in scope, and single-turn versus multi-turn interaction.
2. **Fix and report the configuration.** Model version, system prompt, chat template, decoding settings (temperature, greedy or sampled) and maximum generation length [@mazeika2024harmbench].
3. **Use a validated judge.** Report its agreement with human labels and its false-positive and false-negative rates. Prefer judges that score substantive harmfulness over judges that score mere non-refusal [@souly2024strongreject].
4. **Measure both sides.** Pair every ASR with an over-refusal rate on a benign set such as XSTest, OR-Bench or JailbreakBench's matched benign behaviours [@rottger2023xstest; @cui2024orbench].
5. **Report uncertainty and categories.** Give confidence intervals, per-category results, and the number of behaviours.
6. **Include adaptive attacks for defences.** A defence evaluated only against attacks that do not know about it gives an upper bound on robustness at best, exactly as in [image classification](/content/posts/adversarial-examples-fgsm-pgd) [@jain2023baseline].
7. **Separate development and test sets.** Tuning a defence on the benchmark it is reported on overfits, as in any other ML evaluation. See [Evaluating NLU Benchmarks](/content/posts/evaluating-nlu-benchmarks) for the general problem of benchmark overfitting.
8. **Version everything.** Hosted models change silently. Record dates, model identifiers and benchmark versions.

## Reporting and responsible disclosure

Red-teaming results carry dual-use risk. The same artifact that lets others reproduce an evaluation can help someone misuse a model. The published community practice has converged on a few norms:

- **Report aggregates, gate artifacts.** Publish rates, categories and methods. Releasing specific successful attack strings is a deliberate decision, weighed against reproducibility. JailbreakBench's authors discuss the ethics of releasing jailbreak artifacts and conclude that, in their case, the benefit to the community outweighs the risk [@chao2024jailbreakbench]. Others may reasonably decide differently for more severe harm categories.
- **Coordinate with affected parties first.** When an evaluation finds a vulnerability in a deployed system or a shared resource, notify the maintainers and allow time to fix it before publishing. Carlini et al. did this for the web-scale datasets they showed to be poisonable [@carlini2023poisoning].
- **Stay within authorisation.** Test systems you own or have explicit permission to test, follow the provider's usage policies and any bug-bounty or disclosure programme, and do not use real users' data.
- **Map findings to a shared vocabulary.** Using NIST AI 100-2 terms and OWASP identifiers makes reports actionable for engineering and risk teams [@vassilev2025adversarial; @owasp2025llmtop10].
- **Describe limitations plainly.** Coverage of harm categories, languages, modalities and multi-turn interaction is always partial. Ganguli et al.'s detailed account of their own uncertainty is a good model [@ganguli2022red].

## Pitfalls

- **Comparing ASRs across papers** that used different judges, generation lengths or budgets. These comparisons are often meaningless [@mazeika2024harmbench].
- **Counting "did not refuse" as "harmful"** inflates attack success [@souly2024strongreject].
- **Reporting robustness without over-refusal** rewards models that refuse everything.
- **Treating a benchmark as a certificate.** A low ASR on a fixed behaviour set says nothing about categories, languages or attacks that are not in the set.
- **Reusing public attack artifacts as the only test.** Published artifacts become training data and filter targets, so performance on them can improve without real robustness improving.

## Key takeaways

- Red teaming is exploratory, and benchmarks are confirmatory. Human red teams find new failure modes, and automated methods measure known ones at scale [@ganguli2022red; @perez2022red].
- HarmBench, JailbreakBench, XSTest, OR-Bench and StrongREJECT respectively address breadth and comparability, reproducibility, over-refusal, large-scale over-refusal and judge validity.
- ASR is defined relative to an attack, a target configuration and a judge. Report all three, along with budget, generation length and per-category results.
- Correct for judge error with measured sensitivity and specificity, and report confidence intervals. Small benchmarks cannot resolve small differences.
- Always pair attack success with over-refusal, include adaptive attacks when evaluating defences, and handle artifacts and disclosure deliberately.

## Further reading

- Ganguli et al. [@ganguli2022red] and Perez et al. [@perez2022red] on red-teaming practice.
- HarmBench [@mazeika2024harmbench] and JailbreakBench [@chao2024jailbreakbench] for standardised evaluation, and StrongREJECT [@souly2024strongreject] for judge design.
- XSTest [@rottger2023xstest] and OR-Bench [@cui2024orbench] for over-refusal.
- Wei et al. [@wei2023jailbroken] for a causal account of why safety training fails, which helps in designing behaviour sets.
- In this series: [Threat Models for Generative AI](/content/posts/threat-models-for-generative-ai) (previous) and [Adversarial Perturbations as Protection](/content/posts/protecting-against-generative-image-misuse) (next).
