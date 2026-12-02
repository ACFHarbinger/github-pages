---
title: "Threat Models for Generative AI: A Defensive Taxonomy of Published Attack Families"
date: "2026-12-02"
category: "AI Safety"
tags: ["AI Safety", "Adversarial ML", "Generative Models", "Robustness"]
excerpt: "A defender's map of attacks on generative AI systems, organised by the NIST adversarial-ML taxonomy and the OWASP Top 10 for LLM applications: prompt injection, jailbreak families, training-data extraction, membership inference and poisoning, each paired with mitigations."
status: published
series: adversarial-ml-and-generative-ai
seriesOrder: 3
bibliography: ["adversarial-ml.bib"]
kind: survey
difficulty: intermediate
---

## Why a threat model comes first

The first two posts in this series, on [FGSM and PGD](/content/posts/adversarial-examples-fgsm-pgd) and on [adversarial training and certification](/content/posts/adversarial-training-and-certified-robustness), lived in a clean world. The input was a vector, the adversary's power was an $\ell_p$ ball, and robustness was a number. Generative AI systems break that world in three ways. The input is natural language or images with no meaningful norm. The model is usually one component of an *application* that retrieves documents, calls tools and keeps memory. And "failure" covers many outcomes, from leaking a private record to taking an unwanted action on a user's behalf.

A **threat model** is how security engineering copes with that breadth. It is a precise statement of what the attacker wants, what they can touch and what they know. Without one, "is this model secure?" has no answer. With one, the question becomes a set of testable claims, and each claim points to specific mitigations.

This post is a defender's map. It organises the published attack families on generative models with two public frameworks: the NIST taxonomy of adversarial machine learning [@vassilev2025adversarial] and the OWASP Top 10 for LLM Applications [@owasp2025llmtop10]. For each family it explains the mechanism *conceptually* and lists the mitigations that address it.

> [!IMPORTANT]
> This is an educational, defensive overview. It describes attack families at the level of objectives, preconditions and mechanisms, as the cited papers and standards do. It deliberately contains no prompts, payloads, adversarial strings or step-by-step procedures. Readers who need technical detail for authorised testing should go to the primary sources and the benchmarks discussed in the [companion post on red-teaming methodology](/content/posts/evaluating-llm-robustness-red-teaming).

## The two frameworks

### NIST AI 100-2: attacker goals, capabilities and knowledge

NIST's *Adversarial Machine Learning: A Taxonomy and Terminology of Attacks and Mitigations* (the 2025 edition is AI 100-2e2025) arranges attacks along several axes [@vassilev2025adversarial]. It treats predictive AI and generative AI separately. For generative systems, the **attacker objectives** are:

> [!DEFINITION]
> **NIST attacker objectives for GenAI** [@vassilev2025adversarial]:
> - **Availability breakdown**: disrupt other users' timely and consistent access to the system's outputs or functionality.
> - **Integrity violation**: make the system depart from its intended purpose so that its output serves the attacker's goals.
> - **Privacy compromise**: gain unauthorised access to restricted information, such as training data, weights, architecture, or data the system can access (for example a retrieval knowledge base).
> - **Misuse enablement**: deliberately circumvent the technical restrictions the system's owner placed on its use, such as safety training or system prompts.

The **attacker capabilities** describe which inputs the attacker controls. *Training-data control* enables data poisoning. *Query access* enables prompt injection, prompt extraction and model extraction. *Resource control*, meaning control over documents or web pages the system ingests at runtime, enables indirect prompt injection. *Model control*, through fine-tuning APIs or open weights, enables model poisoning and fine-tuning attacks that remove refusal behaviour. Attacker **knowledge** ranges from white-box (weights available) through grey-box to black-box. The report also places each attack at a **lifecycle stage**: training (including pre-training and fine-tuning) or deployment.

### OWASP Top 10 for LLM Applications (2025)

The OWASP list is narrower and more practical. It ranks the risks that application builders hit most often [@owasp2025llmtop10]:

| ID | Risk |
| --- | --- |
| LLM01 | Prompt Injection |
| LLM02 | Sensitive Information Disclosure |
| LLM03 | Supply Chain |
| LLM04 | Data and Model Poisoning |
| LLM05 | Improper Output Handling |
| LLM06 | Excessive Agency |
| LLM07 | System Prompt Leakage |
| LLM08 | Vector and Embedding Weaknesses |
| LLM09 | Misinformation |
| LLM10 | Unbounded Consumption |

The two frameworks are complementary. NIST says *what kind* of attack something is. OWASP says *where in an application* it tends to bite. Several OWASP items, such as LLM05 (passing model output unchecked to a shell, browser or database) and LLM06 (giving an agent more permissions than it needs), are not attacks on the model at all. They are application design flaws that turn a model failure into a security incident. That distinction is the single most useful idea in this post.

## A minimal formal picture

It helps to fix notation for an *LLM-integrated application*. Let $M$ be a language model that maps a context $c$ to a distribution over outputs $p_M(\cdot \mid c)$. The application assembles the context from parts with different trust levels:

$$
c = \big(\, s, \; u, \; d_1, \dots, d_k \,\big),
$$

where $s$ is the developer's system instruction (trusted), $u$ is the user's request (partially trusted) and $d_1, \dots, d_k$ are retrieved documents, tool outputs or web pages (untrusted). The output $o \sim p_M(\cdot \mid c)$ may then trigger actions $a = \pi(o)$, such as a tool call, an email or a database write.

The root problem is that $M$ receives $c$ as **one flat token sequence**. Nothing in the transformer architecture marks which tokens are instructions and which are data. Greshake et al. put it as LLM-integrated applications "blur the line between data and instructions" [@greshake2023not]. Classical injection vulnerabilities, such as SQL injection, were solved by *structurally* separating code from data with parameterised queries. LLMs currently have no equally reliable separation, which is why prompt injection sits at LLM01.

## Attack families and their mitigations

### 1. Direct prompting attacks and jailbreaks (misuse enablement)

**Mechanism.** The attacker controls $u$ and wants output that the system's safety training or policy forbids. NIST classes jailbreaks as a kind of direct prompting attack whose usual objective is misuse enablement [@vassilev2025adversarial]. Wei, Haghtalab and Steinhardt give a useful causal account of why safety training fails, with two failure modes [@wei2023jailbroken]:

- **Competing objectives**: the model is trained both to follow instructions and to refuse harm, and an input can be built so that the two objectives conflict and instruction-following wins.
- **Mismatched generalisation**: safety training covers a narrower distribution than pre-training. Inputs that are out of distribution for the safety data but within the model's capabilities, such as unusual encodings or formats, fall outside the refusal behaviour.

They report that new attacks built around these two failure modes worked on all of the unsafe requests they tested, which were taken from the models' own red-teaming evaluation sets. They argue for *safety-capability parity*, meaning that a model's safety mechanisms need to match the sophistication of the model itself [@wei2023jailbroken].

**Optimisation-based variants.** Zou et al. showed that the search for such inputs can be automated with the same logic as the [image adversarial examples in post 1](/content/posts/adversarial-examples-fgsm-pgd) [@zou2023universal]. Abstractly, with an appended sequence of $m$ tokens $z \in \mathcal{V}^m$ and a target response prefix $r^\star$ that signals compliance, the attack solves

$$
\min_{z \in \mathcal{V}^m} \; -\sum_{i} \log p_M\big(r^\star_i \,\big|\, s, u \oplus z, r^\star_{<i}\big),
$$

a discrete optimisation that they approach with a greedy coordinate search guided by gradients with respect to one-hot token indicators. Two findings matter for defenders. When optimised over several prompts and several open models, the resulting sequences transferred to other models, including black-box commercial systems [@zou2023universal]. And the sequences are often unnatural text, which motivates perplexity-based detection. *Black-box iterative* variants instead use one language model to propose and refine inputs against another, with no gradients at all [@chao2023jailbreaking].

**Mitigations.**

- *Model level*: safety training that covers diverse formats and encodings, and adversarial training against automated attacks.
- *Input and output filtering*: separate classifiers that screen requests and responses against a policy taxonomy, such as Llama Guard [@inan2023llamaguard].
- *Detection and preprocessing*: Jain et al. evaluate perplexity filtering, paraphrasing and retokenisation as baselines against optimisation-based attacks [@jain2023baseline]. SmoothLLM randomly perturbs several copies of an input and aggregates the responses, in the spirit of [randomized smoothing](/content/posts/adversarial-training-and-certified-robustness) [@robey2023smoothllm].
- *Deployment*: rate limits and monitoring (OWASP LLM10), and abuse reporting channels.

> [!WARNING]
> Every published filter-style defence has been evaluated mainly against *known* attacks. As in image classification, defences that are not tested against adaptive attackers who know the defence tend to look stronger than they are, as the [obfuscated-gradients story in post 1](/content/posts/adversarial-examples-fgsm-pgd) shows. Jain et al. explicitly frame their results as baselines for adaptive evaluation [@jain2023baseline].

### 2. Indirect prompt injection (integrity, privacy, availability)

**Mechanism.** The attacker never talks to the model. They control some $d_j$: a web page the assistant will browse, an email it will summarise, a file in a repository, a document in a retrieval index. When the application places that content in the context, instructions hidden inside it may be followed as if they came from the user or developer. Greshake et al. introduced this class and built a taxonomy of impacts from a security perspective, including data theft, "worming" between applications, contamination of the information ecosystem, and manipulation of which downstream APIs are called [@greshake2023not]. They demonstrated practical attacks against real deployed systems as well as synthetic applications. NIST maps indirect injection to all three classical objectives, availability, integrity and privacy, through the *resource control* capability [@vassilev2025adversarial].

Indirect injection is more dangerous than direct prompting for two reasons. The victim is the *user*, who may never see the malicious content. And the consequence scales with the application's **agency**: a summariser that can only produce text is limited to misleading its reader, but an agent with email, file or payment tools can be steered into acting.

**Mitigations.** No current technique makes a model reliably ignore instructions in data, so the defences are layered:

- **Structural separation**: deliver trusted instructions and untrusted data through distinct channels, and fine-tune the model to follow only the instruction channel. StruQ is one published instance of this "structured queries" approach [@chen2024struq]. Like any single defence, it should be judged by its performance against adaptive attackers, not only against the attacks it was designed for.
- **Least privilege** (OWASP LLM06): give the model only the tools and scopes the task needs. Separate read-only tools from tools with side effects.
- **Human confirmation** for consequential actions, showing the user exactly what will be done.
- **Treat model output as untrusted** (OWASP LLM05): validate, encode and sandbox it before it reaches interpreters, browsers or databases, exactly as for user input.
- **Provenance and isolation**: track which context segments came from untrusted sources, and avoid mixing private data and untrusted content in a context that can trigger outbound actions.

> [!TIP]
> A useful design test: assume the model will follow any instruction that appears anywhere in its context. If the worst action available under that assumption is unacceptable, the fix belongs in the application's permissions, not in the prompt.

### 3. Training-data extraction and memorisation (privacy)

**Mechanism.** Large models memorise some training sequences verbatim. Carlini et al. showed that an adversary with only query access to GPT-2 could recover hundreds of verbatim training sequences, including personally identifiable information that appeared in just one training document. They also found that larger models were *more* vulnerable than smaller ones [@carlini2021extracting]. Nasr et al. extended extraction to larger open models and to production chat models [@nasr2023scalable]. This maps to NIST *privacy compromise* and OWASP LLM02. A closely related risk is **system prompt leakage** (LLM07): instructions in $s$ should be assumed extractable, so they must never contain secrets or be the only access control.

**Mitigations.** Deduplicate training data, since repeated sequences are memorised more readily. Filter personal data before training. Use training with formal privacy guarantees (differential privacy) where feasible. Filter outputs for verbatim training data. Keep credentials and authorisation logic out of prompts entirely.

### 4. Membership inference (privacy)

**Mechanism.** Membership inference asks a narrower question than extraction: was a specific record in the training set? Shokri et al. framed it as a binary classification problem. They trained *shadow models* on data from a similar distribution, recorded how the shadow models behaved on their own training data versus held-out data, and trained an attack classifier on those behaviours [@shokri2017membership]. The underlying signal is simple: models tend to fit their training examples better than unseen ones. Membership itself can be sensitive. Knowing that a record was in a clinical model's training set reveals something about that person.

The simplest attack thresholds the per-example loss. The snippet below trains logistic regression with $d = 100$ parameters on synthetic data and measures the attack's AUC: the probability that a random member has lower loss than a random non-member, where $0.5$ means no leakage.

```python
import numpy as np

rng = np.random.default_rng(0)
d = 100                                  # number of features (= parameters)
w_true = rng.normal(size=d) / np.sqrt(d)

def sample(m):
    X = rng.normal(size=(m, d))
    y = np.where(rng.random(m) < 1 / (1 + np.exp(-X @ w_true)), 1.0, -1.0)  # noisy labels
    return X, y

def train(X, y, lam, steps=3000, lr=0.5):
    w = np.zeros(d)
    for _ in range(steps):              # GD on mean logistic loss + (lam/2)||w||^2
        g = -(y / (1 + np.exp(y * (X @ w)))) @ X / len(y) + lam * w
        w -= lr * g
    return w

def auc(pos, neg):
    """Probability that a random member scores higher than a random non-member."""
    s = np.r_[pos, neg]
    ranks = s.argsort().argsort() + 1
    return (ranks[: len(pos)].sum() - len(pos) * (len(pos) + 1) / 2) / (len(pos) * len(neg))

loss = lambda w, X, y: np.log1p(np.exp(-y * (X @ w)))
for n in [50, 200, 1000]:
    X_in, y_in = sample(n)               # members (training set)
    X_out, y_out = sample(n)             # non-members from the same distribution
    for lam in [0.0, 0.1]:
        w = train(X_in, y_in, lam)
        li, lo = loss(w, X_in, y_in), loss(w, X_out, y_out)
        # Attack: guess "member" when the per-example loss is low; AUC sweeps thresholds.
        print(f"n={n:<5} lambda={lam:<4} train loss={li.mean():.3f}  test loss={lo.mean():.3f}"
              f"  attack AUC={auc(-li, -lo):.3f}")
```

```text
n=50    lambda=0.0  train loss=0.001  test loss=3.003  attack AUC=0.744
n=50    lambda=0.1  train loss=0.167  test loss=0.871  attack AUC=0.773
n=200   lambda=0.0  train loss=0.175  test loss=5.356  attack AUC=0.625
n=200   lambda=0.1  train loss=0.430  test loss=0.751  attack AUC=0.668
n=1000  lambda=0.0  train loss=0.545  test loss=0.646  attack AUC=0.551
n=1000  lambda=0.1  train loss=0.565  test loss=0.626  attack AUC=0.557
```

Two lessons come out of this toy. First, leakage falls sharply as the ratio of training examples to parameters grows, from an AUC of about $0.75$ at $n = 50$ to about $0.55$ at $n = 1000$. Second, and less obviously, weight decay ($\lambda = 0.1$) closes most of the *average* loss gap but does not reduce the AUC here. It even raises it slightly. A good average generalisation gap does not imply that individual examples are protected. That is why the principled mitigation is **differential privacy**, which bounds each individual example's influence on the trained model, not generic regularisation. This is an interpretation of one synthetic experiment, not a general theorem.

**Mitigations.** Differentially private training, more data per parameter, early stopping, limiting output detail (returning labels instead of full probability vectors or log-probabilities), and auditing models with membership attacks before release.

### 5. Data and model poisoning (integrity, availability)

**Mechanism.** The attacker controls part of the training data or the model itself. The classic **backdoor** inserts training examples that pair a trigger pattern with an attacker-chosen output. The model behaves normally until the trigger appears. BadNets showed this for outsourced training and for transfer learning from a compromised pre-trained model [@gu2017badnets]. For web-scale training sets, Carlini et al. described two practical routes [@carlini2023poisoning]. *Split-view poisoning* exploits the fact that datasets are distributed as lists of URLs whose content can change after the dataset was curated. *Frontrunning poisoning* times malicious edits to crowd-sourced sources just before a periodic snapshot. They report that they could have poisoned 0.01% of the LAION-400M or COYO-700M datasets for about 60 USD, and they notified the affected dataset maintainers. This maps to NIST *supply chain attacks* (data and model poisoning) and to OWASP LLM03 and LLM04. Retrieval corpora and embedding stores (LLM08) are a runtime analogue: poisoning a document in the index is a form of indirect injection.

**Mitigations.** Distribute datasets with cryptographic hashes of the content, and verify them on download (Carlini et al. recommend integrity checks of this kind). Track data and model provenance. Obtain models only from trusted sources and verify their signatures. Run anomaly detection and data sanitisation. Evaluate for behaviour that appears only under specific triggers, though detecting unknown backdoors remains an open problem.

## The map in one table

| Family | Lifecycle stage | NIST objective(s) | Capability | OWASP 2025 | Primary mitigations |
| --- | --- | --- | --- | --- | --- |
| Jailbreaks, direct prompting | Deployment | Misuse enablement, integrity | Query access | LLM01 | Safety training, I/O classifiers, adversarial training, monitoring |
| Optimisation-based jailbreaks | Deployment | Misuse enablement | Query or white-box access | LLM01 | As above, plus perplexity filters and smoothing; adaptive evaluation |
| Indirect prompt injection | Deployment | Integrity, privacy, availability | Resource control | LLM01, LLM05, LLM06, LLM08 | Channel separation, least privilege, confirmation, output handling |
| Training-data extraction | Deployment | Privacy compromise | Query access | LLM02 | Deduplication, PII filtering, DP training, output filters |
| System prompt extraction | Deployment | Privacy compromise | Query access | LLM07 | No secrets in prompts, authorisation outside the model |
| Membership inference | Deployment | Privacy compromise | Query access | LLM02 | DP training, limit output detail, audits |
| Data poisoning and backdoors | Training | Integrity, availability | Training-data control | LLM03, LLM04 | Hash-verified datasets, provenance, sanitisation |
| Model poisoning, fine-tuning attacks | Training | Integrity, misuse enablement | Model control | LLM03, LLM04 | Trusted sources, signing, post-fine-tuning evaluation |
| Resource exhaustion | Deployment | Availability | Query access | LLM10 | Quotas, rate limits, input-length and cost caps |

The table is an editorial synthesis of the two frameworks for this post. Neither document presents this exact mapping.

## Pitfalls in threat modelling generative systems

- **Securing the model and forgetting the application.** The most damaging outcomes in the literature come from what the application *does* with model output (OWASP LLM05 and LLM06), not from the text itself.
- **Treating the system prompt as a security boundary.** Instructions in the context can be overridden or extracted. Authorisation must be enforced by code outside the model.
- **Evaluating defences only against known attacks.** Filters tuned to yesterday's attack set are the LLM analogue of gradient masking. See the [red-teaming post](/content/posts/evaluating-llm-robustness-red-teaming) for evaluation methodology.
- **Ignoring over-refusal.** A defence that blocks benign requests has a real cost, and it must be measured alongside attack success.
- **One framework, one edition.** Both NIST and OWASP revise their documents. Cite the edition you used, as this post does with NIST AI 100-2e2025 and the OWASP 2025 list.

## Key takeaways

- Write the threat model first: the attacker's **objective** (availability, integrity, privacy, misuse enablement), **capability** (training data, query, resource or model control), **knowledge** and **lifecycle stage** [@vassilev2025adversarial].
- Prompt injection is LLM01 because a language model sees instructions and data as one flat sequence. Indirect injection through retrieved content is the version that threatens users who never see the attack [@greshake2023not].
- Jailbreaks exploit **competing objectives** and **mismatched generalisation** in safety training [@wei2023jailbroken], and can be automated by optimisation [@zou2023universal].
- Privacy attacks (extraction, membership inference) exploit memorisation. Per-example protection needs differential privacy, not just good average generalisation [@carlini2021extracting; @shokri2017membership].
- Poisoning web-scale data has been shown to be practical and cheap. Hash-verified, provenance-tracked datasets are the baseline mitigation [@carlini2023poisoning].
- The strongest mitigations are **architectural**: least privilege, structural separation of instructions and data, treating output as untrusted, and human confirmation for consequential actions.

## Further reading

- NIST AI 100-2e2025 [@vassilev2025adversarial], the reference taxonomy, with a glossary.
- OWASP Top 10 for LLM Applications 2025 [@owasp2025llmtop10], for application-level risks and checklists.
- Greshake et al. [@greshake2023not] on indirect prompt injection, and Wei et al. [@wei2023jailbroken] on why safety training fails.
- Carlini et al. [@carlini2021extracting] and Nasr et al. [@nasr2023scalable] on extraction. Shokri et al. [@shokri2017membership] on membership inference.
- Carlini et al. [@carlini2023poisoning] and Gu et al. [@gu2017badnets] on poisoning and backdoors.
- In this series: [Evaluating LLM Robustness: Red-Teaming Methodology and Benchmarks](/content/posts/evaluating-llm-robustness-red-teaming) and [Adversarial Perturbations as Protection](/content/posts/protecting-against-generative-image-misuse). For background on the models themselves, see [Generative Models: VAE, GAN, Diffusion](/content/posts/generative-models-vae-gan-diffusion) and the [Transformer paper notes](/content/posts/transformer-paper-notes).
