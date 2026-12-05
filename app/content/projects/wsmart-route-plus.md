---
title: "WSmart Route+"
date: "2026-12-02"
category: "Projects"
tags: ["Reinforcement Learning", "Operations Research", "Vehicle Routing", "Combinatorial Optimization"]
excerpt: "Draft project page for WSmart Route+, a reinforcement learning agent for waste-collection routing that focuses on the Periodic Capacitated Vehicle Routing Problem. Built from the projects page, the home page, the WSmart Route workshop poster and the reference list."
status: draft
kind: project
difficulty: intermediate
bibliography: ["wsr_refs.bib"]
draftReason: "Written from the projects page, the home page card, the WSmart Route workshop poster and wsr_refs.bib. The author's role, the dates and the relationship between WSmart Route+ and WSmart Route must be confirmed."
---

## Overview

The [projects page](/content/projects) describes **WSmart Route+** as a "Reinforcement Learning agent for Waste Collection routing optimization, focusing on the Periodic Capacitated Vehicle Routing Problem." Its topic badges are Reinforcement Learning and Optimization.

The home page card adds that the project "explores how RL agents can learn efficient paths in dynamic environments compared to traditional heuristics."

Link from the projects page:

- [Workshop poster](/images/workshop_posters/workshop-poster.png) (PNG, in Portuguese)

## The WSmart Route workshop poster

The linked poster is for the research project **WSmart Route**, without the "+". It announces a workshop titled *Recolha Inteligente de Resíduos: Resultados e Desafios* (Smart Waste Collection: Results and Challenges). These details are all as printed on the poster:

- **When and where:** 19 February 2020, 14:00–17:30, at the Hotel VIP Grand Lisboa in Lisbon.
- **Purpose:** to present the results of the WSmart Route research project and to discuss the challenges that new ICT-based solutions pose for waste-management systems.
- **Argument:** sensors inside waste containers give real-time information. That information alone doesn't make collection more efficient, so collection routes need to be optimized using it.
- **Topics listed:**
  - dynamic versus static routes
  - ways of monitoring how fast containers fill
  - whether to set a fill-level threshold that triggers collection
- **Project team** (logos): Técnico Lisboa, the Massachusetts Institute of Technology, the Universidade de Coimbra and Evox.
- **Funders:** FCT (Fundação para a Ciência e a Tecnologia) and MIT Portugal, grant reference MIT-EXPL/SUS/0132/2017.
- **Industrial partner:** Ersuc.

These are the WSmart Route project's partners as the poster shows them. They aren't claims about the site author's affiliations. The percentages drawn on the container icons are illustrations, not results.

## Motivation and approach

The sources give only the outline below.

- **Motivation.** In waste collection, knowing fill levels in real time isn't enough by itself. The routes have to be optimized using that information (poster).
- **Problem class.** The [Periodic Capacitated Vehicle Routing Problem](/content/posts/vehicle-routing-field-guide), as named on the projects page. In general terms, vehicles with limited capacity serve customers over a planning horizon of several periods; how the project models containers and periods isn't stated in the sources.
- **Method.** A reinforcement learning agent, positioned against traditional heuristics (projects page and home page).

The projects page lists these references for WSmart Route+:

- **Deep reinforcement learning:** a general introduction [@Fran_ois_Lavet_2018].
- **RL for combinatorial optimization:** a survey [@mazyavkina2020reinforcement].
- **A deep RL method for a routing variant:** the heterogeneous capacitated vehicle routing problem [@9547060].
- **Two further entries:** a capacitated VRP with fuzzy random demands, Singh et al. (2023), [doi:10.1007/s00500-023-08888-1](https://doi.org/10.1007/s00500-023-08888-1); and the orienteering problem, Golden et al. (1987), in *Naval Research Logistics*.

## Related explainers

- [Vehicle routing: a field guide](/content/posts/vehicle-routing-field-guide)
- [Reinforcement learning for combinatorial optimization](/content/posts/rl-for-combinatorial-optimization)
- [Metaheuristics for combinatorial optimization](/content/posts/metaheuristics-for-combinatorial-optimization): the "traditional heuristics" side of the comparison.
- [Policy gradients: REINFORCE to PPO](/content/posts/policy-gradients-reinforce-to-ppo)
- Legacy posts: [Attention, Learn to Solve Routing Problems](/content/posts/Attention_Learn_to_Solve_Routing_Problem) and [Combinatorial Optimization: an Introduction](/content/posts/Combinatorial_Optimization_an_Introduction)
- Legacy reports: [VRP](/content/reports/vrp) and [PCVRP](/content/reports/pcvrp)

The demo below is a generic routing playground for TSP and VRP. It doesn't show the WSmart Route+ agent or its data.

::demo{id="tsp-vrp"}

> [!IMPORTANT]
> **Author to confirm.**
>
> - How WSmart Route+ relates to WSmart Route. Is it a follow-up project or an extension, and is the "+" an official name?
> - The author's role in WSmart Route+ and in WSmart Route, if any. The 2020 workshop predates the author's MSc (2021–2023 on the about page). The page doesn't claim the author took part in the workshop or the poster.
> - The project dates.
> - Whether WSmart Route+ is the simulator and GNN-plus-Transformer work described under the INESC-ID research-grant role on the about page (data from Valorsul and Ersuc, models for Evox Technologies), or the current doctoral work. The page doesn't assert either link.
> - Which RL algorithm, state and action design, heuristics and data were used, and any results. No numbers have been added.
> - Whether the legacy PCVRP and VRP reports belong to this project.
> - Whether to cite the Golden et al. (1987) and Singh et al. (2023) entries formally. Their bib keys (`article`, and a DOI-shaped key) are ambiguous or awkward in `wsr_refs.bib`, so they're listed as plain text. Also, `wsr_refs.bib` contains the Li et al. entry twice.
> - Whether a newer poster, paper or repository should be linked.
