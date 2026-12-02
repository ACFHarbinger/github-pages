---
title: "A Learning Path from Machine Learning to RL and Operations Research"
date: "2026-12-02"
category: "Machine Learning"
tags: ["Learning Path", "Machine Learning", "Reinforcement Learning", "Operations Research", "Mathematical Optimization"]
excerpt: "A staged roadmap from mathematical foundations through machine learning, deep learning and reinforcement learning to optimization, operations research and learning-augmented OR, with free textbooks and courses and the posts and lab demos of this site in reading order."
status: published
series: machine-learning-toolkit
seriesOrder: 5
bibliography: ["machine-learning.bib"]
kind: learning-path
difficulty: intro
---

## Why a path, and why this one

Machine learning, reinforcement learning (RL) and operations research (OR) are usually taught in different departments, from different textbooks, with different notation. Yet the most interesting recent work sits where they meet: neural networks that learn heuristics for vehicle routing, RL agents that make branching decisions inside integer programming solvers, and optimization theory that explains why gradient methods train deep networks at all. Getting there requires a working knowledge of all three, and the order in which you learn them matters, because each field reuses ideas from the others under a different name.

This page lays out one route through that material in six stages:

1. Mathematical foundations: linear algebra, calculus, probability.
2. Classical machine learning: likelihood, regularization, generalization, linear and kernel models.
3. Deep learning: backpropagation, optimization in practice, architectures.
4. Reinforcement learning: Markov decision processes, bandits, value-based and policy-gradient methods.
5. Optimization and operations research: convexity, duality, linear and integer programming, combinatorial heuristics.
6. Learning-augmented OR: machine learning and RL inside and around combinatorial optimization.

Each stage states what it is for, lists reputable resources (most of them free), gives the posts and lab demos of this site in a recommended order, and ends with a checkpoint: a few things you should be able to do before moving on. The vocabulary is collected in the companion [glossary](/content/posts/ml-rl-or-glossary).

> [!NOTE]
> Most external resources listed here are free to read online at the time of writing, as an official course page or as a PDF or HTML edition hosted by the authors or publisher, and each free book is marked as such. A few standard references (Puterman, Nocedal and Wright, Bertsimas and Tsitsiklis, Wolsey, Korte and Vygen, Toth and Vigo) are paid books, listed because nothing free replaces them; university libraries usually hold them. Links go to the official pages, not to mirrors.

### How the stages depend on each other

The stages are not strictly sequential. The dependency structure looks like this:

| Stage | Needs | Unlocks |
| --- | --- | --- |
| 1. Foundations | high-school algebra, some programming | everything |
| 2. Classical ML | 1 | 3, and the statistical view used in 4 |
| 3. Deep learning | 2 | function approximation in 4, learned heuristics in 6 |
| 4. Reinforcement learning | 1, 2 (3 for deep RL) | 6 |
| 5. Optimization and OR | 1 (convexity helps with 2 and 3) | 6 |
| 6. Learning-augmented OR | 3, 4, 5 | research |

Two consequences follow. First, stage 5 can be studied in parallel with stages 2 to 4, and the convex optimization part of it pays off early: the [Lagrangian duality post](/content/posts/lagrangian-duality-and-kkt) is the key to the SVM, and the [first-order methods post](/content/posts/first-order-methods-gd-to-adam) is the key to training networks. Second, if your background is already in OR, you can enter at stage 2, skim stage 5, and spend your effort on stages 3 and 4 (see the alternative routes at the end).

## How to study this material

A few habits make the difference between recognizing an idea and being able to use it.

- **Derive, then implement, then use a library.** For each core method, work through the derivation on paper, write a small NumPy version from scratch, check it against a library implementation, and only then use the library. The posts in this program follow that pattern on purpose.
- **Check your gradients.** Every hand-derived gradient should be compared against finite differences before you trust it. A worked example follows below.
- **Keep a notation sheet.** The same object has different names in different fields (a loss is an objective; a policy is a decision rule). The [glossary](/content/posts/ml-rl-or-glossary) lists the common clashes.
- **Read papers after textbooks, not instead of them.** Papers assume the textbook background and skip the parts you most need.
- **Reproduce a small result.** At the end of stages 3, 4 and 6, try to reproduce a qualitative result from a paper on a small instance. You learn far more from a failed reproduction than from a successful read.

### A worked example: the gradient check

Gradient checking is the most useful single habit for stages 2 to 4. For a differentiable loss $f: \mathbb{R}^d \to \mathbb{R}$, the central difference approximates each partial derivative:

$$
\frac{\partial f}{\partial w_j}(\mathbf{w}) \approx \frac{f(\mathbf{w} + h \mathbf{e}_j) - f(\mathbf{w} - h \mathbf{e}_j)}{2h},
$$

where $\mathbf{e}_j$ is the $j$-th standard basis vector. Why central differences rather than the simpler forward difference $(f(\mathbf{w} + h\mathbf{e}_j) - f(\mathbf{w}))/h$? Expand $f$ in a Taylor series along $\mathbf{e}_j$, writing $f'$, $f''$ and $f'''$ for the directional derivatives:

$$
\begin{aligned}
f(\mathbf{w} + h \mathbf{e}_j) &= f(\mathbf{w}) + h f' + \tfrac{h^2}{2} f'' + \tfrac{h^3}{6} f''' + O(h^4), \\
f(\mathbf{w} - h \mathbf{e}_j) &= f(\mathbf{w}) - h f' + \tfrac{h^2}{2} f'' - \tfrac{h^3}{6} f''' + O(h^4), \\
\frac{f(\mathbf{w} + h \mathbf{e}_j) - f(\mathbf{w} - h \mathbf{e}_j)}{2h} &= f' + \tfrac{h^2}{6} f''' + O(h^4).
\end{aligned}
$$

The even-order terms cancel, so the truncation error is $O(h^2)$ instead of the forward difference's $O(h)$. In double precision, $h$ around $10^{-6}$ to $10^{-5}$ balances truncation error against floating-point cancellation. Compare the analytic gradient $\mathbf{g}_a$ to the numerical one $\mathbf{g}_n$ with a relative error such as $\|\mathbf{g}_a - \mathbf{g}_n\| / \|\mathbf{g}_a + \mathbf{g}_n\|$, which is insensitive to the scale of the loss.

Here it is for the logistic regression loss, whose gradient $\nabla f(\mathbf{w}) = \frac{1}{n} \mathbf{X}^\top (\sigma(\mathbf{X}\mathbf{w}) - \mathbf{y})$ is derived in [Regression as Maximum Likelihood](/content/posts/regression-as-maximum-likelihood):

```python title="gradient_check.py"
import numpy as np

rng = np.random.default_rng(0)
n, d = 50, 3
X = rng.normal(size=(n, d))
y = (X @ np.array([1.0, -2.0, 0.5]) + 0.3 * rng.normal(size=n) > 0).astype(float)

def loss(w):
    """Mean logistic negative log-likelihood, written stably."""
    z = X @ w
    return np.mean(np.logaddexp(0.0, z) - y * z)

def grad(w):
    """Analytic gradient: X^T (sigmoid(Xw) - y) / n."""
    p = 1.0 / (1.0 + np.exp(-(X @ w)))
    return X.T @ (p - y) / n

def numerical_grad(f, w, h=1e-6):
    """Central differences, one coordinate at a time."""
    g = np.zeros_like(w)
    for j in range(w.size):
        e = np.zeros_like(w)
        e[j] = h
        g[j] = (f(w + e) - f(w - e)) / (2 * h)
    return g

w = rng.normal(size=d)
ga, gn = grad(w), numerical_grad(loss, w)
rel = np.linalg.norm(ga - gn) / np.linalg.norm(ga + gn)
print("analytic :", np.round(ga, 6))
print("numerical:", np.round(gn, 6))
print(f"relative error: {rel:.1e}")

# A deliberate bug: forgetting to divide by n.
bad = X.T @ (1.0 / (1.0 + np.exp(-(X @ w))) - y)
rel_bad = np.linalg.norm(bad - gn) / np.linalg.norm(bad + gn)
print(f"relative error with a bug: {rel_bad:.1e}")
```

Running it prints:

```text
analytic : [-0.370135  0.188487 -0.316752]
numerical: [-0.370135  0.188487 -0.316752]
relative error: 1.5e-10
relative error with a bug: 9.6e-01
```

A correct gradient agrees to about ten digits; a missing factor of $1/n$ gives a relative error close to 1. Errors around $10^{-4}$ or larger usually mean a bug, though non-smooth points (a ReLU at zero, a hinge at the margin) can also produce them. The same check, applied layer by layer, is how you debug the backward pass in [Backpropagation from Scratch](/content/posts/backpropagation-from-scratch).

> [!WARNING]
> Gradient checks cost $2d$ loss evaluations, so run them on a tiny model or a few random coordinates, never inside the training loop.

## Stage 1: Mathematical foundations

**Goal.** Be fluent enough in linear algebra, multivariable calculus and probability that derivations in the later stages read as algebra, not as magic.

**What to learn.**

- Linear algebra: vector spaces, matrix multiplication as composition of linear maps, rank, projections, orthogonality, eigendecomposition, the singular value decomposition, positive semidefinite matrices.
- Calculus: gradients, Jacobians, Hessians, the multivariable chain rule, Taylor expansion, and the matrix-calculus identities used constantly in ML (for example $\nabla_{\mathbf{w}} \|\mathbf{X}\mathbf{w} - \mathbf{y}\|^2 = 2\mathbf{X}^\top(\mathbf{X}\mathbf{w} - \mathbf{y})$).
- Probability and statistics: random variables, expectation and variance, the Gaussian in many dimensions, conditional probability and Bayes' rule, independence, the law of large numbers and the central limit theorem, maximum likelihood.

**Resources.**

- Deisenroth, Faisal and Ong, *Mathematics for Machine Learning*, free at [mml-book.github.io](https://mml-book.github.io/) [@deisenroth2020mml]. Part I covers exactly this stage, with ML examples; it is the single best starting point.
- Gilbert Strang's MIT 18.06 *Linear Algebra* on [MIT OpenCourseWare](https://ocw.mit.edu/courses/18-06-linear-algebra-spring-2010/), for lectures, problem sets and exams.
- 3Blue1Brown's [*Essence of Linear Algebra*](https://www.3blue1brown.com/topics/linear-algebra), a short animated series that builds geometric intuition for matrices, determinants and eigenvectors.

**On this site.**

1. The mathematical foundations section of the [glossary](/content/posts/ml-rl-or-glossary).
2. [PCA and SVD: The Geometry of Dimensionality Reduction](/content/posts/pca-svd-geometry), which doubles as an applied tour of eigendecomposition and the SVD. Try the [PCA explorer](/lab/pca-explorer) while reading.

**Checkpoint.** You can derive the normal equations $\mathbf{X}^\top \mathbf{X} \mathbf{w} = \mathbf{X}^\top \mathbf{y}$ by setting a gradient to zero; explain why a covariance matrix is positive semidefinite; compute the SVD of a $2 \times 2$ matrix by hand; and write the density of a multivariate Gaussian and its log.

## Stage 2: Classical machine learning

**Goal.** Understand learning as estimation: models, losses as negative log-likelihoods, regularization as a prior, and the distinction between fitting and generalizing.

**What to learn.** Linear and logistic regression; maximum likelihood and MAP estimation; ridge and lasso; bias and variance; cross-validation and model selection; linear dimensionality reduction; kernels and support vector machines; trees and ensembles; evaluation metrics.

**Resources.**

- James, Witten, Hastie and Tibshirani, *An Introduction to Statistical Learning*, free at [statlearning.com](https://www.statlearning.com/) [@james2021isl]. The gentlest rigorous introduction, with labs.
- Hastie, Tibshirani and Friedman, *The Elements of Statistical Learning*, free at the [authors' page](https://hastie.su.domains/ElemStatLearn/) [@hastie2009esl]. The deeper companion to ISL.
- Bishop, *Pattern Recognition and Machine Learning*, free PDF from [Microsoft Research](https://www.microsoft.com/en-us/research/publication/pattern-recognition-machine-learning/) [@bishop2006prml]. The probabilistic and Bayesian view, with excellent figures.
- Murphy, *Probabilistic Machine Learning: An Introduction*, free at [probml.github.io](https://probml.github.io/pml-book/book1.html) [@murphy2022pml]. A modern, comprehensive reference.
- Stanford [CS229: Machine Learning](https://cs229.stanford.edu/), whose lecture notes are a compact derivation-first treatment.
- The [scikit-learn user guide](https://scikit-learn.org/stable/user_guide.html), for how these models are used in practice and how to evaluate them correctly.

**On this site, in order.**

1. [Linear and Logistic Regression as Maximum Likelihood](/content/posts/regression-as-maximum-likelihood). Experiment in the [data analysis sandbox](/lab/analysis-sandbox).
2. [PCA and SVD](/content/posts/pca-svd-geometry), if you skipped it in stage 1.
3. [Convex Sets and Functions](/content/posts/convex-sets-and-functions) and [Lagrangian Duality and KKT](/content/posts/lagrangian-duality-and-kkt), borrowed from stage 5, as preparation for the next post.
4. [Kernel Methods and Support Vector Machines through Duality](/content/posts/kernel-methods-and-svms), with the [convexity and duality explorer](/lab/duality-explorer).
5. The legacy reports on [time series forecasting](/content/reports/timeseries) and [semantic search](/content/reports/semantic), as applied examples beyond the toy datasets of the posts.

**Checkpoint.** You can derive the logistic regression gradient and explain why its loss is convex; explain what ridge regression does to each principal direction of the data; set up a cross-validation that does not leak test information; and derive the SVM dual from the primal.

## Stage 3: Deep learning

**Goal.** Understand neural networks as differentiable programs trained by stochastic first-order methods, and know the architectural ideas (convolution, residual connections, attention) that make them work.

**What to learn.** Backpropagation and automatic differentiation; SGD, momentum and Adam; initialization, normalization and residual connections; regularization in overparameterized models; convolutional networks; sequence models and transformers; generative models; graph neural networks.

**Resources.**

- Goodfellow, Bengio and Courville, *Deep Learning*, free at [deeplearningbook.org](https://www.deeplearningbook.org/) [@goodfellow2016deep]. Part I is a compact review of stages 1 and 2; Part II is the core.
- Zhang, Lipton, Li and Smola, *Dive into Deep Learning*, free at [d2l.ai](https://d2l.ai/) [@zhang2021d2l]. Every chapter is a runnable notebook.
- Prince, *Understanding Deep Learning*, free at [udlbook.github.io](https://udlbook.github.io/udlbook/). Modern, clearly illustrated, and current on transformers and diffusion models.
- Stanford [CS231n: Deep Learning for Computer Vision](https://cs231n.stanford.edu/), whose assignments have you implement backpropagation for each layer by hand.
- Stanford [CS224N: Natural Language Processing with Deep Learning](https://web.stanford.edu/class/cs224n/), for embeddings, sequence models and transformers.
- The official [PyTorch tutorials](https://pytorch.org/tutorials/), once you have built a network from scratch.

**On this site, in order.**

1. [Backpropagation from Scratch](/content/posts/backpropagation-from-scratch). Explore layer shapes in the [architecture explorer](/lab/nn-architecture-3d).
2. [First-Order Methods: From Gradient Descent to Adam](/content/posts/first-order-methods-gd-to-adam), with the [optimizer playground](/lab/optimizer-playground) and the [loss landscape demo](/lab/loss-landscape-3d).
3. [Why Deep Networks Train](/content/posts/why-deep-networks-train): initialization, normalization and residual connections.
4. [Generalization and Double Descent](/content/posts/generalization-and-double-descent).
5. [Convolutions from Scratch](/content/posts/convolutions-from-scratch), with the [convolution explorer](/lab/conv-explorer), then [ResNet Paper Notes](/content/posts/resnet-paper-notes).
6. [Sequence Models before Transformers](/content/posts/sequence-models-before-transformers), then [Transformer Paper Notes](/content/posts/transformer-paper-notes), with the [attention viewer](/lab/attention-viewer).
7. [Generative Models: VAEs, GANs and Diffusion](/content/posts/generative-models-vae-gan-diffusion).
8. [GNN Message Passing from Scratch](/content/posts/gnn-message-passing-from-scratch), with the [GNN demo](/lab/gnn-message-passing). Graph networks are the standard encoder for the combinatorial problems in stage 6.

**Checkpoint.** You can implement a two-layer network with its backward pass in NumPy and pass a gradient check; explain why Adam needs bias correction; explain what a residual connection does to the gradient path; and write scaled dot-product attention as a matrix expression and explain the $\sqrt{d_k}$ factor.

## Stage 4: Reinforcement learning

**Goal.** Understand sequential decision making under uncertainty: how to formalize it as a Markov decision process, how to solve it exactly when the model is known, and how to learn good behavior from interaction when it is not.

**What to learn.** MDPs, returns and value functions; the Bellman equations; value iteration and policy iteration; the exploration-exploitation tradeoff in bandits; Monte Carlo and temporal-difference learning; Q-learning and SARSA; function approximation and its instabilities; DQN; policy gradients, actor-critic methods and PPO.

**Resources.**

- Sutton and Barto, *Reinforcement Learning: An Introduction*, second edition, free at [incompleteideas.net](http://incompleteideas.net/book/the-book-2nd.html) [@sutton2018rl]. The standard text; read Parts I and II in order.
- David Silver's *Introduction to Reinforcement Learning* (UCL, 2015), with slides on the [course page](https://www.davidsilver.uk/teaching/) and recorded lectures in the [DeepMind x UCL playlist](https://www.youtube.com/playlist?list=PLqYmG7hTraZDM-OYHWgPebj2MfCFzFObQ). Its ten lectures closely follow Sutton and Barto.
- Lattimore and Szepesvári, *Bandit Algorithms*, free PDF from the [authors](https://tor-lattimore.com/downloads/book/book.pdf) [@lattimore2020bandit]. For the theory of exploration.
- Bertsekas, *Reinforcement Learning and Optimal Control*, [book page](https://web.mit.edu/dimitrib/www/RLbook.html) [@bertsekas2019rl]. The optimal-control and approximate-dynamic-programming view, which connects naturally to OR.
- Puterman, *Markov Decision Processes* [@puterman1994mdp], the reference for the exact theory.
- Stanford [CS234: Reinforcement Learning](https://web.stanford.edu/class/cs234/) and Berkeley [CS285: Deep Reinforcement Learning](https://rail.eecs.berkeley.edu/deeprlcourse/), for deep RL.
- OpenAI's [Spinning Up in Deep RL](https://spinningup.openai.com/), a concise guide to the main deep RL algorithms with reference implementations, and the [Gymnasium](https://gymnasium.farama.org/) environment API used by most current code.

**On this site, in order.**

1. [MDPs and Bellman Equations](/content/posts/mdps-and-bellman-equations). Run value iteration in the [gridworld demo](/lab/gridworld-rl).
2. [Multi-Armed Bandits](/content/posts/multi-armed-bandits), with the [bandit demo](/lab/bandit-rl).
3. [From Q-Learning to DQN](/content/posts/q-learning-to-dqn). Switch the [gridworld demo](/lab/gridworld-rl) to Q-learning and compare.
4. [Policy Gradients: From REINFORCE to PPO](/content/posts/policy-gradients-reinforce-to-ppo), with the [policy gradient demo](/lab/policy-gradient).
5. The legacy chapter notes, [Notes on Reinforcement Learning: An Introduction](/content/posts/Notes_on_RL_an_Introduction), as a companion to Sutton and Barto.

**Checkpoint.** You can show that the Bellman optimality operator is a $\gamma$-contraction in the sup norm; implement tabular Q-learning and explain why it is off-policy; derive the REINFORCE estimator from the log-derivative trick and explain why a baseline does not bias it; and name the three ingredients of the "deadly triad".

## Stage 5: Optimization and operations research

**Goal.** Understand optimization as a discipline in its own right: which problems are tractable and why, how duality certifies optimality, how linear and integer programs are solved, and what to do when exact methods do not scale.

**What to learn.**

- Continuous optimization: convex sets and functions, Lagrangian duality and the KKT conditions, gradient and Newton-type methods, interior-point methods.
- Linear programming: geometry of polyhedra, the simplex method, LP duality and sensitivity analysis.
- Integer and combinatorial optimization: modeling with binary variables, LP relaxations, branch and bound, cutting planes, dynamic programming, approximation algorithms.
- Heuristics: constructive heuristics, local search, metaheuristics.
- Applications: vehicle routing and scheduling.

**Resources.**

- Boyd and Vandenberghe, *Convex Optimization*, free at [the authors' page](https://web.stanford.edu/~boyd/cvxbook/) [@boyd2004convex], with the Stanford course [EE364a](https://web.stanford.edu/class/ee364a/). Chapters 2 to 5 are essential.
- Nocedal and Wright, *Numerical Optimization* [@nocedal2006numerical], for line search, quasi-Newton and constrained methods in depth.
- Bertsimas and Tsitsiklis, *Introduction to Linear Optimization*, [publisher page](http://athenasc.com/linoptbook.html) [@bertsimas1997lo], and MIT's [Optimization Methods (15.093)](https://ocw.mit.edu/courses/15-093j-optimization-methods-fall-2009/) on OpenCourseWare, whose lecture notes follow the book.
- Wolsey, *Integer Programming* [@wolsey2020ip], for formulations, relaxations and branch and cut.
- Korte and Vygen, *Combinatorial Optimization: Theory and Algorithms* [@korte2018combinatorial], the graduate reference for the combinatorial side.
- Williamson and Shmoys, *The Design of Approximation Algorithms*, free at [designofapproxalgs.com](https://www.designofapproxalgs.com/) [@williamson2011approx].
- Toth and Vigo, *Vehicle Routing: Problems, Methods, and Applications* [@toth2014vehicle], the reference on routing.
- Open-source tools to practice modeling: [CVXPY](https://www.cvxpy.org/) for convex problems, [PuLP](https://coin-or.github.io/pulp/) for LP and MIP modeling, [SCIP](https://www.scipopt.org/) as a research MIP solver, and Google's [OR-Tools](https://developers.google.com/optimization) for routing and scheduling.

**On this site, in order.**

1. [Convex Sets and Functions](/content/posts/convex-sets-and-functions).
2. [Lagrangian Duality and KKT](/content/posts/lagrangian-duality-and-kkt), with the [convexity and duality explorer](/lab/duality-explorer).
3. [First-Order Methods](/content/posts/first-order-methods-gd-to-adam), if you skipped it in stage 3, then [Newton, Quasi-Newton and L-BFGS](/content/posts/newton-quasi-newton-lbfgs).
4. [Linear Programming and the Simplex Method](/content/posts/linear-programming-and-simplex), with the [2D simplex demo](/lab/simplex-2d).
5. [Interior-Point Methods](/content/posts/interior-point-methods).
6. [Integer Programming: Branch and Cut](/content/posts/integer-programming-branch-and-cut), with the [branch-and-bound demo](/lab/branch-and-bound) and the [in-browser LP/MIP solver](/lab/lp-solver-wasm).
7. [Dynamic Programming: Knapsack and Scheduling](/content/posts/dynamic-programming-knapsack-scheduling), with the [knapsack demo](/lab/knapsack-dp) and the [scheduling demo](/lab/scheduling-gantt). Notice the Bellman recursion from stage 4.
8. The legacy post [Combinatorial Optimization: an Introduction](/content/posts/Combinatorial_Optimization_an_Introduction).
9. [Metaheuristics for Combinatorial Optimization](/content/posts/metaheuristics-for-combinatorial-optimization) and the [Vehicle Routing Field Guide](/content/posts/vehicle-routing-field-guide), with the [TSP and VRP heuristics demo](/lab/tsp-vrp).

**Checkpoint.** You can write the dual of a linear program and state complementary slackness; explain why the simplex method only needs to visit vertices; formulate a capacitated vehicle routing problem as a MIP and explain why its LP relaxation is weak; and implement 2-opt and simulated annealing for the TSP.

## Stage 6: Learning-augmented operations research

**Goal.** Understand the main ways machine learning and RL are combined with combinatorial optimization, what they have achieved, and what is still open.

**What to learn.** Following the taxonomy of Bengio, Lodi and Prouvost [@bengio2021ml4co], learning can be used end to end (a network constructs a solution directly), to configure an algorithm (choosing parameters or heuristics before it runs), or inside an algorithm (learning a decision rule, such as which variable to branch on, that a classical solver calls repeatedly). The main technical ingredients are graph and attention encoders for problem instances, policy-gradient training with baselines, and imitation learning from expert solvers.

**Resources.**

- Bengio, Lodi and Prouvost, "Machine learning for combinatorial optimization: a methodological tour d'horizon" [@bengio2021ml4co]. The best map of the area.
- Cappart et al., "Combinatorial optimization and reasoning with graph neural networks" [@cappart2023gnnco], for the GNN-based approaches.
- Mazyavkina et al., "Reinforcement learning for combinatorial optimization: a survey" [@mazyavkina2021rlco].
- Kool, van Hoof and Welling, "Attention, Learn to Solve Routing Problems!" [@kool2019attention], a clear and widely used starting point for constructive neural routing.
- Hardt and Recht, *Patterns, Predictions, and Actions*, free at [mlstory.org](https://mlstory.org/) [@hardt2022patterns], for a careful view of where prediction ends and decision making begins, including sequential decisions and the limits of benchmarks.

**On this site, in order.**

1. [RL for Combinatorial Optimization](/content/posts/rl-for-combinatorial-optimization).
2. The legacy post [Attention, Learn to Solve Routing Problems](/content/posts/Attention_Learn_to_Solve_Routing_Problem).
3. The legacy reports on the [vehicle routing problem](/content/reports/vrp) and the [periodic capacitated VRP](/content/reports/pcvrp).
4. The [benchmark comparison table](/lab/benchmark-table), as a reminder to compare learned methods against strong classical baselines on the same instances and time budgets.

**Checkpoint.** You can explain the three roles of learning in the Bengio-Lodi-Prouvost taxonomy, with an example of each; describe how a constructive attention model encodes a routing instance and decodes a tour; and explain why comparing a learned heuristic against a weak classical baseline, or with an unequal time budget, gives a misleading result.

> [!IMPORTANT]
> Open questions in this area include how well learned heuristics generalize to instance sizes and distributions not seen in training, how to make fair comparisons with state-of-the-art classical solvers, and how to combine learned components with the optimality guarantees of exact methods. The surveys above discuss these as open problems [@bengio2021ml4co; @cappart2023gnnco]; treat strong claims in either direction with care.

## Alternative routes

The stages above assume you start from scratch. Two common backgrounds suggest shortcuts.

- **From operations research.** You probably know stage 5 and the LP side of stage 1. Review the probability part of stage 1, then go through stages 2, 3 and 4 in order. The bridge posts are [Regression as Maximum Likelihood](/content/posts/regression-as-maximum-likelihood) (optimization as estimation), [MDPs and Bellman Equations](/content/posts/mdps-and-bellman-equations) (dynamic programming you already know, in RL notation) and Bertsekas's RL book [@bertsekas2019rl], which is written in the optimal-control and approximate-dynamic-programming language that OR readers find familiar.
- **From machine learning.** You probably know stages 1 to 3. Do stage 4, then the convex and LP parts of stage 5 carefully: duality and LP relaxations are what make integer programming solvers work, and they are rarely covered in ML courses. [Lagrangian Duality and KKT](/content/posts/lagrangian-duality-and-kkt) and [Integer Programming: Branch and Cut](/content/posts/integer-programming-branch-and-cut) are the key posts.

For a concentrated route to stage 6 only, the minimum is: stage 1; regression and backpropagation from stages 2 and 3; transformers and GNNs from stage 3; MDPs and policy gradients from stage 4; LP, integer programming, metaheuristics and vehicle routing from stage 5.

## Pitfalls on the way

- **Collecting resources instead of working through one.** Every list above has more than you need. Pick one main text per stage and finish it; use the others for a second explanation when you get stuck.
- **Skipping exercises.** Reading a derivation is not the same as being able to reproduce it. The checkpoints are the minimum.
- **Starting with deep RL.** Deep RL combines the instabilities of deep learning with those of RL. Tabular methods first, then linear function approximation, then deep networks.
- **Treating OR as "just solvers".** Modern MIP solvers are excellent, but a good formulation can matter more than the solver, and understanding relaxations is what lets you write one.
- **Over-trusting benchmarks.** Results depend on instance distributions, time limits and baselines. Read the experimental setup before the results table.

## Key takeaways

- The three fields share one core: optimization, probability and dynamic programming. Learn that core once (stages 1, 2 and the convex part of 5) and reuse it.
- Convex optimization is worth learning early; it explains SVMs, the behavior of optimizers, and LP relaxations.
- Tabular RL and dynamic programming are the same mathematics; the difference is whether the model is known.
- Learning-augmented OR needs all three fields, and its open problems are about generalization and fair comparison as much as about architecture.
- Check gradients, implement from scratch once, then use libraries.

## Further reading

- The companion [glossary of ML, RL and OR terms](/content/posts/ml-rl-or-glossary).
- The other posts in the machine learning toolkit series: [Regression as Maximum Likelihood](/content/posts/regression-as-maximum-likelihood), [PCA and SVD](/content/posts/pca-svd-geometry) and [Kernel Methods and SVMs](/content/posts/kernel-methods-and-svms).
- Deisenroth, Faisal and Ong [@deisenroth2020mml] and Goodfellow, Bengio and Courville [@goodfellow2016deep] as the two books to keep open throughout.
- Sutton and Barto [@sutton2018rl] and Boyd and Vandenberghe [@boyd2004convex] as the two standard texts for RL and optimization.
- Bengio, Lodi and Prouvost [@bengio2021ml4co] for the research frontier of stage 6.
- Previous in this series: [the glossary](/content/posts/ml-rl-or-glossary).
