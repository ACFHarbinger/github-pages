import type { DemoMeta } from '@/src/demos/types';
import type { RlId } from './ids';

/**
 * Copy for the `rl` unit's demos, shown on `/lab/<id>`. Plain data only
 * (no JSX, no component imports) so server components can import it.
 * References must be real, verifiable links (paper, book or official docs).
 */
const SUTTON_BARTO = {
  title: 'Sutton & Barto, Reinforcement Learning: An Introduction (2nd ed., 2018), free online edition',
  url: 'http://incompleteideas.net/book/the-book-2nd.html',
};

export const rlMeta: Partial<Record<RlId, DemoMeta>> = {
  'gridworld-rl': {
    about: [
      'A small Markov decision process: four moves, walls that block, a goal and a pit that end the episode, a living cost on every step, and a slip probability that sends the agent sideways. The default grid is the 4x3 world from Russell & Norvig; the cliff-style grid is a simplified take on Sutton & Barto\'s cliff walking in which cliff cells end the episode instead of resetting to the start.',
      'Value iteration applies the Bellman optimality backup V(s) ← maxₐ Σ p(s′|s,a)[r + γV(s′)] in place, one state or one full sweep at a time, until the largest change in a sweep drops below 10⁻⁴. Arrows show the greedy policy. Q-learning learns the same thing without knowing the model, from ε-greedy episodes, with the update Q(s,a) ← Q(s,a) + α[r + γ maxₐ′ Q(s′,a′) − Q(s,a)].',
      'Everything runs in your browser with a fixed seed, so a run replays identically. All numbers are computed live.',
    ],
    howTo: [
      'Choose an algorithm, then press Step (one backup, one sweep or one move) or Play. Under reduced motion, Play runs a batch of steps instead of animating.',
      'Tab to the grid, move with the arrow keys and press Enter (or click) to paint the active cell with the selected brush: wall, empty, goal, pit or start. Any edit resets the values.',
      'Adjust the discount γ, slip probability and step reward; for Q-learning also the learning rate α and exploration ε. The table under the chart lists every state value and greedy move.',
    ],
    references: [
      SUTTON_BARTO,
      { title: 'Watkins & Dayan (1992), Q-learning, Machine Learning 8', url: 'https://doi.org/10.1007/BF00992698' },
      { title: 'Russell & Norvig, Artificial Intelligence: A Modern Approach (book site)', url: 'https://aima.cs.berkeley.edu/' },
    ],
  },
  'bandit-rl': {
    about: [
      'Three classic strategies for the explore-exploit trade-off pull arms of the same seeded k-armed bandit: ε-greedy (explore at random with probability ε), UCB1 (pick the arm with the highest mean + √(2 ln t / n)) and Thompson sampling (sample each arm\'s mean from its posterior and pick the best sample).',
      'Arms pay Bernoulli rewards (Beta(1,1) prior for Thompson) or Gaussian rewards with unit variance (normal prior with known variance). The chart shows pseudo-regret, Σ (best mean − pulled arm\'s mean), averaged over independent seeded runs. UCB1\'s guarantee assumes rewards in [0, 1], so on Gaussian arms it is a heuristic.',
      'All values are computed live from seeded simulations in your browser; none are published benchmark results.',
    ],
    howTo: [
      'Press Step (10 pulls in every run), Play, or Run to end. Under reduced motion, Play runs a batch of pulls instead of animating.',
      'Switch between Bernoulli and Gaussian rewards. On the full page, change the number of arms, runs, ε and horizon, or draw new arms.',
      'The heatmap shows each algorithm\'s share of pulls per arm (arrow keys to inspect cells); the posterior chart shows Thompson sampling\'s beliefs in run 1, with dashed lines at the true means.',
    ],
    references: [
      { title: 'Auer, Cesa-Bianchi & Fischer (2002), Finite-time Analysis of the Multiarmed Bandit Problem, Machine Learning 47', url: 'https://doi.org/10.1023/A:1013689704352' },
      { title: 'Thompson (1933), On the Likelihood that One Unknown Probability Exceeds Another in View of the Evidence of Two Samples, Biometrika', url: 'https://doi.org/10.2307/2332286' },
      { title: 'Russo, Van Roy, Kazerouni, Osband & Wen, A Tutorial on Thompson Sampling (arXiv:1707.02038)', url: 'https://arxiv.org/abs/1707.02038' },
      SUTTON_BARTO,
    ],
  },
  'policy-gradient': {
    about: [
      'The short corridor with switched actions (Sutton & Barto, Example 13.1): three cells look identical to the agent, every step costs −1, and in the middle cell left and right are swapped. The policy is one number, the probability p of choosing right. Solving the Bellman equations gives the exact value J(p) = −2(2 − p) / (p(1 − p)), best at p = 2 − √2 ≈ 0.586, so the optimal policy is stochastic.',
      'Two REINFORCE agents learn from the same start: one uses the plain Monte Carlo policy gradient Σₜ Gₜ ∇log π(Aₜ), the other subtracts a learned baseline w, Σₜ (Gₜ − w) ∇log π(Aₜ). The baseline keeps the estimate unbiased but lowers its variance; the variance chart compares both estimators on the same episodes.',
      'Step sizes default to 2⁻¹² without and 2⁻⁹ with the baseline. Everything is computed live from seeded episodes; the curves are illustrative runs, not published results.',
    ],
    howTo: [
      'Press One episode, Play, or +200 episodes. Under reduced motion, Play runs 50 episodes at once instead of animating.',
      'On the full page, set the initial p(right), both policy step sizes, the baseline step size and the seed. The table lists progress every 25 episodes.',
    ],
    references: [
      SUTTON_BARTO,
      { title: 'Williams (1992), Simple statistical gradient-following algorithms for connectionist reinforcement learning, Machine Learning 8', url: 'https://doi.org/10.1007/BF00992696' },
    ],
  },
};
