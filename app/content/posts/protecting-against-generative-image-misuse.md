---
title: "Adversarial Perturbations as Protection: Glaze, PhotoGuard and Watermarking"
date: "2026-12-02"
category: "Adversarial ML"
tags: ["Adversarial ML", "Generative Models", "Computer Vision", "AI Safety"]
excerpt: "Can the adversarial-example machinery protect people from generative models? How Glaze and PhotoGuard cloak images, why later work found such cloaks unreliable, how statistical watermarks for text and images work and fail, and where C2PA provenance fits."
status: published
series: adversarial-ml-and-generative-ai
seriesOrder: 5
bibliography: ["adversarial-ml.bib"]
kind: explainer
difficulty: intermediate
---

## Turning the attack around

The first post in this series derived [FGSM and PGD](/content/posts/adversarial-examples-fgsm-pgd) as tools for *breaking* a classifier with small perturbations. This final post looks at the same machinery used for protection. Generative image models can mimic an artist's style after fine-tuning on a few of their works, and they can realistically edit a photograph of a real person. Two kinds of technical response have been proposed:

1. **Protect the input.** Perturb an image *before* it is published, so that a generative model that later ingests it produces poor results. Glaze and PhotoGuard take this approach.
2. **Mark the output.** Embed a hidden, detectable signal in *generated* content, or attach signed provenance metadata, so that generated or edited media can be identified later. Statistical watermarks and the C2PA standard take this approach.

Both are adversarial settings, and both inherit the lesson of the [robustness posts](/content/posts/adversarial-training-and-certified-robustness): a defence is only as good as its evaluation against an *adaptive* adversary. This post explains how each technique works, what its authors report, what later evaluations found, and what is still open. It assumes familiarity with latent diffusion models [@rombach2022high]. See [Generative Models: VAE, GAN, Diffusion](/content/posts/generative-models-vae-gan-diffusion) for background.

## Protective perturbations

### The common template

Both Glaze and PhotoGuard solve a constrained optimisation of the same shape as a targeted adversarial example. Let $x$ be the image to protect, $\delta$ the perturbation, $\Phi$ some component of the generative pipeline (an image encoder, or the whole editing pipeline), and $t$ a *target* representation chosen by the protector:

$$
\min_{\delta} \ \operatorname{Dist}\big(\Phi(x + \delta),\ t\big) \quad \text{subject to} \quad \operatorname{Percept}(\delta) \le p .
$$

The constraint keeps the protected image looking like the original to a human. The objective makes it look like something else to the model. The key difference from a classification attack is the **victim**. The perturbation must survive whatever the eventual user of the image does to it, such as resizing, compression, fine-tuning or a different model version, and that user is not cooperating.

### Glaze: cloaking against style mimicry

Glaze targets *style mimicry*, where a text-to-image model is fine-tuned on a small set of an artist's works so that it can generate new images in that style [@shan2023glaze]. The authors' design has three steps:

1. Pick a **target style** $T$ that is far from the artist's own style in the feature space.
2. Use a style-transfer model $\Omega$ (in many cases the diffusion model itself) to render the artwork in style $T$, giving $\Omega(x, T)$.
3. Compute a **cloak** $\delta$ that moves the image's features, under the feature extractor $\Phi$ used by text-to-image models, towards those of the style-transferred version, while keeping perceptual change small.

They bound perceptual change with LPIPS, a learned perceptual distance, instead of an $\ell_p$ norm, and solve the constrained problem with a penalty method (their Eq. 2):

$$
\min_{\delta}\ \big\lVert \Phi(\Omega(x, T)) - \Phi(x + \delta) \big\rVert_2^2 + \alpha \cdot \max\big(\operatorname{LPIPS}(\delta) - p,\ 0\big).
$$

The hinge term is zero while the perturbation is within the budget $p$ and grows linearly once it exceeds it. The coefficient $\alpha$ sets how hard the budget is enforced. A model fine-tuned on cloaked images learns to associate the artist's name with features of style $T$, so its imitations drift towards the wrong style. The authors ran user studies with more than 1,000 artists. As reported by [@shan2023glaze], at a low perturbation level ($p = 0.05$), surveyed artists and CLIP-based scores rated Glaze as disrupting mimicry in over 92% of cases under normal conditions and over 85% against the adaptive countermeasures they tested.

### PhotoGuard: immunising photos against editing

PhotoGuard targets a different misuse: realistic editing of a specific photograph, for example of a real person, with a latent diffusion model [@salman2023raising]. Its authors call the protective perturbation **immunisation** and give two methods.

- **Encoder attack.** A latent diffusion model first maps the image to a latent with an encoder $\mathcal{E}$. The perturbation is chosen so that the encoder maps the immunised image near a target latent, for example the encoding of a plain grey image:

  $$
  \delta_{\text{enc}} = \arg\min_{\lVert \delta \rVert_\infty \le \epsilon} \big\lVert \mathcal{E}(x + \delta) - z_{\text{targ}} \big\rVert_2^2 .
  $$

  This is a targeted $\ell_\infty$ attack, solved with PGD exactly as in [post 1](/content/posts/adversarial-examples-fgsm-pgd). Edits then start from a corrupted latent and come out unrealistic.
- **Diffusion attack.** A stronger, more expensive variant optimises the perturbation through the *entire* editing pipeline, including the denoising steps, so that the final edited output is pushed towards a target image.

The paper is candid that the technique alone is not enough. It argues that immunisation needs a **policy component**: the organisations that develop diffusion models, not individual users, should implement and support it, for example by keeping perturbations effective against future model versions [@salman2023raising].

### Why protective perturbations are fragile

Protective perturbations face a structural asymmetry that classification defences do not. The protector must commit to a perturbation **once**, at publication time. The adversary acts **later**, with full access to the protected image, any future model, and any preprocessing they like. Two consequences follow:

- **Preprocessing removes perturbations.** Adversarial perturbations live in fine image detail. Operations that regenerate fine detail, such as upscaling, denoising or passing the image through a diffusion model's noise-and-denoise cycle, can wash them out while preserving content and style.
- **No forward security.** A perturbation optimised against today's encoder or feature extractor need not transfer to a model trained next year.

Hönig, Rando, Carlini and Tramèr evaluated popular style-mimicry protections, which have been downloaded millions of times, in exactly this adaptive setting [@honig2024adversarial]. They report that cheap, readily available preprocessing, image upscaling among them, was enough to make mimicry work again on protected images, and their user study found that every protection they tested could be circumvented with little effort. Their conclusion is that adversarial-perturbation tools do not give artists reliable protection, and they recommend pursuing non-technical remedies instead.

> [!WARNING]
> The disagreement between [@shan2023glaze] and [@honig2024adversarial] is a textbook case of the evaluation problem from [post 1](/content/posts/adversarial-examples-fgsm-pgd): the original evaluation used the countermeasures its authors anticipated, and a later adaptive evaluation found stronger ones. A protection that holds against current tools gives no guarantee against future tools, because the adversary moves last.

A related tool, Nightshade, goes from protection to *poisoning*. Its perturbed images are meant to corrupt a text-to-image model's learning of specific prompts if they are scraped into training data [@shan2023nightshade]. Its authors report that fewer than 100 poison samples could corrupt a prompt in Stable Diffusion SDXL, and they propose such tools as a last defence for content creators against scrapers that ignore opt-out directives. From the defender's side of the [threat-model taxonomy](/content/posts/threat-models-for-generative-ai), it is a data-poisoning attack, and model trainers' mitigations for poisoning apply to it.

## Watermarking generated content

Protective perturbations try to stop misuse *before* generation. Watermarks support **detection after** generation. The model's operator embeds a signal in every output that a detector holding a secret key can later test for.

### Text: the green-list watermark

Kirchenbauer et al. proposed a watermark for language models that needs no access to the model at detection time [@kirchenbauer2023watermark]. At each generation step $t$:

1. Hash the previous token $s_{t-1}$, together with a secret key, to seed a random generator.
2. Use it to split the vocabulary $\mathcal{V}$ into a **green list** of size $\gamma|\mathcal{V}|$ and a red list.
3. Add a constant $\delta > 0$ to the logits of green tokens, then sample as usual.

The bias is *soft*: when the model is very confident, for example in a low-entropy context where only one continuation makes sense, the bias barely changes the choice, so quality is preserved. Over many tokens, green tokens become over-represented.

**Detection as a hypothesis test.** The null hypothesis $H_0$ is that the text was written without knowledge of the green lists. Under $H_0$ each token is green with probability $\gamma$ independently, so the green count $|s|_G$ over $T$ tokens is $\operatorname{Binomial}(T, \gamma)$, with mean $\gamma T$ and variance $T\gamma(1 - \gamma)$. Standardising gives the test statistic:

$$
\begin{aligned}
\mathbb{E}_{H_0}\big[|s|_G\big] &= \gamma T, \qquad \operatorname{Var}_{H_0}\big[|s|_G\big] = T\gamma(1-\gamma), \\
z &= \frac{|s|_G - \gamma T}{\sqrt{T\gamma(1-\gamma)}} \ \xrightarrow{\ H_0\ }\ \mathcal{N}(0, 1).
\end{aligned}
$$

Reject $H_0$, declaring the text watermarked, when $z$ exceeds a threshold. A threshold of $z > 4$ corresponds to a one-sided false-positive rate of about $3 \times 10^{-5}$ under the normal approximation. The $p$-value is interpretable without any model access, which is the paper's central practical point. The simulation below uses random logits as a stand-in for a language model, so it shows the statistics, not text quality:

```python
import numpy as np

V, gamma, delta = 1000, 0.25, 2.0       # vocab size, green fraction, logit bias
KEY = 12345                             # secret key shared by generator and detector

def green_list(prev_token):
    """Pseudo-random green list seeded by (key, previous token)."""
    r = np.random.default_rng(KEY * 1_000_003 + int(prev_token))
    return r.permutation(V)[: int(gamma * V)]

def generate(T, watermark, rng):
    toks = [int(rng.integers(V))]
    for _ in range(T):
        logits = rng.normal(size=V)                   # stand-in for a language model
        if watermark:
            logits[green_list(toks[-1])] += delta     # softly promote green tokens
        p = np.exp(logits - logits.max()); p /= p.sum()
        toks.append(int(rng.choice(V, p=p)))
    return toks

def z_score(toks):
    hits = sum(t in set(green_list(prev)) for prev, t in zip(toks[:-1], toks[1:]))
    T = len(toks) - 1
    return (hits - gamma * T) / np.sqrt(T * gamma * (1 - gamma)), hits, T

rng = np.random.default_rng(0)
for wm in [False, True]:
    for T in [25, 100, 200]:
        z, hits, T = z_score(generate(T, wm, rng))
        print(f"watermark={wm!s:<5}  T={T:>3}  green={hits:>3}/{T}  z={z:6.2f}")
```

```text
watermark=False  T= 25  green=  6/25  z= -0.12
watermark=False  T=100  green= 26/100  z=  0.23
watermark=False  T=200  green= 50/200  z=  0.00
watermark=True   T= 25  green= 21/25  z=  6.81
watermark=True   T=100  green= 74/100  z= 11.32
watermark=True   T=200  green=141/200  z= 14.86
```

Unwatermarked sequences hover around $z = 0$, as the null predicts. Watermarked ones are detectable from 25 tokens, and $z$ grows like $\sqrt{T}$, because the green fraction stays roughly constant while the standard error shrinks. In this toy the logits are high-entropy random draws, which makes the watermark unusually strong. Real text has many low-entropy stretches where the bias has little effect, so more tokens are needed.

**Limits.** Anything that replaces enough tokens, such as paraphrasing, translation or human editing, dilutes the green fraction towards $\gamma$. Sadasivan et al. show that recursive paraphrasing significantly reduces detection rates for watermark-based and other detectors, often with only slight quality loss [@sadasivan2023can]. They also demonstrate *spoofing*, which makes human text look watermarked. Their Theorem 1 gives a fundamental bound for **any** detector $D$ distinguishing machine text distribution $\mathcal{M}$ from human text distribution $\mathcal{H}$:

$$
\operatorname{AUROC}(D) \le \frac{1}{2} + \operatorname{TV}(\mathcal{M}, \mathcal{H}) - \frac{\operatorname{TV}(\mathcal{M}, \mathcal{H})^2}{2},
$$

where $\operatorname{TV}$ is the total variation distance. As machine text becomes statistically closer to human text, even the best possible *passive* detector approaches chance. Watermarking sidesteps this by deliberately making $\mathcal{M}$ differ from $\mathcal{H}$ in a keyed way, which is why it works far better than passive detection, and why removing the keyed difference removes the watermark.

### Images: watermarks inside the generator

Image watermarks face the same trade-off between robustness and imperceptibility. Two designs build the watermark into the generative process instead of adding it afterwards.

- **Tree-Ring** watermarks write a pattern into the *initial noise* of a diffusion model, with a Fourier-domain structure chosen so that the pattern survives common transformations such as rotation, flipping, cropping and blurring. To detect, the diffusion process is inverted to recover the initial noise, which is then checked for the pattern [@wen2023treering]. The authors report a negligible loss in FID, and describe the watermark as semantically hidden in image space and more robust than the post-hoc alternatives deployed at the time.
- **Stable Signature** fine-tunes the latent *decoder* of a latent diffusion model, conditioned on a binary signature, so that every generated image carries a message that a pre-trained extractor can recover. A statistical test then decides whether the image came from the model [@fernandez2023stable]. As reported by the authors, it identifies the origin of a generated image cropped to keep 10% of the content with 90%+ accuracy at a false-positive rate below $10^{-6}$.

**Limits.** Zhao et al. propose *regeneration attacks*: add noise to an image and reconstruct it with a denoiser or generative model. They prove and demonstrate that this removes *pixel-level* invisible watermarks, and suggest that watermarks operating at the semantic level, which may change pixels substantially while preserving the image's meaning, are a more promising direction [@zhao2023invisible]. Saberi et al. show a fundamental trade-off for low-perturbation-budget image watermarks between the *evasion* error (watermarked images detected as clean) and the *spoofing* error (clean images detected as watermarked) under diffusion purification. For high-perturbation watermarks they develop a model-substitution attack instead [@saberi2023robustness]. They also show that, with black-box access, a watermarked noise image can be added to real images so that those images are falsely flagged as watermarked.

> [!NOTE]
> Spoofing matters as much as removal. A watermark that can be forged turns "this image carries our watermark" into weak evidence, and it lets an attacker damage a model developer's reputation by making real content appear generated [@saberi2023robustness; @sadasivan2023can].

## Provenance: signing what is real instead of detecting what is fake

Watermarks and detectors try to answer "was this generated?" from the content alone. **Provenance** answers a different question: "what does a trusted party attest about where this came from?" The C2PA technical specification standardises *Content Credentials*. This post cites version 2.2 (May 2025), and later versions exist [@c2pa2025spec]. In outline:

- A **manifest** attached to an asset contains **assertions**, statements about the asset such as the capture device, the edits applied or the use of a generative model, and a **claim** that bundles them. The claim is **digitally signed** with an X.509 certificate, so a validator can check who made the claim and whether anything was altered.
- A **hard binding** ties the manifest to the exact bytes of the asset with cryptographic hashes, so any modification is detectable.
- A **soft binding** ties the manifest to the content more loosely, through a fingerprint or an invisible watermark. If the metadata is stripped, a soft binding can be used to look up and recover the manifest. Version 2.2 adds supplementary specifications for this lookup.

Provenance changes what can be guaranteed. A valid signed manifest is strong evidence about origin and edit history, because forging it requires the signer's private key. But the guarantee is one-sided. **The absence of credentials proves nothing**: metadata is routinely stripped by re-encoding, screenshots and many upload pipelines, and most authentic media carries no credentials at all. Provenance also attests to *who* made a claim, not whether the claim is *true*. A trusted signer can still sign misleading content. Soft bindings that rely on watermarks inherit the watermark-removal and spoofing limits above.

## What each tool can and cannot promise

| Tool | Question it answers | Main strength | Main published limitation |
| --- | --- | --- | --- |
| Glaze-style cloaks | Can a model learn this style from my images? | No cooperation from model developers needed | Removed by low-effort preprocessing such as upscaling [@honig2024adversarial] |
| PhotoGuard immunisation | Can this photo be realistically edited? | Targets a specific, high-harm misuse | Needs model developers' support, and robustness to future models is open [@salman2023raising] |
| Text watermark | Was this text produced by the watermarked model? | Interpretable $p$-values, no model access at detection | Paraphrasing dilutes it, and spoofing is possible [@sadasivan2023can] |
| Image watermark | Was this image produced by the watermarked model? | Can be built into the generator | Regeneration removes pixel-level marks [@zhao2023invisible], and there is an evasion-spoofing trade-off [@saberi2023robustness] |
| C2PA provenance | Who attests to this asset's origin and edits? | Cryptographic integrity of the claim | Stripping removes it, and absence of credentials is not evidence |

The table is this post's synthesis of the cited papers. All of these tools only work for content whose creator or generator *opts in*. None of them can certify that an arbitrary image in the wild is authentic or fake. Whether combinations of these tools can provide reliable guarantees against adaptive adversaries is an **open problem**.

## Pitfalls

- **Treating protection as permanent.** The adversary acts after publication, with future models and tools. Evaluate protections against adaptive, low-effort pipelines, not just the attacks you anticipated [@honig2024adversarial].
- **Confusing detection with provenance.** A detector's "probably generated" is a statistical guess. A valid C2PA signature is a cryptographic attestation about origin. Neither tells you whether the content is *true*.
- **Ignoring false positives.** For watermark detection, choose thresholds from the null distribution, and remember that spoofing can manufacture false positives on purpose.
- **Short texts.** The $z$-statistic needs enough tokens, and low-entropy text, such as code or formulaic prose, carries less watermark signal per token.
- **Overclaiming in either direction.** Reported numbers come from specific models, datasets and attacks. Quote them with that context.

## Key takeaways

- Protective perturbations are **targeted adversarial examples aimed at a generative pipeline**: Glaze moves style features towards a decoy style under an LPIPS budget [@shan2023glaze], and PhotoGuard pushes the encoder latent or the full edit towards a target [@salman2023raising].
- They face a **last-mover disadvantage**. Later adaptive evaluations found that simple preprocessing defeats current style protections [@honig2024adversarial].
- The green-list text watermark turns detection into a **one-sided binomial $z$-test** with interpretable $p$-values [@kirchenbauer2023watermark]. Paraphrasing and spoofing are its known weaknesses, and passive detection is fundamentally bounded by total variation distance [@sadasivan2023can].
- In-generator image watermarks such as Tree-Ring and Stable Signature are built into the sampling process or the decoder, and their authors report robustness to common edits, with Tree-Ring reported as more robust than the post-hoc alternatives deployed at the time [@wen2023treering; @fernandez2023stable]. Regeneration and purification attacks still expose real limits [@zhao2023invisible; @saberi2023robustness].
- C2PA provenance gives cryptographic assurance about *claimed origin* for content that carries it. Absence of credentials proves nothing [@c2pa2025spec].

::demo{id="adversarial-fgsm-pgd"}

The demo above applies the same perturbation machinery that powers protective cloaks, here to a tiny classifier. As you perturb its inputs, think about the protection setting: which simple transformation of the input might undo the perturbation, and why would the protector be unable to anticipate it?

## Further reading

- Shan et al. on Glaze [@shan2023glaze] and Salman et al. on PhotoGuard [@salman2023raising], read alongside Hönig et al.'s adaptive evaluation [@honig2024adversarial].
- Kirchenbauer et al. [@kirchenbauer2023watermark] for text watermarking, and Sadasivan et al. [@sadasivan2023can] for its limits and for detection theory.
- Wen et al. [@wen2023treering] and Fernandez et al. [@fernandez2023stable] for image watermarks, with Zhao et al. [@zhao2023invisible] and Saberi et al. [@saberi2023robustness] for attacks on them.
- The C2PA technical specification [@c2pa2025spec] for provenance.
- Earlier in this series: [Adversarial Examples 101](/content/posts/adversarial-examples-fgsm-pgd), [Adversarial Training and Certified Robustness](/content/posts/adversarial-training-and-certified-robustness), [Threat Models for Generative AI](/content/posts/threat-models-for-generative-ai) and [Evaluating LLM Robustness](/content/posts/evaluating-llm-robustness-red-teaming). For the multimodal encoders that many of these pipelines use, see the [CLIP paper notes](/content/posts/clip-paper-notes).
