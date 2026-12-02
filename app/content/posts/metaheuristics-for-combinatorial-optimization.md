---
title: "Metaheuristics for Combinatorial Optimization: Local Search, Annealing, Tabu, ALNS and GAs"
date: "2026-12-02"
category: "Operations Research"
tags: ["Metaheuristics", "Combinatorial Optimization", "Operations Research", "Vehicle Routing"]
excerpt: "Neighbourhoods and local optima, simulated annealing derived from detailed balance, tabu search, iterated and variable neighbourhood search, genetic algorithms, adaptive large neighbourhood search, and what the no-free-lunch theorems do and do not say."
status: published
series: operations-research-essentials
seriesOrder: 4
bibliography: ["operations-research.bib", "co_refs.bib"]
kind: survey
difficulty: intermediate
---

## When proofs of optimality are out of reach

The [integer programming post](/content/posts/integer-programming-branch-and-cut) showed how branch-and-cut proves optimality. For many practical combinatorial problems that proof is unaffordable. Instances are too large, the model has nonlinear or simulation-based costs, or the answer is needed in seconds. **Metaheuristics** are general strategies for guiding a simple search procedure, usually local search, so that it finds very good solutions in reasonable time. They give no optimality guarantee, and the good ones say so plainly.

This post covers the main families in a common framework. We define neighbourhoods and local optima, then study how each method escapes local optima: randomness (simulated annealing), memory (tabu search), perturbation and neighbourhood changes (iterated local search, VNS), recombination of a population (genetic algorithms) and adaptive ruin-and-recreate (ALNS). We derive simulated annealing's acceptance rule from first principles, run it against plain local search on a traveling salesman instance, and close with the no-free-lunch theorems and some methodological hygiene. Hoos and Stützle's *stochastic local search* view [@HOOS200513] is the general reference.

## Search spaces, neighbourhoods and local optima

> [!DEFINITION]
> A **combinatorial optimization problem** is a pair $(\mathcal{S}, f)$: a finite set of feasible solutions $\mathcal{S}$ and a cost $f : \mathcal{S} \to \mathbb{R}$ to minimize. A **neighbourhood** is a map $N : \mathcal{S} \to 2^{\mathcal{S}}$ that assigns each solution the set of solutions reachable by one **move**. A solution $s$ is a **local optimum** with respect to $N$ if $f(s) \le f(s')$ for all $s' \in N(s)$.

For the symmetric traveling salesman problem (TSP), a solution is a cyclic tour $\pi$ and the cost is the tour length. The classic **2-opt** move [@croes1958method] deletes two non-adjacent edges $(a, b)$ and $(c, d)$ and reconnects the two paths as $(a, c)$ and $(b, d)$, which reverses the segment between them. The neighbourhood has $n(n-3)/2$ members. Crucially, a move is evaluated in $O(1)$ from the four edges involved:

$$
\Delta = d(a, c) + d(b, d) - d(a, b) - d(c, d).
$$

Cheap, local cost deltas are the single most important ingredient of fast local search. The same holds for the routing moves in [the VRP field guide](/content/posts/vehicle-routing-field-guide).

**Descent** (hill climbing) repeatedly applies an improving move until none exists, and stops at a local optimum. *First improvement* takes the first improving move found. *Best improvement* scans the whole neighbourhood and takes the best one. Larger neighbourhoods, such as 3-opt or the variable-depth moves of Lin and Kernighan, produce better local optima at a higher cost per step. A neighbourhood is **exact** if every local optimum is global. For NP-hard problems, polynomially searchable exact neighbourhoods are not expected to exist, so some escape mechanism is unavoidable.

> [!NOTE]
> Hoos and Stützle frame all of these methods as **stochastic local search** (SLS): a search trajectory over candidate solutions, driven by a neighbourhood relation, randomization and possibly memory [@HOOS200513]. Each metaheuristic below is a particular answer to one question: *how should the search move when no neighbour is better?*

## Simulated annealing

Simulated annealing (SA) accepts worsening moves at random, with a probability that shrinks over time. Kirkpatrick, Gelatt and Vecchi [@kirkpatrick1983optimization] took the idea from statistical physics. There, slowly cooling a material lets it settle into a low-energy crystalline state. The acceptance rule is the Metropolis criterion [@metropolis1953equation]. From the current solution $s$, propose a random neighbour $s'$ and accept it with probability

$$
A_T(s \to s') = \min\left(1,\ \exp\!\left(-\frac{f(s') - f(s)}{T}\right)\right),
$$

where the **temperature** $T > 0$ is lowered over time according to a **cooling schedule**.

### Why this rule: detailed balance

Fix $T$ and suppose the proposal distribution is symmetric, $g(s' \mid s) = g(s \mid s')$, as it is for a uniformly random 2-opt move. Let $\pi_T(s) = e^{-f(s)/T} / Z_T$ be the **Boltzmann distribution**, with normalizer $Z_T = \sum_{s} e^{-f(s)/T}$. For $s \ne s'$ the probability flow from $s$ to $s'$ is

$$
\begin{aligned}
\pi_T(s)\, g(s' \mid s)\, A_T(s \to s')
&= g(s' \mid s)\, \min\!\left(\pi_T(s),\ \pi_T(s)\, e^{-(f(s') - f(s))/T}\right) \\
&= g(s' \mid s)\, \min\!\left(\pi_T(s),\ \frac{e^{-f(s)/T}\, e^{-(f(s') - f(s))/T}}{Z_T}\right) \\
&= g(s' \mid s)\, \min\big(\pi_T(s),\ \pi_T(s')\big).
\end{aligned}
$$

The last expression is symmetric in $s$ and $s'$, so the flow from $s'$ back to $s$ is the same. That is **detailed balance**, and it implies that $\pi_T$ is a stationary distribution of the Markov chain. If the neighbourhood graph is connected, the chain is irreducible, and the stationary distribution is unique. Now let $T \to 0$. With $f^\ast = \min f$ and $\mathcal{S}^\ast$ the set of optimal solutions,

$$
\pi_T(s) = \frac{e^{-(f(s) - f^\ast)/T}}{\sum_{s'} e^{-(f(s') - f^\ast)/T}} \;\xrightarrow{\;T \to 0\;}\; \begin{cases} 1/\lvert \mathcal{S}^\ast \rvert & s \in \mathcal{S}^\ast, \\ 0 & \text{otherwise.} \end{cases}
$$

At low temperature the stationary distribution concentrates on global optima. The catch is that reaching stationarity at low $T$ takes a very long time: the chain must climb out of deep basins. Hajek characterized exactly how slowly one must cool [@hajek1988cooling]. With the logarithmic schedule $T_k = c / \log(k + 1)$, SA converges in probability to the set of global minima if and only if $c \ge d^\ast$, the depth of the deepest local minimum that is not global. Logarithmic cooling is far too slow for practice. Real implementations use geometric cooling $T_{k+1} = \alpha T_k$ and treat SA as a heuristic.

### SA versus plain descent on a TSP

The script below compares two methods on a random 60-city Euclidean instance: first-improvement 2-opt descent from 10 random tours, and SA with random 2-opt moves followed by a final descent.

```python title="annealing_tsp.py"
import numpy as np

def tour_len(D, t):
    return D[t, np.roll(t, -1)].sum()

def two_opt_delta(D, t, i, j):
    """Length change from reversing t[i+1..j] (edges (a,b),(c,d) -> (a,c),(b,d))."""
    a, b, c, d = t[i], t[i + 1], t[j], t[(j + 1) % len(t)]
    return D[a, c] + D[b, d] - D[a, b] - D[c, d]

def local_search(D, t):
    """First-improvement 2-opt descent: stops at a 2-opt local optimum."""
    n, improved = len(t), True
    while improved:
        improved = False
        for i in range(n - 1):
            for j in range(i + 2, n - (i == 0)):
                if two_opt_delta(D, t, i, j) < -1e-12:
                    t[i + 1:j + 1] = t[i + 1:j + 1][::-1]; improved = True
    return t

def annealing(D, t, rng, T0=10.0, alpha=0.99998, iters=300_000):
    n = len(t); best = t.copy(); L = best_L = tour_len(D, t); T = T0
    for _ in range(iters):
        i, j = sorted(rng.choice(n, 2, replace=False))
        if j - i < 2 or (i == 0 and j == n - 1):
            continue
        delta = two_opt_delta(D, t, i, j)
        if delta < 0 or rng.random() < np.exp(-delta / T):   # Metropolis rule
            t[i + 1:j + 1] = t[i + 1:j + 1][::-1]; L += delta
            if L < best_L:
                best, best_L = t.copy(), L
        T *= alpha                                           # geometric cooling
    return best

rng = np.random.default_rng(42)
P = rng.uniform(0, 100, (60, 2))
D = np.linalg.norm(P[:, None] - P[None], axis=-1)
ls = [tour_len(D, local_search(D, rng.permutation(60))) for _ in range(10)]
print(f"2-opt descent, 10 random starts: best {min(ls):.1f}, mean {np.mean(ls):.1f}, worst {max(ls):.1f}")
sa = [tour_len(D, local_search(D, annealing(D, rng.permutation(60), rng))) for _ in range(3)]
print(f"annealing + final descent, 3 runs: {', '.join(f'{x:.1f}' for x in sa)}")
```

```text
2-opt descent, 10 random starts: best 584.3, mean 611.7, worst 657.4
annealing + final descent, 3 runs: 588.9, 583.9, 582.1
```

Descent alone lands in local optima whose lengths spread over more than 70 units. Every SA run ends close to or below the best of the ten descents. The schedule matters, though. With the same code but a much faster schedule ($\alpha = 0.9995$ and 60,000 iterations), the three SA runs on this instance gave 639.0, 653.0 and 626.1, *worse* than the average descent. The temperature fell below the typical move cost long before the tour had been organized. This is the most common way to get SA wrong: the initial temperature and the cooling rate must be matched to the scale of $\Delta$ and to the iteration budget. A useful rule of thumb is to choose $T_0$ so that a sizeable fraction of worsening moves is accepted at the start.

::demo{id="tsp-vrp"}

The demo builds tours with construction heuristics and improves them with 2-opt. Run 2-opt from different starting tours and notice that it stops at crossing-free tours of different lengths: each one is a 2-opt local optimum, which is exactly the situation metaheuristics are designed to escape.

## Tabu search

Tabu search escapes local optima with **memory** instead of randomness. Glover introduced it, and the term *metaheuristic*, in 1986 [@glover1986future]. The book by Glover and Laguna is the standard reference [@glover1997tabu]. In its basic form:

1. At each step, move to the **best non-tabu neighbour**, even if it is worse than the current solution.
2. Record an attribute of the move just made, for example "customer 7 left route 2", in a **tabu list**. For the next $\ell$ iterations (the **tabu tenure**), moves that would undo it are forbidden. This stops the search from immediately falling back into the local optimum it just left.
3. An **aspiration criterion** overrides the tabu status when a move would produce a solution better than the best found so far.

Longer-term memory adds **intensification**, which returns to promising regions or fixes attributes common to elite solutions, and **diversification**, which penalizes frequently used attributes to push the search elsewhere. Tabu search was among the most successful approaches to vehicle routing in the 1990s, as discussed in [the VRP field guide](/content/posts/vehicle-routing-field-guide).

## Iterated local search and variable neighbourhood search

Two simple schemes are often surprisingly hard to beat.

- **Iterated local search (ILS)** alternates between local search and a **perturbation** that is too large to be undone by one local move, such as a random "double-bridge" 4-opt move for the TSP. It accepts the new local optimum according to some criterion, for example only if it is better [@lourenco2003iterated]. ILS performs a walk on the space of local optima.
- **Variable neighbourhood search (VNS)** cycles through a sequence of neighbourhoods $N_1, N_2, \dots$ of increasing size. It "shakes" the solution in $N_k$, applies descent, returns to $N_1$ on improvement and moves to $N_{k+1}$ otherwise [@mladenovic1997variable]. The idea is that a local optimum for one neighbourhood is generally not a local optimum for another.

## Genetic and memetic algorithms

Genetic algorithms (GAs), introduced by Holland [@holland1992adaptation], maintain a **population** of solutions and generate new ones by **selection**, **crossover** (recombining two parents) and **mutation** (small random changes). For permutation problems such as the TSP, crossover must preserve feasibility. The order crossover (OX), for example, copies a segment from one parent and fills the remaining positions in the order they appear in the other.

Pure GAs are rarely competitive on routing or scheduling. GAs that apply local search to every offspring, often called **memetic** or **hybrid** algorithms, are among the strongest methods known. For the VRP, encoding a solution as a giant tour and decoding it optimally with a "split" procedure (see [the VRP field guide](/content/posts/vehicle-routing-field-guide)) makes a simple and effective evolutionary algorithm. Vidal and co-authors' **hybrid genetic search** adds penalized infeasible solutions and explicit diversity management, so that a solution survives on both cost and its contribution to population diversity [@vidal2012hybrid]. Its open-source CVRP version is widely used as a baseline.

## Adaptive large neighbourhood search

Small neighbourhoods are cheap but myopic. **Large neighbourhood search** (LNS), introduced by Shaw [@shaw1998using], uses a *ruin-and-recreate* move. A **destroy** operator removes a sizeable part of the solution (for example 10-30% of the customers) and a **repair** operator reinserts them, typically greedily or with a regret criterion. Ropke and Pisinger made it **adaptive** (ALNS) for the pickup and delivery problem with time windows [@ropke2006adaptive]. Several destroy heuristics (random, worst-cost, related or "Shaw" removal) and repair heuristics compete. At each iteration one destroy and one repair heuristic are chosen, each by roulette wheel over its own group, with probabilities proportional to weights $w_i$:

$$
p_i = \frac{w_i}{\sum_k w_k}.
$$

The run is divided into segments of a fixed number of iterations. During a segment, each heuristic $i$ accumulates a score $\pi_i$ (points for finding a new global best, an improving solution, or an accepted new solution) and a usage count $\theta_i$. At the end of the segment the weights are smoothed with a **reaction factor** $r \in [0, 1]$:

$$
w_i \leftarrow (1 - r)\, w_i + r\, \frac{\pi_i}{\theta_i}.
$$

New solutions are accepted with a simulated-annealing criterion. In follow-up work, the same authors showed that one ALNS framework, after transforming the variants into a rich pickup-and-delivery model, handles a wide range of VRP variants. ALNS is popular in practice because adding a problem-specific destroy or repair operator is easy, and the adaptive layer automatically down-weights operators that do not help.

## No free lunch, and no metaphors needed

Is there a best metaheuristic? Wolpert and Macready's **no-free-lunch theorems** answer no, in a precise sense [@wolpert1997no].

> [!THEOREM]
> Let $\mathcal{X}$ and $\mathcal{Y}$ be finite sets and consider all cost functions $f : \mathcal{X} \to \mathcal{Y}$. For any two black-box search algorithms $a_1, a_2$ that do not revisit points, and any number of evaluations $m$, the probability of observing a given sequence of cost values $d_m^y$ is the same when summed over all $f$:
> $$
> \sum_{f} P(d_m^y \mid f, m, a_1) = \sum_{f} P(d_m^y \mid f, m, a_2).
> $$

Averaged uniformly over *all* possible cost functions, every algorithm performs the same, including random search. Any advantage on one class of problems is paid for on another. The theorem does **not** say that all metaheuristics are equally good on the problems people care about. Real problems such as the TSP with Euclidean distances have structure (locality, smoothness of $f$ under small moves) that a uniform average over all functions ignores. The practical lesson is that performance comes from **matching the method to problem structure**: good neighbourhoods, fast incremental evaluation and problem-specific operators.

A related caution concerns the stream of "novel" metaheuristics named after animal behaviour or natural phenomena. Sörensen argued that many of them repackage known ideas in new metaphorical vocabulary, which hampers comparison and understanding [@sorensen2015metaheuristics]. He advocated describing methods in standard optimization terms (neighbourhoods, acceptance criteria, memory, population management) and judging them by careful experiments.

## Pitfalls

> [!WARNING]
> - **Untuned schedules and parameters.** As the SA experiment shows, a reasonable-looking schedule can make a method worse than plain descent. Tune on instances separate from the test set and report the tuning budget.
> - **Slow move evaluation.** Recomputing the full objective after every move ($O(n)$ instead of $O(1)$) loses orders of magnitude in throughput, which usually matters more than any metaheuristic refinement.
> - **Unfair comparisons.** Compare methods at equal wall-clock time or evaluation budgets on the same hardware, over several random seeds. Report mean and spread, not only the best run.
> - **Ignoring feasibility handling.** Allowing penalized infeasible solutions often helps the search cross narrow feasible regions, but the penalty weights need control, for example adaptive adjustment toward a target fraction of feasible solutions.
> - **Overclaiming.** A heuristic gives no optimality certificate. When a lower bound is available, from an LP relaxation or a Lagrangian bound, report the gap to it.

## Key takeaways

- Local search needs a neighbourhood with cheap, incremental move evaluation. 2-opt's $O(1)$ delta is the archetype.
- Every metaheuristic is an answer to "what to do at a local optimum": randomness (SA), memory (tabu), perturbation (ILS), neighbourhood changes (VNS), recombination (GAs) or ruin-and-recreate (ALNS).
- The Metropolis rule makes the Boltzmann distribution stationary through detailed balance. That distribution concentrates on global optima as $T \to 0$, but only logarithmic cooling guarantees convergence (Hajek).
- Hybrid genetic search and ALNS are the state-of-the-art workhorses in vehicle routing.
- No free lunch: averaged over all problems, no algorithm wins. Exploiting the structure of your problem is what makes a method good.

## Further reading

- Hoos and Stützle, *Stochastic Local Search* [@HOOS200513]: a unified, empirically minded treatment.
- Glover and Laguna, *Tabu Search* [@glover1997tabu], and Lourenço, Martin and Stützle on ILS [@lourenco2003iterated].
- Ropke and Pisinger [@ropke2006adaptive] and Vidal et al. [@vidal2012hybrid] for the two dominant routing metaheuristics.
- Sörensen's critique of metaphor-based methods [@sorensen2015metaheuristics].
- In this series: [the VRP field guide](/content/posts/vehicle-routing-field-guide), [integer programming and branch-and-cut](/content/posts/integer-programming-branch-and-cut) and [dynamic programming and scheduling](/content/posts/dynamic-programming-knapsack-scheduling). For learned alternatives, see [RL for combinatorial optimization](/content/posts/rl-for-combinatorial-optimization) and the site's [introduction to combinatorial optimization](/content/posts/Combinatorial_Optimization_an_Introduction).
