---
title: "Multimodal Graph Neural Network (MGNN)"
date: "2026-12-02"
category: "Projects"
tags: ["Graph ML", "Multimodal", "NLP", "Computer Vision"]
excerpt: "Draft project page for the Multimodal Graph Neural Network (MGNN), a research project that uses graph structures to connect visual features with text generation for coherent image descriptions. Built only from the projects page."
status: draft
kind: project
difficulty: intermediate
draftReason: "Written from the one-sentence project card on /content/projects. Dates, setting, architecture, data and results are unknown and must be supplied or confirmed by the author."
---

## Overview

This page holds the **Multimodal Graph Neural Network (MGNN)** project, listed under *AI Research* on the [projects page](/content/projects). The project card is the only source for this draft, and this is everything it says:

- **Title:** Multimodal Graph Neural Network (MGNN).
- **Purpose:** "For Automatic Generation of Coherent Image Descriptions."
- **Description:** "Leveraging graph structures to connect visual features with semantic text generation."
- **Topic badges:** GNN, NLP.

The card has no paper, poster, repository or report link, so this draft has no project link either.

## Motivation and approach

From the card alone:

- **Task:** automatic generation of *coherent* image descriptions, which is image captioning or a closely related task.
- **Approach:** graph structures connect *visual features* (the image modality) to *semantic text generation* (the language modality). That use of two modalities is what makes the project multimodal.

The card doesn't say what the graph's nodes and edges represent, which graph neural network layer was used, or how the text decoder was built. This page deliberately doesn't describe those details until the author does.

## Background reading

These general explainers on the site cover the ingredients the project name refers to. They are background only. They don't describe what this project did.

- [Graph neural networks from scratch: message passing](/content/posts/gnn-message-passing-from-scratch) and [GCN, GraphSAGE and GAT paper notes](/content/posts/gcn-graphsage-gat-paper-notes): the graph layers.
- [Multimodal fusion architectures](/content/posts/multimodal-fusion-architectures) and [CLIP paper notes](/content/posts/clip-paper-notes): how vision and language representations are combined.
- [Knowledge graph embeddings](/content/posts/knowledge-graph-embeddings): graphs of entities and relations.
- [Sequence models before transformers](/content/posts/sequence-models-before-transformers) and [Transformer paper notes](/content/posts/transformer-paper-notes): the text-generation side.

The interactive demo below shows generic message passing on a small graph. It is an illustration of the technique, not of this project.

::demo{id="gnn-message-passing"}

> [!IMPORTANT]
> **Author to confirm.** Everything below is unknown or inferred, and none of it is stated in the body above.
>
> - When the project took place (year or years) and in what setting: a course, a research group, the MSc at IST or POSTECH, or a personal project.
> - What the graph represents, for example detected objects and their relations or a scene graph, and which GNN layer was used.
> - How the text is generated (decoder type) and which datasets were used.
> - Any results or evaluation metrics, and whether they can be published here. No numbers have been added.
> - Whether there is a report, repository, poster or slide deck to link.
> - Whether this project is related to the GAIPS student-researcher role on the about page. The page has deliberately not linked them.
> - Whether collaborators or supervisors should be credited. None are named because the source names none.
