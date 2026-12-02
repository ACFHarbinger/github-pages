---
title: "A Glossary of Machine Learning, Reinforcement Learning and Operations Research"
date: "2026-12-02"
category: "Machine Learning"
tags: ["Glossary", "Machine Learning", "Reinforcement Learning", "Operations Research", "Mathematical Optimization"]
excerpt: "Over 180 terms from machine learning, deep learning, reinforcement learning, optimization and operations research, each with a short, precise definition and links to the posts and lab demos where the idea is worked out."
status: published
series: machine-learning-toolkit
seriesOrder: 4
bibliography: ["machine-learning.bib"]
kind: glossary
difficulty: intro
---

## How to use this glossary

The three fields covered here grew up in different communities and often use different words for the same object. A machine learning researcher "minimizes a loss", an operations researcher "minimizes an objective", and a reinforcement learning researcher "maximizes a return"; all three are solving an optimization problem. A "policy" in reinforcement learning is a "decision rule" in the Markov decision process literature, and "dynamic programming" means something quite specific in both. This page fixes a vocabulary for the rest of the program.

The terms are grouped by field and alphabetized within each group. Each entry gives a definition that is precise enough to be used, not a full treatment; follow the links to the posts that derive the result or to the lab demos (`/lab/<id>`) where you can manipulate it. When a term belongs to more than one field, it is listed where it is most often introduced, and the other groups point back to it.

A few conventions hold throughout. Vectors are bold lowercase ($\mathbf{x}$), matrices bold uppercase ($\mathbf{A}$), and scalars plain italic. Training data is $\mathcal{D} = \{(\mathbf{x}_i, y_i)\}_{i=1}^n$ with inputs $\mathbf{x}_i \in \mathbb{R}^d$. In reinforcement learning, $s$ is a state, $a$ an action, $r$ a reward, $\gamma$ the discount factor and $\pi$ a policy. Optimization problems are written as minimizations unless stated otherwise.

The standard references behind these definitions are Bishop [@bishop2006prml] and Hastie, Tibshirani and Friedman [@hastie2009esl] for machine learning, Goodfellow, Bengio and Courville [@goodfellow2016deep] for deep learning, Sutton and Barto [@sutton2018rl] and Puterman [@puterman1994mdp] for reinforcement learning and Markov decision processes, Boyd and Vandenberghe [@boyd2004convex] and Nocedal and Wright [@nocedal2006numerical] for continuous optimization, and Bertsimas and Tsitsiklis [@bertsimas1997lo], Wolsey [@wolsey2020ip] and Korte and Vygen [@korte2018combinatorial] for linear, integer and combinatorial optimization.

## Mathematical foundations

- **Bayes' rule**: For events or densities, $p(\theta \mid \mathcal{D}) = p(\mathcal{D} \mid \theta)\, p(\theta) / p(\mathcal{D})$. It turns a likelihood $p(\mathcal{D} \mid \theta)$ and a prior $p(\theta)$ into a posterior. See [MAP estimation](#machine-learning).
- **Concentration inequality**: A bound on the probability that a random variable deviates from its mean, for example Hoeffding's inequality for averages of bounded independent variables. Concentration bounds drive the analysis of bandit algorithms and of generalization.
- **Condition number**: For an invertible matrix, $\kappa(\mathbf{A}) = \|\mathbf{A}\| \, \|\mathbf{A}^{-1}\|$; in the 2-norm, the ratio of the largest to the smallest singular value. A large $\kappa$ means that solving $\mathbf{A}\mathbf{x} = \mathbf{b}$ amplifies errors, and that gradient descent on a quadratic with Hessian $\mathbf{A}$ converges slowly. See [First-Order Methods](/content/posts/first-order-methods-gd-to-adam).
- **Covariance matrix**: For a random vector $\mathbf{x}$ with mean $\boldsymbol{\mu}$, $\boldsymbol{\Sigma} = \mathbb{E}[(\mathbf{x} - \boldsymbol{\mu})(\mathbf{x} - \boldsymbol{\mu})^\top]$. It is symmetric and positive semidefinite; its eigenvectors are the principal axes used by [PCA](/content/posts/pca-svd-geometry).
- **Cross-entropy**: Between distributions $p$ and $q$, $H(p, q) = -\mathbb{E}_{p}[\log q]$. Minimizing the cross-entropy between the empirical label distribution and a model's predicted distribution is the same as maximizing the likelihood; see [Regression as Maximum Likelihood](/content/posts/regression-as-maximum-likelihood).
- **Eigendecomposition**: Writing a diagonalizable square matrix as $\mathbf{A} = \mathbf{V} \boldsymbol{\Lambda} \mathbf{V}^{-1}$, with eigenvalues on the diagonal of $\boldsymbol{\Lambda}$. A real symmetric matrix has an orthogonal eigendecomposition $\mathbf{A} = \mathbf{Q} \boldsymbol{\Lambda} \mathbf{Q}^\top$ (the spectral theorem).
- **Entropy**: For a discrete distribution, $H(p) = -\sum_x p(x) \log p(x)$, the expected information content of a sample. It is maximal for the uniform distribution and appears as an exploration bonus in some reinforcement learning objectives.
- **Expectation**: The probability-weighted average $\mathbb{E}[f(X)] = \int f(x)\, p(x)\, dx$ (or a sum for discrete $X$). Almost every learning objective is an expectation over data or trajectories, approximated by a sample average.
- **Gradient**: The vector of partial derivatives $\nabla f(\mathbf{x}) = (\partial f / \partial x_1, \dots, \partial f / \partial x_d)^\top$. It points in the direction of steepest local increase of a differentiable $f$.
- **Hessian**: The matrix of second partial derivatives, $[\nabla^2 f(\mathbf{x})]_{jk} = \partial^2 f / \partial x_j \partial x_k$. A twice-differentiable function is convex if and only if its Hessian is positive semidefinite everywhere. See [Newton and quasi-Newton methods](/content/posts/newton-quasi-newton-lbfgs).
- **Jacobian**: For a vector-valued $\mathbf{f}: \mathbb{R}^d \to \mathbb{R}^m$, the $m \times d$ matrix of partial derivatives $\partial f_i / \partial x_j$. Backpropagation multiplies Jacobians (in fact, vector-Jacobian products) along a computation graph.
- **KL divergence**: The Kullback-Leibler divergence $D_{\mathrm{KL}}(p \,\|\, q) = \mathbb{E}_p[\log p - \log q] \ge 0$, with equality if and only if $p = q$ almost everywhere. It is not symmetric. It equals cross-entropy minus entropy, $H(p, q) - H(p)$.
- **Lipschitz continuity**: A function $f$ is $L$-Lipschitz if $|f(\mathbf{x}) - f(\mathbf{y})| \le L \|\mathbf{x} - \mathbf{y}\|$. "$L$-smooth" means the gradient is $L$-Lipschitz, which is the standard assumption for convergence rates of gradient descent.
- **Markov chain**: A sequence of random variables in which the distribution of the next state depends only on the current state, $p(s_{t+1} \mid s_t, \dots, s_0) = p(s_{t+1} \mid s_t)$. A Markov decision process is a Markov chain controlled by actions.
- **Monte Carlo estimate**: Approximating an expectation by the average of independent samples, $\mathbb{E}[f(X)] \approx \frac{1}{N} \sum_{i=1}^N f(x_i)$. Its standard error shrinks as $1/\sqrt{N}$, independent of dimension.
- **Norm**: A function $\|\cdot\|$ that is positive except at zero, absolutely homogeneous and satisfies the triangle inequality. Common choices are the $\ell_1$, $\ell_2$ and $\ell_\infty$ norms on vectors and the Frobenius and spectral norms on matrices.
- **Positive semidefinite (PSD) matrix**: A symmetric matrix $\mathbf{A}$ with $\mathbf{v}^\top \mathbf{A} \mathbf{v} \ge 0$ for all $\mathbf{v}$, equivalently with all eigenvalues non-negative. Covariance matrices, Gram matrices of valid kernels and Hessians of convex functions are PSD.
- **Singular value decomposition (SVD)**: Every real $n \times d$ matrix factors as $\mathbf{X} = \mathbf{U} \boldsymbol{\Sigma} \mathbf{V}^\top$ with orthonormal columns in $\mathbf{U}$ and $\mathbf{V}$ and non-negative singular values on the diagonal of $\boldsymbol{\Sigma}$. Truncating it gives the best low-rank approximation (Eckart-Young). See [PCA and SVD](/content/posts/pca-svd-geometry) and the [PCA explorer](/lab/pca-explorer).
- **Unbiased estimator**: An estimator $\hat{\theta}$ with $\mathbb{E}[\hat{\theta}] = \theta$. Unbiasedness alone says nothing about variance; many good estimators (ridge regression, for example) are deliberately biased.

## Machine learning

- **Bias-variance tradeoff**: For squared loss, the expected test error at a point decomposes into irreducible noise, squared bias of the average prediction, and variance of the prediction across training sets. Classically, more flexible models lower bias and raise variance. See [Generalization and Double Descent](/content/posts/generalization-and-double-descent) for where this picture breaks down.
- **Calibration**: A probabilistic classifier is calibrated if, among inputs to which it assigns probability $p$, the fraction that are positive is $p$. Accuracy and calibration are separate properties.
- **Classification**: Supervised learning with a discrete target $y \in \{1, \dots, K\}$. Binary classification is the case $K = 2$.
- **Clustering**: Unsupervised grouping of inputs so that points in the same group are similar. $k$-means alternates assigning points to the nearest centroid and recomputing centroids, a coordinate descent on the within-cluster sum of squares.
- **Cross-validation**: Estimating out-of-sample performance by splitting the data into $K$ folds, training on $K - 1$ and evaluating on the held-out fold, and averaging over the $K$ choices [@hastie2009esl]. Used to choose hyperparameters.
- **Curse of dimensionality**: The collection of phenomena that make high-dimensional spaces hard to cover with data: volume grows exponentially with dimension, and distances between random points concentrate, which weakens nearest-neighbor methods.
- **Data leakage**: Any path by which information about the test set reaches training or model selection, such as normalizing with statistics computed on the full dataset or tuning on the test set. It produces optimistic estimates that do not hold in deployment.
- **Decision tree**: A model that recursively splits the input space with axis-aligned tests and predicts a constant in each leaf. Trees are interpretable but high-variance on their own.
- **Dimensionality reduction**: Mapping inputs to fewer coordinates while preserving the structure that matters. Linear methods include PCA; nonlinear ones include kernel PCA, t-SNE and UMAP. See [PCA and SVD](/content/posts/pca-svd-geometry).
- **Empirical risk minimization (ERM)**: Choosing a model by minimizing the average training loss $\hat{R}(f) = \frac{1}{n} \sum_{i=1}^n \ell(f(\mathbf{x}_i), y_i)$ as a proxy for the expected loss (the risk) on the data distribution.
- **Feature**: One input variable to a model, either raw or engineered. In deep learning, "features" also refers to the learned intermediate representations.
- **Generalization error**: The gap between a model's expected loss on the data distribution and its training loss. Bounding or estimating it is the central question of statistical learning theory.
- **Gradient boosting**: An ensemble method that adds weak learners (usually small trees) one at a time, each fitted to the negative gradient of the loss with respect to the current ensemble's predictions [@hastie2009esl].
- **Hyperparameter**: A setting that is chosen rather than learned by the training algorithm, such as a regularization strength, learning rate or tree depth. Choose it on validation data, never on the test set.
- **Independent and identically distributed (i.i.d.)**: The assumption that training and test examples are independent draws from one fixed distribution. Most generalization guarantees rely on it; distribution shift violates it.
- **Kernel**: A function $k(\mathbf{x}, \mathbf{z}) = \langle \phi(\mathbf{x}), \phi(\mathbf{z}) \rangle$ that computes an inner product in a (possibly infinite-dimensional) feature space. A symmetric function is a valid kernel if and only if every Gram matrix it produces is PSD. See [Kernel Methods and SVMs](/content/posts/kernel-methods-and-svms).
- **Kernel trick**: Running an algorithm that depends on the data only through inner products with a kernel substituted for the inner product, so that a linear method becomes nonlinear in the original inputs without computing $\phi$ explicitly.
- **$k$-nearest neighbors ($k$-NN)**: Predicting the label of $\mathbf{x}$ by a vote (classification) or average (regression) over the $k$ closest training points. A nonparametric baseline whose flexibility is controlled by $k$.
- **Lasso**: Least squares with an $\ell_1$ penalty $\lambda \|\mathbf{w}\|_1$ [@tibshirani1996lasso]. The penalty sets some coefficients exactly to zero, which performs variable selection.
- **Likelihood**: The probability (or density) of the observed data viewed as a function of the parameters, $L(\theta) = p(\mathcal{D} \mid \theta)$. It is not a probability distribution over $\theta$.
- **Linear regression**: Modeling a real-valued target as $y = \mathbf{w}^\top \mathbf{x} + \varepsilon$. With Gaussian noise, maximum likelihood is least squares. See [Regression as Maximum Likelihood](/content/posts/regression-as-maximum-likelihood) and the [analysis sandbox](/lab/analysis-sandbox).
- **Logistic regression**: A linear classifier that models $p(y = 1 \mid \mathbf{x}) = \sigma(\mathbf{w}^\top \mathbf{x})$ with the logistic sigmoid $\sigma(z) = 1/(1 + e^{-z})$, fitted by minimizing the convex cross-entropy loss [@cox1958regression].
- **Loss function**: A function $\ell(\hat{y}, y) \ge 0$ that scores a prediction against the target: squared error for regression, cross-entropy or hinge loss for classification.
- **Maximum a posteriori (MAP) estimation**: Choosing $\hat{\theta} = \arg\max_\theta \, p(\mathcal{D} \mid \theta)\, p(\theta)$. A Gaussian prior gives ridge (an $\ell_2$ penalty); a Laplace prior gives the lasso (an $\ell_1$ penalty).
- **Maximum likelihood estimation (MLE)**: Choosing $\hat{\theta} = \arg\max_\theta \, \log p(\mathcal{D} \mid \theta)$. Most standard losses are negative log-likelihoods of some noise model [@bishop2006prml].
- **Overfitting**: Fitting the training data, including its noise, so closely that performance on new data suffers. Detected by a gap between training and validation error.
- **Precision and recall**: For a binary classifier, precision is the fraction of predicted positives that are positive and recall is the fraction of actual positives that are predicted positive. The $F_1$ score is their harmonic mean.
- **Principal component analysis (PCA)**: Projecting centered data onto the $k$ orthogonal directions of maximal variance, the top eigenvectors of the sample covariance matrix or equivalently the top right singular vectors of the data matrix [@pearson1901lines; @hotelling1933analysis]. See [PCA and SVD](/content/posts/pca-svd-geometry).
- **Random forest**: An ensemble of decision trees, each grown on a bootstrap sample with a random subset of features considered at each split; predictions are averaged. Averaging decorrelated trees reduces variance.
- **Regression**: Supervised learning with a real-valued target.
- **Regularization**: Any modification of the learning problem that discourages complex solutions, such as a norm penalty, early stopping, dropout or data augmentation. It trades a little bias for less variance.
- **Ridge regression**: Least squares with an $\ell_2$ penalty $\lambda \|\mathbf{w}\|_2^2$ [@hoerl1970ridge], with closed form $\hat{\mathbf{w}} = (\mathbf{X}^\top \mathbf{X} + \lambda \mathbf{I})^{-1} \mathbf{X}^\top \mathbf{y}$. It is the MAP estimate under a Gaussian prior.
- **ROC curve and AUC**: The receiver operating characteristic curve plots the true positive rate against the false positive rate as the decision threshold varies. The area under it (AUC) is the probability that a random positive is scored above a random negative.
- **Supervised learning**: Learning a map from inputs to targets from labeled examples $(\mathbf{x}_i, y_i)$.
- **Support vector**: A training point with a non-zero dual variable in an SVM solution; it lies on or inside the margin. Only support vectors determine the decision function.
- **Support vector machine (SVM)**: A classifier that maximizes the margin between classes, solved as a convex quadratic program whose dual depends only on inner products, so it can be kernelized [@cortes1995support]. See [Kernel Methods and SVMs](/content/posts/kernel-methods-and-svms) and the [duality explorer](/lab/duality-explorer).
- **Test set**: Data held out until the end and used once, to estimate the performance of the final model.
- **Training set**: Data used to fit the model's parameters.
- **Underfitting**: A model too simple, or trained too little, to capture the structure in the data; training error itself is high.
- **Unsupervised learning**: Learning structure from inputs alone, without targets: clustering, density estimation, dimensionality reduction and generative modeling.
- **Validation set**: Data held out from training and used to choose hyperparameters and to decide when to stop training.

## Deep learning

- **Activation function**: The elementwise nonlinearity applied after a linear layer, such as ReLU, sigmoid, tanh or GELU. Without it, a stack of linear layers is a single linear map.
- **Adam**: A stochastic optimizer that scales each parameter's step by running estimates of the first and second moments of its gradient, with bias correction for the zero initialization of those estimates [@kingma2015adam]. See [First-Order Methods](/content/posts/first-order-methods-gd-to-adam) and the [optimizer playground](/lab/optimizer-playground).
- **Attention**: A mechanism that computes an output as a weighted average of value vectors, with weights from a softmax over query-key similarities. Scaled dot-product attention is $\mathrm{softmax}(\mathbf{Q}\mathbf{K}^\top / \sqrt{d_k})\, \mathbf{V}$ [@vaswani2017attention]. See the [attention viewer](/lab/attention-viewer).
- **Autoencoder**: A network trained to reconstruct its input through a lower-dimensional or otherwise constrained bottleneck. A linear autoencoder with squared loss learns the same subspace as PCA.
- **Automatic differentiation**: Computing exact derivatives of a program by applying the chain rule to its elementary operations. Reverse mode, which backpropagation is an instance of, costs a small constant multiple of one function evaluation for a scalar output.
- **Backpropagation**: Reverse-mode automatic differentiation applied to a neural network's loss: one forward pass stores intermediate values, and one backward pass propagates gradients from the loss to every parameter [@rumelhart1986learning]. See [Backpropagation from Scratch](/content/posts/backpropagation-from-scratch).
- **Batch normalization**: Normalizing each feature by its mean and variance over the mini-batch, followed by a learned scale and shift. It usually allows larger learning rates. See [Why Deep Networks Train](/content/posts/why-deep-networks-train).
- **Convolutional neural network (CNN)**: A network built from convolutional layers, which apply the same small filter at every spatial position. Weight sharing builds in translation equivariance. See [Convolutions from Scratch](/content/posts/convolutions-from-scratch) and the [convolution explorer](/lab/conv-explorer).
- **Diffusion model**: A generative model that learns to reverse a fixed process that gradually adds Gaussian noise to data; sampling starts from noise and denoises step by step. See [Generative Models](/content/posts/generative-models-vae-gan-diffusion).
- **Double descent**: The observation that test error can fall, rise to a peak near the interpolation threshold (where the model can just fit the training data), and fall again as model size keeps increasing. See [Generalization and Double Descent](/content/posts/generalization-and-double-descent).
- **Dropout**: A regularizer that sets each unit's activation to zero with probability $p$ during training and rescales the survivors, so the network cannot rely on any single unit.
- **Embedding**: A learned dense vector representing a discrete object such as a token, a node or a user. See [Word Embeddings](/content/posts/word-embeddings-word2vec-glove) and the [embedding-space flythrough](/lab/embedding-space-3d).
- **Epoch**: One full pass over the training set.
- **Fine-tuning**: Continuing to train a pretrained model on a new task or dataset, usually with a smaller learning rate, sometimes updating only some parameters.
- **Generative adversarial network (GAN)**: A generator and a discriminator trained against each other: the discriminator learns to tell real from generated samples, and the generator learns to fool it. See [Generative Models](/content/posts/generative-models-vae-gan-diffusion).
- **Gradient clipping**: Rescaling a gradient whose norm exceeds a threshold before the update, to prevent rare large gradients from destabilizing training.
- **Graph neural network (GNN)**: A network that updates each node's representation by aggregating messages from its neighbors, repeated for several layers. See [GNN Message Passing from Scratch](/content/posts/gnn-message-passing-from-scratch) and the [GNN demo](/lab/gnn-message-passing).
- **Layer normalization**: Normalizing each example's features by their own mean and variance, independent of the batch. It is the standard normalization in transformers.
- **Learning rate**: The step size $\eta$ in a gradient update $\theta \leftarrow \theta - \eta \nabla \mathcal{L}(\theta)$. Usually the most important hyperparameter, often varied over training by a schedule.
- **Mini-batch**: A small random subset of the training set used to estimate the gradient in one step of stochastic gradient descent.
- **Multilayer perceptron (MLP)**: A feedforward network of fully connected layers with nonlinear activations between them. See the [architecture explorer](/lab/nn-architecture-3d).
- **ReLU**: The rectified linear unit $\max(0, z)$. Its gradient is 1 for positive inputs, which helps gradients flow through deep networks.
- **Residual connection**: A skip connection that computes $\mathbf{h} + F(\mathbf{h})$ instead of $F(\mathbf{h})$, so each block learns a correction to the identity. It makes very deep networks trainable. See [ResNet Paper Notes](/content/posts/resnet-paper-notes).
- **Self-attention**: Attention in which queries, keys and values are all computed from the same sequence, so every position can read from every other. See [Transformer Paper Notes](/content/posts/transformer-paper-notes).
- **Softmax**: The map $\mathrm{softmax}(\mathbf{z})_k = e^{z_k} / \sum_j e^{z_j}$, which turns a vector of scores (logits) into a probability distribution. Subtracting $\max_j z_j$ before exponentiating avoids overflow and does not change the result.
- **Tokenization**: Splitting text into units (tokens) from a fixed vocabulary, typically subwords, before embedding. See [Tokenization](/content/posts/tokenization-bpe-wordpiece-unigram) and the [tokenizer playground](/lab/tokenizer-playground).
- **Transfer learning**: Reusing representations learned on one task or dataset for another, typically by fine-tuning a pretrained model.
- **Transformer**: An architecture built from stacked self-attention and position-wise feedforward blocks with residual connections and layer normalization, without recurrence or convolution [@vaswani2017attention]. See [Transformer Paper Notes](/content/posts/transformer-paper-notes).
- **Vanishing and exploding gradients**: In deep or recurrent networks, the backpropagated gradient is a product of many Jacobians and can shrink or grow exponentially with depth. Initialization schemes, normalization and residual connections counter it. See [Why Deep Networks Train](/content/posts/why-deep-networks-train).
- **Variational autoencoder (VAE)**: A latent-variable generative model trained by maximizing the evidence lower bound (ELBO), with an encoder that outputs an approximate posterior over latents and a decoder that outputs a likelihood over data. See [Generative Models](/content/posts/generative-models-vae-gan-diffusion).
- **Weight decay**: Shrinking parameters toward zero at every step. For plain SGD it is equivalent to an $\ell_2$ penalty; for adaptive methods such as Adam the two differ, which motivates decoupled weight decay (AdamW).

## Reinforcement learning

- **Action**: The choice $a \in \mathcal{A}$ an agent makes at each time step.
- **Actor-critic**: A method that learns both a policy (the actor) and a value function (the critic), and uses the critic to reduce the variance of the actor's policy-gradient updates [@sutton2018rl].
- **Advantage function**: $A^\pi(s, a) = Q^\pi(s, a) - V^\pi(s)$, how much better action $a$ is than the policy's average behavior in state $s$. Policy-gradient methods weight log-probability gradients by advantage estimates.
- **Bellman equation**: The recursive consistency condition for a policy's value, $V^\pi(s) = \sum_a \pi(a \mid s) \sum_{s'} P(s' \mid s, a)\,[r(s, a, s') + \gamma V^\pi(s')]$. See [MDPs and Bellman Equations](/content/posts/mdps-and-bellman-equations).
- **Bellman optimality equation**: $V^*(s) = \max_a \sum_{s'} P(s' \mid s, a)\,[r(s, a, s') + \gamma V^*(s')]$. For $\gamma < 1$ its right-hand side is a contraction, so it has a unique fixed point [@puterman1994mdp].
- **Contextual bandit**: A bandit problem in which the learner observes a context (features) before each choice, and the best arm depends on it. One step of an MDP with no state transitions.
- **Deadly triad**: The combination of function approximation, bootstrapping and off-policy learning, under which value-based methods can diverge [@sutton2018rl].
- **Deep Q-network (DQN)**: Q-learning with a neural network approximating $Q$, stabilized by experience replay and a periodically updated target network [@mnih2015human]. See [Q-Learning to DQN](/content/posts/q-learning-to-dqn).
- **Discount factor**: The constant $\gamma \in [0, 1)$ that weights a reward $k$ steps ahead by $\gamma^k$. It keeps infinite-horizon returns finite and sets an effective horizon of roughly $1/(1 - \gamma)$.
- **Episode**: One run of interaction from an initial state to a terminal state (or a time limit).
- **Epsilon-greedy**: Exploration by taking a uniformly random action with probability $\varepsilon$ and the greedy action otherwise.
- **Experience replay**: Storing past transitions in a buffer and training on random mini-batches drawn from it, which breaks the correlation between consecutive samples and reuses data.
- **Exploration-exploitation tradeoff**: The tension between choosing the action that currently looks best and trying others to learn whether they are better. Bandits isolate it. See [Multi-Armed Bandits](/content/posts/multi-armed-bandits).
- **Function approximation**: Representing a value function or policy with a parameterized function, such as a linear model or a neural network, instead of a table, so that experience generalizes across states.
- **Generalized advantage estimation (GAE)**: An advantage estimator that takes an exponentially weighted average of $k$-step temporal-difference estimates with parameter $\lambda$, trading bias for variance.
- **Markov decision process (MDP)**: A tuple $(\mathcal{S}, \mathcal{A}, P, r, \gamma)$ of states, actions, transition probabilities $P(s' \mid s, a)$, rewards and a discount factor. The standard formal model of sequential decision making [@puterman1994mdp]. See [MDPs and Bellman Equations](/content/posts/mdps-and-bellman-equations).
- **Model-based RL**: Reinforcement learning that learns or uses a model of $P$ and $r$ to plan, as opposed to learning values or policies directly from experience.
- **Model-free RL**: Reinforcement learning that learns values or policies from sampled transitions without building a model of the dynamics. Q-learning and policy gradients are model-free.
- **Monte Carlo methods (RL)**: Estimating values by averaging complete returns observed after visiting a state. Unbiased but high-variance, and they need episodes to end.
- **Multi-armed bandit**: A repeated choice among $K$ actions ("arms") with unknown reward distributions, with the goal of maximizing cumulative reward or, equivalently, minimizing regret [@lattimore2020bandit]. See [Multi-Armed Bandits](/content/posts/multi-armed-bandits) and the [bandit demo](/lab/bandit-rl).
- **Off-policy learning**: Learning about a target policy from data generated by a different behavior policy. Q-learning is off-policy.
- **On-policy learning**: Learning about the same policy that generates the data. SARSA and vanilla policy gradients are on-policy.
- **Partially observable MDP (POMDP)**: An MDP in which the agent receives observations that only partially reveal the state, so optimal behavior depends on a belief over states.
- **Policy**: A rule $\pi(a \mid s)$ that maps states to (distributions over) actions. A deterministic policy is written $a = \pi(s)$.
- **Policy evaluation**: Computing $V^\pi$ for a fixed policy, for example by iterating the Bellman equation to its fixed point.
- **Policy gradient theorem**: The gradient of expected return with respect to policy parameters is $\nabla_\theta J(\theta) = \mathbb{E}_\pi[\nabla_\theta \log \pi_\theta(a \mid s)\, Q^\pi(s, a)]$, up to a state-weighting constant, so it can be estimated from sampled trajectories without differentiating the dynamics [@sutton2018rl]. See [Policy Gradients](/content/posts/policy-gradients-reinforce-to-ppo).
- **Policy iteration**: Alternating full policy evaluation with greedy policy improvement. In a finite MDP it terminates with an optimal policy after finitely many iterations.
- **Proximal policy optimization (PPO)**: A policy-gradient method that maximizes a clipped surrogate objective, so an update gains nothing from pushing the probability ratio between the new and old policies beyond $[1 - \epsilon, 1 + \epsilon]$ [@schulman2017ppo].
- **Q-function (action-value function)**: $Q^\pi(s, a)$, the expected return from taking action $a$ in state $s$ and following $\pi$ afterwards.
- **Q-learning**: The off-policy temporal-difference update $Q(s, a) \leftarrow Q(s, a) + \alpha\,[r + \gamma \max_{a'} Q(s', a') - Q(s, a)]$. In the tabular case it converges to $Q^*$ if every state-action pair is updated infinitely often and the step sizes decay appropriately [@watkins1992q]. See the [gridworld demo](/lab/gridworld-rl).
- **Regret**: The difference between the cumulative reward of the best fixed strategy in hindsight (or of the optimal policy) and the reward actually collected. Good bandit algorithms have regret that grows sublinearly, often logarithmically, in time.
- **REINFORCE**: The Monte Carlo policy-gradient algorithm that updates $\theta$ in the direction $G_t \nabla_\theta \log \pi_\theta(a_t \mid s_t)$, where $G_t$ is the observed return [@williams1992simple]. See the [policy gradient demo](/lab/policy-gradient).
- **Return**: The cumulative (discounted) reward from time $t$, $G_t = \sum_{k=0}^\infty \gamma^k r_{t+k+1}$.
- **Reward**: The scalar feedback $r_t$ the environment emits after each step. The reward function defines the task.
- **SARSA**: The on-policy temporal-difference control update that bootstraps from the action actually taken next, $Q(s, a) \leftarrow Q(s, a) + \alpha\,[r + \gamma Q(s', a') - Q(s, a)]$. The name lists the quintuple $(s, a, r, s', a')$.
- **State**: The information $s \in \mathcal{S}$ that, under the Markov assumption, summarizes everything relevant about the past for predicting the future.
- **Target network**: A lagged copy of the value network used to compute bootstrap targets in DQN, updated only periodically so the targets do not shift at every step.
- **Temporal-difference (TD) learning**: Updating a value estimate toward a bootstrapped target, such as $r + \gamma V(s')$, that uses the current estimate of the next state's value. The TD error is $\delta = r + \gamma V(s') - V(s)$.
- **Thompson sampling**: A Bayesian bandit strategy that samples a parameter from the posterior and plays the arm that is best under that sample, so each arm is chosen with the posterior probability that it is optimal [@lattimore2020bandit].
- **Trajectory**: A sequence of states, actions and rewards $(s_0, a_0, r_1, s_1, a_1, r_2, \dots)$ generated by a policy interacting with an environment.
- **Upper confidence bound (UCB)**: A bandit strategy that plays the arm with the largest optimistic estimate, such as UCB1's index $\hat{\mu}_i + \sqrt{2 \ln t / n_i}$, where $n_i$ is the number of pulls of arm $i$ [@auer2002finite].
- **Value function**: $V^\pi(s) = \mathbb{E}_\pi[G_t \mid s_t = s]$, the expected return from state $s$ under policy $\pi$. The optimal value function is $V^*(s) = \max_\pi V^\pi(s)$.
- **Value iteration**: Repeatedly applying the Bellman optimality operator, $V_{k+1}(s) = \max_a \sum_{s'} P(s' \mid s, a)\,[r + \gamma V_k(s')]$. It converges geometrically to $V^*$ for $\gamma < 1$. See the [gridworld demo](/lab/gridworld-rl).

## Continuous optimization

- **Barrier method**: Handling inequality constraints $g_i(\mathbf{x}) \le 0$ by adding a term such as $-\mu \sum_i \log(-g_i(\mathbf{x}))$ to the objective and driving $\mu \to 0$. The basis of interior-point methods [@boyd2004convex].
- **Convex function**: A function with $f(\theta \mathbf{x} + (1 - \theta) \mathbf{y}) \le \theta f(\mathbf{x}) + (1 - \theta) f(\mathbf{y})$ for all $\mathbf{x}, \mathbf{y}$ in its domain and $\theta \in [0, 1]$. Every local minimum of a convex function is global. See [Convex Sets and Functions](/content/posts/convex-sets-and-functions).
- **Convex optimization problem**: Minimizing a convex function over a convex set, in standard form with convex inequality constraints and affine equality constraints [@boyd2004convex].
- **Convex set**: A set that contains the line segment between any two of its points.
- **Duality gap**: The difference between the primal objective value and the dual objective value at a pair of feasible points. It is non-negative by weak duality and certifies how far a solution is from optimal.
- **Feasible set**: The set of points that satisfy all constraints of an optimization problem.
- **First-order method**: An algorithm that uses only function values and gradients (or subgradients), such as gradient descent, momentum methods and Adam.
- **Global and local minimum**: $\mathbf{x}^*$ is a global minimum if $f(\mathbf{x}^*) \le f(\mathbf{x})$ for every feasible $\mathbf{x}$, and a local minimum if this holds in some neighborhood of $\mathbf{x}^*$.
- **Gradient descent**: The iteration $\mathbf{x}_{k+1} = \mathbf{x}_k - \eta \nabla f(\mathbf{x}_k)$. For an $L$-smooth convex function with $\eta = 1/L$, the objective gap after $k$ steps is $O(1/k)$. See [First-Order Methods](/content/posts/first-order-methods-gd-to-adam) and the [loss landscape demo](/lab/loss-landscape-3d).
- **Interior-point method**: A method that follows a central path of strictly feasible points, defined by a barrier, toward the optimum, taking Newton steps. Karmarkar's 1984 algorithm started the modern line of polynomial-time interior-point methods for linear programming [@karmarkar1984new]. See [Interior-Point Methods](/content/posts/interior-point-methods).
- **Karush-Kuhn-Tucker (KKT) conditions**: Stationarity of the Lagrangian, primal feasibility, dual feasibility ($\lambda_i \ge 0$) and complementary slackness ($\lambda_i g_i(\mathbf{x}) = 0$). Necessary for optimality under a constraint qualification, and sufficient for convex problems. See [Lagrangian Duality and KKT](/content/posts/lagrangian-duality-and-kkt).
- **Lagrangian**: For $\min f(\mathbf{x})$ subject to $g_i(\mathbf{x}) \le 0$ and $h_j(\mathbf{x}) = 0$, the function $\mathcal{L}(\mathbf{x}, \boldsymbol{\lambda}, \boldsymbol{\nu}) = f(\mathbf{x}) + \sum_i \lambda_i g_i(\mathbf{x}) + \sum_j \nu_j h_j(\mathbf{x})$. Minimizing it over $\mathbf{x}$ gives the dual function.
- **L-BFGS**: Limited-memory BFGS, a quasi-Newton method that represents its inverse-Hessian approximation implicitly by the last $m$ pairs of position and gradient differences, so memory is linear in dimension [@nocedal2006numerical]. See [Newton, Quasi-Newton and L-BFGS](/content/posts/newton-quasi-newton-lbfgs).
- **Line search**: Choosing the step size along a search direction at each iteration, for example by backtracking until the Armijo sufficient-decrease condition holds.
- **Momentum**: Adding a fraction of the previous step to the current one, $\mathbf{v}_{k+1} = \beta \mathbf{v}_k - \eta \nabla f(\mathbf{x}_k)$, $\mathbf{x}_{k+1} = \mathbf{x}_k + \mathbf{v}_{k+1}$. It damps oscillation across narrow valleys and speeds progress along them.
- **Newton's method**: The iteration $\mathbf{x}_{k+1} = \mathbf{x}_k - [\nabla^2 f(\mathbf{x}_k)]^{-1} \nabla f(\mathbf{x}_k)$. Near a minimum with positive definite Hessian it converges quadratically.
- **Objective function**: The function an optimization problem minimizes or maximizes. In machine learning it is the loss plus any regularizer.
- **Quadratic program (QP)**: Minimizing a quadratic objective $\frac{1}{2} \mathbf{x}^\top \mathbf{P} \mathbf{x} + \mathbf{q}^\top \mathbf{x}$ subject to linear constraints. Convex if $\mathbf{P}$ is PSD. The SVM is a QP.
- **Quasi-Newton method**: A method that builds an approximation of the Hessian (or its inverse) from successive gradient differences, such as BFGS, achieving superlinear convergence without second derivatives.
- **Slater's condition**: For a convex problem, the existence of a strictly feasible point (all non-affine inequality constraints strictly satisfied). It implies strong duality [@boyd2004convex].
- **Stochastic gradient descent (SGD)**: Gradient descent with the full gradient replaced by an unbiased estimate from a mini-batch. The workhorse of deep learning.
- **Strong convexity**: $f$ is $\mu$-strongly convex if $f(\mathbf{x}) - \frac{\mu}{2} \|\mathbf{x}\|^2$ is convex. Gradient descent on a strongly convex, smooth function converges linearly, at a rate governed by the condition number $L / \mu$.
- **Strong duality**: Equality of the primal and dual optimal values. It holds for linear programs with a finite optimum and for convex problems satisfying a constraint qualification such as Slater's.
- **Subgradient**: A vector $\mathbf{g}$ with $f(\mathbf{y}) \ge f(\mathbf{x}) + \mathbf{g}^\top (\mathbf{y} - \mathbf{x})$ for all $\mathbf{y}$. It generalizes the gradient to non-differentiable convex functions such as $|x|$ or the hinge loss.
- **Weak duality**: For any primal-feasible $\mathbf{x}$ and dual-feasible $(\boldsymbol{\lambda}, \boldsymbol{\nu})$, the dual value is at most the primal value. It holds for every optimization problem, convex or not. See the [convexity and duality explorer](/lab/duality-explorer).

## Operations research and discrete optimization

- **Approximation algorithm**: A polynomial-time algorithm with a proven bound on how far its solution can be from optimal; an $\alpha$-approximation for minimization returns a solution of cost at most $\alpha$ times the optimum [@williamson2011approx].
- **Basic feasible solution**: For an LP in standard form, a feasible point determined by setting $n - m$ variables to zero and solving for the $m$ basic variables. Basic feasible solutions are exactly the vertices of the feasible polyhedron. See [Linear Programming and the Simplex Method](/content/posts/linear-programming-and-simplex).
- **Branch and bound**: Solving a discrete problem by recursively splitting it into subproblems (branching) and discarding any subproblem whose relaxation bound cannot beat the best known solution (bounding). Introduced for integer programming by Land and Doig [@land1960automatic]. See the [branch-and-bound demo](/lab/branch-and-bound).
- **Branch and cut**: Branch and bound in which cutting planes are added at the nodes of the search tree to tighten the LP relaxations. The core of modern MIP solvers. See [Integer Programming: Branch and Cut](/content/posts/integer-programming-branch-and-cut).
- **Capacitated vehicle routing problem (CVRP)**: Find minimum-cost routes from a depot that visit every customer exactly once, such that the total demand on each route does not exceed the vehicle capacity [@toth2014vehicle].
- **Column generation**: Solving an LP with very many variables by starting with a subset and repeatedly adding a variable with negative reduced cost, found by solving a pricing subproblem. Branch and price embeds it in branch and bound.
- **Combinatorial optimization**: Optimizing over a finite (but typically exponentially large) set of discrete structures such as paths, tours, assignments or subsets [@korte2018combinatorial]. See the legacy post [Combinatorial Optimization: an Introduction](/content/posts/Combinatorial_Optimization_an_Introduction).
- **Cutting plane**: A linear inequality that is satisfied by every integer-feasible point but violated by the current fractional LP solution. Adding it tightens the relaxation; Gomory cuts are the classical example.
- **Dynamic programming**: Solving a problem by combining the optimal solutions of overlapping subproblems, according to a recursion (Bellman's principle of optimality). See [Dynamic Programming: Knapsack and Scheduling](/content/posts/dynamic-programming-knapsack-scheduling).
- **Genetic algorithm**: A population-based metaheuristic that evolves candidate solutions by selection, crossover and mutation.
- **Greedy algorithm**: An algorithm that builds a solution one irrevocable step at a time, each time taking the locally best choice. Optimal for some problems (minimum spanning trees), a heuristic for most.
- **Heuristic**: A method that finds good solutions quickly without a guarantee of optimality or of a bound on the gap.
- **Integer linear program (ILP)**: A linear program in which all variables are additionally required to be integers. NP-hard in general [@wolsey2020ip].
- **Knapsack problem**: Choose a subset of items with weights $w_i$ and values $v_i$ that maximizes total value subject to total weight at most $W$. Solvable in pseudo-polynomial $O(nW)$ time by dynamic programming. See the [knapsack demo](/lab/knapsack-dp).
- **Large neighborhood search (LNS)**: A local search that, at each step, destroys part of the current solution and repairs it, often with a heuristic or an exact solver. Adaptive LNS chooses among several destroy and repair operators based on their past success.
- **Linear program (LP)**: Minimizing a linear objective $\mathbf{c}^\top \mathbf{x}$ subject to linear constraints, for example $\mathbf{A}\mathbf{x} = \mathbf{b}$, $\mathbf{x} \ge \mathbf{0}$ [@bertsimas1997lo]. See [Linear Programming and the Simplex Method](/content/posts/linear-programming-and-simplex) and the [simplex demo](/lab/simplex-2d).
- **Linear relaxation**: The LP obtained from an integer program by dropping the integrality constraints. Its optimal value is a bound on the integer optimum (a lower bound for minimization).
- **Local search**: Improving a solution by repeatedly moving to a better solution in a neighborhood defined by small changes, until no improving move exists (a local optimum).
- **Makespan**: In scheduling, the completion time of the last job. Minimizing makespan is a standard objective. See the [scheduling demo](/lab/scheduling-gantt).
- **Metaheuristic**: A high-level strategy for guiding local or constructive heuristics past local optima, such as simulated annealing, tabu search, genetic algorithms and LNS. See [Metaheuristics for Combinatorial Optimization](/content/posts/metaheuristics-for-combinatorial-optimization).
- **Mixed-integer linear program (MILP or MIP)**: A linear program in which some variables must be integers. The standard modeling language of operations research. See the [in-browser LP/MIP solver](/lab/lp-solver-wasm).
- **Neural combinatorial optimization**: Training neural networks, often with reinforcement learning, to construct or improve solutions to combinatorial problems, either as standalone heuristics or inside classical solvers [@bengio2021ml4co; @kool2019attention]. See [RL for Combinatorial Optimization](/content/posts/rl-for-combinatorial-optimization) and the legacy post [Attention, Learn to Solve Routing Problems](/content/posts/Attention_Learn_to_Solve_Routing_Problem).
- **NP-hard**: At least as hard as every problem in NP under polynomial-time reductions. No polynomial-time algorithm is known for any NP-hard problem, and none exists unless P = NP. TSP, VRP and ILP are NP-hard.
- **Optimality gap**: For a minimization MIP, the relative difference between the best known feasible solution (the incumbent) and the best proven lower bound. A solver proves optimality when the gap reaches zero.
- **Polyhedron**: A set of the form $\{\mathbf{x} : \mathbf{A}\mathbf{x} \le \mathbf{b}\}$; a bounded polyhedron is a polytope. The feasible set of every LP is a polyhedron.
- **Reduced cost**: In the simplex method, the rate at which the objective changes if a non-basic variable is increased from zero. A basis is optimal (for minimization) when all reduced costs are non-negative.
- **Scheduling**: Assigning jobs to machines and times to optimize an objective such as makespan, total tardiness or weighted completion time, subject to precedence and resource constraints.
- **Simplex method**: Dantzig's algorithm for LP, which moves between adjacent vertices of the feasible polyhedron, improving the objective at each pivot. Its worst case is exponential, but it is efficient in practice [@bertsimas1997lo]. See the [simplex demo](/lab/simplex-2d).
- **Simulated annealing**: A metaheuristic that accepts a worsening move of size $\Delta$ with probability $e^{-\Delta / T}$ and gradually lowers the temperature $T$ [@kirkpatrick1983sa]. See the [TSP and VRP heuristics demo](/lab/tsp-vrp).
- **Tabu search**: A local search that forbids recently made moves (keeps them on a tabu list) for a number of iterations, so the search can leave local optima without cycling back.
- **Totally unimodular (TU) matrix**: A matrix in which every square submatrix has determinant $-1$, $0$ or $1$. If $\mathbf{A}$ is TU and $\mathbf{b}$ is integral, every vertex of $\{\mathbf{x} : \mathbf{A}\mathbf{x} \le \mathbf{b}, \mathbf{x} \ge \mathbf{0}\}$ is integral, so the LP relaxation solves the integer program. Network flow and bipartite matching constraint matrices are TU.
- **Traveling salesman problem (TSP)**: Find the shortest tour that visits every city exactly once and returns to the start. The canonical NP-hard routing problem.
- **Two-opt (2-opt)**: A TSP local-search move that removes two edges of the tour and reconnects the two paths the other way, which reverses a segment. A tour is 2-optimal when no such move shortens it.
- **Vehicle routing problem (VRP)**: The family of problems that route a fleet of vehicles from one or more depots to serve customers at minimum cost, introduced as the truck dispatching problem by Dantzig and Ramser [@dantzig1959truck]. See the [Vehicle Routing Field Guide](/content/posts/vehicle-routing-field-guide) and the legacy reports on the [VRP](/content/reports/vrp) and the [PCVRP](/content/reports/pcvrp).
- **VRP with time windows (VRPTW)**: A VRP variant in which each customer must be served within a given time interval.

## Common confusions

A few pairs of terms are used loosely enough to cause real misunderstandings.

- **Dynamic programming in RL versus in OR.** In both fields it means solving a problem through a recursion over subproblems. In RL it usually refers specifically to value and policy iteration with a known model; in OR it refers to any such recursion, such as the knapsack table. The Bellman equation is the shared ancestor.
- **Convex versus easy.** Convexity guarantees that local minima are global, which is what makes problems tractable in practice, but a convex problem can still be large or badly conditioned. Conversely, deep network training is non-convex and nonetheless works well in practice for reasons that are still an active research question; see [Why Deep Networks Train](/content/posts/why-deep-networks-train).
- **Kernel in ML versus kernel in CNNs.** A kernel in kernel methods is a positive semidefinite similarity function; a kernel in a CNN is a small filter of weights. They are unrelated.
- **Bias.** "Bias" can mean the intercept term $b$ of a linear model, the statistical bias of an estimator, or a systematic unfairness of a model toward a group. Context decides.
- **Regret in bandits versus in online learning.** Both compare against the best fixed choice in hindsight, but in stochastic bandits the comparison is usually to the arm with the highest mean, while in adversarial online learning it is to the best fixed action on the realized sequence [@lattimore2020bandit].
- **Relaxation versus approximation.** A relaxation enlarges the feasible set to get a bound; an approximation algorithm returns a feasible solution with a guaranteed ratio to the optimum. Many approximation algorithms round the solution of a relaxation [@williamson2011approx].

## Key takeaways

- Machine learning, reinforcement learning and operations research share one mathematical core: optimization over a model, a policy or a combinatorial structure.
- Most training losses are negative log-likelihoods; most regularizers are log-priors.
- Value-based RL and dynamic programming in OR both rest on the Bellman recursion.
- Convexity and duality are the bridge between continuous optimization, SVMs and the LP relaxations behind integer programming.
- When a term seems to mean two things, check which field's definition the author is using.

## Further reading

- For a guided order through these topics, see [A Learning Path from Machine Learning to RL and Operations Research](/content/posts/learning-path-ml-rl-or).
- Deisenroth, Faisal and Ong, *Mathematics for Machine Learning*, for the linear algebra, calculus and probability in the first section [@deisenroth2020mml].
- Bishop [@bishop2006prml] and Hastie, Tibshirani and Friedman [@hastie2009esl] for the machine learning entries; Goodfellow, Bengio and Courville [@goodfellow2016deep] for deep learning.
- Sutton and Barto [@sutton2018rl] for reinforcement learning; Lattimore and Szepesvári [@lattimore2020bandit] for bandits.
- Boyd and Vandenberghe [@boyd2004convex] and Nocedal and Wright [@nocedal2006numerical] for continuous optimization; Bertsimas and Tsitsiklis [@bertsimas1997lo], Wolsey [@wolsey2020ip] and Korte and Vygen [@korte2018combinatorial] for linear, integer and combinatorial optimization.
- The legacy notes on [Reinforcement Learning: An Introduction](/content/posts/Notes_on_RL_an_Introduction) cover the RL vocabulary chapter by chapter.
- Previous in this series: [Kernel Methods and SVMs](/content/posts/kernel-methods-and-svms). Next: [A Learning Path from Machine Learning to RL and Operations Research](/content/posts/learning-path-ml-rl-or).
