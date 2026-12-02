---
title: "CSE MSc Dissertation"
date: "2026-12-02"
category: "Projects"
tags: ["Multimodal", "Deep Learning", "Generative Models", "Adversarial ML", "Robustness"]
excerpt: "Draft summary of the MSc dissertation in Computer Science and Engineering at IST (December 2023), Leveraging Deep Unsupervised Models Towards Learning Robust Multimodal Representations, with page references to the thesis PDF."
status: draft
kind: project
difficulty: intermediate
bibliography: ["msc_diss_refs.bib"]
draftReason: "A faithful summary of the dissertation PDF and the projects page, with page references. The author should check the wording, the emphasis and anything listed under Author to confirm."
---

## Overview

This is the dissertation for the Master of Science degree in Computer Science and Engineering. Its title is **"Leveraging Deep Unsupervised Models Towards Learning Robust Multimodal Representations."**

- **Date:** the title page is dated December 2023. The [about page](/content/about) lists the MSc at IST for 2021 to 2023.
- **Supervisors:** the title page names Prof. Francisco António Chaves Saraiva de Melo and Eng. Miguel Serras Vasco.
- **Summary:** the [projects page](/content/projects) describes it as "Developed and compared new Multimodal Deep Unsupervised Models."
- **Keywords** (p. iii): Deep Learning, Representation Learning, Unsupervised Learning, Contrastive Learning, Generative Models, Multimodal Learning and Adversarial Attacks.

Links:

- [Dissertation PDF](/docs/IST_UL___MEIC_Thesis___Dissertacao_final__Copy_.pdf)
- [GitHub repository (rgmc)](https://github.com/ACFHarbinger/rgmc)

The page numbers below are the ones printed in the thesis: roman numerals for the front matter, arabic numerals from Chapter 1. They are not the PDF viewer's page index.

## Motivation

The abstract (p. iii) and the introduction (pp. 1–2) make this argument:

- **The problem.** Deep learning models can perform poorly on noisy data. They are also vulnerable to adversarial attacks, where small input perturbations degrade performance far more than expected.
- **Why multimodality might help.** Multimodal models learn representations from several data modalities. In principle that should make them more robust to a perturbation of a single modality.
- **Why it doesn't happen automatically.** Earlier work, as summarized in the thesis, found that this robustness doesn't hold in practice. Multimodal models can depend too heavily on one modality, and they don't automatically resist single-modality attacks or noise better than unimodal models.
- **The starting point.** One prior line of work, the Geometric Multimodal Contrastive (GMC) framework of Poklukar et al. [@poklukar2022geometric], keeps high performance when a modality is missing, because its contrastive loss geometrically aligns the latent representations (p. 2).

The research problem, quoted from p. 3:

> Given an arbitrary number of data modalities, how can we improve the robustness of multimodal models against single-modality noise and adversarial perturbations, without decreasing their performance otherwise?

To answer it, the thesis combines three existing ideas (p. 3):

1. The GMC framework.
2. Denoising architectures, which train a model to remove noise from its input. Autoencoders are surveyed in Bank et al. [@bank2021autoencoders].
3. Odd-one-out networks, which identify the element of a set that doesn't belong [@fernando2017selfsupervised].

## Approach

### Proposed architectures

The contributions listed on p. 3 and detailed in Section 4.1.3 (pp. 43–45) are three new models built on GMC:

- **GMCWD (Geometric Multimodal Contrastive with Decoders).** GMC plus a joint decoder for all modalities, a shared re-projection head and a reconstruction loss per modality. Gaussian noise is injected into one input modality during training, so lowering the reconstruction loss trains the model to remove perturbations.
- **DGMC (Decoding Geometric Multimodal Contrastive).** An extension of GMCWD with an additional decoder for each modality. After training, the latent representations are computed from the model's own reconstructions of its inputs.
- **RGMC (Robust Geometric Multimodal Contrastive).** GMC plus an odd-one-out network, trained with a binary cross-entropy loss to predict which modality, if any, was perturbed. The training perturbation is an adversarial example produced by FGSM (p. 45). The model's output weights the joint and per-modality representations by the odd-one-out network's probabilities.

Section 4.1.2 (p. 42) also introduces multimodal autoencoder variants, which serve as further comparison points: MDAE, CMDAE, CMVAE and CMDVAE. The conclusions (p. 60) list CMDVAE among the new models. The baselines include naive multimodal extensions of a denoising AE and a VAE (p. 41), a model based on MVAE [@wu2018multimodal] and the original GMC (p. 43).

### Evaluation protocol

The protocol is described on pp. 40 and 47:

1. Train each model without supervision.
2. Freeze it and train a downstream classifier on its latent representations.
3. Test the combined model on clean data, with one modality removed, with Gaussian noise added to one modality, and with an adversarial attack targeting one modality.

Each architecture is run with ten seeds (p. 47).

- **Datasets** (p. 45): the Multimodal Handwritten Digits (MHD) dataset, using its image and trajectory modalities, and MNIST-SVHN.
- **Perturbations** (p. 46): Gaussian noise and the FGSM, BIM and PGD attacks.

The site's explainer on [adversarial examples: FGSM and PGD](/content/posts/adversarial-examples-fgsm-pgd) introduces those attacks.

## What the thesis concludes

This section paraphrases Section 6.1 (pp. 61–62). The thesis's own hedging is kept, and no accuracy figures are reproduced here. The tables are in Chapter 5 of the PDF.

- **Reconstruction loss.** Adding a reconstruction loss made GMC's representations more robust to input perturbations. It also regularized training, reducing the variation across seeds.
- **Missing modalities.** GMCWD and DGMC were less robust to missing modalities than standard GMC.
- **Over-dependence on one modality.** Most autoencoder-based and generative models depended too heavily on one modality. The thesis extends this known MVAE finding to several other autoencoder-based architectures.
- **Noise versus adversarial perturbations.** GMC-based models matched or outperformed multimodal denoising autoencoders under Gaussian noise and missing modalities. The multimodal denoising autoencoders did significantly better under adversarial perturbations. The thesis notes that hyperparameter optimization might change this for GMCWD and DGMC.
- **RGMC.** In the thesis's words, RGMC "seems to provide the highest robustness guarantees," although the results suggest it can be improved further (p. 62).

## Stated limitations and future work

Section 6.2 (p. 62) lists these limitations:

- The datasets are relatively small.
- MNIST-style data isn't representative of real-world data, and synthetic noise may differ from real noise.
- Only two modalities were used.
- Hyperparameter tuning may change the robustness results.

The proposed future work:

- Other noise types and targeted attacks.
- Real-world perturbations and more complex tasks such as reinforcement learning.
- Multi-stage training for the GMC-based models.
- RGMC variants that drop the modality flagged as perturbed.
- Comparisons with architectures designed against modality over-dependence, such as MMVAE.

## Related explainers

- [Multimodal fusion architectures](/content/posts/multimodal-fusion-architectures)
- [CLIP paper notes](/content/posts/clip-paper-notes): contrastive alignment of two modalities.
- [Generative models: VAE, GAN, diffusion](/content/posts/generative-models-vae-gan-diffusion)
- [Adversarial examples: FGSM and PGD](/content/posts/adversarial-examples-fgsm-pgd)
- [Adversarial training and certified robustness](/content/posts/adversarial-training-and-certified-robustness)

The demo below is a generic, illustrative FGSM/PGD playground. It doesn't reproduce the thesis experiments.

::demo{id="adversarial-fgsm-pgd"}

> [!IMPORTANT]
> **Author to confirm.**
>
> - The page names the two supervisors as printed on the title page. Is that acceptable on a public page?
> - Is the summary's emphasis right? It treats GMCWD, DGMC and RGMC as the main contributions and the autoencoder variants, including CMDVAE, as comparison models. The thesis also calls CMDVAE a new model (p. 60).
> - In the PDF, the MNIST-SVHN test-set size is printed literally as "x" (p. 45). The page doesn't state it.
> - Should headline results from Chapter 5 be added? This draft deliberately quotes no accuracy numbers.
> - Does the GitHub repository `ACFHarbinger/rgmc` contain the code for all models or only RGMC?
> - The home page's project card labels this thesis "GNN". The thesis is about multimodal autoencoders and contrastive models, not graph neural networks. Should that label change? This page doesn't use it.
> - Was any part of this work published, presented or released beyond the thesis? None is claimed here.
> - Is the thesis connected to the GAIPS student-researcher role on the about page, which also describes multimodal deep learning robust to noise and adversarial attacks? The page doesn't assert a connection.
