import type { ProjectInput, ProjectRecord } from '@/src/interfaces/project';
import { validateProjectInputs, validateProjectRecord } from './validate';

/**
 * Public project cards, moved off the projects page so the explorer, the
 * search index, and the case-study template share one catalog.
 *
 * Copy is taken from the previous cards and the draft write-ups. Outcomes
 * stay qualitative. Measured scores are not copied here; the dissertation
 * page points at the PDF for those tables.
 */
export const SHOWCASE_PROJECTS: readonly ProjectInput[] = [
  {
    id: 'clt-contrastive-learning-transformer',
    writeupSlug: 'clt-contrastive-learning-transformer',
    title: 'Contrastive Learning Transformer (CLT)',
    excerpt:
      'For label-efficient semantic segmentation. Explored transformer architectures to improve segmentation with limited labeled data.',
    category: 'AI Research',
    technologies: ['Deep Learning', 'Computer Vision'],
    outcomes: [
      'The project card describes an exploration of transformer architectures for semantic segmentation when labeled data is limited. It does not report a measured result.',
    ],
    metrics: [
      { label: 'Task', value: 'Label-efficient semantic segmentation', kind: 'descriptive' },
      { label: 'Method, as named', value: 'Transformer architectures', kind: 'descriptive' },
    ],
    media: [],
    links: [],
    related: [
      { label: 'Semantic and instance segmentation', href: '/content/posts/semantic-and-instance-segmentation' },
      { label: 'Vision Transformer paper notes', href: '/content/posts/vision-transformer-paper-notes' },
      { label: 'CLIP paper notes', href: '/content/posts/clip-paper-notes' },
    ],
    architecture: [],
    chapters: [
      {
        id: 'problem',
        title: 'Problem',
        role: 'problem',
        summary: 'Semantic segmentation with limited labeled data, which the project card calls label efficiency.',
        anchor: 'overview',
      },
      {
        id: 'constraints',
        title: 'Constraints',
        role: 'constraints',
        summary: 'Not stated on the project card. The draft does not add a dataset, compute budget, or labeling setup.',
      },
      {
        id: 'approach',
        title: 'Approach',
        role: 'approach',
        summary: 'The card says the project explored transformer architectures for that setting. It does not say how contrastive learning was used.',
        anchor: 'motivation-and-approach',
      },
      {
        id: 'architecture',
        title: 'Architecture',
        role: 'architecture',
        summary: 'No architecture is published on the card or in the draft. The diagram is omitted on purpose.',
      },
      {
        id: 'experiment',
        title: 'Experiment',
        role: 'experiment',
        summary: 'No dataset, baseline, or protocol is stated in the sources.',
      },
      {
        id: 'outcome',
        title: 'Outcome',
        role: 'outcome',
        summary: 'No numbers have been added. The card does not claim an improvement.',
      },
      {
        id: 'limitations',
        title: 'Limitations',
        role: 'limitations',
        summary: 'Dates, setting, method, and results are unknown until the author confirms them. See the draft banner.',
      },
      {
        id: 'related',
        title: 'Related work',
        role: 'related',
        summary: 'The draft links site explainers as background only. They do not describe what this project did.',
        anchor: 'background-reading',
      },
    ],
  },
  {
    id: 'mgnn-multimodal-graph-neural-network',
    writeupSlug: 'mgnn-multimodal-graph-neural-network',
    title: 'Multimodal Graph Neural Network (MGNN)',
    excerpt:
      'For automatic generation of coherent image descriptions. Uses graph structures to connect visual features with semantic text generation.',
    category: 'AI Research',
    technologies: ['GNN', 'NLP'],
    outcomes: [
      'The project card describes graph structures that connect visual features with text generation. It does not report a measured result.',
    ],
    metrics: [
      { label: 'Task', value: 'Coherent image descriptions', kind: 'descriptive' },
      { label: 'Method, as named', value: 'Graph structures over visual features and text', kind: 'descriptive' },
    ],
    media: [],
    links: [],
    related: [
      { label: 'Graph neural networks from scratch', href: '/content/posts/gnn-message-passing-from-scratch' },
      { label: 'Multimodal fusion architectures', href: '/content/posts/multimodal-fusion-architectures' },
      { label: 'Transformer paper notes', href: '/content/posts/transformer-paper-notes' },
    ],
    architecture: [],
    chapters: [
      {
        id: 'problem',
        title: 'Problem',
        role: 'problem',
        summary: 'Automatic generation of coherent image descriptions, as the project card names the task.',
        anchor: 'overview',
      },
      {
        id: 'constraints',
        title: 'Constraints',
        role: 'constraints',
        summary: 'Not stated. The card does not name a dataset, graph schema, or decoder.',
      },
      {
        id: 'approach',
        title: 'Approach',
        role: 'approach',
        summary: 'Graph structures connect visual features (the image) with semantic text generation (the language). That is the multimodal claim the card makes.',
        anchor: 'motivation-and-approach',
      },
      {
        id: 'architecture',
        title: 'Architecture',
        role: 'architecture',
        summary: 'Nodes, edges, the graph layer, and the text decoder are not stated. No diagram is drawn.',
      },
      {
        id: 'experiment',
        title: 'Experiment',
        role: 'experiment',
        summary: 'The draft embeds a generic message-passing demo. The page says that demo is not this project.',
      },
      {
        id: 'outcome',
        title: 'Outcome',
        role: 'outcome',
        summary: 'No evaluation metric is published on the card.',
      },
      {
        id: 'limitations',
        title: 'Limitations',
        role: 'limitations',
        summary: 'Setting, graph meaning, datasets, and results are listed as unknown in the draft.',
      },
      {
        id: 'related',
        title: 'Related work',
        role: 'related',
        summary: 'Background explainers cover message passing, multimodal fusion, and text generation. They are not a description of MGNN.',
        anchor: 'background-reading',
      },
    ],
  },
  {
    id: 'msc-dissertation',
    writeupSlug: 'msc-dissertation',
    title: 'CSE Master of Science (MSc) Dissertation',
    excerpt:
      'Leveraging Deep Unsupervised Models Towards Learning Robust Multimodal Representations. Developed and compared new multimodal deep unsupervised models.',
    category: 'AI Research',
    technologies: ['Unsupervised Learning', 'Multimodal'],
    outcomes: [
      'The dissertation compares new multimodal models built on geometric multimodal contrastive learning. This catalog does not copy accuracy tables; those stay in the PDF.',
    ],
    metrics: [
      {
        label: 'Degree',
        value: 'MSc in Computer Science and Engineering',
        kind: 'descriptive',
        note: 'Title page, as summarized on the project write-up.',
      },
      {
        label: 'Title-page date',
        value: 'December 2023',
        kind: 'descriptive',
        note: 'Printed on the dissertation title page.',
      },
      {
        label: 'Seeds per architecture',
        value: '10',
        kind: 'descriptive',
        note: 'Evaluation protocol summarized from the dissertation (p. 47). This is not a performance score.',
      },
    ],
    media: [
      {
        kind: 'document',
        href: '/docs/IST_UL___MEIC_Thesis___Dissertacao_final__Copy_.pdf',
        label: 'Dissertation PDF',
        caption: 'The thesis PDF. Accuracy tables live in Chapter 5 and are not copied onto this site.',
      },
    ],
    links: [
      { label: 'Dissertation PDF', href: '/docs/IST_UL___MEIC_Thesis___Dissertacao_final__Copy_.pdf' },
      { label: 'GitHub repository', href: 'https://github.com/ACFHarbinger/rgmc' },
    ],
    related: [
      { label: 'Adversarial examples: FGSM and PGD', href: '/content/posts/adversarial-examples-fgsm-pgd' },
      { label: 'Geometric multimodal contrastive learning (arXiv)', href: 'https://arxiv.org/abs/2202.03390' },
    ],
    architecture: [
      'GMC, the prior geometric multimodal contrastive framework',
      'GMCWD, GMC plus a joint decoder and a reconstruction loss',
      'DGMC, GMCWD plus a decoder for each modality',
      'RGMC, GMC plus an odd-one-out network trained on FGSM perturbations',
    ],
    chapters: [
      {
        id: 'problem',
        title: 'Problem',
        role: 'problem',
        summary:
          'How to improve the robustness of multimodal models against single-modality noise and adversarial perturbations, for an arbitrary number of modalities.',
        anchor: 'motivation',
      },
      {
        id: 'constraints',
        title: 'Constraints',
        role: 'constraints',
        summary: 'The dissertation states the constraint as doing that without decreasing performance otherwise (p. 3).',
      },
      {
        id: 'approach',
        title: 'Approach',
        role: 'approach',
        summary: 'Combine GMC, denoising architectures, and odd-one-out networks. The write-up cites the thesis pages for each piece.',
        anchor: 'approach',
      },
      {
        id: 'architecture',
        title: 'Architecture',
        role: 'architecture',
        summary: 'Three models on top of GMC: GMCWD, DGMC, and RGMC, plus multimodal autoencoder comparison points named in the thesis.',
        anchor: 'proposed-architectures',
      },
      {
        id: 'experiment',
        title: 'Experiment',
        role: 'experiment',
        summary:
          'Train without supervision, freeze the model, train a downstream classifier, and test clean, missing-modality, Gaussian-noise, and adversarial conditions. Datasets named in the write-up: MHD and MNIST-SVHN.',
        anchor: 'evaluation-protocol',
      },
      {
        id: 'outcome',
        title: 'Outcome',
        role: 'outcome',
        summary:
          'The write-up paraphrases Section 6.1 without reproducing accuracy figures. It reports the thesis’s own hedging, including that RGMC “seems to provide the highest robustness guarantees.”',
        anchor: 'what-the-thesis-concludes',
      },
      {
        id: 'limitations',
        title: 'Limitations',
        role: 'limitations',
        summary: 'Section 6.2 of the dissertation lists limitations and future work. The write-up reproduces that section; this block does not add any.',
        anchor: 'stated-limitations-and-future-work',
      },
      {
        id: 'related',
        title: 'Related work',
        role: 'related',
        summary: 'GMC (Poklukar et al.), autoencoders (Bank et al.), odd-one-out networks (Fernando et al.), and MVAE (Wu and Goodman), as cited on the write-up.',
      },
    ],
  },
  {
    id: 'wsmart-route-plus',
    writeupSlug: 'wsmart-route-plus',
    title: 'WSmart Route+',
    excerpt:
      'Reinforcement learning agent for waste-collection routing optimization, focused on the Periodic Capacitated Vehicle Routing Problem.',
    category: 'AI Research',
    technologies: ['Reinforcement Learning', 'Optimization'],
    outcomes: [
      'The projects page positions a reinforcement-learning agent against traditional heuristics for waste-collection routing. No route-quality number is published here.',
    ],
    metrics: [
      { label: 'Problem class', value: 'Periodic Capacitated Vehicle Routing Problem', kind: 'descriptive' },
      { label: 'Method, as named', value: 'Reinforcement learning', kind: 'descriptive' },
    ],
    media: [
      {
        kind: 'image',
        src: '/images/workshop_posters/workshop-poster.png',
        alt: 'Workshop poster for the WSmart Route project. The poster text is in Portuguese.',
        caption:
          'Poster for WSmart Route, without the plus sign. It announces a February 2020 workshop. It is not a result figure for WSmart Route+.',
      },
    ],
    links: [{ label: 'Workshop poster', href: '/images/workshop_posters/workshop-poster.png' }],
    related: [
      { label: 'Vehicle routing: a field guide', href: '/content/posts/vehicle-routing-field-guide' },
      { label: 'Reinforcement learning for combinatorial optimization', href: '/content/posts/rl-for-combinatorial-optimization' },
      { label: 'PCVRP report', href: '/content/reports/pcvrp' },
    ],
    architecture: [],
    chapters: [
      {
        id: 'problem',
        title: 'Problem',
        role: 'problem',
        summary:
          'Waste-collection routing. The poster’s argument, as the draft records it, is that real-time fill levels still need optimized routes.',
        anchor: 'overview',
      },
      {
        id: 'constraints',
        title: 'Constraints',
        role: 'constraints',
        summary:
          'The named problem is the periodic capacitated vehicle routing problem: vehicles with limited capacity serve customers over several periods. The draft says the project’s own container and period model is not stated.',
      },
      {
        id: 'approach',
        title: 'Approach',
        role: 'approach',
        summary: 'A reinforcement-learning agent, set against traditional heuristics on the projects page and the home page.',
        anchor: 'motivation-and-approach',
      },
      {
        id: 'architecture',
        title: 'Architecture',
        role: 'architecture',
        summary: 'No network, state, or action design is stated. No diagram is drawn.',
      },
      {
        id: 'experiment',
        title: 'Experiment',
        role: 'experiment',
        summary: 'The draft embeds a generic TSP and VRP playground and says it does not show the WSmart Route+ agent or its data.',
      },
      {
        id: 'outcome',
        title: 'Outcome',
        role: 'outcome',
        summary: 'No results have been added. The percentages on the poster’s container icons are illustrations, not results.',
      },
      {
        id: 'limitations',
        title: 'Limitations',
        role: 'limitations',
        summary:
          'The draft asks the author to confirm how WSmart Route+ relates to the 2020 WSmart Route project, the author’s role, the dates, and which algorithm was used.',
      },
      {
        id: 'related',
        title: 'Related work',
        role: 'related',
        summary: 'The projects page lists surveys and routing papers. The draft repeats those citations and points at site explainers.',
        anchor: 'related-explainers',
      },
    ],
  },
  {
    id: 'ebec-2020',
    title: 'EBEC 2020 Website',
    excerpt: 'Event website for the BEST Engineering Competition, themed after The Mandalorian television series.',
    category: 'Web Development',
    technologies: [],
    outcomes: ['An event website for EBEC 2020. The card does not describe a technical result beyond the site itself.'],
    metrics: [],
    media: [],
    links: [{ label: 'GitHub repository', href: 'https://github.com/ACFHarbinger/ebec2020' }],
    related: [],
    architecture: [],
    chapters: [],
  },
  {
    id: 'personal-website',
    title: 'Personal Website',
    excerpt: 'This website: blog posts and projects, built with Next.js, React, and Tailwind CSS.',
    category: 'Web Development',
    technologies: ['Next.js', 'React', 'Tailwind CSS'],
    outcomes: ['The site you are reading. The card names the three technologies and does not publish a performance score.'],
    metrics: [{ label: 'Stack, as named on the card', value: 'Next.js, React, and Tailwind CSS', kind: 'descriptive' }],
    media: [],
    links: [{ label: 'GitHub repository', href: 'https://github.com/ACFHarbinger/github-pages' }],
    related: [],
    architecture: ['Next.js', 'React', 'Tailwind CSS'],
    chapters: [],
  },
  {
    id: 'hacker-entertainment-system',
    title: 'Hacker Entertainment System (HES)',
    excerpt: 'A custom game controller inspired by the classic NES, built during a FabLab workshop.',
    category: 'Hardware & Software',
    technologies: [],
    outcomes: ['A workshop-built game controller. The card does not name a kit, a bill of materials, or a measured latency.'],
    metrics: [],
    media: [],
    links: [{ label: 'GitHub repository', href: 'https://github.com/ACFHarbinger/HES' }],
    related: [],
    architecture: [],
    chapters: [],
  },
  {
    id: 'hs-robot',
    title: 'HackerSchool Robot (HS-Robot)',
    excerpt: 'An incomplete robotics project for autonomous navigation and item retrieval.',
    category: 'Hardware & Software',
    technologies: [],
    outcomes: ['The card describes the project as incomplete. It does not claim a finished navigation result.'],
    metrics: [{ label: 'Status, as named on the card', value: 'Incomplete', kind: 'descriptive' }],
    media: [],
    links: [{ label: 'GitHub repository', href: 'https://github.com/ACFHarbinger/HS-Robot-Controller' }],
    related: [],
    architecture: [],
    chapters: [],
  },
  {
    id: 'project-emerald',
    title: 'Project Emerald',
    excerpt: 'A game development exploration.',
    category: 'Game Development',
    technologies: [],
    outcomes: ['The card is a one-line description. It does not name an engine, a release, or a result.'],
    metrics: [],
    media: [],
    links: [],
    related: [],
    architecture: [],
    chapters: [],
  },
  {
    id: 'project-fishes',
    title: 'Project Fishes',
    excerpt: 'Aquatic simulation and gameplay mechanics.',
    category: 'Game Development',
    technologies: [],
    outcomes: ['The card names aquatic simulation and gameplay mechanics. It does not publish a build or a metric.'],
    metrics: [],
    media: [],
    links: [],
    related: [],
    architecture: [],
    chapters: [],
  },
];

const catalogIssues = validateProjectInputs(SHOWCASE_PROJECTS);
if (catalogIssues.length > 0) {
  throw new Error(`Invalid project catalog:\n${catalogIssues.map((issue) => `  - ${issue}`).join('\n')}`);
}

/**
 * Attaches write-up links when the Markdown slug is actually on disk.
 * Projects about the author's own work stay drafts.
 */
export function assembleProjectCatalog(slugs: ReadonlySet<string>): ProjectRecord[] {
  const records = SHOWCASE_PROJECTS.map((project) => {
    const hasWriteup = Boolean(project.writeupSlug && slugs.has(project.writeupSlug));
    const { writeupSlug: _writeupSlug, ...rest } = project;
    const record: ProjectRecord = {
      ...rest,
      ...(hasWriteup ? { writeupHref: `/content/projects/${project.id}`, isDraft: true } : { isDraft: false }),
    };
    return record;
  });
  const issues = records.flatMap((record) => validateProjectRecord(record));
  if (issues.length > 0) {
    throw new Error(`Invalid assembled project catalog:\n${issues.map((issue) => `  - ${issue}`).join('\n')}`);
  }
  return records;
}
