---
title: "Multi-Armed Bandits: Epsilon-Greedy, UCB and Thompson Sampling"
date: "2026-12-02"
category: "Reinforcement Learning"
tags: ["Reinforcement Learning", "Bandits", "Statistics"]
excerpt: "Regret, the exploration-exploitation trade-off and three classic answers to it: epsilon-greedy, UCB1 derived from Hoeffding's inequality, and Thompson sampling, measured against the Lai-Robbins lower bound with a reproducible NumPy simulation."
status: published
series: reinforcement-learning-foundations
seriesOrder: 2
bibliography: ["reinforcement-learning.bib"]
kind: explainer
difficulty: intro
---

## The simplest exploration problem

Suppose you must choose, again and again, among $K$ options whose payoffs are random and unknown. The options might be treatments in a trial, page layouts in an A/B test, or ads to show. Every choice yields a reward and also some information. If you always pick the option that looks best so far, you may never discover that another one is better. If you keep sampling everything, you waste choices on options you already know are poor. This tension is the **exploration–exploitation trade-off**, and the multi-armed bandit is its cleanest model.

The problem is old. Thompson's 1933 paper asked how likely it is that one unknown success probability exceeds another, given samples from both. It suggested allocating further trials according to that probability [@thompson1933likelihood]. Robbins formalized sequential allocation as a problem in the design of experiments [@robbins1952some]. Lai and Robbins later proved a lower bound that every reasonable strategy must pay [@lai1985asymptotically].

Within this series, a bandit is a Markov decision process with a single state (see the [post on MDPs and the Bellman equations](/content/posts/mdps-and-bellman-equations)). There are no state transitions to plan through, so all the difficulty is in learning the rewards. Exploration is the hard part of full RL too, and the ideas below reappear there. DQN explores with $\varepsilon$-greedy ([notes on DQN](/content/posts/q-learning-to-dqn)), and optimism and posterior sampling both have MDP analogues. The standard modern reference is Lattimore and Szepesvári's book, which is freely available online [@lattimore2020bandit].

## Setup and regret

> [!DEFINITION]
> A **stochastic $K$-armed bandit** has arms $i \in \{1, \dots, K\}$ with unknown reward distributions $\nu_i$ on $[0, 1]$ and means $\mu_i$. At each round $t = 1, \dots, T$ a policy chooses an arm $A_t$ based on past observations and receives a reward $X_t \sim \nu_{A_t}$, independent of everything else given $A_t$.

Let $\mu^* = \max_i \mu_i$ be the best mean and $\Delta_i = \mu^* - \mu_i \ge 0$ the **gap** of arm $i$. A good policy should collect almost as much reward as one that always plays the best arm. The shortfall is the **(pseudo-)regret**:

$$
R_T = T \mu^* - \mathbb{E}\Big[ \sum_{t=1}^{T} \mu_{A_t} \Big].
$$

Write $N_i(T) = \sum_{t=1}^{T} \mathbf{1}\{A_t = i\}$ for the number of pulls of arm $i$. Since $\sum_i N_i(T) = T$, the regret splits arm by arm:

$$
\begin{aligned}
R_T &= \mathbb{E}\Big[ \sum_{t=1}^{T} (\mu^* - \mu_{A_t}) \Big]
     = \mathbb{E}\Big[ \sum_{t=1}^{T} \sum_{i=1}^{K} \mathbf{1}\{A_t = i\}\, \Delta_i \Big] \\
    &= \sum_{i=1}^{K} \Delta_i\, \mathbb{E}\big[ N_i(T) \big].
\end{aligned}
$$

This **regret decomposition** is the workhorse of bandit analysis. To bound regret, bound how often each suboptimal arm is pulled. A policy with $R_T = o(T)$ has vanishing average regret. The interesting question is how slowly $R_T$ can grow: linearly, like $\sqrt{T}$, or like $\log T$.

## Greedy and epsilon-greedy

The **greedy** policy plays the arm with the highest empirical mean $\hat\mu_i$. It can fail permanently. If the best Bernoulli arm returns 0 on its first pull while a mediocre arm returns 1, greedy may never touch the best arm again. Its regret is then linear in $T$ with positive probability.

**$\varepsilon$-greedy** fixes this crudely. With probability $\varepsilon$ it pulls an arm uniformly at random, and otherwise it plays greedily. Every arm is then sampled infinitely often, so the estimates converge. The price is easy to derive. Random exploration alone pulls each arm at least $\varepsilon T / K$ times in expectation, so

$$
R_T = \sum_i \Delta_i\, \mathbb{E}[N_i(T)] \;\ge\; \sum_i \Delta_i \frac{\varepsilon T}{K} = \frac{\varepsilon}{K} \Big( \sum_i \Delta_i \Big) T .
$$

With a constant $\varepsilon$ the regret is **linear**. Auer, Cesa-Bianchi and Fischer note this explicitly. They show that letting the exploration probability decay like $1/t$ gives logarithmic regret, provided the schedule is tuned with a lower bound on the smallest gap [@auer2002finite]. In their experiments, a well-tuned decaying $\varepsilon$-greedy performed almost always best, but its performance degraded rapidly when mistuned [@auer2002finite]. That sensitivity is the method's real weakness. It explores blindly, spending as much on obviously bad arms as on promising ones.

## Optimism in the face of uncertainty: UCB1 from Hoeffding

A smarter idea is to explore where the data still *allow* an arm to be good. Construct an upper confidence bound $U_i(t)$ that is very likely to exceed $\mu_i$, then play the arm with the largest bound. Two things can happen. Either that arm really is good, in which case playing it costs little, or its bound is loose because it has been sampled rarely, in which case playing it tightens the bound. Both outcomes are useful.

The confidence bound comes from a concentration inequality.

> [!THEOREM]
> **Hoeffding's inequality** [@hoeffding1963probability]. Let $Y_1, \dots, Y_s$ be independent random variables in $[0, 1]$ with mean $\mu$, and let $\bar Y_s = \frac{1}{s} \sum_{j=1}^{s} Y_j$. Then for every $\epsilon > 0$,
> $$
> \Pr\big( \bar Y_s \le \mu - \epsilon \big) \le e^{-2 s \epsilon^2}, \qquad \Pr\big( \bar Y_s \ge \mu + \epsilon \big) \le e^{-2 s \epsilon^2}.
> $$

**Deriving the index.** Suppose arm $i$ has been pulled $s$ times by round $t$. We want a bonus $c_{t,s}$ such that $\mu_i \le \hat\mu_{i,s} + c_{t,s}$ fails with probability at most $t^{-4}$. The exponent 4 is the choice made in the UCB1 analysis; it makes a union bound summable later. Set the Hoeffding tail equal to that target and solve:

$$
\begin{aligned}
e^{-2 s c_{t,s}^2} &= t^{-4} \\
2 s\, c_{t,s}^2 &= 4 \ln t \\
c_{t,s} &= \sqrt{\frac{2 \ln t}{s}} .
\end{aligned}
$$

> [!DEFINITION]
> **UCB1** [@auer2002finite]. Pull each arm once. Then at round $t$ play
> $$
> A_t \in \operatorname*{arg\,max}_{i} \Big( \hat\mu_i(t-1) + \sqrt{\frac{2 \ln t}{N_i(t-1)}} \Big).
> $$

The bonus shrinks like $1/\sqrt{N_i}$ as an arm is sampled and grows slowly, like $\sqrt{\ln t}$, for an arm that is neglected. No arm is ever abandoned forever, and a clearly bad arm is revisited only logarithmically often.

**Why the regret is logarithmic (proof sketch).** Fix a suboptimal arm $i$. If UCB1 plays $i$ at round $t$, its index beat the optimal arm's index. Then at least one of three things is true:

1. the optimal arm's index underestimates its mean: $\hat\mu^* + c_{t, N^*} \le \mu^*$;
2. arm $i$'s empirical mean overestimates its mean: $\hat\mu_i > \mu_i + c_{t, N_i}$;
3. arm $i$ is still under-sampled, so its bonus is larger than half its gap: $c_{t, N_i} > \Delta_i / 2$.

If all three were false, we would get $\hat\mu^* + c_{t,N^*} > \mu^* = \mu_i + \Delta_i \ge \mu_i + 2c_{t,N_i} \ge \hat\mu_i + c_{t,N_i}$, so arm $i$ would *not* have been chosen. Condition 3 can be inverted:

$$
\sqrt{\frac{2 \ln t}{N_i}} \le \frac{\Delta_i}{2} \iff N_i \ge \frac{8 \ln t}{\Delta_i^2}.
$$

So once arm $i$ has about $8 \ln T / \Delta_i^2$ pulls, it is chosen again only when event 1 or 2 occurs. By the choice of bonus, each occurs with probability at most $t^{-4}$ for any fixed pair of sample counts. A union bound over the at most $t^2$ pairs gives $2t^{-2}$ per round, and $\sum_t 2 t^{-2} = \pi^2/3$. Hence $\mathbb{E}[N_i(T)] \le 8 \ln T / \Delta_i^2 + 1 + \pi^2/3$. Plugging this into the regret decomposition gives Theorem 1 of Auer et al. [@auer2002finite]:

$$
R_T \;\le\; 8 \sum_{i : \Delta_i > 0} \frac{\ln T}{\Delta_i} \;+\; \Big( 1 + \frac{\pi^2}{3} \Big) \sum_{j=1}^{K} \Delta_j .
$$

The bound holds for **every** $T$, not just asymptotically, and for any reward distributions supported on $[0, 1]$. Bubeck and Cesa-Bianchi present the same three-event argument for a family of "$\alpha$-UCB" bonuses [@bubeck2012regret]. Two caveats are worth knowing. The bound becomes vacuous as a gap $\Delta_i \to 0$, and the distribution-free worst case is of order $\sqrt{TK \ln T}$. A minimax lower bound of order $\sqrt{TK}$ holds, and modified indices can remove the extra logarithm [@bubeck2012regret].

## Thompson sampling

Thompson's 1933 rule is Bayesian [@thompson1933likelihood]. Keep a posterior over each arm's mean, draw one sample from each posterior, and play the arm whose sample is largest. Equivalently, play each arm with the posterior probability that it is the best one, a principle called **probability matching**.

For Bernoulli rewards the posterior is available in closed form. Start from a $\mathrm{Beta}(\alpha, \beta)$ prior on $\mu_i$ and observe $S_i$ successes in $N_i$ pulls. Bayes' rule multiplies the prior density by the Bernoulli likelihood:

$$
\begin{aligned}
p(\mu_i \mid \text{data}) &\propto \underbrace{\mu_i^{S_i} (1 - \mu_i)^{N_i - S_i}}_{\text{likelihood}} \cdot \underbrace{\mu_i^{\alpha - 1} (1 - \mu_i)^{\beta - 1}}_{\text{prior}} \\
&= \mu_i^{(\alpha + S_i) - 1} (1 - \mu_i)^{(\beta + N_i - S_i) - 1},
\end{aligned}
$$

which is the kernel of $\mathrm{Beta}(\alpha + S_i,\ \beta + N_i - S_i)$. The Beta family is **conjugate** to the Bernoulli, so Thompson sampling reduces to two counters per arm and one Beta draw per arm per round.

Thompson sampling explores in proportion to uncertainty, much like UCB. An arm with a wide posterior occasionally produces a high sample and gets tried. An arm whose posterior is concentrated well below the leader's almost never does. Unlike UCB1, it is **randomized**, which helps when feedback is delayed or arrives in batches. A deterministic index would choose the same arm for a whole batch. Agrawal and Goyal list small regret under delayed feedback among its attractive properties [@agrawal2012analysis].

The theory arrived long after the algorithm. Agrawal and Goyal gave the first logarithmic regret bound for Thompson sampling [@agrawal2012analysis]. Kaufmann, Korda and Munos showed that for Bernoulli rewards it matches the Lai–Robbins lower bound below, which answered an optimality question that had been open since 1933 [@kaufmann2012thompson]. On the empirical side, Chapelle and Li evaluated it on simulated and real data, found it highly competitive, and argued that it should be a standard baseline [@chapelle2011empirical]. The tutorial by Russo et al. covers extensions to structured problems [@russo2018tutorial].

## How well can anyone do? The Lai–Robbins bound

Call a policy **consistent** if, on every Bernoulli bandit, it pulls each suboptimal arm only $o(T^a)$ times in expectation for every $a > 0$. This excludes policies that do well on one instance by ignoring the others, such as "always pull arm 1".

> [!THEOREM]
> **Lai–Robbins lower bound** [@lai1985asymptotically], in the form given by Bubeck and Cesa-Bianchi [@bubeck2012regret]. For every consistent policy and every Bernoulli bandit,
> $$
> \liminf_{T \to \infty} \frac{R_T}{\ln T} \;\ge\; \sum_{i : \Delta_i > 0} \frac{\Delta_i}{\mathrm{kl}(\mu_i, \mu^*)}, \qquad \mathrm{kl}(p, q) = p \ln \frac{p}{q} + (1 - p) \ln \frac{1 - p}{1 - q}.
> $$

The intuition is a change-of-measure argument. To be sure that arm $i$ is not secretly the best, a policy must collect enough samples to distinguish $\mu_i$ from a slightly raised value above $\mu^*$. Information accumulates at rate $\mathrm{kl}(\mu_i, \mu^*)$ per pull, so about $\ln T / \mathrm{kl}(\mu_i, \mu^*)$ pulls are needed, each costing $\Delta_i$.

**Comparing to UCB1.** Pinsker's inequality gives $\mathrm{kl}(p, q) \ge 2 (p - q)^2$, so each term of the lower bound is at most $\Delta_i / (2 \Delta_i^2) = 1/(2\Delta_i)$. UCB1's guarantee has $8/\Delta_i$ in the same place. It is logarithmic, the right *rate*, but its constant can be far from optimal. Auer et al. point this out themselves [@auer2002finite]. Replacing the Hoeffding bonus with a KL-based confidence bound gives **KL-UCB**, which attains the Lai–Robbins constant for Bernoulli rewards [@garivier2011klucb].

> [!WARNING]
> The bound is **asymptotic**. It constrains the limit of $R_T / \ln T$, not the regret at any particular horizon. Consistency is itself an asymptotic notion, so it cannot support a lower bound at a fixed $T$. Lattimore and Szepesvári explain this and develop finite-time versions [@lattimore2020bandit]. With small gaps, finite-horizon regret can sit well below the curve $c \ln T$, as the simulation below shows.

## A reproducible comparison

The script compares the three policies on an **illustrative** four-armed Bernoulli bandit with means $(0.50, 0.45, 0.40, 0.30)$, chosen by hand rather than taken from any dataset. It averages 200 independent runs, with a fixed seed so the numbers reproduce.

```python
import numpy as np

mu = np.array([0.50, 0.45, 0.40, 0.30])        # Bernoulli arm means (illustrative)
K, T, runs = len(mu), 100_000, 200
gap = mu.max() - mu                             # Delta_i
checkpoints = [1_000, 10_000, 100_000]

def run(policy, seed):
    rng = np.random.default_rng(seed)
    n = np.zeros((runs, K)); s = np.zeros((runs, K))  # pulls and successes
    regret, out = np.zeros(runs), {}
    for t in range(1, T + 1):
        if policy == "eps-greedy":                       # epsilon = 0.1
            explore = rng.random(runs) < 0.1
            means = np.where(n > 0, s / np.maximum(n, 1), np.inf)
            a = np.where(explore, rng.integers(0, K, runs), means.argmax(1))
        elif policy == "ucb1":                           # play each arm once first
            bonus = np.sqrt(2 * np.log(t) / np.maximum(n, 1))
            idx = np.where(n > 0, s / np.maximum(n, 1) + bonus, np.inf)
            a = idx.argmax(1)
        else:                                            # Thompson, Beta(1,1) prior
            a = rng.beta(s + 1, n - s + 1).argmax(1)
        r = rng.random(runs) < mu[a]
        n[np.arange(runs), a] += 1; s[np.arange(runs), a] += r
        regret += gap[a]                                 # pseudo-regret
        if t in checkpoints:
            out[t] = regret.mean()
    return out

def kl(p, q):
    return p * np.log(p / q) + (1 - p) * np.log((1 - p) / (1 - q))

for policy in ["eps-greedy", "ucb1", "thompson"]:
    res = run(policy, seed=7)
    print(f"{policy:>10}: " + "  ".join(f"R({t})={res[t]:6.0f}" for t in checkpoints))

c_lr = sum(gap[i] / kl(mu[i], mu.max()) for i in range(K) if gap[i] > 0)
c_ucb = sum(8 / gap[i] for i in range(K) if gap[i] > 0)
for t in checkpoints:
    print(f"T={t:>6}: Lai-Robbins c*ln T = {c_lr*np.log(t):5.0f}, "
          f"UCB1 bound 8*sum(1/gap)*ln T = {c_ucb*np.log(t):5.0f}")
```

Output (NumPy 2.3, about 20 seconds on a laptop CPU):

```text
eps-greedy: R(1000)=    26  R(10000)=   137  R(100000)=   931
      ucb1: R(1000)=    51  R(10000)=   231  R(100000)=   539
  thompson: R(1000)=    27  R(10000)=    61  R(100000)=    94
T=  1000: Lai-Robbins c*ln T =   120, UCB1 bound 8*sum(1/gap)*ln T =  1934
T= 10000: Lai-Robbins c*ln T =   160, UCB1 bound 8*sum(1/gap)*ln T =  2579
T=100000: Lai-Robbins c*ln T =   200, UCB1 bound 8*sum(1/gap)*ln T =  3224
```

Reading the numbers against the theory:

- **$\varepsilon$-greedy is linear.** From $10^4$ to $10^5$ rounds its regret grows by about 794. The exploration-only lower bound derived earlier predicts at least $(0.1/4)(0.05 + 0.10 + 0.20) \times 90{,}000 \approx 788$ over the same stretch, so almost all of its late regret is the cost of blind exploration.
- **UCB1 is logarithmic but conservative.** Its regret grows far more slowly than $\varepsilon$-greedy's, but it overtakes $\varepsilon$-greedy only somewhere between $10^4$ and $10^5$ rounds. Its worst-case guarantee, the last column, is roughly six times larger than what it actually incurs here.
- **Thompson sampling wins by a wide margin** on this instance, consistent with its asymptotic optimality for Bernoulli arms.
- **Thompson sampling is below the Lai–Robbins curve.** This does not contradict the theorem. The bound is a statement about $\lim R_T / \ln T$, and with a gap as small as $0.05$ the asymptotic regime arrives late.

One instance and one seed prove nothing in general. The point is the qualitative shape (linear, logarithmic, near-optimal), which matches the theory.

## Try it interactively

The demo below runs the same three policies side by side with live regret curves. If it lets you change the arm means or $\varepsilon$, two experiments are worth trying. First, move two arm means close together and watch every method slow down, since the regret terms scale like $1/\Delta$ or $\Delta/\mathrm{kl}$. Second, raise $\varepsilon$ and watch the $\varepsilon$-greedy curve tilt into a straight line.

::demo{id="bandit-rl"}

## Pitfalls in practice

- **Bounded rewards are an assumption.** UCB1's bonus is calibrated for rewards in $[0, 1]$. Rescale your rewards, or use a bonus that matches their actual tail behaviour, or the confidence bounds are meaningless.
- **Stationarity is an assumption too.** If click-through rates drift, every method above eventually trusts stale estimates. Sliding windows, discounting and change detection exist for this, at a cost in regret.
- **Regret is not identification.** Minimizing cumulative regret and identifying the best arm with confidence ("pure exploration") are different objectives with different optimal algorithms [@lattimore2020bandit]. An A/B test whose goal is a decision may want the latter.
- **Adaptive data complicates inference.** Because arms are sampled depending on past outcomes, textbook confidence intervals for the arms' means computed after the fact are not automatically valid.
- **Thompson sampling depends on the prior and the model.** A badly misspecified likelihood or an overconfident prior can stall exploration. For non-conjugate models, posterior sampling may need approximations.
- **Tuning hides in "parameter-free" methods.** $\varepsilon$-greedy has $\varepsilon$ and its schedule. UCB variants have the bonus scale. Auer et al. report that their variance-aware *UCB1-Tuned* performed substantially better than UCB1 in their experiments, though they could not prove a bound for it [@auer2002finite].

## Beyond the basic bandit

Many important problems are bandits with extra structure. In **contextual bandits** the best arm depends on observed features, as in personalized recommendation. Linear and kernel bandits share information across arms. Adversarial bandits drop the stochastic assumption entirely and have their own algorithms [@bubeck2012regret]. With states and transitions you are back to full reinforcement learning, where exploration bonuses and posterior sampling reappear in more elaborate forms. Next in the series:

- [From Q-learning to DQN](/content/posts/q-learning-to-dqn): $\varepsilon$-greedy exploration inside a deep value-based agent.
- [Policy gradients, from REINFORCE to PPO](/content/posts/policy-gradients-reinforce-to-ppo): the softmax "gradient bandit" generalized to full MDPs.

## Key takeaways

- Regret decomposes as $R_T = \sum_i \Delta_i\, \mathbb{E}[N_i(T)]$, so every analysis reduces to counting pulls of suboptimal arms.
- Greedy can fail permanently. Constant-$\varepsilon$ exploration has regret at least $\frac{\varepsilon}{K} \sum_i \Delta_i \cdot T$, which is linear. A decaying schedule fixes the rate but is sensitive to tuning.
- **UCB1** comes from Hoeffding's inequality, with bonus $\sqrt{2 \ln t / N_i}$. It guarantees $R_T \le 8 \sum_i \ln T / \Delta_i + O(1)$ at every horizon.
- **Thompson sampling** samples from Beta posteriors and plays the best sample. It is simple, randomized and asymptotically optimal for Bernoulli arms.
- **Lai–Robbins**: consistent policies must pay $\sum_i \Delta_i / \mathrm{kl}(\mu_i, \mu^*)$ per unit of $\ln T$ asymptotically. KL-UCB and Thompson sampling attain this constant for Bernoulli arms. UCB1 has the right rate but a worse constant.

## Further reading

- Lattimore and Szepesvári, *Bandit Algorithms*. The comprehensive modern text, free as a PDF [@lattimore2020bandit].
- Bubeck and Cesa-Bianchi, *Regret Analysis of Stochastic and Nonstochastic Multi-armed Bandit Problems*. A compact survey with clean proofs [@bubeck2012regret].
- Auer, Cesa-Bianchi and Fischer (2002), the UCB1 paper, including the $\varepsilon_n$-greedy analysis and experiments [@auer2002finite].
- Russo et al., *A Tutorial on Thompson Sampling* [@russo2018tutorial].
- Sutton and Barto, chapter 2, for the RL-flavoured view: incremental updates, optimistic initial values and gradient bandits [@sutton2018reinforcement].
- On this site: the [MDP foundations](/content/posts/mdps-and-bellman-equations), the [glossary](/content/posts/ml-rl-or-glossary) and the earlier [textbook notes](/content/posts/Notes_on_RL_an_Introduction).
