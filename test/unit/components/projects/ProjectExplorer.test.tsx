import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import ProjectExplorer from '@/src/frameworks/react/components/projects/ProjectExplorer';
import CaseStudy from '@/src/frameworks/react/components/projects/CaseStudy';
import { assembleProjectCatalog } from '@/src/projects/catalog';
import type { ProjectRecord } from '@/src/interfaces/project';

const projects = assembleProjectCatalog(new Set(['clt-contrastive-learning-transformer', 'mgnn-multimodal-graph-neural-network']));

function renderExplorer(reducedMotion = true) {
  return render(<ProjectExplorer projects={projects} reducedMotion={reducedMotion} />);
}

beforeEach(() => {
  window.history.replaceState(null, '', '/');
});

describe('ProjectExplorer', () => {
  it('lists every project in an accessible list and filters from the URL fields', async () => {
    const user = userEvent.setup();
    renderExplorer();
    expect(screen.getByRole('heading', { name: 'AI Research' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Contrastive Learning Transformer (CLT)' })).toBeInTheDocument();
    const writeUps = screen.getAllByRole('link', { name: 'Draft write-up' });
    expect(writeUps.some((link) => link.getAttribute('href')?.endsWith('/content/projects/clt-contrastive-learning-transformer'))).toBe(true);

    await user.click(screen.getByRole('button', { name: 'Web Development' }));
    expect(screen.getByRole('heading', { name: 'EBEC 2020 Website' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Contrastive Learning Transformer (CLT)' })).toBeNull();
    expect(window.location.search).toContain('category=Web+Development');

    await user.type(screen.getByRole('searchbox', { name: 'Search projects' }), 'EBEC');
    expect(screen.getByRole('heading', { name: 'EBEC 2020 Website' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Personal Website' })).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(screen.getByRole('heading', { name: 'Project Fishes' })).toBeInTheDocument();
    expect(window.location.search).toBe('');
  });

  it('switches to a table and compares two projects', async () => {
    const user = userEvent.setup();
    renderExplorer();
    await user.click(screen.getByRole('radio', { name: 'Table' }));
    expect(screen.getByRole('table', { name: 'Projects matching the current filters' })).toBeInTheDocument();
    const clt = screen.getByRole('checkbox', { name: 'Compare Contrastive Learning Transformer (CLT)' });
    const mgnn = screen.getByRole('checkbox', { name: 'Compare Multimodal Graph Neural Network (MGNN)' });
    await user.click(clt);
    await user.click(mgnn);
    const comparison = screen.getByRole('table', { name: 'Comparison' });
    expect(within(comparison).getByText('Deep Learning, Computer Vision')).toBeInTheDocument();
    expect(within(comparison).getByText('GNN, NLP')).toBeInTheDocument();
    expect(window.location.search).toContain('view=table');
    expect(window.location.search).toContain('compare=');
  });

  it('moves the layout with the arrow keys', () => {
    renderExplorer();
    const bento = screen.getByRole('radio', { name: 'Bento' });
    fireEvent.keyDown(bento, { key: 'ArrowRight' });
    expect(screen.getByRole('radio', { name: 'List' })).toHaveAttribute('aria-checked', 'true');
  });
});

describe('CaseStudy', () => {
  it('renders chapters, sticky metrics, an architecture list and media text', () => {
    const project = assembleProjectCatalog(new Set(['msc-dissertation'])).find((item) => item.id === 'msc-dissertation') as ProjectRecord;
    render(<CaseStudy project={project} />);
    expect(screen.getByRole('navigation', { name: 'Case study chapters' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'Problem' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'Limitations' })).toBeInTheDocument();
    expect(screen.getByText('December 2023')).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'CSE Master of Science (MSc) Dissertation architecture' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Dissertation PDF' })).toHaveAttribute('href', '/docs/IST_UL___MEIC_Thesis___Dissertacao_final__Copy_.pdf');
    expect(screen.queryByText(/99%/)).toBeNull();
  });

  it('renders nothing when a project has no chapters', () => {
    const project = assembleProjectCatalog(new Set()).find((item) => item.id === 'project-emerald') as ProjectRecord;
    const { container } = render(<CaseStudy project={project} />);
    expect(container).toBeEmptyDOMElement();
  });
});
