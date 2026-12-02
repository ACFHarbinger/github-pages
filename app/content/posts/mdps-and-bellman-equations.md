---
title: "Markov Decision Processes and the Bellman Equations, Derived"
date: "2026-12-02"
category: "Reinforcement Learning"
tags: ["Reinforcement Learning", "Dynamic Programming", "Math"]
excerpt: "A step-by-step derivation of the Bellman expectation and optimality equations for finite MDPs, the contraction-mapping argument behind them, and the value- and policy-iteration algorithms that follow, with a runnable NumPy example."
status: published
series: reinforcement-learning-foundations
seriesOrder: 1
bibliography: ["reinforcement-learning.bib"]
kind: derivation
difficulty: intro
---

## Why a formal model of sequential decisions

Most of reinforcement learning (RL) rests on a single mathematical object: the Markov decision process (MDP). Bandit algorithms are MDPs with one state. Q-learning and DQN are stochastic approximations of an MDP fixed-point equation. Policy-gradient methods do gradient ascent on an MDP objective. Neural solvers for routing problems recast tour construction as an MDP whose actions are "visit this city next". Precise definitions here pay off in every later post of this series.

This post builds the theory from the ground up. It defines the MDP, the return and the value functions, then **derives** the two Bellman equations rather than stating them. It proves that the Bellman optimality operator is a contraction and uses that fact to justify value iteration and policy iteration. The presentation follows the notation of Sutton and Barto's textbook [@sutton2018reinforcement]. The rigorous treatment of discounted finite MDPs is from Puterman [@puterman1994markov], and a compact algorithmic view is from Szepesvári [@szepesvari2010algorithms]. Readers who want a chapter-by-chapter companion to the textbook can also see the earlier [notes on *Reinforcement Learning: An Introduction*](/content/posts/Notes_on_RL_an_Introduction) on this site.

## The Markov decision process

> [!DEFINITION]
> A **finite discounted Markov decision process** is a tuple $(\mathcal{S}, \mathcal{A}, p, r, \gamma)$ where $\mathcal{S}$ is a finite set of states, $\mathcal{A}$ a finite set of actions, $p(s' \mid s, a)$ the probability of moving to state $s'$ after taking action $a$ in state $s$, $r(s, a)$ the expected immediate reward for that choice, and $\gamma \in [0, 1)$ the discount factor.

The interaction unfolds in discrete time. At step $t$ the agent observes $S_t$, picks $A_t$, receives a reward $R_{t+1}$ with $\mathbb{E}[R_{t+1} \mid S_t = s, A_t = a] = r(s,a)$, and the environment moves to $S_{t+1} \sim p(\cdot \mid S_t, A_t)$.

The word *Markov* carries the main modelling assumption: given the current state and action, the next state and reward are independent of the earlier history,

$$
\Pr(S_{t+1} = s' \mid S_0, A_0, \dots, S_t, A_t) = p(s' \mid S_t, A_t).
$$

This is a property of the *state representation*, not of the world. A single Atari frame is not Markov because it hides velocities. A stack of the last four frames is closer, which is exactly the trick the DQN paper uses (see the [notes on Q-learning and DQN](/content/posts/q-learning-to-dqn)).

> [!DEFINITION]
> A **(stationary, stochastic) policy** $\pi$ maps each state to a distribution over actions: $\pi(a \mid s) = \Pr(A_t = a \mid S_t = s)$. A **deterministic** policy picks one action per state, and we write $\pi(s)$ for it.

Fixing a policy turns the MDP into a Markov chain on states with transition matrix and reward vector

$$
P_\pi(s, s') = \sum_{a} \pi(a \mid s)\, p(s' \mid s, a), \qquad r_\pi(s) = \sum_{a} \pi(a \mid s)\, r(s, a).
$$

These two objects make the linear-algebra view of the Bellman equation almost immediate.

## Returns and why we discount

The agent cares about the whole stream of rewards, summarized by the **discounted return**

$$
G_t = R_{t+1} + \gamma R_{t+2} + \gamma^2 R_{t+3} + \cdots = \sum_{k=0}^{\infty} \gamma^k R_{t+k+1}.
$$

Two facts about $G_t$ do most of the work below. The first is a one-line recursion obtained by factoring $\gamma$ out of every term after the first:

$$
\begin{aligned}
G_t &= R_{t+1} + \gamma \left( R_{t+2} + \gamma R_{t+3} + \cdots \right) \\
    &= R_{t+1} + \gamma\, G_{t+1}.
\end{aligned}
$$

The second is boundedness. If $\lvert R_t \rvert \le R_{\max}$, the geometric series gives $\lvert G_t \rvert \le R_{\max} / (1 - \gamma)$. Every expectation below is therefore finite, and this is the formal reason for insisting on $\gamma < 1$ in continuing tasks.

Discounting has three readings, and they are worth keeping apart.

1. **Economic:** a reward now is worth more than the same reward later.
2. **Probabilistic:** with probability $1-\gamma$ per step the process terminates, so $\gamma^k$ is the probability of surviving $k$ steps.
3. **Algorithmic:** $\gamma < 1$ makes the Bellman operator a contraction, as shown below.

Episodic tasks, with a terminal state reached with probability one, can use $\gamma = 1$, and the same theory goes through with extra care [@sutton2018reinforcement; @puterman1994markov].

## Value functions

> [!DEFINITION]
> The **state-value function** of a policy $\pi$ is $v_\pi(s) = \mathbb{E}_\pi[G_t \mid S_t = s]$, and its **action-value function** is $q_\pi(s, a) = \mathbb{E}_\pi[G_t \mid S_t = s, A_t = a]$. The subscript $\pi$ means every action from time $t$ on (from $t+1$ on, for $q_\pi$) is drawn from $\pi$.

Because the MDP and the policy are both stationary, these functions do not depend on $t$. Averaging $q_\pi$ over the policy's own action choice gives

$$
v_\pi(s) = \sum_{a} \pi(a \mid s)\, q_\pi(s, a).
$$

## Deriving the Bellman expectation equation

Start from the definition and apply the return recursion, linearity of expectation, the law of total expectation (conditioning on $A_t$ and $S_{t+1}$), and finally the Markov property:

$$
\begin{aligned}
v_\pi(s) &= \mathbb{E}_\pi[G_t \mid S_t = s] \\
&= \mathbb{E}_\pi[R_{t+1} + \gamma G_{t+1} \mid S_t = s] \\
&= \sum_{a} \pi(a \mid s) \Big( r(s,a) + \gamma \sum_{s'} p(s' \mid s, a)\, \mathbb{E}_\pi[G_{t+1} \mid S_t = s, A_t = a, S_{t+1} = s'] \Big) \\
&= \sum_{a} \pi(a \mid s) \Big( r(s,a) + \gamma \sum_{s'} p(s' \mid s, a)\, \mathbb{E}_\pi[G_{t+1} \mid S_{t+1} = s'] \Big) \\
&= \sum_{a} \pi(a \mid s) \Big( r(s,a) + \gamma \sum_{s'} p(s' \mid s, a)\, v_\pi(s') \Big).
\end{aligned}
$$

The fourth line is where the Markov property enters. Once $S_{t+1} = s'$ is known, the future rewards no longer depend on how we got there. The same steps for $q_\pi$ give

$$
q_\pi(s, a) = r(s,a) + \gamma \sum_{s'} p(s' \mid s, a) \sum_{a'} \pi(a' \mid s')\, q_\pi(s', a').
$$

In the matrix notation from earlier, the state-value equation is a linear system:

$$
v_\pi = r_\pi + \gamma P_\pi v_\pi \quad\Longleftrightarrow\quad (I - \gamma P_\pi)\, v_\pi = r_\pi.
$$

> [!THEOREM]
> For $\gamma < 1$, the matrix $I - \gamma P_\pi$ is invertible and $v_\pi = (I - \gamma P_\pi)^{-1} r_\pi = \sum_{k \ge 0} \gamma^k P_\pi^k r_\pi$.

> [!PROOF]
> $P_\pi$ is row-stochastic, so $\lVert P_\pi x \rVert_\infty \le \lVert x \rVert_\infty$ for every vector $x$. Hence $\lVert \gamma P_\pi \rVert_\infty \le \gamma < 1$, the Neumann series $\sum_k (\gamma P_\pi)^k$ converges, and its sum is the inverse of $I - \gamma P_\pi$. The $k$-th term $\gamma^k P_\pi^k r_\pi$ is exactly the discounted expected reward collected $k$ steps ahead.

**Policy evaluation** in a known finite MDP is therefore a linear solve, costing $O(\lvert \mathcal{S} \rvert^3)$ with dense Gaussian elimination. The code example below uses exactly that.

## Optimality and the Bellman optimality equation

Policies are partially ordered by their values: $\pi \ge \pi'$ if $v_\pi(s) \ge v_{\pi'}(s)$ for every state. Define the optimal value functions

$$
v_*(s) = \max_{\pi} v_\pi(s), \qquad q_*(s, a) = \max_\pi q_\pi(s, a).
$$

A central result for finite discounted MDPs is that a single **deterministic stationary** policy attains $v_*$ simultaneously in every state [@puterman1994markov]. The proof falls out of the contraction argument in the next section. Granting it for a moment, the optimality equations follow in two steps.

First, an optimal agent in state $s$ picks the best action and then behaves optimally, so $v_*(s) = \max_a q_*(s, a)$. Second, after taking $a$ in $s$ the agent collects $r(s,a)$ and lands in $s'$, from where the best achievable value is $v_*(s')$:

$$
q_*(s, a) = r(s, a) + \gamma \sum_{s'} p(s' \mid s, a)\, v_*(s').
$$

Substituting each into the other gives the **Bellman optimality equations**:

$$
\begin{aligned}
v_*(s) &= \max_{a} \Big( r(s, a) + \gamma \sum_{s'} p(s' \mid s, a)\, v_*(s') \Big), \\
q_*(s, a) &= r(s, a) + \gamma \sum_{s'} p(s' \mid s, a) \max_{a'} q_*(s', a').
\end{aligned}
$$

Unlike the expectation equation, these are **nonlinear** because of the $\max$, so a linear solve no longer suffices. Once $q_*$ is known, though, acting optimally is trivial: any policy that is greedy with respect to $q_*$, $\pi_*(s) \in \operatorname*{arg\,max}_a q_*(s, a)$, is optimal. That is why Q-learning targets $q_*$ directly.

The name honours Richard Bellman, whose monograph on dynamic programming introduced the principle of optimality behind this recursion [@bellman2010dynamic]. The same principle drives the table-filling algorithms in the [post on dynamic programming for knapsack and scheduling](/content/posts/dynamic-programming-knapsack-scheduling). There the "MDP" is deterministic and finite-horizon, so a single backward pass suffices.

## The contraction-mapping argument

Write both equations as fixed points of operators on $\mathbb{R}^{\lvert \mathcal{S} \rvert}$:

$$
(T^\pi V)(s) = \sum_a \pi(a \mid s) \Big( r(s,a) + \gamma \sum_{s'} p(s' \mid s,a) V(s') \Big), \qquad
(T V)(s) = \max_a \Big( r(s,a) + \gamma \sum_{s'} p(s' \mid s,a) V(s') \Big).
$$

Then $v_\pi = T^\pi v_\pi$ and $v_* = T v_*$. The key fact is that $T$ shrinks distances in the sup norm $\lVert V \rVert_\infty = \max_s \lvert V(s) \rvert$.

> [!THEOREM]
> For any $V, U \in \mathbb{R}^{\lvert \mathcal{S} \rvert}$, $\lVert TV - TU \rVert_\infty \le \gamma \lVert V - U \rVert_\infty$. The same holds for $T^\pi$.

> [!PROOF]
> First, a small lemma: for any two functions $f, g$ on a finite set, $\lvert \max_a f(a) - \max_a g(a) \rvert \le \max_a \lvert f(a) - g(a) \rvert$. To see it, let $a^\star$ maximize $f$. Then $\max f - \max g \le f(a^\star) - g(a^\star) \le \max_a \lvert f(a) - g(a) \rvert$, and the symmetric argument bounds $\max g - \max f$.
>
> Now fix a state $s$ and let $Q_V(s,a) = r(s,a) + \gamma \sum_{s'} p(s' \mid s,a) V(s')$. The rewards cancel in the difference:
>
> $$
> \begin{aligned}
> \lvert (TV)(s) - (TU)(s) \rvert &= \big\lvert \max_a Q_V(s,a) - \max_a Q_U(s,a) \big\rvert \\
> &\le \max_a \lvert Q_V(s,a) - Q_U(s,a) \rvert \\
> &= \gamma \max_a \Big\lvert \sum_{s'} p(s' \mid s,a) \big( V(s') - U(s') \big) \Big\rvert \\
> &\le \gamma \max_a \sum_{s'} p(s' \mid s,a)\, \lvert V(s') - U(s') \rvert \\
> &\le \gamma\, \lVert V - U \rVert_\infty .
> \end{aligned}
> $$
>
> The last step uses $\sum_{s'} p(s' \mid s,a) = 1$. Taking the maximum over $s$ proves the claim. For $T^\pi$ replace the max over actions by the $\pi$-average and use the triangle inequality.

Now invoke the **Banach fixed-point theorem** [@banach1922operations]: a contraction on a complete metric space has exactly one fixed point, and iterating the map from any starting point converges to it geometrically. $\mathbb{R}^{\lvert \mathcal{S} \rvert}$ with the sup norm is complete, so three consequences follow at once.

1. $v_*$ exists and is the **unique** solution of the optimality equation. Likewise $v_\pi$ uniquely solves the expectation equation.
2. Starting from any $V_0$, the iterates $V_{k+1} = T V_k$ satisfy $\lVert V_k - v_* \rVert_\infty \le \gamma^k \lVert V_0 - v_* \rVert_\infty$.
3. There is a computable stopping rule. Apply the contraction to $V_{k+1} - v_* = TV_k - Tv_*$ and insert $V_{k+1}$ with the triangle inequality:

$$
\begin{aligned}
\lVert V_{k+1} - v_* \rVert_\infty &\le \gamma \lVert V_k - v_* \rVert_\infty \\
&\le \gamma \big( \lVert V_k - V_{k+1} \rVert_\infty + \lVert V_{k+1} - v_* \rVert_\infty \big) \\
\Longrightarrow\quad \lVert V_{k+1} - v_* \rVert_\infty &\le \frac{\gamma}{1 - \gamma}\, \lVert V_{k+1} - V_k \rVert_\infty .
\end{aligned}
$$

The last line bounds the unknown error by the observable change between two sweeps.

The existence of a deterministic optimal policy also follows. Let $\pi_*$ be greedy with respect to $v_*$. Then $T^{\pi_*} v_* = T v_* = v_*$, so $v_*$ is the fixed point of $T^{\pi_*}$, which by uniqueness is $v_{\pi_*}$. A single deterministic policy therefore achieves $v_*$ everywhere.

## Value iteration

Value iteration simply applies $T$ until the stopping rule fires:

1. Initialize $V_0$ arbitrarily (zeros are common).
2. Repeat $V_{k+1}(s) \leftarrow \max_a \big( r(s,a) + \gamma \sum_{s'} p(s' \mid s,a) V_k(s') \big)$ for all $s$.
3. Stop when $\lVert V_{k+1} - V_k \rVert_\infty$ is small, and return the greedy policy.

Each sweep costs $O(\lvert \mathcal{S} \rvert^2 \lvert \mathcal{A} \rvert)$ for dense transitions. The number of sweeps needed to reach accuracy $\varepsilon$ grows like $\log(1/\varepsilon) / \log(1/\gamma) \approx \log(1/\varepsilon)/(1 - \gamma)$, so heavily discounted problems converge fast and $\gamma \to 1$ problems slowly. In-place ("Gauss–Seidel") updates, which reuse freshly updated entries within a sweep, also converge and are often faster in practice [@sutton2018reinforcement; @bertsekas1996neuro].

## Policy iteration

Policy iteration, introduced by Howard [@howard1960dynamic], alternates two steps. **Evaluation** computes $v_{\pi_k}$ exactly, here by the linear solve above. **Improvement** sets $\pi_{k+1}$ greedy with respect to $v_{\pi_k}$. Its correctness rests on one inequality.

> [!THEOREM]
> **Policy improvement.** If $\pi'$ is greedy with respect to $v_\pi$, then $v_{\pi'} \ge v_\pi$ in every state. If equality holds everywhere, then $v_\pi = v_*$.

> [!PROOF]
> Greediness means $T^{\pi'} v_\pi = T v_\pi \ge T^{\pi} v_\pi = v_\pi$. The operator $T^{\pi'}$ is **monotone**: $V \ge U$ implies $T^{\pi'} V \ge T^{\pi'} U$, because it only adds rewards and averages with non-negative weights. Applying it repeatedly gives
>
> $$
> v_\pi \le T^{\pi'} v_\pi \le (T^{\pi'})^2 v_\pi \le \cdots \;\longrightarrow\; v_{\pi'},
> $$
>
> where the limit is the contraction result for $T^{\pi'}$. If $v_{\pi'} = v_\pi$, then $v_\pi = T^{\pi'} v_\pi = T v_\pi$, so $v_\pi$ solves the optimality equation and equals $v_*$ by uniqueness.

A finite MDP has only $\lvert \mathcal{A} \rvert^{\lvert \mathcal{S} \rvert}$ deterministic policies. Each improvement step either strictly increases the value in some state or stops at an optimum, so policy iteration terminates in finitely many iterations. In practice it needs very few, typically far fewer than value iteration needs sweeps, but each iteration is more expensive. *Modified policy iteration* interpolates between the two by running only a few evaluation sweeps per improvement [@puterman1994markov].

## A worked example in NumPy

The following 3-state machine-maintenance MDP is a made-up illustration, not data from any source. A machine is *good*, *worn* or *broken*. Operating it earns more but wears it down. Maintaining it costs output but restores it. The script runs value iteration, checks the contraction numerically on random value vectors, and runs policy iteration from the "always operate" policy.

```python
import numpy as np

# A 3-state machine-maintenance MDP. States: 0=good, 1=worn, 2=broken.
# Actions: 0=operate, 1=maintain. P[a, s, s'] and R[s, a].
P = np.array([
    [[0.7, 0.3, 0.0], [0.0, 0.6, 0.4], [0.0, 0.0, 1.0]],   # operate
    [[1.0, 0.0, 0.0], [0.9, 0.1, 0.0], [0.8, 0.2, 0.0]],   # maintain
])
R = np.array([[10.0, 4.0], [6.0, 2.0], [0.0, -10.0]])
gamma = 0.9

def bellman_opt(V):
    Q = R + gamma * np.einsum("ast,t->sa", P, V)   # Q[s, a]
    return Q.max(axis=1), Q.argmax(axis=1)

# Value iteration: V_{k+1} = T V_k until the sup-norm change is tiny.
V, k = np.zeros(3), 0
while True:
    V_new, greedy = bellman_opt(V)
    k += 1
    if np.max(np.abs(V_new - V)) < 1e-10:
        break
    V = V_new
print("value iteration:", k, "sweeps, V* =", V_new.round(3), "policy =", greedy)

# Contraction check: ||T V - T U||_inf <= gamma * ||V - U||_inf.
rng = np.random.default_rng(0)
ratios = []
for _ in range(10_000):
    V1, V2 = rng.normal(0, 50, 3), rng.normal(0, 50, 3)
    ratios.append(np.max(np.abs(bellman_opt(V1)[0] - bellman_opt(V2)[0]))
                  / np.max(np.abs(V1 - V2)))
print(f"max observed contraction ratio: {max(ratios):.4f} (gamma = {gamma})")

# Policy iteration: exact evaluation by a linear solve, then greedy improvement.
pi = np.zeros(3, dtype=int)                       # start with "always operate"
for it in range(1, 20):
    P_pi = P[pi, np.arange(3)]                    # rows P(.|s, pi(s))
    R_pi = R[np.arange(3), pi]
    V_pi = np.linalg.solve(np.eye(3) - gamma * P_pi, R_pi)
    _, new_pi = bellman_opt(V_pi)
    print(f"PI iter {it}: pi = {pi}, V_pi = {V_pi.round(3)}")
    if np.array_equal(new_pi, pi):
        break
    pi = new_pi
```

Output (NumPy 2.3):

```text
value iteration: 240 sweeps, V* = [81.695 74.915 62.305] policy = [0 1 1]
max observed contraction ratio: 0.9000 (gamma = 0.9)
PI iter 1: pi = [0 0 0], V_pi = [36.545 13.043  0.   ]
PI iter 2: pi = [1 1 1], V_pi = [40.    37.802 25.604]
PI iter 3: pi = [0 1 1], V_pi = [81.695 74.915 62.305]
```

Four things are worth noticing.

- **Both algorithms agree.** The optimal policy operates a good machine and maintains a worn or broken one, and the values match to three decimals.
- **The contraction bound is tight.** The largest observed ratio is $\gamma$ itself, not something smaller. The proof's inequalities can all hold with equality, for instance when $V - U$ is a constant vector.
- **Iteration counts differ by two orders of magnitude.** Value iteration needs 240 sweeps to reach a $10^{-10}$ change, in line with the $\log(1/\varepsilon)/\log(1/\gamma)$ estimate. Policy iteration needs three evaluations.
- **Improvement can overshoot.** From "always operate", the first greedy step jumps to "always maintain" before settling. The policy improvement theorem guarantees monotone *values* ($v_{\pi_2} \ge v_{\pi_1}$ state by state, which the output confirms), not a monotone path through policy space.

## Try it in the gridworld

The interactive demo below runs value iteration and tabular Q-learning on an editable gridworld. Step value iteration one sweep at a time and watch values spread outward from the reward cell, one Bellman backup per sweep. If the demo lets you change the discount, lower it and see the values near the goal stay high while distant cells fade, which is the $\gamma^k$ weighting in action.

::demo{id="gridworld-rl"}

## Pitfalls and subtleties

- **The Markov property belongs to your state design.** If the observation omits something that affects the future, such as velocity, inventory in transit or time of day, the equations above still compute *something*, but not the value of the real process. Partially observable problems need belief states or history summaries.
- **The discount is part of the problem.** Changing $\gamma$ changes which policy is optimal, not just how fast the algorithms converge. A small $\gamma$ makes the agent myopic. Rerunning the example above with $\gamma = 0.3$ makes "always operate" optimal, because the future benefit of maintenance no longer covers its immediate cost.
- **Reward conventions differ.** Some texts use $r(s, a, s')$ or a joint $p(s', r \mid s, a)$ [@sutton2018reinforcement]. The derivations are identical once the expectation over $s'$ is taken inside $r(s,a)$, but mixing conventions inside one implementation is a classic bug.
- **The contraction is in the sup norm.** With function approximation, the composition of $T$ with a projection onto the function class need not be a contraction in any norm. This is the root of divergence examples for off-policy TD with linear features [@tsitsiklis1997analysis] and of the "deadly triad" discussed in the [DQN notes](/content/posts/q-learning-to-dqn).
- **Greedy policies converge before values do.** Value iteration usually finds the optimal *policy* long before the value change drops below tolerance. If only the policy matters, a looser stopping rule is often enough.
- **Scale.** Exact dynamic programming needs the full model and touches every state. Its cost is polynomial in $\lvert \mathcal{S} \rvert$, but $\lvert \mathcal{S} \rvert$ itself is often exponential in the problem description (Bellman's "curse of dimensionality"). Approximate dynamic programming and RL exist to escape this [@bertsekas1996neuro].

## From planning to learning

Everything above assumes $p$ and $r$ are known. Reinforcement learning drops that assumption and replaces exact backups with **sampled** ones. Temporal-difference learning replaces $\sum_{s'} p(s' \mid s,a)\, V(s')$ with the single observed next state. Q-learning does the same for the optimality equation and converges to $q_*$ under standard step-size and exploration conditions [@watkins1992q]. The rest of this series follows that thread:

- [Multi-armed bandits](/content/posts/multi-armed-bandits) isolate the exploration problem in a one-state MDP.
- [From Q-learning to DQN](/content/posts/q-learning-to-dqn) turns the optimality equation into a deep learning loss.
- [Policy gradients, from REINFORCE to PPO](/content/posts/policy-gradients-reinforce-to-ppo) optimize $v_\pi$ directly in policy space.
- [RL for combinatorial optimization](/content/posts/rl-for-combinatorial-optimization) applies all of this to routing and scheduling.

## Key takeaways

- An MDP is $(\mathcal{S}, \mathcal{A}, p, r, \gamma)$. "Markov" is a property of the state you choose, and $\gamma < 1$ keeps returns bounded.
- The return recursion $G_t = R_{t+1} + \gamma G_{t+1}$, together with the Markov property, yields the **Bellman expectation equation**. For a fixed policy it is a linear system, $v_\pi = (I - \gamma P_\pi)^{-1} r_\pi$.
- The **Bellman optimality equation** replaces the policy average with a max. It is nonlinear but has a unique solution $v_*$, and any greedy policy with respect to $q_*$ is optimal.
- The Bellman optimality operator is a **$\gamma$-contraction in the sup norm**. Banach's theorem then gives existence, uniqueness, geometric convergence of value iteration and the stopping bound $\lVert V_{k+1} - v_* \rVert_\infty \le \tfrac{\gamma}{1-\gamma} \lVert V_{k+1} - V_k \rVert_\infty$.
- **Policy iteration** relies on monotonicity and the policy improvement theorem. It terminates in finitely many, usually very few, iterations.
- With function approximation the contraction can be lost. That single fact explains much of the engineering in deep RL.

## Further reading

- Sutton and Barto, *Reinforcement Learning: An Introduction*, 2nd ed., chapters 3–4. Free online and the standard entry point [@sutton2018reinforcement].
- Puterman, *Markov Decision Processes*. The rigorous reference for optimality criteria, existence of deterministic optimal policies and modified policy iteration [@puterman1994markov].
- Bertsekas and Tsitsiklis, *Neuro-Dynamic Programming*. Contraction and monotonicity arguments carried over to approximate methods [@bertsekas1996neuro].
- Szepesvári, *Algorithms for Reinforcement Learning*. A compact, free monograph bridging dynamic programming and RL [@szepesvari2010algorithms].
- Howard, *Dynamic Programming and Markov Processes*. The original presentation of policy iteration [@howard1960dynamic].
- On this site: [the earlier textbook notes](/content/posts/Notes_on_RL_an_Introduction), the [ML/RL/OR glossary](/content/posts/ml-rl-or-glossary) and the [learning path](/content/posts/learning-path-ml-rl-or).
