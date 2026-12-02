---
title: "The Vehicle Routing Problem Family: A Field Guide"
date: "2026-12-02"
category: "Operations Research"
tags: ["Operations Research", "Vehicle Routing", "Combinatorial Optimization", "Integer Programming"]
excerpt: "From the TSP to the capacitated VRP, time windows, periodic and pickup-and-delivery variants: the two-index formulation, Clarke-Wright savings and the sweep heuristic, modern metaheuristics, exact branch-cut-and-price, and how benchmark sets such as CVRPLIB are used."
status: published
series: operations-research-essentials
seriesOrder: 3
bibliography: ["operations-research.bib"]
kind: survey
difficulty: intermediate
---

## Why routing deserves a field guide

In 1959 Dantzig and Ramser posed the "truck dispatching problem": route a fleet of gasoline delivery trucks from a bulk terminal to service stations, respecting truck capacities, at minimum total distance [@dantzig1959truck]. That problem, now called the **capacitated vehicle routing problem** (CVRP), grew into one of the largest families in operations research. Parcel delivery, waste collection, school buses, field-service technicians, ride sharing and drone logistics are all members. Laporte's fifty-year retrospective [@laporte2009fifty] and the Toth and Vigo monograph [@toth2014vehicle] document how the family branched out.

This guide is a map rather than an encyclopedia. It defines the core problem precisely, gives the standard integer programming formulation, walks through the main variants, and implements the most famous construction heuristic. It then surveys the metaheuristics and exact methods behind today's best results, and closes with benchmark sets and how to read results honestly. The site's earlier reports on [vehicle routing](/content/reports/vrp) and on the [periodic capacitated VRP](/content/reports/pcvrp) are companion reading.

## From the TSP to the CVRP

> [!DEFINITION]
> **Traveling salesman problem (TSP).** Given a complete graph on vertex set $V$ with edge costs $c_e \ge 0$, find a Hamiltonian cycle (a tour visiting every vertex exactly once) of minimum total cost.

The CVRP adds a depot, a fleet and capacities.

> [!DEFINITION]
> **Capacitated vehicle routing problem (CVRP).** Let $V = \{0, 1, \dots, n\}$, where vertex $0$ is the **depot** and $1, \dots, n$ are **customers** with demands $q_i > 0$. Let $K$ identical vehicles of capacity $Q$ be based at the depot, and let $c_e$ be symmetric travel costs on the edges $E$ of the complete graph. A **route** is a cycle that starts and ends at the depot and whose customers have total demand at most $Q$. Find at most $K$ routes that visit every customer exactly once and minimize the total cost.

With $K = 1$ and $Q = \infty$ the CVRP is exactly the TSP, so it is NP-hard. It is also hard in practice. Uchoa and co-authors introduced the X benchmark set because the older instances had become too easy for current algorithms, yet even the new instances have only 100 to 1,000 customers [@uchoa2017new]. Capacity couples a *clustering* problem (which customers share a vehicle) with a *sequencing* problem (in what order a vehicle visits them). That coupling is what makes the problem hard.

## The two-index formulation

The most widely used compact model for the symmetric CVRP has one variable per edge [@laporte1985optimal; @toth2014vehicle]. Let $x_e$ be the number of times edge $e$ is used. That is $0$ or $1$, except that an edge $\{0, i\}$ may be used twice by a route serving only customer $i$. For a vertex set $S$, let $\delta(S)$ be the edges with exactly one endpoint in $S$, $x(\delta(S)) = \sum_{e \in \delta(S)} x_e$ and $q(S) = \sum_{i \in S} q_i$. Then

$$
\begin{aligned}
\min\quad & \sum_{e \in E} c_e x_e \\
\text{s.t.}\quad & x(\delta(\{i\})) = 2 && i = 1, \dots, n, \\
& x(\delta(\{0\})) = 2K, \\
& x(\delta(S)) \ge 2 \left\lceil \frac{q(S)}{Q} \right\rceil && \emptyset \ne S \subseteq \{1, \dots, n\}, \\
& x_e \in \{0, 1\} && e \in E \setminus \delta(\{0\}), \\
& x_e \in \{0, 1, 2\} && e \in \delta(\{0\}).
\end{aligned}
$$

The degree constraints say that every customer is entered and left once, and that $K$ routes leave and return to the depot. This version uses exactly $K$ routes. To allow at most $K$, replace the depot equation by $x(\delta(\{0\})) \le 2K$; the capacity inequality for the set of all customers then supplies the lower bound. The third family, the **rounded capacity inequalities**, does double duty. Any customer set $S$ needs at least $\lceil q(S)/Q \rceil$ vehicles, each crossing the boundary of $S$ twice. With $q(S) > 0$ the right-hand side is at least 2, so the same inequalities also eliminate subtours that do not visit the depot. There are exponentially many of them. As in the TSP branch-and-cut of [the integer programming post](/content/posts/integer-programming-branch-and-cut), they are added only when a separation routine finds one violated by the current LP solution.

The two-index LP relaxation is relatively weak. State-of-the-art exact methods instead use a **set-partitioning** formulation with one binary variable per feasible route, solved by **column generation**: a pricing subproblem, a resource-constrained shortest path, generates routes with negative reduced cost. Combined with cuts and branching, this gives **branch-cut-and-price**. The VRPSolver of Pessoa, Sadykov, Uchoa and Vanderbeck is a generic implementation that handles many variants in a single framework [@pessoa2020generic].

## A tour of the family

Real applications add constraints to the CVRP. The main variants, each with a large literature:

| Variant | What changes | Classic reference |
| --- | --- | --- |
| VRP with time windows (VRPTW) | Customer $i$ must be served within $[a_i, b_i]$, with service time $s_i$ | Solomon [@solomon1987algorithms] |
| Periodic VRP (PVRP) | Planning over several days; each customer has a visit frequency and allowed day combinations | Vidal et al. [@vidal2012hybrid]; see also the [PCVRP report](/content/reports/pcvrp) |
| Pickup and delivery (PDP) | Requests move goods from a pickup to a delivery point; both on the same route, pickup first | Savelsbergh and Sol [@savelsbergh1995general] |
| Multi-depot VRP | Vehicles based at several depots | Vidal et al. [@vidal2012hybrid] |
| Distance-constrained VRP | Each route has a maximum length or duration | Laporte, Nobert and Desrochers [@laporte1985optimal] |
| Prize-collecting / selective VRPs | Not every customer must be visited; skipping incurs a penalty or forgoes a prize | Toth and Vigo [@toth2014vehicle] |

**Time windows** deserve a closer look because they change the structure the most. With a directed formulation, where $x_{ij} = 1$ if a vehicle drives from $i$ to $j$, add a service start time $t_i$ for each customer, travel times $\tau_{ij}$ and a large constant $M$:

$$
\begin{aligned}
& a_i \le t_i \le b_i && i = 1, \dots, n, \\
& t_j \ge t_i + s_i + \tau_{ij} - M (1 - x_{ij}) && i \ne j,\ j \ne 0.
\end{aligned}
$$

The second family forces the clock forward along every used arc and is vacuous for unused arcs. As the [integer programming post](/content/posts/integer-programming-branch-and-cut) warns, such big-M constraints have weak LP relaxations. Exact VRPTW methods therefore handle time windows inside the column-generation pricing problem rather than in the master LP. Heuristics handle them by checking feasibility incrementally: forward and backward time slack along each route makes testing an insertion an $O(1)$ operation. Solomon's 1987 paper introduced both insertion heuristics for the VRPTW and the 56-instance benchmark (classes R, C and RC) that is still in use. In his experiments, an insertion-type heuristic consistently gave very good results [@solomon1987algorithms].

**Pickup and delivery** adds pairing and precedence constraints: request $r$'s pickup and delivery must be on the same route, pickup first. It covers dial-a-ride and courier services. Savelsbergh and Sol's survey [@savelsbergh1995general] gives a general model. The ALNS heuristic discussed below was introduced for exactly this variant [@ropke2006adaptive].

## Classical construction heuristics

### Clarke and Wright savings

The savings algorithm of Clarke and Wright [@clarke1964scheduling] is still a standard starting point, more than sixty years later. Start from the worst feasible solution: one out-and-back route $0 \to i \to 0$ per customer. Merging the route ending at $i$ with the route starting at $j$ removes edges $\{i, 0\}$ and $\{0, j\}$ and adds $\{i, j\}$, so the cost changes by

$$
\begin{aligned}
\Delta_{ij} &= c_{ij} - c_{i0} - c_{0j}, \\
s_{ij} &= -\Delta_{ij} = c_{i0} + c_{0j} - c_{ij}.
\end{aligned}
$$

The **saving** $s_{ij}$ is non-negative under the triangle inequality. It is large when $i$ and $j$ are close to each other and far from the depot. The parallel version sorts all pairs by decreasing saving and merges whenever $i$ and $j$ are endpoints of different routes and the combined load fits:

```python title="clarke_wright.py"
import numpy as np

def clarke_wright(D, q, Q):
    """Parallel savings heuristic. Node 0 is the depot; q[i] demands; Q capacity."""
    n = len(q)
    route_of = {i: [i] for i in range(1, n)}        # start: one route per customer
    load = {i: q[i] for i in range(1, n)}
    savings = sorted(((D[i, 0] + D[0, j] - D[i, j], i, j)
                      for i in range(1, n) for j in range(i + 1, n)), reverse=True)
    for s, i, j in savings:
        ri, rj = route_of[i], route_of[j]
        if ri is rj or s <= 0 or load[ri[0]] + load[rj[0]] > Q:
            continue
        # i and j must be route endpoints so that the merge creates edge (i, j)
        if ri[-1] == i and rj[0] == j:   merged = ri + rj
        elif rj[-1] == j and ri[0] == i: merged = rj + ri
        elif ri[0] == i and rj[0] == j:  merged = ri[::-1] + rj
        elif ri[-1] == i and rj[-1] == j: merged = ri + rj[::-1]
        else:
            continue                     # an interior customer: cannot merge here
        total = load[ri[0]] + load[rj[0]]
        for k in merged:
            route_of[k] = merged
        load[merged[0]] = total
    routes = {id(r): r for r in route_of.values()}.values()
    return list(routes)

def cost(D, routes):
    return sum(D[0, r[0]] + sum(D[a, b] for a, b in zip(r, r[1:])) + D[r[-1], 0]
               for r in routes)

rng = np.random.default_rng(7)
n = 25                                    # depot + 24 customers
P = rng.uniform(0, 100, (n, 2)); P[0] = [50, 50]
D = np.linalg.norm(P[:, None] - P[None], axis=-1)
q = rng.integers(1, 10, n); q[0] = 0
Q = 30
routes = clarke_wright(D, q, Q)
print(f"total demand {q.sum()}, capacity {Q}, lower bound on vehicles {-(-q.sum() // Q)}")
print(f"out-and-back cost: {cost(D, [[i] for i in range(1, n)]):.1f}")
print(f"savings cost:      {cost(D, routes):.1f} with {len(routes)} routes")
for r in routes:
    print(f"  load {sum(q[k] for k in r):2d}: 0 -> {' -> '.join(map(str, r))} -> 0")
```

```text
total demand 113, capacity 30, lower bound on vehicles 4
out-and-back cost: 1867.8
savings cost:      686.5 with 4 routes
  load 30: 0 -> 14 -> 1 -> 19 -> 11 -> 18 -> 10 -> 16 -> 5 -> 0
  load 26: 0 -> 2 -> 20 -> 3 -> 12 -> 23 -> 0
  load 29: 0 -> 4 -> 8 -> 9 -> 13 -> 24 -> 21 -> 0
  load 28: 0 -> 6 -> 15 -> 17 -> 22 -> 7 -> 0
```

On this random 24-customer instance, the savings solution uses the minimum possible number of vehicles, $\lceil 113/30 \rceil = 4$, and costs about 37% of the out-and-back solution. The load is tracked at each route's first customer, which is all the bookkeeping the merge test needs. A known weakness is that savings builds good routes early and poor, circumferential routes late, when the remaining merges are forced. Local search afterwards usually improves the result noticeably.

### The sweep heuristic

Gillett and Miller's sweep algorithm [@gillett1974heuristic] is a **cluster-first, route-second** method for instances with a central depot. Sort customers by polar angle around the depot. Sweep a ray around the depot, adding customers to the current cluster until the next one would exceed $Q$, then start a new cluster. Finally, solve a small TSP for each cluster. Different starting angles give different solutions, and the best is kept. Sweep produces petal-shaped routes that are often good on uniformly scattered instances and poor when customers form clusters.

The opposite idea, **route-first, cluster-second**, builds one giant TSP tour through all customers and then cuts it optimally into capacity-feasible routes. The "split" procedure does this as a shortest path on an auxiliary acyclic graph in $O(n^2)$ time, or less with refinements. It gives genetic algorithms for the VRP a simple permutation encoding and remains a core ingredient of hybrid genetic search [@vidal2012hybrid].

## Local search and metaheuristics

Construction heuristics are followed by **local search** over route-improving moves:

- **Intra-route**: 2-opt, which reverses a segment, Or-opt, which moves a short chain, and Lin-Kernighan-style variable-depth moves (see [the metaheuristics post](/content/posts/metaheuristics-for-combinatorial-optimization)).
- **Inter-route**: relocate a customer to another route, swap two customers between routes, and 2-opt\*, which exchanges the tails of two routes.

Each move is evaluated in $O(1)$ by the cost delta of the edges it removes and adds, plus constant-time feasibility checks with precomputed route loads and time slacks. Neighbourhoods are pruned to *granular* candidate lists of nearby customers.

Local search gets stuck in local optima. Metaheuristics, covered in depth in [the metaheuristics post](/content/posts/metaheuristics-for-combinatorial-optimization), escape them. Three lines have been especially influential in routing:

- **Tabu search.** Memory-based search that forbids recently undone moves. It was among the most successful approaches to routing in the 1990s [@laporte2009fifty]. The mechanics are covered in [the metaheuristics post](/content/posts/metaheuristics-for-combinatorial-optimization).
- **Adaptive large neighbourhood search (ALNS).** Ruin a sizeable part of the solution and repair it greedily. The choice among several destroy and repair heuristics adapts to their past success. Ropke and Pisinger introduced it for pickup and delivery with time windows [@ropke2006adaptive], building on Shaw's large neighbourhood search. A follow-up paper by the same authors applied one ALNS framework across many VRP variants.
- **Hybrid genetic search (HGS).** Vidal and co-authors combined a giant-tour genetic algorithm, split, efficient local search, penalized infeasibility and diversity management in the population [@vidal2012hybrid]. An open-source version specialized to the CVRP, with a new SWAP\* neighbourhood, is available and widely used as a baseline [@vidal2022hybrid].

Learning-based constructive methods are a newer line. Kool, van Hoof and Welling trained an attention-based policy with REINFORCE to construct TSP and CVRP solutions. The site's earlier [notes on that paper](/content/posts/Attention_Learn_to_Solve_Routing_Problem) and the post on [RL for combinatorial optimization](/content/posts/rl-for-combinatorial-optimization) cover this direction. Vidal reports that on the X instances HGS still stands as a leading metaheuristic for solution quality and speed [@vidal2022hybrid], which is why it is the natural classical baseline for learned methods.

::demo{id="tsp-vrp"}

The demo constructs tours and routes with nearest neighbour, savings and sweep, and improves them with 2-opt. Build a solution with savings and another with sweep on the same instance, then compare their costs before and after 2-opt.

## Benchmarks and how to read results

Progress in routing is measured on shared instance libraries:

- **TSPLIB** [@reinelt1991tsplib] collects TSP and some CVRP instances and fixes conventions such as how distances are rounded to integers.
- **Solomon's VRPTW instances** [@solomon1987algorithms]: 56 instances with 100 customers in random (R), clustered (C) and mixed (RC) classes.
- **CVRPLIB's X set.** Uchoa and co-authors argued that older CVRP sets had become too easy, too artificial or too homogeneous. They proposed 100 instances with 100 to 1,000 customers, generated to vary depot position, customer distribution, demand distribution and route length [@uchoa2017new]. The X set is the standard CVRP benchmark today.
- **XL instances.** A 2026 extension covers 1,000 to 10,000 customers and was released with a community challenge to improve best-known solutions (BKS). As reported by its authors, participating teams submitted 1,932 BKS improvements over 30 days [@queiroga2026xl].

Results are usually reported as the percentage **gap to the BKS**, $100\,(z - z_{\text{BKS}})/z_{\text{BKS}}$. Reading them fairly takes care:

> [!WARNING]
> - **Distance conventions.** Check whether distances are real-valued or rounded to integers. Costs computed under different conventions are not comparable.
> - **Fleet size.** Some papers fix the number of vehicles $K$ and others leave it free. Hierarchical objectives (vehicles first, then distance, common for the Solomon instances) are different problems from pure distance minimization.
> - **Time and hardware.** Metaheuristics trade time for quality. Compare at matched time budgets, normalized for CPU speed, and report the average over several seeds as well as the best run.
> - **Moving targets.** BKS values improve over time, so a gap is only meaningful together with the BKS version it was computed against.
> - **Learned methods.** Training and test instances should come from the same documented distribution, and comparisons should include a strong classical baseline (for example HGS) run with a comparable time budget.

## Key takeaways

- The CVRP (Dantzig and Ramser, 1959) generalizes the TSP with a depot, a fleet and capacities. It couples clustering with sequencing.
- The two-index formulation uses degree constraints plus exponentially many rounded capacity inequalities, separated in branch-and-cut. The strongest exact methods use set partitioning with branch-cut-and-price.
- Variants (time windows, periodic, pickup and delivery, multi-depot, prize-collecting) change the feasibility structure. Each needs its own fast feasibility checks.
- Clarke-Wright savings, $s_{ij} = c_{i0} + c_{0j} - c_{ij}$, and Gillett-Miller sweep are simple construction heuristics. Route-first cluster-second with split underlies modern genetic algorithms.
- Tabu search, ALNS and hybrid genetic search lead the heuristic state of the art. Learning-based constructors are an active research direction.
- Benchmark on CVRPLIB (X and XL) or Solomon instances. Report the gap to a versioned BKS at matched time budgets.

## Further reading

- Toth and Vigo (eds.), *Vehicle Routing: Problems, Methods, and Applications* [@toth2014vehicle]: the reference monograph covering formulations, exact methods, heuristics and variants.
- Laporte, "Fifty Years of Vehicle Routing" [@laporte2009fifty]: a short historical survey.
- Uchoa et al. on the X instances [@uchoa2017new], and Vidal's open-source HGS [@vidal2022hybrid] as the baseline to beat.
- Pessoa et al. [@pessoa2020generic] for the state of exact branch-cut-and-price.
- On this site: the [VRP report](/content/reports/vrp), the [periodic CVRP (PCVRP) report](/content/reports/pcvrp), [metaheuristics for combinatorial optimization](/content/posts/metaheuristics-for-combinatorial-optimization), [integer programming and branch-and-cut](/content/posts/integer-programming-branch-and-cut) and [RL for combinatorial optimization](/content/posts/rl-for-combinatorial-optimization).
