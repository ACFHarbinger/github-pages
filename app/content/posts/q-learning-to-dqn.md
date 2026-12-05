---
title: "From Q-Learning to DQN: Notes on Mnih et al. (2015)"
date: "2026-12-02"
category: "Reinforcement Learning"
tags: ["Reinforcement Learning", "Deep Learning", "Paper Notes"]
excerpt: "Paper notes on the Nature DQN paper: tabular Q-learning and its convergence conditions, the deadly triad, why experience replay and target networks help, and the Double, Dueling and Rainbow extensions, with runnable NumPy experiments."
status: published
series: reinforcement-learning-foundations
seriesOrder: 3
bibliography: ["reinforcement-learning.bib"]
kind: paper-notes
difficulty: intermediate
---

## Why this paper matters

The 2015 Nature paper by Mnih et al., *Human-level control through deep reinforcement learning* [@mnih2015human], is where deep reinforcement learning became mainstream. Its abstract reports that a single agent, given only screen pixels and the game score, reached "a level comparable to that of a professional human games tester across a set of 49 games, using the same algorithm, network architecture and hyperparameters". The algorithm, the **deep Q-network (DQN)**, is not new in spirit. It is Watkins' 1989 Q-learning [@watkins1992q] with a convolutional network as the function approximator. What the paper contributes is a set of stabilizing devices that made that combination train reliably at scale.

These notes reconstruct the path. They start from tabular Q-learning and the conditions under which it provably converges. They then explain why naive deep Q-learning is unstable (the *deadly triad*), describe what DQN does about it, and summarize three follow-ups: Double DQN, the dueling architecture and Rainbow. The prerequisite is the Bellman optimality equation, derived in the previous post of this series, [Markov decision processes and the Bellman equations](/content/posts/mdps-and-bellman-equations).

## Notation

We work with a discounted MDP $(\mathcal{S}, \mathcal{A}, P, r, \gamma)$ with discount $\gamma \in [0, 1)$. The optimal action-value function $Q^*(s, a)$ is the expected discounted return from taking action $a$ in state $s$ and acting optimally afterwards. It is the unique fixed point of the Bellman optimality operator $\mathcal{T}$:

$$
(\mathcal{T} Q)(s, a) = \mathbb{E}_{s' \sim P(\cdot \mid s, a)} \Big[ r(s, a, s') + \gamma \max_{a'} Q(s', a') \Big], \qquad Q^* = \mathcal{T} Q^* .
$$

$\mathcal{T}$ is a $\gamma$-contraction in the sup norm, so repeated application converges to $Q^*$ from any start. A greedy policy $\pi(s) \in \arg\max_a Q^*(s, a)$ is optimal [@sutton2018reinforcement].

## Tabular Q-learning

Applying $\mathcal{T}$ exactly requires the transition model. Q-learning replaces the expectation with a single sampled transition $(s, a, r, s')$ and takes a small step toward the sampled target.

> [!DEFINITION]
> **Q-learning** [@watkins1992q]. After observing $(s_t, a_t, r_{t+1}, s_{t+1})$, update only the visited entry:
> $$
> Q(s_t, a_t) \leftarrow Q(s_t, a_t) + \alpha_t \Big[ \underbrace{r_{t+1} + \gamma \max_{a'} Q(s_{t+1}, a')}_{\text{TD target } y_t} - Q(s_t, a_t) \Big].
> $$
> The bracketed quantity is the **temporal-difference (TD) error** $\delta_t$.

Two properties matter for everything that follows.

1. **Q-learning is off-policy.** The target uses $\max_{a'}$, the greedy action, whatever action the agent actually takes next. The agent can therefore behave with an exploratory policy (say $\varepsilon$-greedy) while learning about the greedy one.
2. **Q-learning bootstraps.** The target contains the current estimate $Q(s_{t+1}, \cdot)$. It is a guess built on a guess.

### Why it converges in the tabular case

Write the update as a stochastic approximation of the fixed-point iteration. Let $\mathcal{F}_t$ be the history up to time $t$. Conditional on $(s_t, a_t)$, the target is an unbiased sample of the operator applied to the current table:

$$
\begin{aligned}
\mathbb{E}\big[ y_t \mid \mathcal{F}_t, s_t, a_t \big]
&= \mathbb{E}_{s'} \Big[ r(s_t, a_t, s') + \gamma \max_{a'} Q_t(s', a') \Big] \\
&= (\mathcal{T} Q_t)(s_t, a_t).
\end{aligned}
$$

So $Q_{t+1}(s_t, a_t) = (1 - \alpha_t) Q_t(s_t, a_t) + \alpha_t \big[ (\mathcal{T} Q_t)(s_t, a_t) + w_t \big]$ with zero-mean noise $w_t = y_t - (\mathcal{T} Q_t)(s_t, a_t)$. This has the form of a noisy, asynchronous version of value iteration. Because $\mathcal{T}$ is a contraction, standard stochastic-approximation arguments give convergence.

> [!THEOREM]
> **Convergence of Q-learning** [@watkins1992q]. In a finite MDP with bounded rewards, if every state-action pair is updated infinitely often and the step sizes for each pair satisfy
> $$
> \sum_{t} \alpha_t(s, a) = \infty, \qquad \sum_{t} \alpha_t(s, a)^2 < \infty,
> $$
> then $Q_t \to Q^*$ with probability 1.

The first condition lets the iterates travel arbitrarily far, and the second makes the noise average out. Note what the theorem does *not* require: no particular behaviour policy, only that it keeps visiting everything. That is the formal content of "off-policy".

### The maximization bias

Even in the tabular case Q-learning has a systematic bias. Suppose the estimates $\hat Q(s', a')$ are unbiased but noisy. The max is a convex function, so Jensen's inequality gives

$$
\mathbb{E}\Big[ \max_{a'} \hat Q(s', a') \Big] \;\ge\; \max_{a'} \mathbb{E}\big[ \hat Q(s', a') \big] = \max_{a'} Q(s', a'),
$$

and the inequality is strict whenever the noise can change which action looks best. The target is biased upward, and bootstrapping propagates the bias backwards. Van Hasselt's **Double Q-learning** removes it by keeping two tables. One table *selects* the maximizing action and the other *evaluates* it, so selection noise and evaluation noise are independent [@vanhasselt2010double]:

$$
y_t = r_{t+1} + \gamma\, Q^{B}\Big(s_{t+1}, \arg\max_{a'} Q^{A}(s_{t+1}, a')\Big),
$$

with the roles of $A$ and $B$ swapped at random on each update.

The snippet below re-implements Sutton and Barto's Example 6.7 [@sutton2018reinforcement]. From state A, "right" ends the episode with reward 0. "Left" leads to state B, which has many actions (ten in our version) that all end the episode with reward drawn from $\mathcal{N}(-0.1, 1)$. Going left is worse in expectation, so with $\varepsilon = 0.1$ an optimal agent goes left only 5% of the time.

```python title="maximization_bias.py"
import numpy as np

# Maximization bias (Sutton & Barto, Example 6.7). From A: "right" ends with
# reward 0; "left" moves to B (reward 0). From B: 10 actions, each ending with
# reward ~ N(-0.1, 1). The optimal policy in A is "right".
N_B, ALPHA, EPS, GAMMA = 10, 0.1, 0.1, 1.0

def eps_greedy(q, rng):
    if rng.random() < EPS:
        return int(rng.integers(len(q)))
    return int(rng.choice(np.flatnonzero(q == q.max())))   # random tie-break

def run(double, episodes, rng):
    QA = [np.zeros(2), np.zeros(2)]          # A: 0 = left, 1 = right
    QB = [np.zeros(N_B), np.zeros(N_B)]
    left = np.zeros(episodes)
    for ep in range(episodes):
        a = eps_greedy(QA[0] + QA[1] if double else QA[0], rng)
        left[ep] = (a == 0)
        i = int(rng.integers(2)) if double else 0   # which table to update
        j = 1 - i if double else 0                  # which table evaluates
        if a == 1:                                  # right: terminal, r = 0
            QA[i][1] += ALPHA * (0.0 - QA[i][1])
            continue
        # left: r = 0, next state B. Bootstrapped target:
        if double:   # select with Q_i, evaluate with Q_j
            target = GAMMA * QB[j][np.argmax(QB[i])]
        else:        # select and evaluate with the same table
            target = GAMMA * QB[0].max()
        QA[i][0] += ALPHA * (target - QA[i][0])
        b = eps_greedy(QB[0] + QB[1] if double else QB[0], rng)
        r = rng.normal(-0.1, 1.0)
        i = int(rng.integers(2)) if double else 0
        QB[i][b] += ALPHA * (r - QB[i][b])          # terminal after B
    return left

rng = np.random.default_rng(0)
runs, episodes = 2000, 300
for name, dbl in [("Q-learning", False), ("Double Q-learning", True)]:
    L = np.mean([run(dbl, episodes, rng) for _ in range(runs)], axis=0)
    print(f"{name:18s} P(left) at episodes 10/50/300: "
          f"{L[9]:.2f} {L[49]:.2f} {L[-1]:.2f}  (optimal: {EPS/2:.2f})")

# The same bias in one line: E[max of noisy unbiased estimates] > max of truths.
noisy = rng.normal(0.0, 1.0, size=(100_000, N_B))
print(f"E[max_a Qhat(a)] with all true values 0: {noisy.max(axis=1).mean():.3f}")
```

Output (averaged over 2,000 independent runs):

```text
Q-learning         P(left) at episodes 10/50/300: 0.87 0.83 0.12  (optimal: 0.05)
Double Q-learning  P(left) at episodes 10/50/300: 0.47 0.16 0.07  (optimal: 0.05)
E[max_a Qhat(a)] with all true values 0: 1.536
```

Early on, Q-learning goes left far more often than chance, because the max over ten noisy estimates in B looks attractive. Double Q-learning approaches the optimal rate much sooner. The last line isolates the effect: ten estimates of a true value of zero with unit noise have a maximum whose expectation is about $1.5$.

## The deadly triad

Tabular methods do not scale to Atari, whose states are raw images. The natural move is to parameterize $Q(s, a; \theta)$ with a network and do stochastic gradient descent on the squared TD error, treating the target as a constant ("semi-gradient"):

$$
\theta \leftarrow \theta + \alpha \big( y_t - Q(s_t, a_t; \theta) \big) \nabla_\theta Q(s_t, a_t; \theta), \qquad y_t = r_{t+1} + \gamma \max_{a'} Q(s_{t+1}, a'; \theta).
$$

This loses the guarantees. Sutton and Barto name the culprit the **deadly triad**: when *function approximation*, *bootstrapping* and *off-policy* training are combined, value estimates can diverge [@sutton2018reinforcement, ch. 11]. Each pair alone is usually fine. Linear TD with on-policy sampling converges [@tsitsiklis1997analysis], and Monte Carlo targets do not bootstrap. Baird's counterexample shows that all three together can fail even when the true value function is exactly representable [@baird1995residual].

```python title="baird.py"
import numpy as np

# Baird's counterexample (Sutton & Barto, Example 11.1): 7 states, linear
# features, all rewards 0, so the true value function is v = 0 and w = 0
# represents it exactly. Behaviour policy b: "dashed" (to a uniformly random
# upper state 0..5) w.p. 6/7, "solid" (to the lower state 6) w.p. 1/7.
# Target policy pi: always "solid". Off-policy semi-gradient TD(0).
X = np.zeros((7, 8))
for s in range(6):
    X[s, s], X[s, 7] = 2.0, 1.0
X[6, 6], X[6, 7] = 1.0, 2.0
GAMMA, ALPHA = 0.99, 0.01

def run(steps, rng):
    w = np.array([1, 1, 1, 1, 1, 1, 10, 1], dtype=float)
    s = int(rng.integers(7))
    for _ in range(steps):
        solid = rng.random() < 1 / 7
        s2 = 6 if solid else int(rng.integers(6))
        rho = (1.0 / (1 / 7)) if solid else 0.0     # pi(a|s) / b(a|s)
        delta = 0.0 + GAMMA * X[s2] @ w - X[s] @ w  # reward is always 0
        w += ALPHA * rho * delta * X[s]             # semi-gradient step
        s = s2
    return w

rng = np.random.default_rng(1)
for steps in [0, 100, 1000, 5000]:
    w = run(steps, rng)
    print(f"steps={steps:5d}  ||w|| = {np.linalg.norm(w):12.4g}  "
          f"max |v(s)| = {np.abs(X @ w).max():12.4g}")
```

```text
steps=    0  ||w|| =        10.34  max |v(s)| =           12
steps=  100  ||w|| =        14.79  max |v(s)| =        24.41
steps= 1000  ||w|| =        362.4  max |v(s)| =        560.4
steps= 5000  ||w|| =    5.811e+06  max |v(s)| =    8.915e+06
```

Every reward is zero and $w = 0$ is a perfect solution, yet the weights blow up. The mechanism is that the update distribution (the behaviour policy's) does not match the target policy's, so the expected update matrix is not negative definite. A step that lowers the error at the sampled state raises the shared weight $w_8$, and that raises the target everywhere else [@sutton2018reinforcement, ch. 11].

> [!WARNING]
> DQN does not escape the triad. It still uses a neural network, one-step bootstrapped targets and off-policy data from a replay buffer. The stabilizers below make divergence rarer in practice; they do not restore a convergence guarantee. Van Hasselt et al. study how the triad shows up in DQN-style agents empirically [@vanhasselt2018deadly].

## What DQN does

The Nature paper's Algorithm 1 combines Q-learning with two devices. Experience replay was not invented there; it dates back at least to Lin [@lin1992self]. The periodically updated target network is presented as part of the paper's new Q-learning variant, and it is the main algorithmic change from the 2013 workshop version (see the note below). The paper also showed that the combination, with a convolutional network, worked end to end on a large benchmark.

### Experience replay

Transitions $(s_t, a_t, r_{t+1}, s_{t+1})$ go into a buffer $\mathcal{D}$ holding the most recent $N$ frames, and each gradient step uses a minibatch sampled uniformly from it. This has three effects. Consecutive frames are highly correlated, and sampling across many episodes breaks those correlations, making the minibatch closer to i.i.d. Each transition is reused in many updates, which improves data efficiency. And the data distribution averages over many past policies, which damps feedback loops in which the current network shapes its own next training batch.

### Target network

The bootstrapped target uses a separate copy of the parameters, $\theta^-$, that is overwritten with $\theta$ only every $C$ updates. DQN minimizes

$$
\mathcal{L}(\theta) = \mathbb{E}_{(s, a, r, s') \sim U(\mathcal{D})} \Big[ \big( \underbrace{r + \gamma \max_{a'} Q(s', a'; \theta^-)}_{y} - Q(s, a; \theta) \big)^2 \Big],
$$

and between synchronizations its gradient is

$$
\nabla_\theta \mathcal{L}(\theta) = -2\, \mathbb{E} \Big[ \big( y - Q(s, a; \theta) \big) \nabla_\theta Q(s, a; \theta) \Big],
$$

because $y$ does not depend on $\theta$. For $C$ steps, then, DQN solves an ordinary regression problem with fixed labels. Every $C$ steps the labels move. Read that way, the algorithm resembles approximate value iteration: each phase is an approximate application of $\mathcal{T}$ to the frozen $Q(\cdot; \theta^-)$. The paper also clips the TD error term to $[-1, 1]$, which amounts to a Huber loss and limits the size of any single update.

### Architecture and preprocessing

According to the paper's Figure 1, the input is an $84 \times 84 \times 4$ stack of the last four preprocessed frames. Stacking frames gives the network some velocity information, which a single frame lacks. Three convolutional layers are followed by two fully connected layers, with a rectifier nonlinearity after each hidden layer. The output layer has **one output per action**, so a single forward pass gives $Q(s, a)$ for every $a$ and the max in the target is cheap. Rewards are clipped to $\{-1, 0, +1\}$ so one learning rate works across games with very different score scales. The cost is that the agent cannot tell a small reward from a large one.

The hyperparameters, listed in Extended Data Table 1 of the paper, were shared across all games:

| Hyperparameter | Value |
| --- | --- |
| minibatch size | 32 |
| replay memory size | 1,000,000 frames |
| agent history length | 4 |
| target network update frequency $C$ | 10,000 parameter updates |
| discount $\gamma$ | 0.99 |
| action repeat (frame skip) | 4 |
| update frequency | every 4 actions |
| optimizer, learning rate | RMSProp, 0.00025 |
| $\varepsilon$ schedule | 1.0 to 0.1, linearly over the first 1,000,000 frames |
| replay start size | 50,000 frames of a uniform random policy |
| no-op max | 30 |

### Reported results and ablation

As reported by Mnih et al. [@mnih2015human], DQN outperformed the best previous reinforcement learning methods on 43 of the 49 games, which come from the Arcade Learning Environment [@bellemare2013arcade]. It scored more than 75% of the human tester's score on 29 of them. Performance is normalized as a percentage of the gap between a random policy and the human tester. The paper also reports an ablation on five games (Extended Data Table 3). Removing replay, the target network or both lowers the score in every case. Removing replay costs more than removing the target network on four of the five games, with Seaquest the exception. Its t-SNE visualizations show that the last hidden layer groups together screens with similar predicted value even when they look different.

The paper is equally clear about where DQN struggles. Games that need long-horizon planning or sparse-reward exploration, such as *Montezuma's Revenge*, remained near the random baseline. $\varepsilon$-greedy exploration rarely produces the long sequences of correct actions needed to see the first reward.

> [!NOTE]
> The 2013 workshop paper [@mnih2013playing] already had experience replay and a convolutional Q-network but **no separate target network**, and it used a smaller network on seven games. Comparing the two papers is a useful reminder of how much of the Nature result rests on stabilization engineering.

## Three follow-ups

### Double DQN

Van Hasselt, Guez and Silver show that DQN's max operator causes substantial overestimation on some Atari games. They carry the Double Q-learning idea over to DQN at almost no cost, using the online network to *select* and the target network to *evaluate* [@vanhasselt2016deep]:

$$
y^{\text{DDQN}} = r + \gamma\, Q\Big(s', \arg\max_{a'} Q(s', a'; \theta); \theta^-\Big).
$$

The two networks are not independent, so the bias is reduced rather than removed. The authors report that this lowers the observed overestimates and improves scores on several games [@vanhasselt2016deep].

### Dueling networks

Many states have a value that hardly depends on the action: when no enemy is near, every move is roughly equally good. Wang et al. split the network's head into a state-value stream $V(s)$ and an advantage stream $A(s, a)$ [@wang2016dueling]. The naive sum $V + A$ is not identifiable, since one can add a constant to $V$ and subtract it from $A$. The paper fixes this by centring the advantages:

$$
Q(s, a; \theta) = V(s; \theta) + \Big( A(s, a; \theta) - \frac{1}{|\mathcal{A}|} \sum_{a'} A(s, a'; \theta) \Big).
$$

Every update now trains $V(s)$, whichever action was sampled, so value information is shared across actions. As reported by the authors, this helps most when many actions have similar values [@wang2016dueling]. The change is purely architectural, and the learning rule stays the same.

### Rainbow

Hessel et al. combine six extensions in one agent [@hessel2018rainbow]:

1. Double Q-learning targets [@vanhasselt2016deep].
2. **Prioritized replay**: sample transition $i$ with probability $P(i) \propto p_i^{\alpha}$, where $p_i$ is its last absolute TD error plus a small constant, and correct the bias with importance weights $w_i = (N P(i))^{-\beta}$ [@schaul2016prioritized].
3. The dueling architecture [@wang2016dueling].
4. **Multi-step targets** $y = \sum_{k=0}^{n-1} \gamma^k r_{t+k+1} + \gamma^n \max_{a'} Q(s_{t+n}, a'; \theta^-)$, which propagate reward faster at the cost of some off-policy bias.
5. **Distributional RL** (C51), which learns the whole return distribution on a fixed support instead of its mean [@bellemare2017distributional].
6. **Noisy networks**, which replace $\varepsilon$-greedy with learned parametric noise in the weights.

The paper reports state-of-the-art Atari performance for the combination in both data efficiency and final score [@hessel2018rainbow]. Its ablation finds prioritized replay and multi-step returns the most important components; removing either hurts the most. One reading, which is our interpretation rather than a claim of the paper, is that several "independent" fixes address the same two bottlenecks: how fast reward information propagates through bootstrapping, and which data the network is trained on.

## Watch tabular Q-learning learn

The demo below runs tabular Q-learning, along with value iteration for reference, on an editable gridworld. Put the goal far from the start and watch how slowly reward information propagates backwards through the Q-table, one bootstrapped update at a time. Then compare the learned values with the value-iteration fixed point, which is the $Q^*$ these updates estimate. If the demo exposes the exploration rate, try lowering it and see how long the greedy policy takes to find a distant goal.

::demo{id="gridworld-rl"}

## Pitfalls

- **Treating the target as differentiable.** Back-propagating through $y$ (the "full gradient") gives a different algorithm, the residual-gradient method of Baird [@baird1995residual], with its own trade-offs. DQN deliberately stops the gradient at the target.
- **Terminal transitions.** For a terminal $s'$ the target is just $r$. Forgetting to mask the bootstrap term is a classic bug. Time-limit truncation is not true termination, and treating it as such biases values downward near the limit.
- **Evaluation protocol.** Atari numbers depend on frame skip, sticky actions, no-op starts, episode-end conventions and whether a life loss ends an episode. Scores from different protocols are not comparable, so check the conventions before comparing numbers across papers. The ALE paper describes the benchmark and its evaluation setup [@bellemare2013arcade].
- **Reward clipping changes the problem.** A clipped agent maximizes the number of reward events, not the score. That is usually close, but not always.
- **Overestimation is not just a curiosity.** Combined with bootstrapping it can feed on itself, which is one reason Double DQN targets are a common default in DQN implementations.
- **Replay makes the method off-policy even with $\varepsilon \to 0$.** Old transitions come from old policies. This is harmless for one-step Q-learning targets, but it matters for multi-step returns and for any on-policy method.

## Key takeaways

- Q-learning is a sampled, asynchronous version of value iteration on $Q$. In the tabular case it converges to $Q^*$ under Robbins–Monro step sizes and sufficient exploration.
- The max in the target is biased upward when estimates are noisy. Double Q-learning and Double DQN decouple selection from evaluation to reduce this bias.
- Function approximation, bootstrapping and off-policy data together (the deadly triad) can diverge even on trivial problems, as Baird's example shows.
- DQN's experience replay and periodically frozen target network turn unstable online Q-learning into a sequence of supervised regression problems. This works well in practice but carries no general convergence guarantee.
- Rainbow combines six improvements. Its ablation points to prioritized replay and multi-step returns as the largest contributors.
- Exploration remains the weak spot of value-based deep RL: sparse-reward games defeat $\varepsilon$-greedy.

## Further reading

- Mnih et al. (2015), the Nature paper, including Algorithm 1 and the Extended Data tables [@mnih2015human], and the 2013 workshop precursor [@mnih2013playing].
- Sutton and Barto, chapter 6 (Q-learning, maximization bias, Double Q-learning) and chapter 11 (the deadly triad and Baird's counterexample) [@sutton2018reinforcement].
- Watkins and Dayan (1992) for the convergence proof [@watkins1992q].
- Van Hasselt et al. on Double DQN [@vanhasselt2016deep], Wang et al. on dueling networks [@wang2016dueling], and Hessel et al. on Rainbow [@hessel2018rainbow].
- Next in this series: [policy gradients from REINFORCE to PPO](/content/posts/policy-gradients-reinforce-to-ppo), the other main family of deep RL algorithms. Value-based methods also reappear in [RL for combinatorial optimization](/content/posts/rl-for-combinatorial-optimization). For background, see the [MDP derivations](/content/posts/mdps-and-bellman-equations) and the earlier [notes on Sutton and Barto](/content/posts/Notes_on_RL_an_Introduction).
