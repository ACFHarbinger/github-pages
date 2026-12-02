import type { DemoMeta } from '@/src/demos/types';
import type { AttnGnnAdvId } from './ids';

/**
 * Copy for the `attn-gnn-adv` unit's demos, shown on `/lab/<id>`. Plain data only
 * (no JSX, no component imports) so server components can import it.
 * References must be real, verifiable links (paper, book or official docs).
 */
export const attnGnnAdvMeta: Partial<Record<AttnGnnAdvId, DemoMeta>> = {
  'attention-viewer': {
    about: [
      'Scaled dot-product attention computes, for every query token i, softmax(q_i · k_j / √d_k) over all key tokens j, and returns the matching weighted sum of value vectors. Multi-head attention runs several such maps in parallel on smaller projections (d_k = d_model / H).',
      'This viewer is illustrative: token embeddings are hashed random vectors plus sinusoidal positional encodings, and W_q, W_k, W_v are seeded random matrices. Nothing was trained, so the patterns show the mechanics (masking, temperature, per-head differences, value mixing), not linguistic structure learned by a real model.',
      'The causal mask, used by decoder-only language models, sets scores for future positions to −∞ before the softmax, so their weights are exactly zero and every row still sums to one.',
    ],
    howTo: [
      'Type a sentence; it is split into lower-case words and punctuation.',
      'Focus the heatmap and press Enter, then use the arrow keys: the row is the query token, the column the key token. Home/End jump along the row and Escape clears the selection.',
      'Toggle the causal mask, change the temperature (lower is sharper), pick a head, or switch to raw scores. The table under the demo lists the selected query row.',
    ],
    references: [
      { title: 'Vaswani et al. (2017), Attention Is All You Need, arXiv:1706.03762', url: 'https://arxiv.org/abs/1706.03762' },
      { title: 'Bahdanau, Cho and Bengio (2014), Neural Machine Translation by Jointly Learning to Align and Translate, arXiv:1409.0473', url: 'https://arxiv.org/abs/1409.0473' },
    ],
  },
  'gnn-message-passing': {
    about: [
      'A message-passing layer updates every node from an aggregate of its own features and its neighbours\' features. This demo uses no learned weights (W = I, no nonlinearity), so you see the propagation operator alone: mean, sum, element-wise max, or the GCN rule D^-1/2 (A + I) D^-1/2 H of Kipf and Welling.',
      'Stacking layers widens each node\'s receptive field by one hop, but repeated averaging also pulls the features of connected nodes together. The chart tracks feature spread, the variance across nodes of the L2-normalised feature vectors: it falls toward 0 as layers increase, which is the over-smoothing effect analysed by Li, Han and Wu (2018). Node features are seeded random numbers, so the values themselves are illustrative.',
      'The karate club graph is real public data: the 34 members and 78 friendship ties of a university karate club recorded by Wayne Zachary (1977), as bundled with NetworkX. Dashed outlines mark members who joined the officer\'s club after the club split.',
    ],
    howTo: [
      'Focus the graph and use the arrow keys, Home and End to select a node; its neighbours\' edges are highlighted and the summary shows how its value was aggregated.',
      'Press Play, Next layer or Back to move through layers (with reduced motion, Play runs four layers at once). In the full view the Layer slider jumps directly.',
      'Switch graphs and aggregators: sum inflates magnitudes, max spreads the largest value, and mean/GCN smooth.',
    ],
    references: [
      { title: 'Kipf and Welling (2017), Semi-Supervised Classification with Graph Convolutional Networks, arXiv:1609.02907', url: 'https://arxiv.org/abs/1609.02907' },
      { title: 'Gilmer et al. (2017), Neural Message Passing for Quantum Chemistry, arXiv:1704.01212', url: 'https://arxiv.org/abs/1704.01212' },
      { title: 'Li, Han and Wu (2018), Deeper Insights into Graph Convolutional Networks for Semi-Supervised Learning, arXiv:1801.07606', url: 'https://arxiv.org/abs/1801.07606' },
      { title: 'Zachary (1977), An Information Flow Model for Conflict and Fission in Small Groups, Journal of Anthropological Research 33(4)', url: 'https://doi.org/10.1086/jar.33.4.3629752' },
      { title: 'NetworkX karate_club_graph documentation', url: 'https://networkx.org/documentation/stable/reference/generated/networkx.generators.social.karate_club_graph.html' },
    ],
  },
  'adversarial-fgsm-pgd': {
    about: [
      'This is a robustness-evaluation exercise on a toy model. A small multilayer perceptron is trained from scratch in your browser on synthetic data (two moons, two circles, or procedurally drawn 8×8 glyphs). The attacks only ever touch that local model; nothing here targets a real system or service.',
      'FGSM (Goodfellow, Shlens and Szegedy) moves an input one step of size ε along the sign of the loss gradient. PGD (Madry et al.) starts at a random point in the L∞ ball of radius ε and repeats smaller signed-gradient steps, projecting back into the ball after each one, which usually finds stronger perturbations. Robust accuracy, the test accuracy under attack at each ε, is the standard way to report how much a model can be trusted under worst-case bounded noise.',
      'Adversarial training (Madry et al.) mixes PGD examples into every mini-batch. Compare the two curves: it typically keeps accuracy higher at moderate ε, at extra training cost, and on harder data it can lower clean accuracy. All numbers are computed live on the held-out split of the synthetic data, so they illustrate the method rather than benchmark it.',
    ],
    howTo: [
      'Wait for the classifier to train (in a Web Worker), then pick a test example with Previous/Next example or by clicking a point.',
      'Move the ε slider to grow the L∞ ball (dashed square, or the ± range on glyph pixels) and watch the prediction and confidence change. In the full view, switch between FGSM and PGD, set the PGD steps, and press Replay or Attack step to walk through PGD iterates.',
      'Turn on adversarial training to train a second model and compare robust accuracy versus ε; the table under the demo lists every value.',
    ],
    references: [
      { title: 'Goodfellow, Shlens and Szegedy (2015), Explaining and Harnessing Adversarial Examples, arXiv:1412.6572', url: 'https://arxiv.org/abs/1412.6572' },
      { title: 'Madry et al. (2018), Towards Deep Learning Models Resistant to Adversarial Attacks, arXiv:1706.06083', url: 'https://arxiv.org/abs/1706.06083' },
      { title: 'Szegedy et al. (2014), Intriguing Properties of Neural Networks, arXiv:1312.6199', url: 'https://arxiv.org/abs/1312.6199' },
    ],
  },
};
