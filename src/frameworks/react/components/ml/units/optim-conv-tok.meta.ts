import type { DemoMeta } from '@/src/demos/types';
import type { OptimConvTokId } from './ids';

/**
 * Copy for the `optim-conv-tok` unit's demos, shown on `/lab/<id>`. Plain data only
 * (no JSX, no component imports) so server components can import it.
 * References must be real, verifiable links (paper, book or official docs).
 */
export const optimConvTokMeta: Partial<Record<OptimConvTokId, DemoMeta>> = {
  'optimizer-playground': {
    about: [
      'Each optimizer sees exactly the same gradient of a 2D test function and differs only in what it does with it: plain gradient steps (SGD), accumulated velocity (momentum and Nesterov), per-coordinate step sizes from squared-gradient statistics (AdaGrad, RMSProp) or both with bias correction (Adam, AdamW).',
      'The surfaces are standard optimization test functions: an ill-conditioned quadratic (a narrow valley), Rosenbrock (a curved valley), Himmelblau (four minima), Rastrigin (many local minima), Beale (flat plateaus and steep walls) and a saddle. Everything runs in your browser with no randomness, so a run replays identically. Default learning rates were picked by hand to make each surface informative; they are illustrative, not tuned benchmarks.',
      'The loss chart plots f − f* on a log scale (the gap to the known minimum), or f itself for the saddle, which has no minimum.',
    ],
    howTo: [
      'Pick a test function, then press Play (or Step). With reduced motion, Play runs 25 steps at once.',
      'Click the contour map, or Tab to the start marker and use the arrow keys (Shift for larger moves), to restart all optimizers from a new point.',
      'Tick optimizers on or off and edit each one’s learning rate and momentum or β parameters. Dashed paths diverged out of the region.',
      'Open the table view for the final position, loss and status of each run.',
    ],
    references: [
      { title: 'Kingma and Ba (2015), Adam: A Method for Stochastic Optimization', url: 'https://arxiv.org/abs/1412.6980' },
      { title: 'Loshchilov and Hutter (2019), Decoupled Weight Decay Regularization (AdamW)', url: 'https://arxiv.org/abs/1711.05101' },
      { title: 'Sutskever, Martens, Dahl and Hinton (2013), On the importance of initialization and momentum in deep learning', url: 'https://proceedings.mlr.press/v28/sutskever13.html' },
      { title: 'Duchi, Hazan and Singer (2011), Adaptive Subgradient Methods for Online Learning and Stochastic Optimization (AdaGrad)', url: 'https://jmlr.org/papers/v12/duchi11a.html' },
      { title: 'Hinton, Srivastava and Swersky, Neural Networks for Machine Learning, Lecture 6 slides (RMSProp)', url: 'https://www.cs.toronto.edu/~tijmen/csc321/slides/lecture_slides_lec6.pdf' },
      { title: 'Ruder (2016), An overview of gradient descent optimization algorithms', url: 'https://arxiv.org/abs/1609.04747' },
      { title: 'Goodfellow, Bengio and Courville (2016), Deep Learning, Chapter 8: Optimization for Training Deep Models', url: 'https://www.deeplearningbook.org/contents/optimization.html' },
      { title: 'Surjanovic and Bingham, Virtual Library of Simulation Experiments: Optimization Test Problems', url: 'https://www.sfu.ca/~ssurjano/optimization.html' },
    ],
  },
  'conv-explorer': {
    about: [
      'A convolution layer slides a small kernel over the image and writes one weighted sum per position. Like deep-learning libraries, this demo computes cross-correlation: the kernel is not flipped, so Sobel x is positive where brightness increases to the right.',
      'Padding adds a border of zeros, stride skips positions and dilation spreads the kernel taps apart. Together they set the output size o = ⌊(n + 2p − d(k − 1) − 1) / s⌋ + 1 and the receptive field of every output pixel.',
      'The input is a 28×28 grayscale grid with procedural patterns you can repaint. Everything is computed live in your browser.',
    ],
    howTo: [
      'Choose a kernel and an image, or type your own 3×3 weights (switches to the custom kernel).',
      'Change padding, stride and dilation and watch the output size formula update.',
      'Focus the output map and use the arrow keys (or click a cell) to highlight the input pixels it reads; the table view lists each product in the weighted sum.',
      'Focus the input image and press Enter, or click, to toggle a pixel.',
    ],
    references: [
      { title: 'Dumoulin and Visin (2016), A guide to convolution arithmetic for deep learning', url: 'https://arxiv.org/abs/1603.07285' },
      { title: 'Goodfellow, Bengio and Courville (2016), Deep Learning, Chapter 9: Convolutional Networks', url: 'https://www.deeplearningbook.org/contents/convnets.html' },
      { title: 'Yu and Koltun (2016), Multi-Scale Context Aggregation by Dilated Convolutions', url: 'https://arxiv.org/abs/1511.07122' },
      { title: 'Stanford CS231n notes: Convolutional Neural Networks', url: 'https://cs231n.github.io/convolutional-networks/' },
    ],
  },
  'tokenizer-playground': {
    about: [
      'Byte-pair encoding (BPE) starts from single characters plus an end-of-word marker and repeatedly merges the most frequent adjacent pair into a new symbol. The ordered merge list is the tokenizer: encoding applies the same merges to new text.',
      'This demo trains BPE from scratch in your browser on a short public-domain excerpt (the opening of Lewis Carroll’s Alice’s Adventures in Wonderland, from Project Gutenberg), on the toy corpus from Sennrich et al., or on your own text. It works on Unicode characters, not bytes, and breaks ties between equally frequent pairs alphabetically.',
      'Compare the token count with a character-level split and a whitespace split: more merges mean fewer, longer tokens and a larger vocabulary.',
    ],
    howTo: [
      'Pick a training text (or type your own on the full page), then press Play or Next merge to apply the learned merges one at a time. With reduced motion, Play applies 10 merges at once.',
      'Tokens alternate colours and show their vocabulary id underneath; “_” marks the end of a word.',
      'Use the sliders to set how many merges to learn and how many to apply. The table view lists every merge with its pair count.',
    ],
    references: [
      { title: 'Sennrich, Haddow and Birch (2016), Neural Machine Translation of Rare Words with Subword Units', url: 'https://arxiv.org/abs/1508.07909' },
      { title: 'Kudo and Richardson (2018), SentencePiece: A simple and language independent subword tokenizer and detokenizer', url: 'https://arxiv.org/abs/1808.06226' },
      { title: 'Lewis Carroll (1865), Alice’s Adventures in Wonderland, Project Gutenberg eBook #11', url: 'https://www.gutenberg.org/ebooks/11' },
    ],
  },
};
