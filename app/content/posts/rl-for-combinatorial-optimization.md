---
title: "Reinforcement Learning for Combinatorial Optimization: A Survey and Roadmap"
date: "2026-12-02"
category: "Reinforcement Learning"
tags: ["Reinforcement Learning", "Combinatorial Optimization", "Vehicle Routing", "Operations Research"]
excerpt: "How routing and other combinatorial problems are cast as MDPs, and what pointer networks, attention models, POMO, learned improvement heuristics and learned branching contribute, with a from-scratch REINFORCE example, evaluation pitfalls and open problems."
status: published
series: reinforcement-learning-foundations
seriesOrder: 5
bibliography: ["reinforcement-learning.bib"]
kind: survey
difficulty: advanced
---

## The premise

Combinatorial optimization (CO) problems such as the travelling salesman problem (TSP), the capacitated vehicle routing problem (CVRP), scheduling and set covering are NP-hard in general. Decades of operations research have produced superb problem-specific methods: exact branch-and-cut solvers, and heuristics such as Lin–Kernighan–Helsgaun (LKH) or Hybrid Genetic Search (HGS) for the CVRP [@vidal2022hybrid]. Designing them takes considerable expert effort.

The premise of *learning* for CO, as put by Bengio, Lodi and Prouvost, is that in practice the same problem is often solved over and over on instances from a stable distribution [@bengio2021machine]. Think of a delivery company routing its fleet every morning. A method that exploits regularities of that distribution could beat a general-purpose one, or match it faster. Dai et al. make the same argument [@dai2017learning]. Reinforcement learning (RL) is a natural fit when good labels (optimal solutions) are expensive to obtain but solution quality is cheap to evaluate.

This survey covers how CO problems are turned into MDPs and the main model families, from pointer networks to POMO. It also covers learned improvement heuristics and learning inside exact solvers, how to evaluate such methods honestly, and the open problems. It assumes the [policy-gradient post](/content/posts/policy-gradients-reinforce-to-ppo) and, for the value-based branch, the [DQN notes](/content/posts/q-learning-to-dqn). For broader context see the RL-specific survey by Mazyavkina et al. [@mazyavkina2021reinforcement] and, on this site, the earlier [introduction to combinatorial optimization](/content/posts/Combinatorial_Optimization_an_Introduction).

## A taxonomy

Bengio et al. organize ML-for-CO along two axes [@bengio2021machine]. The first is how learning is used:

1. **End-to-end learning.** A model outputs solutions directly. Most neural routing solvers are of this kind.
2. **Learning to configure algorithms.** A model chooses a solver's parameters or a formulation before the solver runs.
3. **ML alongside optimization algorithms.** A model makes repeated decisions inside a classical algorithm, such as branching variables in branch-and-bound or moves in a local search.

The second axis is how the model is trained: **by demonstration** (imitating an expert, such as an exact solver or an expensive rule) or **by experience** (RL from the objective value). This post is mostly about the "experience" column, but imitation is often the better tool, as the branching example below shows.

## Casting construction as an MDP

The most common formulation builds a solution one element at a time. For a TSP instance with city coordinates $x_1, \dots, x_n \in \mathbb{R}^2$:

> [!DEFINITION]
> **Constructive MDP for the TSP.**
> - **State** $s_t$: the instance $x$, the partial tour $(\pi_1, \dots, \pi_t)$ and hence the visited set.
> - **Action** $a_t = \pi_{t+1}$: an unvisited city. Infeasible actions are **masked**, meaning their probability is set to zero.
> - **Transition**: deterministic, appending the city.
> - **Reward**: $-\ell(\pi \mid x)$ at the end, where $\ell$ is the closed tour length (or, equivalently, minus each added edge length at each step).
>
> A policy $p_\theta$ defines a distribution over complete tours by the chain rule,
> $$
> p_\theta(\pi \mid x) = \prod_{t=1}^{n} p_\theta(\pi_t \mid x, \pi_{1:t-1}),
> $$
> and training minimizes $\mathcal{L}(\theta \mid x) = \mathbb{E}_{\pi \sim p_\theta(\cdot \mid x)} [\ell(\pi \mid x)]$ averaged over the instance distribution.

Constraints are handled through the mask. For the CVRP the state also carries the remaining vehicle capacity and the remaining demands. Customers whose demand exceeds the remaining capacity are masked, and returning to the depot resets the capacity [@nazari2018reinforcement]. Hard constraints that cannot be checked greedily, such as tight time windows, are much harder to handle this way. We return to this among the open problems.

The gradient is the REINFORCE estimator with a baseline $b(x)$, derived in the [policy-gradient post](/content/posts/policy-gradients-reinforce-to-ppo):

$$
\nabla_\theta \mathcal{L}(\theta \mid x) = \mathbb{E}_{\pi \sim p_\theta} \Big[ \big( \ell(\pi \mid x) - b(x) \big)\, \nabla_\theta \log p_\theta(\pi \mid x) \Big],
\qquad
\nabla_\theta \log p_\theta(\pi \mid x) = \sum_{t} \nabla_\theta \log p_\theta(\pi_t \mid x, \pi_{1:t-1}).
$$

The episode is a single instance, so the baseline only needs to depend on $x$. Much of the progress below can be read as better choices of $b(x)$.

### A from-scratch example

To make the MDP concrete, here is the smallest possible "neural" solver: a policy with **one** parameter $\beta$ that picks the next city with probability $\propto \exp(-\beta\, d_{ij})$ among the unvisited ones. With $\beta = 0$ tours are uniformly random. As $\beta \to \infty$ it becomes the nearest-neighbour heuristic. The score has a closed form, $\partial_\beta \log p = \sum_t \big( -d_{\pi_t \pi_{t+1}} + \mathbb{E}_{j \sim p}[d_{\pi_t j}] \big)$. Training uses REINFORCE with a POMO-style shared baseline: one rollout from every start city, with their mean length as $b(x)$.

```python title="tsp_reinforce.py"
import numpy as np

# Tour construction as an MDP. State: (current city, visited set). Action: an
# unvisited city (masking enforces feasibility). Policy with ONE parameter beta:
#   pi(j | i, visited) proportional to exp(-beta * d_ij) over unvisited j.
# beta = 0 is a uniformly random tour; beta -> inf is nearest neighbour.
rng = np.random.default_rng(0)
n, N_START, LR = 20, 20, 0.05

def rollout(D, start, beta, greedy=False):
    visited = np.zeros(n, bool); visited[start] = True
    i, length, score = start, 0.0, 0.0      # score = d/dbeta log pi(tour)
    for _ in range(n - 1):
        logits = np.where(visited, -np.inf, -beta * D[i])
        p = np.exp(logits - logits.max()); p /= p.sum()
        j = int(np.argmax(p)) if greedy else int(rng.choice(n, p=p))
        score += -D[i, j] + p @ np.where(visited, 0.0, D[i])
        length += D[i, j]; visited[j] = True; i = j
    return length + D[i, start], score

def instance():
    xy = rng.random((n, 2))
    return np.linalg.norm(xy[:, None] - xy[None], axis=-1)

beta = 0.0
for it in range(301):
    D = instance()
    # POMO-style: one rollout from every start city, shared mean baseline.
    L, S = map(np.array, zip(*[rollout(D, s, beta) for s in range(N_START)]))
    adv = -(L - L.mean())                    # reward = -tour length
    beta += LR * np.mean(adv * S)            # REINFORCE ascent step
    if it % 100 == 0:
        print(f"iter {it:3d}  beta = {beta:6.2f}  mean sampled length = {L.mean():.3f}")

test = [instance() for _ in range(200)]
for name, b, g in [("random (beta=0)", 0.0, False), ("learned, sampled", beta, False),
                   ("learned, greedy", beta, True), ("nearest neighbour", 1e6, True)]:
    print(f"{name:18s} mean length {np.mean([rollout(D, 0, b, g)[0] for D in test]):.3f}")
```

```text
iter   0  beta =   0.01  mean sampled length = 10.687
iter 100  beta =   3.52  mean sampled length = 7.094
iter 200  beta =   5.81  mean sampled length = 6.295
iter 300  beta =   7.34  mean sampled length = 6.413
random (beta=0)    mean length 10.474
learned, sampled   mean length 6.225
learned, greedy    mean length 4.462
nearest neighbour  mean length 4.462
```

Lengths are for 20 uniform random cities in the unit square. Three lessons carry over to real models. First, RL from the objective alone, with no labels, moves the policy from random toward a sensible heuristic. Second, **sampling and greedy decoding differ a lot**: the sampled policy is still exploring, while greedy decoding of this particular one-parameter family *is* nearest neighbour for any $\beta > 0$. Third, the model class caps the result. No value of $\beta$ can represent a policy better than nearest neighbour under greedy decoding, so a richer, instance-aware policy is needed. That is what the encoder-decoder architectures below provide.

::demo{id="tsp-vrp"}

The demo above constructs and improves tours with classical heuristics: nearest neighbour, savings, sweep and 2-opt. Compare the nearest-neighbour tour with the result after 2-opt on the same instance to see how much an improvement phase adds to a greedy construction. Learned constructive policies are usually judged against exactly these baselines and stronger ones.

## Model families

### Pointer networks

Vinyals et al. observed that in problems like the TSP the output "vocabulary" is the input itself, so its size changes with the instance [@vinyals2015pointer]. A **pointer network** encodes the inputs $e_1, \dots, e_n$ with a recurrent network. At decoding step $i$, it uses attention scores as a distribution over input positions instead of over a fixed vocabulary:

$$
u^i_j = v^\top \tanh\big( W_1 e_j + W_2 d_i \big), \qquad p(\pi_i = j \mid \pi_{1:i-1}, x) = \operatorname{softmax}_j\big( u^i_j \big),
$$

where $d_i$ is the decoder state. The original model was trained with **supervised** learning on solver-generated tours, for convex hulls, Delaunay triangulation and small planar TSPs. The authors also report that it generalizes somewhat beyond the training lengths [@vinyals2015pointer].

### Neural combinatorial optimization with RL

Bello et al. removed the need for optimal labels by training the pointer network with policy gradients, using negative tour length as the reward and a learned critic as the baseline [@bello2016neural]. They also proposed **active search**: continue optimizing the policy on the single test instance at hand. As reported by the authors, the approach gets close to optimal on 2D Euclidean TSPs with up to 100 nodes and finds optimal solutions for knapsack instances with up to 200 items [@bello2016neural].

### Handling dynamic state: Nazari et al.

For the VRP the input is not static, since remaining demands change as the vehicle serves customers. Nazari et al. replaced the recurrent *encoder* with a simple per-node embedding. Their argument is that the order of the inputs carries no information, and with an embedding the representation can be updated cheaply as demands change [@nazari2018reinforcement]. The decoder attends over these embeddings, with feasibility masks for capacity. As reported by the authors, on the CVRP the model outperforms classical heuristics and Google's OR-Tools on medium-sized instances, in solution quality at comparable computation time once trained [@nazari2018reinforcement].

### Graph embeddings with Q-learning: S2V-DQN

Dai et al. took the value-based route [@dai2017learning]. A *structure2vec* graph embedding network scores each candidate node given the current partial solution, and $n$-step fitted Q-learning trains it. Acting greedily on the learned Q-function gives a learned greedy heuristic. The same framework was applied to minimum vertex cover, maximum cut and the TSP.

### The attention model: Kool, van Hoof and Welling

Kool et al. combined two ingredients that became the standard template [@kool2019attention]. The paper is discussed in more detail in the site's earlier post on [*Attention, Learn to Solve Routing Problems!*](/content/posts/Attention_Learn_to_Solve_Routing_Problem).

- **Model.** A Transformer-style encoder without positional encodings (so it is permutation-invariant) embeds the nodes with multi-head self-attention; see the [Transformer notes](/content/posts/transformer-paper-notes) for the attention mechanism. The decoder builds a context from the graph embedding, the first node and the last node. It then uses one attention glimpse followed by a single-head compatibility score, clipped with $C \tanh(\cdot)$ and masked, to produce $p_\theta(\pi_t \mid x, \pi_{1:t-1})$.
- **Training.** REINFORCE with a **greedy rollout baseline**: $b(x) = \ell(\pi^{\text{BL}} \mid x)$, where $\pi^{\text{BL}}$ is the greedy decode of a frozen copy of the best policy so far. The copy is replaced only when a paired $t$-test on held-out instances shows that the current policy is significantly better.

The rollout baseline gives a self-critical signal: a sample earns positive advantage only if it beats the model's own greedy solution on the same instance. As reported by the authors, this trains more efficiently than a learned critic. The model gets close to optimal on TSPs up to 100 nodes and learns strong heuristics for two VRP variants, the orienteering problem and a prize-collecting TSP with the same hyperparameters [@kool2019attention].

### POMO: exploiting solution symmetry

A TSP tour is a cycle, so the same solution can be written starting from any of its $n$ nodes. Kwon et al. exploit this [@kwon2020pomo]. For each instance they force $N$ rollouts to start from $N$ different first nodes and use the **shared baseline**

$$
b(x) = \frac{1}{N} \sum_{j=1}^{N} \ell(\pi^{j} \mid x), \qquad
\nabla_\theta \mathcal{L} \approx \frac{1}{N} \sum_{j=1}^{N} \big( \ell(\pi^j \mid x) - b(x) \big) \nabla_\theta \log p_\theta(\pi^j \mid x).
$$

This baseline needs no extra network and no frozen copy. The $N$ rollouts are diverse because they start differently, which the authors report makes training fast and stable and less prone to local minima. At inference POMO also applies 8 symmetry-preserving transformations of the unit square (flips and swaps of the coordinates) and keeps the best result. As reported by Kwon et al., POMO achieves an optimality gap of 0.14% on TSP100 "while reducing inference time by more than an order of magnitude", and improves on earlier learned heuristics for the TSP, CVRP and 0-1 knapsack [@kwon2020pomo].

## Improvement and search

Constructive policies produce a solution in one pass. A second family learns to **improve** a complete solution, which mirrors how classical [metaheuristics](/content/posts/metaheuristics-for-combinatorial-optimization) work. In da Costa et al., for example, the state is the current tour, the action is a 2-opt move (a pair of edges to reconnect) chosen by a learned policy, and the reward is the improvement [@dacosta2020learning]. Such methods inherit the anytime behaviour of local search: more steps never make the best-so-far solution worse.

Search can also be layered on a trained constructive policy at test time: sampling many solutions, beam search, or Bello et al.'s active search. Hottung et al.'s **efficient active search** updates only a small subset of parameters per instance instead of all of them [@hottung2022efficient]. As reported by the authors, this improves on earlier ML-based methods and even surpasses LKH3 on the CVRP in their experiments. It also helps the model solve instances much larger than those seen in training [@hottung2022efficient].

## Learning inside exact solvers

Not every successful ML-for-CO method is RL. Gasse et al. represent the state of a branch-and-bound node as a bipartite graph of variables and constraints. A graph convolutional network trained by **imitation learning** mimics *strong branching*, an accurate but expensive branching rule [@gasse2019exact]. The solver stays exact, since only the order of exploration changes, and the learned policy is a cheap approximation of an expensive expert. This is Bengio et al.'s "ML alongside optimization" with learning by demonstration [@bengio2021machine]. Pure RL for branching is harder because episodes, meaning full tree searches, are long and the credit assignment is poor. For the solver side of the story see [integer programming and branch-and-cut](/content/posts/integer-programming-branch-and-cut).

## Evaluating learned solvers honestly

Comparisons in this literature are easy to get wrong. A checklist:

- **Report optimality gaps against strong baselines.** For the TSP that means an exact solver or LKH. For the CVRP, HGS [@vidal2022hybrid] or LKH3, not only nearest neighbour or OR-Tools with a short time limit. Classical heuristics given more time often close the gap.
- **Match the compute budget.** A GPU running batched inference on thousands of instances and a single-threaded CPU heuristic are not directly comparable. Report wall-clock time *and* hardware. Sampling 1,280 solutions or running 8× augmentation is a search budget and should be counted as one.
- **Test out of distribution.** Most models are trained on uniform random instances of a fixed size. Joshi et al. show that generalizing to larger instances than those seen in training requires rethinking the whole pipeline, from architecture and training paradigm to evaluation protocol [@joshi2020learning]. Test on larger sizes, clustered distributions and real benchmark libraries (TSPLib, CVRPLib).
- **Use shared benchmarks.** RL4CO collects 27 CO environments and 23 baselines in one library, with the explicit aim of reducing inconsistent evaluations [@berto2025rl4co].
- **Count the training cost.** Training can take GPU-days. It pays off only if the method is used on many instances from the same distribution, which is the premise from the introduction, so state the premise.

> [!NOTE]
> Our interpretation, not a claim from any single paper: the honest selling point of learned constructive solvers today is usually *speed at moderate quality* on in-distribution instances, or a strong learned prior inside a search procedure. It is rarely beating state-of-the-art OR heuristics at equal time on large real instances.

## Open problems

These are open research questions, not settled results.

1. **Size and distribution generalization.** Models trained on 100 nodes often degrade on 1,000 or more. Some approaches report good transfer to large instances; for example, LEHD's light-encoder, heavy-decoder design reports near-optimal TSP and CVRP solutions up to 1,000 nodes after training on small instances [@luo2023neural]. A general recipe is not yet known.
2. **Hard side constraints.** Masking handles constraints that can be checked locally. Time windows, pickup-and-delivery precedence, driver regulations and multiple interacting resources can make every greedy completion infeasible. Combining learned policies with constraint programming or repair procedures is an active area. The [vehicle routing field guide](/content/posts/vehicle-routing-field-guide) describes the variants that matter in practice.
3. **Integration with exact methods.** Learned components that preserve optimality guarantees, such as branching, cut selection or primal heuristics inside branch-and-cut, are attractive. But training them is expensive and they tend to be solver-specific [@gasse2019exact; @bengio2021machine].
4. **Stochastic, dynamic and multi-objective problems.** Real routing involves uncertain demands, new requests during the day and several objectives. These are natural MDPs, in principle a better fit for RL than static deterministic problems, but they are less benchmarked.
5. **Sample efficiency and variance.** REINFORCE with clever baselines dominates the field. Whether critic-based, off-policy or model-based methods can reduce the training cost substantially remains open.
6. **Theory.** There is little understanding of what inductive biases a model needs for a given problem class, or of when learning should beat hand-designed heuristics.

For related applied work on this site, see the reports on [vehicle routing](/content/reports/vrp) and the [periodic capacitated VRP](/content/reports/pcvrp).

## Key takeaways

- CO problems can be cast as MDPs whose actions extend (or modify) a solution. Masking enforces feasibility, and the reward is the negative objective.
- Most constructive solvers train with REINFORCE, and much of the progress comes from better baselines: a critic (Bello), a greedy rollout (Kool) and a shared multi-start mean (POMO).
- Attention-based encoder-decoders without positional encodings are the standard architecture because they respect the permutation symmetry of the input.
- Improvement policies and test-time search (sampling, augmentation, active search) trade extra compute for quality, which must be counted in comparisons.
- Inside exact solvers, imitation learning of expensive expert rules is often more practical than RL.
- Generalization across sizes and distributions, hard constraints, and fair comparisons with strong OR heuristics are the main open problems.

## Further reading

- Bengio, Lodi and Prouvost, the methodological tour d'horizon [@bengio2021machine]. Mazyavkina et al. for an RL-specific survey [@mazyavkina2021reinforcement].
- The core papers: pointer networks [@vinyals2015pointer], Bello et al. [@bello2016neural], Nazari et al. [@nazari2018reinforcement], S2V-DQN [@dai2017learning], the attention model [@kool2019attention] and POMO [@kwon2020pomo].
- On generalization and benchmarking: Joshi et al. [@joshi2020learning], LEHD [@luo2023neural] and RL4CO [@berto2025rl4co].
- Strong classical baselines: HGS for the CVRP [@vidal2022hybrid].
- On this site: [policy gradients from REINFORCE to PPO](/content/posts/policy-gradients-reinforce-to-ppo), [GNN message passing from scratch](/content/posts/gnn-message-passing-from-scratch), [dynamic programming for knapsack and scheduling](/content/posts/dynamic-programming-knapsack-scheduling), the legacy posts on [combinatorial optimization](/content/posts/Combinatorial_Optimization_an_Introduction) and [attention for routing](/content/posts/Attention_Learn_to_Solve_Routing_Problem), and the [ML/RL/OR learning path](/content/posts/learning-path-ml-rl-or).
