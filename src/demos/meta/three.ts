import type { DemoId, DemoMeta } from '../types';

/**
 * Lane 3 (3D and interactive) demo copy shown on `/lab/<id>`. Plain data only (no JSX, no imports of
 * components) so server components can import it. Owned exclusively by that lane.
 */
export const threeMeta: Partial<Record<DemoId, DemoMeta>> = {
  'research-map-3d': {
    about: [
      'Every research area, article, project and demo on this site is a node. Documents link to the tags they carry, tags link to the research area they belong to, and research areas link to each other and to the pages they point at. Draft pages are left out.',
      'Positions come from a seeded force-directed layout (after Fruchterman and Reingold): linked nodes attract, all nodes repel, and the layout cools over a fixed number of steps. The same site index always gives the same picture.',
      'Shape and colour both encode the kind of node, and the list view carries the same information as text, so nothing depends on colour or on WebGL.',
    ],
    howTo: [
      'Click a node, or focus the scene and press N (next) or P (previous) to step through nodes; Escape clears the selection.',
      'Drag to rotate. With the scene focused, arrow keys rotate, + and - zoom, and R resets the view. Ctrl + scroll or a pinch also zooms.',
      'The card under the scene links to the selected page and lists its neighbours. "List view" shows every node as text.',
    ],
    references: [
      {
        title: 'Fruchterman and Reingold (1991), Graph drawing by force-directed placement, Software: Practice and Experience 21(11)',
        url: 'https://doi.org/10.1002/spe.4380211102',
      },
      { title: 'react-three-fiber documentation', url: 'https://r3f.docs.pmnd.rs/' },
    ],
  },
  'loss-landscape-3d': {
    about: [
      'Six standard optimization test functions drawn as height maps: a quadratic bowl whose condition number you choose, Rosenbrock\'s curved valley, Himmelblau\'s four minima, Rastrigin\'s egg-box of local minima, Beale\'s steep walls and the monkey saddle, which has no minimum at all. Heights are log-scaled on the surfaces that span several orders of magnitude, so valleys stay visible.',
      'From one start point, three optimizers run for the chosen number of steps: plain gradient descent, heavy-ball momentum (coefficient 0.9) and Adam (β₁ = 0.9, β₂ = 0.999), each using the exact gradient of the surface. A run stops early if it diverges or leaves the plotted region, and the summary says so.',
      'These are textbook functions, not trained networks: they show qualitative behaviour (zig-zagging, overshooting, getting stuck in a local minimum), not what any of these optimizers would do on a real model.',
    ],
    howTo: [
      'Pick a surface, a start point, the learning rates and the number of steps. Play motion replays the descent; Step back and Step forward move one step at a time.',
      'With the scene focused: N and P step (Shift for 10 steps), Home rewinds, End shows the whole run, Space plays or pauses. Arrow keys rotate, + and - zoom, R resets the view.',
      '"Contour view" shows the same trajectories on a top-down contour plot, with a table of each optimizer\'s position and loss.',
    ],
    references: [
      {
        title: 'Rosenbrock (1960), An automatic method for finding the greatest or least value of a function, The Computer Journal 3(3)',
        url: 'https://doi.org/10.1093/comjnl/3.3.175',
      },
      { title: 'Test functions for optimization (Himmelblau, Rastrigin, Beale and others), Wikipedia', url: 'https://en.wikipedia.org/wiki/Test_functions_for_optimization' },
      { title: 'Surjanovic and Bingham, Virtual Library of Simulation Experiments: optimization test problems', url: 'https://www.sfu.ca/~ssurjano/optimization.html' },
      {
        title: 'Polyak (1964), Some methods of speeding up the convergence of iteration methods, USSR Computational Mathematics and Mathematical Physics 4(5)',
        url: 'https://doi.org/10.1016/0041-5553(64)90137-5',
      },
      { title: 'Kingma and Ba (2015), Adam: A method for stochastic optimization, ICLR', url: 'https://arxiv.org/abs/1412.6980' },
      { title: 'Goodfellow, Bengio and Courville (2016), Deep Learning, chapter 8: Optimization for training deep models', url: 'https://www.deeplearningbook.org/contents/optimization.html' },
    ],
  },
  'nn-architecture-3d': {
    about: [
      'Three generic textbook networks, drawn as one block per layer output: a multilayer perceptron for 28×28 images (784 → 256 → 128 → 10), a LeNet-like convolutional network for 32×32 images, and one Transformer encoder layer at the base sizes of the original paper (d_model = 512, 8 heads, d_ff = 2048) over 16 tokens.',
      'Shapes and parameter counts are computed from the layer definitions, not typed in: a dense layer has inputs × outputs weights plus one bias per output, a convolution has filters × (input channels × kernel area + 1), multi-head attention has four d × d projections with biases, and LayerNorm has a scale and a shift per feature.',
      'The convolutional network follows LeNet-5\'s layout but connects every input channel in its second convolution and ends in a plain linear layer, so its 61,706 parameters differ from the count in LeCun et al. (1998). Block sizes use a logarithmic scale so that a 10-unit output and a 2,048-unit feed-forward layer are both visible.',
    ],
    howTo: [
      'Choose an architecture with the buttons above the scene. Click a block or a table row to select a layer.',
      'With the scene focused: N and P step through layers, Home and End jump to the first and last, Escape clears the selection. Arrow keys rotate, + and - zoom, R resets the view.',
      '"Table view" lists every layer with its output shape and parameter count.',
    ],
    references: [
      {
        title: 'LeCun, Bottou, Bengio and Haffner (1998), Gradient-based learning applied to document recognition, Proceedings of the IEEE 86(11)',
        url: 'https://doi.org/10.1109/5.726791',
      },
      { title: 'Vaswani et al. (2017), Attention is all you need, NeurIPS', url: 'https://arxiv.org/abs/1706.03762' },
      { title: 'Ba, Kiros and Hinton (2016), Layer normalization', url: 'https://arxiv.org/abs/1607.06450' },
      { title: 'Goodfellow, Bengio and Courville (2016), Deep Learning, chapter 9: Convolutional networks', url: 'https://www.deeplearningbook.org/contents/convnets.html' },
    ],
  },
  'point-cloud-3d': {
    about: [
      'Every shape is generated in your browser from a fixed seed: point clouds sampled on a sphere, a torus, a helix, a flat plane and the two-moons toy dataset, plus two triangle meshes (a subdivided icosahedron and a torus). Gaussian noise of adjustable size is added to every coordinate.',
      'Downsampling keeps a random subset, a farthest-point subset (each new point is the one farthest from those already chosen, the sampling step of PointNet++), or one averaged point per occupied voxel. The summary reports how far any original point is from the nearest kept one, so the coverage of random and farthest-point sampling can be compared directly.',
      'Normals are estimated by local PCA: take a point and its k nearest neighbours, and use the direction in which they vary least. Where the shape has exact normals, the demo reports the mean angle between the estimate and the truth. Timings are measured in your browser.',
    ],
    howTo: [
      'Pick a shape, the number of points and the noise level. Choose a downsampling method and the number of neighbours used for normals.',
      'Toggle points, edges (mesh wireframe or kNN graph) and normals above the scene. With the scene focused: N and P change the shape; 1, 2 and 3 toggle the layers; arrow keys rotate, + and - zoom, R resets.',
      '"2D projections" shows the cloud from the front, top and side as flat scatter plots.',
    ],
    references: [
      {
        title: 'Qi, Yi, Su and Guibas (2017), PointNet++: Deep Hierarchical Feature Learning on Point Sets in a Metric Space, NeurIPS',
        url: 'https://arxiv.org/abs/1706.02413',
      },
      {
        title: 'Hoppe, DeRose, Duchamp, McDonald and Stuetzle (1992), Surface reconstruction from unorganized points, SIGGRAPH',
        url: 'https://doi.org/10.1145/133994.134011',
      },
    ],
  },
  'embedding-space-3d': {
    about: [
      'The words and vectors here are illustrative. They come from a corpus of about seventy short sentences written for this demo, about cooking, weather and the sea, processed in your browser. No trained language model is involved.',
      'After dropping function words, the demo counts how often two words appear within three words of each other in a sentence, turns the counts into positive pointwise mutual information (PPMI) with context-distribution smoothing, and keeps the twelve strongest components of an eigen-decomposition of that matrix as each word\'s vector. The 3D view shows the first three components.',
      'Neighbours are ranked by cosine similarity over all twelve components. The theme of each word (and so its colour and shape) was assigned by hand and is not used by the algorithm, which makes it a fair check: most words end up nearest to a word from the same theme.',
    ],
    howTo: [
      'Search for a word and press Enter, click a word, or focus the scene and press N and P to step through words. Escape returns to the overview.',
      'The cluster buttons (or C in the scene) fly the camera to a theme. Play motion tours the clusters; it is not offered when your system asks for reduced motion, and the camera jumps instead of gliding.',
      '"2D view and table" shows the first two dimensions as a scatter plot and lists every word with its nearest neighbours.',
    ],
    references: [
      {
        title: 'Levy, Goldberg and Dagan (2015), Improving Distributional Similarity with Lessons Learned from Word Embeddings, TACL 3',
        url: 'https://aclanthology.org/Q15-1016/',
      },
      {
        title: 'Church and Hanks (1990), Word Association Norms, Mutual Information, and Lexicography, Computational Linguistics 16(1)',
        url: 'https://aclanthology.org/J90-1003/',
      },
    ],
  },
};
